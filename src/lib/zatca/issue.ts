import "server-only";
import { logError } from "@/lib/observability/log";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret } from "./crypto";
import { certBodyToPem } from "./sign";
import { signInvoice } from "./signer";
import { clearInvoice, reportInvoice, type SubmissionOutcome } from "./api";
import { activeZatcaEnv, type ZatcaEnv } from "./env";
import { ZATCA_DOC_TYPES, type ZatcaDocType, type ZatcaInvoiceInput } from "./types";

/**
 * ZATCA chain-safe issue orchestration (the irreversible-in-production core).
 *
 * Order that keeps the hash chain gap-free under failure:
 *   1. read the EGS chain tail (last_icv/last_pih) unlocked,
 *   2. build + sign the invoice in Node (icv = tail+1, pih = tail_pih or the ZATCA seed),
 *   3. zatca_commit_issue() — ONE atomic DB step: idempotency check → CAS the tail → persist,
 *      all BEFORE any network call. A moved tail (chain_conflict) → re-read/re-sign (bounded);
 *      an already-issued invoice (already_issued) → terminal, return the existing result.
 *   4. only AFTER the chain is durably committed, call clearance/reporting. That step is
 *      retryable and NEVER touches the chain: network failure/indeterminate → status stays
 *      'signed' (resubmit the persisted XML later); validation rejection → 'rejected' (the ICV is
 *      spent; correct via a credit/debit note, never by reusing the number).
 */

// ZATCA-specified initial PIH for the first invoice of a chain: base64( hex( sha256("0") ) ).
const PIH_SEED = "NWZlY2ViNjZmZmM4NmYzOGQ5NTI3ODZjNmQ2OTZjNzljMmRiYzIzOWRkNGU5MWI0NjcyOWQ3M2EyN2ZiNTdlOQ==";
const MAX_CHAIN_RETRIES = 6;

/** Local wall-clock in Asia/Riyadh (UTC+3, no DST) — ZATCA timestamps are Riyadh-local. */
function riyadhNow(): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` };
}

function noteTypeToDocType(noteType: string | null): ZatcaDocType {
  if (noteType === "credit" || noteType === "381") return ZATCA_DOC_TYPES.creditNote;
  if (noteType === "debit" || noteType === "383") return ZATCA_DOC_TYPES.debitNote;
  return ZATCA_DOC_TYPES.invoice;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

function mapToZatcaInput(a: {
  invoice: Row; items: Row[]; seller: Row; buyer: Row | null;
  invoiceCode: "0100000" | "0200000"; docType: ZatcaDocType;
  issueDate: string; issueTime: string; icv: number; pih: string; uuid: string;
  originalSerial?: string;
}): ZatcaInvoiceInput {
  const seller = {
    name: a.seller.name_ar || a.seller.name_en || "",
    vatNumber: a.seller.vat_number ?? undefined,
    crn: a.seller.cr_number ?? undefined,
    street: a.seller.street ?? "",
    building: a.seller.building_no ?? "",
    plot: a.seller.additional_no || a.seller.building_no || undefined,
    district: a.seller.district ?? "",
    city: a.seller.city ?? "",
    postalZone: a.seller.postal_code ?? "",
  };
  const buyer = a.buyer
    ? {
        name: a.buyer.name_ar || a.buyer.name_en || "",
        vatNumber: a.buyer.vat_number ?? undefined,
        crn: a.buyer.cr_number ?? undefined,
        street: a.buyer.street ?? "",
        building: a.buyer.building_no ?? "",
        district: a.buyer.district ?? "",
        city: a.buyer.city ?? "",
        postalZone: a.buyer.postal_code ?? "",
      }
    : undefined;
  const lineItems = a.items.map((it, i) => ({
    id: String(i + 1),
    name: it.description ?? `Item ${i + 1}`,
    quantity: Number(it.quantity),
    taxExclusivePrice: Number(it.unit_price),
    vatPercent: Number(it.vat_rate) / 100,
    discounts: Number(it.discount) > 0 ? [{ amount: Number(it.discount) }] : [],
  }));
  return {
    invoiceCode: a.invoiceCode,
    docType: a.docType,
    serialNumber: a.invoice.invoice_number,
    uuid: a.uuid,
    issueDate: a.issueDate,
    issueTime: a.issueTime,
    supplyDate: a.invoice.supply_date ?? a.issueDate,
    icv: a.icv,
    pih: a.pih,
    seller,
    buyer,
    lineItems,
    billingReference: a.originalSerial ? { originalSerial: a.originalSerial } : undefined,
    noteReason: a.invoice.note_reason ?? undefined,
    paymentMeansCode: "10",
  };
}

export type IssueResult = {
  ok: boolean;
  invoiceId: string;
  zatcaStatus: string; // signed | cleared | reported | rejected
  alreadyIssued?: boolean;
  outcome?: SubmissionOutcome;
  totals?: { taxExclusive: string; taxTotal: string; taxInclusive: string };
  error?: string;
  /** Arabic notice when ZATCA accepted but a local save failed — surface it, never drop it. */
  localSaveWarning?: string;
};

export async function issueInvoiceCore(invoiceId: string, opts?: { env?: ZatcaEnv }): Promise<IssueResult> {
  const env = opts?.env ?? activeZatcaEnv();
  const admin = createAdminClient();
  const fail = (error: string): IssueResult => ({ ok: false, invoiceId, zatcaStatus: "not_submitted", error });

  const { data: invoice } = await admin.from("invoices").select("*").eq("id", invoiceId).is("deleted_at", null).single();
  if (!invoice) return fail("الفاتورة غير موجودة.");
  if (invoice.zatca_icv != null) {
    return { ok: true, invoiceId, zatcaStatus: invoice.zatca_status ?? "signed", alreadyIssued: true };
  }

  const [{ data: items }, { data: seller }, { data: buyer }, { data: egs }] = await Promise.all([
    admin.from("invoice_items").select("*").eq("invoice_id", invoiceId).order("sort_order"),
    admin.from("company_settings").select("*").eq("id", true).single(),
    admin.from("clients").select("*").eq("id", invoice.client_id).single(),
    admin.from("zatca_egs_units").select("*").eq("environment", env).eq("is_active", true).single(),
  ]);

  if (!items?.length) return fail("لا توجد بنود في الفاتورة.");
  if (!egs) return fail(`لا توجد وحدة إصدار فواتير مفعّلة للبيئة (${env}).`);
  const productionCsid = egs.production_csid;
  const productionSecret = egs.production_secret;
  if (!productionCsid || !productionSecret) return fail("لم يكتمل ربط الإنتاج (PCSID) لهذه الوحدة — أكمِل التهيئة أولًا.");
  if (!egs.private_key_enc) return fail("مفتاح التوقيع غير متوفر لوحدة الإصدار.");
  if (!seller?.vat_number || !seller?.street || !seller?.city) return fail("إعدادات البائع (الرقم الضريبي/العنوان) غير مكتملة.");

  const invoiceCode: "0100000" | "0200000" = invoice.invoice_type === "standard" ? "0100000" : "0200000";
  if (invoiceCode === "0100000" && (!buyer?.vat_number || !buyer?.street || !buyer?.city)) {
    return fail("الفاتورة الضريبية (B2B) تتطلب رقمًا ضريبيًا وعنوانًا وطنيًا مكتملًا للعميل قبل الاعتماد.");
  }

  const docType = noteTypeToDocType(invoice.note_type);
  let originalSerial: string | undefined;
  if (invoice.original_invoice_id) {
    const { data: orig } = await admin.from("invoices").select("invoice_number").eq("id", invoice.original_invoice_id).single();
    originalSerial = orig?.invoice_number ?? undefined;
  }

  const privateKeyPem = decryptSecret(egs.private_key_enc);
  const productionCertPem = certBodyToPem(Buffer.from(productionCsid, "base64").toString("utf8"));
  const { date: issueDate, time: issueTime } = riyadhNow();

  // ---------- chain-safe commit (bounded retry on chain_conflict) ----------
  let committed: { uuid: string; signedXml: string; invoiceHash: string; totals: IssueResult["totals"] } | null = null;
  let lastErr = "";
  for (let attempt = 0; attempt < MAX_CHAIN_RETRIES; attempt++) {
    const { data: tail } = await admin.from("zatca_egs_units").select("last_icv, last_pih").eq("id", egs.id).single();
    if (!tail) return fail("تعذّر قراءة سلسلة الفوترة.");
    const expectedIcv = Number(tail.last_icv);
    const icv = expectedIcv + 1;
    const pih = tail.last_pih ?? PIH_SEED;
    const uuid = randomUUID();

    const zinput = mapToZatcaInput({ invoice, items, seller, buyer, invoiceCode, docType, issueDate, issueTime, icv, pih, uuid, originalSerial });
    const signed = signInvoice(zinput, { certPem: productionCertPem, privateKeyPem });

    const { error: cErr } = await admin.rpc("zatca_commit_issue", {
      p_egs: egs.id, p_invoice: invoiceId, p_expected_icv: expectedIcv, p_icv: icv,
      p_pih_used: pih, p_hash: signed.invoiceHash, p_uuid: uuid, p_qr: signed.qr,
      p_xml: signed.signedXml, p_stamp: signed.digitalSignature, p_env: env, p_issue_date: issueDate,
    });

    if (!cErr) {
      committed = { uuid, signedXml: signed.signedXml, invoiceHash: signed.invoiceHash, totals: signed.totals };
      break;
    }
    lastErr = cErr.message ?? String(cErr);
    if (lastErr.includes("zatca_already_issued")) {
      const { data: inv2 } = await admin.from("invoices").select("zatca_status").eq("id", invoiceId).single();
      return { ok: true, invoiceId, zatcaStatus: inv2?.zatca_status ?? "signed", alreadyIssued: true };
    }
    if (lastErr.includes("zatca_chain_conflict")) continue; // re-read tail, re-sign, retry
    return fail(`فشل تثبيت سلسلة الفوترة: ${lastErr}`);
  }
  if (!committed) return fail(`تعذّر تثبيت الفاتورة بعد ${MAX_CHAIN_RETRIES} محاولات (تعارض متزامن): ${lastErr}`);

  // ---------- chain committed durably. Network step is retryable + idempotent. ----------
  const submitArgs = {
    env, productionCsid, productionSecret,
    signedXml: committed.signedXml, invoiceHash: committed.invoiceHash, uuid: committed.uuid,
  };
  const outcome = invoiceCode === "0100000" ? await clearInvoice(submitArgs) : await reportInvoice(submitArgs);

  const zatcaStatus =
    outcome.state === "success" ? (outcome.kind === "clearance" ? "cleared" : "reported")
    : outcome.state === "rejection" ? "rejected"
    : "signed"; // retryable / indeterminate → keep signed, resubmit later

  const localSaveWarning = await recordSubmission(admin, {
    invoiceId, egsId: egs.id, env, outcome, requestXml: committed.signedXml, zatcaStatus,
  });

  return { ok: outcome.state === "success", invoiceId, zatcaStatus, outcome, totals: committed.totals, localSaveWarning: localSaveWarning ?? undefined };
}

/** Resubmit an already-signed (chain-committed) invoice — NEVER re-signs; reuses the persisted XML. */
export async function resubmitInvoiceCore(invoiceId: string): Promise<IssueResult> {
  const admin = createAdminClient();
  const fail = (error: string): IssueResult => ({ ok: false, invoiceId, zatcaStatus: "signed", error });

  const { data: invoice } = await admin.from("invoices").select("*").eq("id", invoiceId).is("deleted_at", null).single();
  if (!invoice) return fail("الفاتورة غير موجودة.");
  if (invoice.zatca_icv == null || !invoice.zatca_xml || !invoice.zatca_hash) return fail("لم تُوقَّع هذه الفاتورة بعد.");
  if (invoice.zatca_status === "cleared" || invoice.zatca_status === "reported") {
    return { ok: true, invoiceId, zatcaStatus: invoice.zatca_status, alreadyIssued: true };
  }
  if (!invoice.zatca_egs_id) return fail("وحدة الإصدار غير مرتبطة بهذه الفاتورة.");
  const env = (invoice.zatca_env ?? activeZatcaEnv()) as ZatcaEnv;
  const { data: egs } = await admin.from("zatca_egs_units").select("*").eq("id", invoice.zatca_egs_id).single();
  if (!egs?.production_csid || !egs.production_secret) return fail("وحدة الإصدار غير متوفرة أو غير مكتملة.");

  const invoiceCode = invoice.invoice_type === "standard" ? "0100000" : "0200000";
  const submitArgs = {
    env, productionCsid: egs.production_csid, productionSecret: egs.production_secret,
    signedXml: invoice.zatca_xml, invoiceHash: invoice.zatca_hash, uuid: String(invoice.zatca_uuid),
  };
  const outcome = invoiceCode === "0100000" ? await clearInvoice(submitArgs) : await reportInvoice(submitArgs);
  const zatcaStatus =
    outcome.state === "success" ? (outcome.kind === "clearance" ? "cleared" : "reported")
    : outcome.state === "rejection" ? "rejected" : "signed";
  const localSaveWarning = await recordSubmission(admin, { invoiceId, egsId: egs.id, env, outcome, requestXml: invoice.zatca_xml, zatcaStatus });
  return { ok: outcome.state === "success", invoiceId, zatcaStatus, outcome, localSaveWarning: localSaveWarning ?? undefined };
}

/** Extract the QR TLV (base64) from the QR AdditionalDocumentReference of a UBL invoice. */
function extractQrFromXml(xml: string): string | null {
  const m = xml.match(
    /<cac:AdditionalDocumentReference>\s*<cbc:ID>QR<\/cbc:ID>[\s\S]*?<cbc:EmbeddedDocumentBinaryObject[^>]*>([\s\S]*?)<\/cbc:EmbeddedDocumentBinaryObject>/,
  );
  return m?.[1]?.trim() ?? null;
}

/**
 * Persist the submission log + the invoice's legal status. Returns an Arabic warning when a
 * write fails: after a SUCCESSFUL clearance the state already exists at ZATCA, so a failed local
 * save must reach the accountant (resubmit re-syncs — same UUID/XML, idempotent) — never be silent.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function recordSubmission(admin: any, a: {
  invoiceId: string; egsId: string; env: ZatcaEnv; outcome: SubmissionOutcome; requestXml: string; zatcaStatus: string;
}): Promise<string | null> {
  const o = a.outcome;
  const clearedXml = o.state === "success" ? o.clearedXml ?? null : null;
  const errorSummary =
    o.state === "rejection" ? o.errors.map((e) => `${e.code}: ${e.message}`).join(" | ").slice(0, 2000)
    : o.state === "retryable" || o.state === "indeterminate" ? o.reason
    : null;
  const httpStatus = "httpStatus" in o ? o.httpStatus ?? null : null;
  const problems: string[] = [];

  const { error: subErr } = await admin.from("zatca_submissions").insert({
    invoice_id: a.invoiceId, egs_id: a.egsId, environment: a.env, kind: o.kind,
    request_xml: a.requestXml, response_json: "response" in o ? o.response ?? null : null,
    cleared_xml: clearedXml, status: a.zatcaStatus, http_status: httpStatus, error_summary: errorSummary,
  });
  if (subErr) {
    logError("zatca.submissions_insert_failed", { invoice_id: a.invoiceId, error: subErr });
    problems.push("سجل الإرسال");
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const invUpdate: Record<string, any> = {
    zatca_status: a.zatcaStatus,
    zatca_cleared_at: a.zatcaStatus === "cleared" || a.zatcaStatus === "reported" ? new Date().toISOString() : null,
  };
  // Standard clearance returns a ZATCA-stamped document whose QR is re-generated (verified: it
  // differs from ours). That cleared doc + its QR are the buyer-facing authoritative artifacts,
  // so persist them. (The chain's zatca_hash stays OUR hash — it is the next invoice's PIH.)
  if (o.state === "success" && o.kind === "clearance" && clearedXml) {
    invUpdate.zatca_xml = clearedXml;
    const q = extractQrFromXml(clearedXml);
    if (q) invUpdate.zatca_qr = q;
  }
  let { error: invErr } = await admin.from("invoices").update(invUpdate).eq("id", a.invoiceId);
  if (invErr) {
    // This write drives the app's legal state — one immediate retry before surfacing.
    ({ error: invErr } = await admin.from("invoices").update(invUpdate).eq("id", a.invoiceId));
  }
  if (invErr) {
    logError("zatca.invoice_status_update_failed", { invoice_id: a.invoiceId, error: invErr });
    problems.push("حالة الفاتورة");
  }

  if (!problems.length) return null;
  return o.state === "success"
    ? `تنبيه: قُبلت الفاتورة لدى هيئة الزكاة لكن تعذّر حفظ (${problems.join(" و")}) محليًا — استخدم «إعادة الإرسال» لمزامنة الحالة.`
    : `تنبيه: تعذّر حفظ نتيجة الإرسال (${problems.join(" و")}) محليًا — أعد المحاولة.`;
}

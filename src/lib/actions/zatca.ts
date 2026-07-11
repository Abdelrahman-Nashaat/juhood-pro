"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { encryptSecret } from "@/lib/zatca/crypto";
import { generateEgsKeyAndCsr, requestComplianceCsid, requestProductionCsid, type EgsInfo } from "@/lib/zatca/onboarding";
import { issueInvoiceCore, resubmitInvoiceCore } from "@/lib/zatca/issue";
import type { ZatcaEnv } from "@/lib/zatca/env";
import type { ActionResult } from "./clients";

const VAT_RE = /^3\d{13}3$/; // 15 digits, begins and ends with 3 (ZATCA rule)

// Best-effort denied-attempt audit (never blocks the rejection). Mirrors reports.ts.
async function logDenied(actorId: string | null, action: string, reason: string) {
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: actorId, action: "denied", entity_type: "zatca", entity_id: null,
      summary: `${action}: ${reason}`, after: { action, reason },
    });
  } catch {
    /* swallow */
  }
}

// ============================================================================
// Seller company settings (drives the UBL seller party — must be complete for ZATCA)
// ============================================================================
const SettingsSchema = z.object({
  name_ar: z.string().trim().min(1, "اسم الشركة مطلوب"),
  name_en: z.string().trim().optional().default(""),
  vat_number: z.string().trim().regex(VAT_RE, "الرقم الضريبي 15 رقمًا يبدأ وينتهي بالرقم 3").or(z.literal("")),
  cr_number: z.string().trim().optional().default(""),
  building_no: z.string().trim().optional().default(""),
  street: z.string().trim().optional().default(""),
  district: z.string().trim().optional().default(""),
  city: z.string().trim().optional().default(""),
  postal_code: z.string().trim().optional().default(""),
  additional_no: z.string().trim().optional().default(""),
  zatca_industry: z.string().trim().optional().default(""),
  phone: z.string().trim().optional().default(""),
  email: z.string().trim().optional().default(""),
  website: z.string().trim().optional().default(""),
  slogan_ar: z.string().trim().max(120, "الشعار النصي حتى 120 حرفًا").optional().default(""),
  report_footer_ar: z.string().trim().max(400, "تذييل التقارير حتى 400 حرف").optional().default(""),
});
export type CompanySettingsInput = z.input<typeof SettingsSchema>;

export async function saveCompanySettingsAction(input: CompanySettingsInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) {
    await logDenied(ctx?.employee.id ?? null, "save_company_settings", "missing employees.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };
  }
  const parsed = SettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const d = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({
      name_ar: d.name_ar,
      name_en: d.name_en || null,
      vat_number: d.vat_number || null,
      cr_number: d.cr_number || null,
      building_no: d.building_no || null,
      street: d.street || null,
      district: d.district || null,
      city: d.city || null,
      postal_code: d.postal_code || null,
      additional_no: d.additional_no || null,
      zatca_industry: d.zatca_industry || null,
      phone: d.phone || null,
      email: d.email || null,
      website: d.website || null,
      slogan_ar: d.slogan_ar || null,
      report_footer_ar: d.report_footer_ar || null,
      updated_by: ctx.employee.id,
    })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings");
  return { ok: true };
}

// ============================================================================
// Company logo → stored as a data URI in company_settings.logo_url so every
// document surface (print pages, DOCX embeds) renders it without signed URLs.
// ============================================================================
const LOGO_MAX_BYTES = 300 * 1024;
const LOGO_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

export async function uploadCompanyLogoAction(formData: FormData): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) {
    await logDenied(ctx?.employee.id ?? null, "upload_company_logo", "missing employees.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };
  }
  const file = formData.get("file") as File | null;
  if (!file || !file.size) return { ok: false, error: "اختر ملف الشعار." };
  if (!LOGO_MIME.has(file.type)) return { ok: false, error: "صيغة الشعار PNG أو JPG أو WebP فقط." };
  if (file.size > LOGO_MAX_BYTES) return { ok: false, error: "الحد الأقصى لحجم الشعار 300KB — صغّر الصورة ثم أعد الرفع." };

  const b64 = Buffer.from(await file.arrayBuffer()).toString("base64");
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ logo_url: `data:${file.type};base64,${b64}`, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath("/settings");
  return { ok: true };
}

export async function clearCompanyLogoAction(): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ logo_url: null, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath("/settings");
  return { ok: true };
}

// ============================================================================
// EGS onboarding → compliance CSID (sandbox now; production needs Hamza's OTP)
// ============================================================================
export async function onboardEgsAction(env: ZatcaEnv, otp?: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.manage")) {
    await logDenied(ctx?.employee.id ?? null, "onboard_egs", "missing finance.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمحاسب/المدير فقط." };
  }

  const supabase = await createClient();
  const { data: cs } = await supabase.from("company_settings").select("*").eq("id", true).single();
  if (!cs) return { ok: false, error: "إعدادات الشركة غير متوفرة." };

  const vat = (cs.vat_number ?? "").trim();
  if (!VAT_RE.test(vat)) return { ok: false, error: "الرقم الضريبي للبائع غير مكتمل أو غير صحيح — أكمِل إعدادات الشركة أولًا." };
  if (!(cs.city ?? "").trim() || !(cs.street ?? "").trim())
    return { ok: false, error: "العنوان الوطني للبائع غير مكتمل (الشارع والمدينة على الأقل)." };

  const egs: EgsInfo = {
    commonName: `${(cs.name_en || cs.name_ar || "JuhoodPro").slice(0, 40)}-EGS`,
    organizationUnit: (cs.district || cs.city || "Main Branch").slice(0, 60),
    organizationName: cs.name_en || cs.name_ar || "Juhood Pro",
    solutionName: "JuhoodPro",
    model: "1.0",
    serialUuid: randomUUID(),
    vatNumber: vat,
    location: [cs.building_no, cs.street, cs.district, cs.city, cs.postal_code].filter(Boolean).join(", ") || "Saudi Arabia",
    industry: cs.zatca_industry || "Testing Laboratory",
  };

  let gen, csid;
  try {
    gen = generateEgsKeyAndCsr(env, egs);
    csid = await requestComplianceCsid(env, gen.csrPem, otp);
  } catch (e) {
    return { ok: false, error: `فشل إصدار شهادة الامتثال (${env}): ${e instanceof Error ? e.message : String(e)}` };
  }

  const admin = createAdminClient();
  // If this fails and we insert anyway, TWO active units exist for the environment and
  // issueInvoiceCore's .single() lookup starts failing for every invoice — abort instead.
  const { error: deactErr } = await admin.from("zatca_egs_units").update({ is_active: false }).eq("environment", env).eq("is_active", true);
  if (deactErr) return { ok: false, error: `تعذّر إلغاء تفعيل وحدة الإصدار السابقة (${arDbError(deactErr)}) — أعد المحاولة.` };
  const { data: row, error } = await admin
    .from("zatca_egs_units")
    .insert({
      environment: env,
      label: `${egs.organizationName} — ${env}`,
      common_name: egs.commonName,
      egs_serial: `1-${egs.solutionName}|2-${egs.model}|3-${egs.serialUuid}`,
      org_identifier: egs.vatNumber,
      org_name: egs.organizationName,
      org_unit: egs.organizationUnit,
      industry: egs.industry,
      location_address: egs.location,
      invoice_type_flags: "1100",
      private_key_enc: encryptSecret(gen.privateKeyPem),
      csr_pem: gen.csrPem,
      compliance_request_id: csid.requestId,
      compliance_csid: csid.csid,
      compliance_secret: csid.secret,
      onboarding_status: "compliance",
      is_active: true,
      created_by: ctx.employee.id,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: arDbError(error) };

  await admin.from("audit_log").insert({
    actor_id: ctx.employee.id, action: "zatca_onboard", entity_type: "zatca_egs_units", entity_id: row.id,
    summary: `تفعيل وحدة إصدار الفواتير (شهادة امتثال) — ${env}`, after: { environment: env, request_id: csid.requestId },
  });

  revalidatePath("/settings");
  return { ok: true, id: row.id };
}

// ============================================================================
// Complete production onboarding → PCSID (the credential clearance/reporting need).
// A per-ENVIRONMENT stage; runs in the sandbox too. Real production also needs Hamza's OTP
// at the compliance step (onboardEgsAction), not here.
// ============================================================================
export async function completeProductionOnboardingAction(env: ZatcaEnv): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.manage")) {
    await logDenied(ctx?.employee.id ?? null, "zatca_production_onboard", "missing finance.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمحاسب/المدير فقط." };
  }

  const admin = createAdminClient();
  const { data: egs } = await admin
    .from("zatca_egs_units")
    .select("id, compliance_csid, compliance_secret, compliance_request_id")
    .eq("environment", env)
    .eq("is_active", true)
    .single();
  if (!egs?.compliance_csid || !egs.compliance_secret || !egs.compliance_request_id) {
    return { ok: false, error: "يلزم إصدار شهادة الامتثال أولًا قبل ربط الإنتاج." };
  }

  let pcsid;
  try {
    pcsid = await requestProductionCsid(env, egs.compliance_csid, egs.compliance_secret, egs.compliance_request_id);
  } catch (e) {
    return { ok: false, error: `فشل إصدار شهادة الإنتاج (${env}): ${e instanceof Error ? e.message : String(e)}` };
  }

  const { error } = await admin
    .from("zatca_egs_units")
    .update({
      production_csid: pcsid.csid,
      production_secret: pcsid.secret,
      production_request_id: pcsid.requestId,
      onboarding_status: "production",
    })
    .eq("id", egs.id);
  if (error) return { ok: false, error: arDbError(error) };

  await admin.from("audit_log").insert({
    actor_id: ctx.employee.id, action: "zatca_production_onboard", entity_type: "zatca_egs_units", entity_id: egs.id,
    summary: `اكتمال ربط الإنتاج (PCSID) — ${env}`, after: { environment: env, request_id: pcsid.requestId },
  });

  revalidatePath("/settings");
  return { ok: true, id: egs.id };
}

// ============================================================================
// Issue an invoice to ZATCA (sign → chain-commit → clearance/reporting).
// finance.manage gated. The chain-safe core lives in src/lib/zatca/issue.ts.
// ============================================================================
export async function issueInvoiceAction(invoiceId: string): Promise<ActionResult & { zatcaStatus?: string; warning?: string }> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.manage")) {
    await logDenied(ctx?.employee.id ?? null, "zatca_issue_invoice", "missing finance.manage");
    return { ok: false, error: "اعتماد الفواتير إلكترونيًا مخصّص للمحاسب/المدير فقط." };
  }

  const result = await issueInvoiceCore(invoiceId);
  if (!result.ok) {
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "zatca_issue", entity_type: "invoices", entity_id: invoiceId,
      summary: `تعذّر اعتماد الفاتورة إلكترونيًا: ${result.error ?? result.zatcaStatus}`,
      after: { zatca_status: result.zatcaStatus, error: result.error },
    });
    revalidatePath(`/finance/invoices/${invoiceId}`);
    return { ok: false, error: result.error ?? "تعذّر اعتماد الفاتورة إلكترونيًا.", zatcaStatus: result.zatcaStatus };
  }

  await createAdminClient().from("audit_log").insert({
    actor_id: ctx.employee.id, action: "zatca_issue", entity_type: "invoices", entity_id: invoiceId,
    summary: `اعتماد الفاتورة إلكترونيًا لدى هيئة الزكاة — ${result.zatcaStatus}`,
    after: { zatca_status: result.zatcaStatus, already_issued: result.alreadyIssued ?? false, local_save_warning: result.localSaveWarning ?? null },
  });
  revalidatePath(`/finance/invoices/${invoiceId}`);
  revalidatePath("/finance");
  return { ok: true, id: invoiceId, zatcaStatus: result.zatcaStatus, warning: result.localSaveWarning };
}

/** Retry the network submission of an already-signed invoice (resubmits the persisted XML). */
export async function resubmitInvoiceAction(invoiceId: string): Promise<ActionResult & { zatcaStatus?: string; warning?: string }> {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("finance.manage")) {
    await logDenied(ctx?.employee.id ?? null, "zatca_resubmit_invoice", "missing finance.manage");
    return { ok: false, error: "هذه العملية مخصّصة للمحاسب/المدير فقط." };
  }
  const result = await resubmitInvoiceCore(invoiceId);
  revalidatePath(`/finance/invoices/${invoiceId}`);
  if (!result.ok) return { ok: false, error: result.error ?? "تعذّرت إعادة الإرسال.", zatcaStatus: result.zatcaStatus };
  return { ok: true, id: invoiceId, zatcaStatus: result.zatcaStatus, warning: result.localSaveWarning };
}

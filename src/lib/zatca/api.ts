import { type ZatcaEnv, zatcaUrl, ZATCA_PATHS } from "./env";

/**
 * ZATCA submission client — clearance (standard/B2B) and reporting (simplified/B2C).
 *
 * The outcome is classified into FOUR states, because conflating them corrupts the hash chain:
 *  - success       → ZATCA accepted (CLEARED/REPORTED). Persist cleared XML; chain already committed.
 *  - rejection     → ZATCA validated and REJECTED (business/schema errors). The ICV is spent; the
 *                    invoice must be corrected by a credit/debit note (never un-spend the ICV).
 *  - retryable     → transport failed BEFORE a definitive answer (5xx, connect error). Safe to
 *                    resubmit the SAME persisted signed XML (never re-sign).
 *  - indeterminate → we sent bytes but got no parseable verdict (timeout, unreadable body). ZATCA
 *                    may or may not have processed it. Treated as retryable, which is safe only
 *                    because clearance/reporting are idempotent on the invoice hash (verified in
 *                    the sandbox: resubmitting an already-cleared invoice returns the same verdict).
 *
 * Auth = Basic base64(`${productionCsid}:${productionSecret}`) where productionCsid is the stored
 * binarySecurityToken (already base64 of the cert body).
 */

export type ZatcaMessage = { type?: string; code?: string; category?: string; message?: string; status?: string };
export type ZatcaValidation = {
  infoMessages?: ZatcaMessage[];
  warningMessages?: ZatcaMessage[];
  errorMessages?: ZatcaMessage[];
  status?: string;
};

export type SubmissionOutcome =
  | { state: "success"; kind: "clearance" | "reporting"; status: string; clearedXml?: string; httpStatus: number; response: unknown; warnings: ZatcaMessage[] }
  | { state: "rejection"; kind: "clearance" | "reporting"; httpStatus: number; response: unknown; errors: ZatcaMessage[] }
  | { state: "retryable"; kind: "clearance" | "reporting"; reason: string; httpStatus?: number; response?: unknown }
  | { state: "indeterminate"; kind: "clearance" | "reporting"; reason: string; httpStatus?: number };

function authHeader(csid: string, secret: string): string {
  return `Basic ${Buffer.from(`${csid}:${secret}`).toString("base64")}`;
}

type SubmitArgs = {
  env: ZatcaEnv;
  productionCsid: string;
  productionSecret: string;
  signedXml: string;
  invoiceHash: string;
  uuid: string;
  timeoutMs?: number;
};

async function submit(
  kind: "clearance" | "reporting",
  path: string,
  clearanceStatusHeader: string,
  args: SubmitArgs,
): Promise<SubmissionOutcome> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), args.timeoutMs ?? 30_000);
  let res: Response;
  try {
    res = await fetch(zatcaUrl(args.env, path), {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Accept-Version": "V2",
        "Accept-Language": "en",
        "Content-Type": "application/json",
        "Clearance-Status": clearanceStatusHeader,
        Authorization: authHeader(args.productionCsid, args.productionSecret),
      },
      body: JSON.stringify({
        invoiceHash: args.invoiceHash,
        uuid: args.uuid,
        invoice: Buffer.from(args.signedXml, "utf8").toString("base64"),
      }),
    });
  } catch (e) {
    const err = e as Error;
    // AbortError = we sent but never got a verdict → indeterminate; anything else = transport-level retryable
    if (err.name === "AbortError") return { state: "indeterminate", kind, reason: "request timed out" };
    return { state: "retryable", kind, reason: err.message };
  } finally {
    clearTimeout(timeout);
  }

  const text = await res.text().catch(() => "");
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    // we got an HTTP status but the body isn't JSON → can't classify the verdict
    return { state: "indeterminate", kind, reason: `unparseable body (HTTP ${res.status})`, httpStatus: res.status };
  }

  // 5xx (and 429) → the request didn't get a business verdict → retryable
  if (res.status >= 500 || res.status === 429) {
    return { state: "retryable", kind, reason: `HTTP ${res.status}`, httpStatus: res.status, response: body };
  }

  const b = body as { clearanceStatus?: string; reportingStatus?: string; clearedInvoice?: string; validationResults?: ZatcaValidation };
  const vr = b.validationResults ?? {};
  const errors = vr.errorMessages ?? [];
  const warnings = vr.warningMessages ?? [];
  const zStatus = (b.clearanceStatus ?? b.reportingStatus ?? vr.status ?? "").toUpperCase();

  // A definitive accept: CLEARED / REPORTED (warnings are fine); no error messages.
  const accepted = /CLEARED|REPORTED/.test(zStatus) && errors.length === 0;
  if (res.ok && accepted) {
    const clearedXml = b.clearedInvoice ? Buffer.from(b.clearedInvoice, "base64").toString("utf8") : undefined;
    return { state: "success", kind, status: zStatus || (res.status === 200 ? "CLEARED" : "REPORTED"), clearedXml, httpStatus: res.status, response: body, warnings };
  }

  // A definitive reject: ZATCA validated and returned errors (typically HTTP 400).
  if (errors.length > 0 || zStatus.includes("NOT") || res.status === 400) {
    return { state: "rejection", kind, httpStatus: res.status, response: body, errors };
  }

  // Anything else with a 2xx/4xx but no clear verdict → don't guess; treat as indeterminate.
  return { state: "indeterminate", kind, reason: `unclassified verdict (HTTP ${res.status}, status="${zStatus}")`, httpStatus: res.status };
}

/** Standard (B2B) — ZATCA clears the invoice and returns the stamped XML. */
export function clearInvoice(args: SubmitArgs): Promise<SubmissionOutcome> {
  return submit("clearance", ZATCA_PATHS.clearance, "1", args);
}

/** Simplified (B2C) — the EGS self-signs; ZATCA reports (within 24h). */
export function reportInvoice(args: SubmitArgs): Promise<SubmissionOutcome> {
  return submit("reporting", ZATCA_PATHS.reporting, "0", args);
}

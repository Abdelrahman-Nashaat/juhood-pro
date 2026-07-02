"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { encryptSecret } from "@/lib/zatca/crypto";
import { generateEgsKeyAndCsr, requestComplianceCsid, type EgsInfo } from "@/lib/zatca/onboarding";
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
      updated_by: ctx.employee.id,
    })
    .eq("id", true);
  if (error) return { ok: false, error: error.message };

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
  await admin.from("zatca_egs_units").update({ is_active: false }).eq("environment", env).eq("is_active", true);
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
  if (error) return { ok: false, error: error.message };

  await admin.from("audit_log").insert({
    actor_id: ctx.employee.id, action: "zatca_onboard", entity_type: "zatca_egs_units", entity_id: row.id,
    summary: `تفعيل وحدة إصدار الفواتير (شهادة امتثال) — ${env}`, after: { environment: env, request_id: csid.requestId },
  });

  revalidatePath("/settings");
  return { ok: true, id: row.id };
}

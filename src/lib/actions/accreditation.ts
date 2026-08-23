"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { arDbError } from "@/lib/db-error";
import { BUILT_TEST_KEYS } from "@/lib/tests/registry";
import { symbolUploadError } from "@/lib/company/accreditation-symbol";
import type { ActionResult } from "./clients";

/**
 * ‏هويّة المختبر الرسمية: الترخيص، والاعتماد، ونطاقه.
 *
 * ‏**لماذا إجراءات مستقلّة عن نموذج بيانات الشركة:** هذه الحقول لا تُشبه الهاتف والعنوان.
 * ‏قيمةٌ خاطئة هنا تُطبع **ادّعاءً كاذبًا** على وثيقة رسمية، وعقوبتُه سحبُ الاعتماد لا
 * ‏تصحيحُ سطر. فلها مسارُ حفظٍ خاصّ بتحقّقٍ خاصّ، وسجلُّ تدقيقٍ يذكر أنها هي التي تغيّرت.
 *
 * ‏والصلاحية `employees.manage` — من يملك تغيير ما يُطبع على كل وثيقة تخرج للعميل.
 */

const Day = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "التاريخ بصيغة YYYY-MM-DD")
  .nullable();

const IdentitySchema = z
  .object({
    lab_license_no: z.string().trim().max(60).nullable(),
    lab_license_authority: z.string().trim().max(120).nullable(),
    aramco_vendor_no: z.string().trim().max(60).nullable(),
    accreditation_body: z.enum(["gac", "sac"]).nullable(),
    accreditation_cert_no: z.string().trim().max(60).nullable(),
    accreditation_name: z.string().trim().max(200).nullable(),
    accreditation_location: z.string().trim().max(200).nullable(),
    accreditation_standard: z.string().trim().max(80).nullable(),
    accreditation_valid_from: Day,
    accreditation_valid_to: Day,
    accreditation_scope_url: z.string().trim().max(500).nullable(),
  })
  .superRefine((v, ctx) => {
    // ‏نافذةٌ مقلوبة تجعل الاعتماد صالحًا أبدًا أو أبدًا. القيد في القاعدة يمنعها،
    // ‏وهذا التحقّق يعطي الرسالة العربية بدل خطأ Postgres خام.
    if (v.accreditation_valid_from && v.accreditation_valid_to && v.accreditation_valid_from > v.accreditation_valid_to) {
      ctx.addIssue({ code: "custom", path: ["accreditation_valid_to"], message: "تاريخ الانتهاء يسبق تاريخ البداية." });
    }
    // ‏جهةٌ بلا رقم لا تُطبع أصلًا (القرار في `accreditationClaim`)، فالحفظ يمرّ —
    // ‏لكن يُقال للمستخدم فورًا لماذا لن يظهر شيء، بدل أن يحفظ ويظنّ أنه أنجز.
    if (v.accreditation_body && !v.accreditation_cert_no) {
      ctx.addIssue({ code: "custom", path: ["accreditation_cert_no"], message: "رقم الشهادة مطلوب مع الجهة — بدونه لا يُطبع الاعتماد على أي وثيقة." });
    }
  });

export type AccreditationIdentityInput = z.input<typeof IdentitySchema>;

function empty(v: string | null | undefined): string | null {
  const s = (v ?? "").trim();
  return s === "" ? null : s;
}

async function requireManager(action: string) {
  const ctx = await getEmployeeContext();
  if (!ctx?.can("employees.manage")) {
    try {
      await createAdminClient().from("audit_log").insert({
        actor_id: ctx?.employee.id ?? null, action: "denied", entity_type: "company_settings",
        entity_id: null, summary: `${action}: missing employees.manage`, after: { action },
      });
    } catch {
      /* ‏سجلُّ المحاولة المرفوضة لا يمنع الرفض نفسه بحال. */
    }
    return null;
  }
  return ctx;
}

export async function saveAccreditationIdentityAction(input: AccreditationIdentityInput): Promise<ActionResult> {
  const ctx = await requireManager("save_accreditation_identity");
  if (!ctx) return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };

  // ‏الفراغ يُخزَّن `null` لا `""` — القرار المركزيّ يعامل الفراغ كغياب، وسلسلةٌ فارغة
  // ‏في عمودٍ نصّي تجعل «موجود» و«غير موجود» شيئًا واحدًا في استعلامٍ لاحق.
  const raw = input as Record<string, string | null>;
  const normalized = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, empty(v)]));
  const parsed = IdentitySchema.safeParse(normalized);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ ...parsed.data, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings/accreditation");
  revalidatePath("/settings");
  return { ok: true };
}

export async function uploadAccreditationSymbolAction(formData: FormData): Promise<ActionResult> {
  const ctx = await requireManager("upload_accreditation_symbol");
  if (!ctx) return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };

  const file = formData.get("file") as File | null;
  const invalid = symbolUploadError(file ? { type: file.type, size: file.size } : null);
  if (invalid) return { ok: false, error: invalid };

  const b64 = Buffer.from(await file!.arrayBuffer()).toString("base64");
  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ accreditation_symbol_url: `data:${file!.type};base64,${b64}`, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings/accreditation");
  return { ok: true };
}

export async function clearAccreditationSymbolAction(): Promise<ActionResult> {
  const ctx = await requireManager("clear_accreditation_symbol");
  if (!ctx) return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("company_settings")
    .update({ accreditation_symbol_url: null, updated_by: ctx.employee.id })
    .eq("id", true);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/settings/accreditation");
  return { ok: true };
}

const ScopeRowSchema = z.object({
  test_key: z.string().trim().min(1),
  standard: z.string().trim().max(120).nullable(),
  valid_from: Day,
  valid_to: Day,
});

export type ScopeRowInput = z.input<typeof ScopeRowSchema>;

/**
 * ‏ضبط نطاق الاعتماد: الطرق المشمولة، ومدّة كلٍّ منها.
 *
 * ‏**الحذف صريح لا ضمنيّ:** ما لم يُرسَل يُحذف — فالنطاق قائمةٌ كاملة لا إضافاتٌ متراكمة.
 * ‏وطريقةٌ خرجت من وثيقة النطاق يجب أن تختفي من الجدول فورًا، وإلّا بقيت تُطبع معتمدةً
 * ‏وهي ليست كذلك. والحذف هنا مقصورٌ على جدولٍ يُعاد بناؤه من وثيقةٍ ورقية، فلا فقدَ بيانات.
 */
export async function saveAccreditedScopeAction(rows: ScopeRowInput[]): Promise<ActionResult> {
  const ctx = await requireManager("save_accredited_scope");
  if (!ctx) return { ok: false, error: "هذه العملية مخصّصة للمدير فقط." };

  const parsed = z.array(ScopeRowSchema).max(60).safeParse(
    rows.map((r) => ({
      test_key: r.test_key,
      standard: empty(r.standard),
      valid_from: empty(r.valid_from),
      valid_to: empty(r.valid_to),
    })),
  );
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  // ‏مفتاحٌ لا يعرفه سجلّ الفحوص يعني صفًّا لا يطابقه أيّ وثيقة — قبولُه يُنتج نطاقًا
  // ‏يبدو مضبوطًا ولا يُفعّل شيئًا. الرفض المبكِّر أوضح من صمتٍ لاحق.
  const known = new Set<string>(BUILT_TEST_KEYS as string[]);
  const unknown = parsed.data.find((r) => !known.has(r.test_key));
  if (unknown) return { ok: false, error: `فحصٌ غير معروف: ${unknown.test_key}` };

  for (const r of parsed.data) {
    if (r.valid_from && r.valid_to && r.valid_from > r.valid_to) {
      return { ok: false, error: `${r.test_key}: تاريخ الانتهاء يسبق تاريخ البداية.` };
    }
  }

  const supabase = await createClient();
  const keep = parsed.data.map((r) => r.test_key);

  const del = keep.length
    ? await supabase.from("accredited_scope").delete().not("test_key", "in", `(${keep.map((k) => `"${k}"`).join(",")})`)
    : await supabase.from("accredited_scope").delete().neq("test_key", " never");
  if (del.error) return { ok: false, error: arDbError(del.error) };

  if (parsed.data.length) {
    const { error } = await supabase
      .from("accredited_scope")
      .upsert(parsed.data.map((r) => ({ ...r, updated_by: ctx.employee.id })), { onConflict: "test_key" });
    if (error) return { ok: false, error: arDbError(error) };
  }

  revalidatePath("/settings/accreditation");
  return { ok: true };
}

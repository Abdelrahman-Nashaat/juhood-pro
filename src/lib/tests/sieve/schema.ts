import { z } from "zod";

// One sieve in the nest (pan = opening 0).
export const SieveRowSchema = z.object({
  label: z.string().optional().default(""),       // e.g. "No.4", "Pan"
  opening_mm: z.number().nonnegative(),           // sieve opening in mm (pan = 0)
  mass_retained_g: z.number().nonnegative(),
});

/** One point of a project gradation-spec envelope (min/max % passing at an opening). */
export const SieveSpecPointSchema = z
  .object({
    opening_mm: z.number().positive(),
    min_passing: z.number().min(0).max(100).nullable().optional(),
    max_passing: z.number().min(0).max(100).nullable().optional(),
  })
  .refine((p) => p.min_passing == null || p.max_passing == null || p.min_passing <= p.max_passing, {
    message: "الحد الأدنى للمار أكبر من الحد الأقصى — الحدود معكوسة",
  });

export const SieveRawSchema = z.object({
  mode: z.enum(["soil", "aggregate"]).default("soil"),
  standard: z.string().default("ASTM D6913"),
  total_mass_g: z.number().positive().nullable().optional(), // if null → sum of retentions
  sieves: z.array(SieveRowSchema).min(2, "أدخل منخلين على الأقل"),
  /**
   * ‏مغلَّف مواصفةٍ واحد — **الصيغة القديمة**. تبقى مقروءةً إل الأبد: في القاعدة اختباراتٌ
   * ‏محفوظةٌ بها، وتغييرُ الشكل بلا قراءةٍ للقديم يمحو مواصفةَ مشروعٍ من تقريرٍ صدر فعلًا.
   */
  spec_name: z.string().nullable().optional(),
  spec_envelope: z.array(SieveSpecPointSchema).nullable().optional(),
  /**
   * ‏**مغلَّفاتٌ متعدّدة** — مطابقةً لـGeoSystem، وهو ما طلبه م. حمزة ثلاث مرّات
   * (‏الرسائل ٥٨ و٦٠ و٦٢: «ابغى نفس الاختبارات وخنات الاختبارات والخصائص»).
   *
   * ‏لماذا تلزم عمليًّا: عيّنةُ ردمٍ واحدة تُقارَن في المشروع الواحد بأكثر من مواصفة —
   * ‏حدودُ وزارة النقل للطبقة الأساس، وحدودُ الاستشاري، وحدودُ أرامكو مثلًا. وبمغلَّفٍ
   * ‏واحد كان الفنيّ يُعيد إدخال الاختبار كلَّه لكلّ مواصفة، فيصير للعيّنة الواحدة
   * ‏سجلّان يختلفان في الحكم — وهو أسوأ ما يقع في سجلّ مختبر.
   */
  specs: z
    .array(
      z.object({
        name: z.string().trim().max(120).nullable().optional(),
        envelope: z.array(SieveSpecPointSchema).min(1),
      }),
    )
    .max(3, "‏أربعة مغلَّفات كحدٍّ أقصى (الأوّل في spec_envelope) — ما زاد لا يسع عرضَ ورقة A4")
    .nullable()
    .optional(),
});

/**
 * ‏كلُّ المغلَّفات بصيغةٍ واحدة — يُقرأ منها القديمُ والجديد معًا.
 * ‏نقطةٌ واحدة تُوحِّد الشكل، فلا يعرف بقيّةُ الكود أنّ هناك صيغتين أصلًا.
 */
export function allSpecs(raw: {
  spec_name?: string | null;
  spec_envelope?: SieveSpecPoint[] | null;
  specs?: { name?: string | null; envelope: SieveSpecPoint[] }[] | null;
}): { name: string | null; envelope: SieveSpecPoint[] }[] {
  const out: { name: string | null; envelope: SieveSpecPoint[] }[] = [];
  if (raw.spec_envelope?.length) out.push({ name: raw.spec_name ?? null, envelope: raw.spec_envelope });
  for (const s of raw.specs ?? []) if (s.envelope?.length) out.push({ name: s.name ?? null, envelope: s.envelope });
  return out;
}

export type SieveRaw = z.infer<typeof SieveRawSchema>;
export type SieveRow = z.infer<typeof SieveRowSchema>;
export type SieveSpecPoint = z.infer<typeof SieveSpecPointSchema>;

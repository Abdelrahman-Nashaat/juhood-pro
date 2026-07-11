import { z } from "zod";

export const LLTrialSchema = z.object({
  blows: z.number().int().positive(),
  m_c: z.number().nonnegative(),
  m_cws: z.number().nonnegative(),
  m_cs: z.number().nonnegative(),
});
export const PLTrialSchema = z.object({
  m_c: z.number().nonnegative(),
  m_cws: z.number().nonnegative(),
  m_cs: z.number().nonnegative(),
});

export const AtterbergGradationSchema = z
  .object({
    fines: z.number("أدخل نسبة النعومات % (المار من منخل 0.075)").min(0).max(100),
    gravel: z.number("أدخل نسبة الحصى % — مطلوبة للتصنيف").min(0).max(100),
    sand: z.number("أدخل نسبة الرمل % — مطلوبة للتصنيف").min(0).max(100),
    cu: z.number().positive().nullable().optional(),
    cc: z.number().positive().nullable().optional(),
    p10: z.number().min(0).max(100).nullable().optional(),
    p40: z.number().min(0).max(100).nullable().optional(),
  })
  // A wrong split silently flips the USCS symbol (G vs S) — require a real 100% split.
  .refine((g) => Math.abs(g.fines + g.gravel + g.sand - 100) <= 1, {
    message: "مجموع النسب (نعومات + رمل + حصى) يجب أن يساوي 100% (±1)",
  });

export const AtterbergRawSchema = z.object({
  ll_method: z.enum(["A", "B"]).default("A"), // A = multipoint, B = one-point
  ll_trials: z.array(LLTrialSchema).min(1, "أدخل تجربة حد سيولة واحدة على الأقل"),
  pl_trials: z.array(PLTrialSchema).min(1, "أدخل تجربة حد لدونة واحدة على الأقل"),
  organic: z.boolean().default(false),
  classify: z.boolean().default(false),
  gradation: AtterbergGradationSchema.nullable().optional(),
});

export type AtterbergRaw = z.infer<typeof AtterbergRawSchema>;

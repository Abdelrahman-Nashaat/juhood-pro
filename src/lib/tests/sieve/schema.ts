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
  /** Optional project gradation-spec envelope (e.g. MOT base course class A). */
  spec_name: z.string().nullable().optional(),
  spec_envelope: z.array(SieveSpecPointSchema).nullable().optional(),
});

export type SieveRaw = z.infer<typeof SieveRawSchema>;
export type SieveRow = z.infer<typeof SieveRowSchema>;

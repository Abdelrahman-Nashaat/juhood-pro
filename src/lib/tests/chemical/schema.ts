import { z } from "zod";

export const ChemicalRawSchema = z.object({
  standard: z.string().default("ASTM C1580 / ACI 318"),
  // Water-soluble sulfate
  sulfate_mode: z.enum(["direct", "c1580"]).default("direct"),
  sulfate_pct: z.number().min(0).max(100, "نسبة الكبريتات لا تتجاوز 100% بالكتلة — إن كانت القيمة mg/kg فاقسمها على 10000").nullable().optional(), // direct % SO4 by mass
  c1580_M: z.number().min(0).nullable().optional(),      // mg/L from calibration curve
  c1580_A: z.number().positive().nullable().optional(),  // mL aliquot
  c1580_W: z.number().positive().nullable().optional(),  // g dry soil
  // Chloride (soil property — NOT the ACI concrete limit)
  chloride_pct: z.number().min(0).max(100, "نسبة الكلوريد لا تتجاوز 100% بالكتلة — إن كانت القيمة mg/kg فاقسمها على 10000").nullable().optional(),
  // pH
  ph: z.number().min(0).max(14).nullable().optional(),
  ph_medium: z.enum(["water", "cacl2"]).default("water"),
  // Organic matter (ASTM D2974 Method C, loss on ignition)
  organic_oven_dry_g: z.number().positive().nullable().optional(), // B
  organic_ash_g: z.number().min(0).nullable().optional(),          // C
});

export type ChemicalRaw = z.infer<typeof ChemicalRawSchema>;

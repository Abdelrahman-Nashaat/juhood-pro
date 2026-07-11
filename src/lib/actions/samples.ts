"use server";

import { arDbError } from "@/lib/db-error";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { SampleType } from "@/lib/types";
import type { ActionResult } from "./clients";

const SampleSchema = z
  .object({
    request_id: z.string().uuid().nullable().optional(),
    project_id: z.string().uuid().nullable().optional(),
    borehole_id: z.string().uuid().nullable().optional(),
    sample_type: z.string().min(1, "نوع العينة مطلوب"),
    description: z.string().trim().optional(),
    source_location: z.string().trim().optional(),
    depth_from: z.number().min(0, "العمق لا يكون سالبًا").nullable().optional(),
    depth_to: z.number().min(0, "العمق لا يكون سالبًا").nullable().optional(),
    station: z.string().trim().optional(),
  })
  .refine((s) => s.depth_from == null || s.depth_to == null || s.depth_to >= s.depth_from, {
    message: "عمق النهاية يجب ألا يقل عن عمق البداية",
  });

/** Register a sample (chain-of-custody) under a request/project/borehole. */
export async function createSampleAction(input: {
  request_id?: string | null;
  project_id?: string | null;
  borehole_id?: string | null;
  sample_type: SampleType;
  description?: string;
  source_location?: string;
  depth_from?: number | null;
  depth_to?: number | null;
  station?: string;
}): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter") && !ctx.can("requests.edit"))
    return { ok: false, error: "ليست لديك صلاحية إضافة العينات." };

  const parsed = SampleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const s = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("samples")
    .insert({
      request_id: s.request_id || null,
      project_id: s.project_id || null,
      borehole_id: s.borehole_id || null,
      sample_type: s.sample_type as SampleType,
      description: s.description || null,
      source_location: s.source_location || null,
      depth_from: s.depth_from ?? null,
      depth_to: s.depth_to ?? null,
      station: s.station || null,
    })
    .select("id, code")
    .single();
  if (error) return { ok: false, error: arDbError(error) };
  if (input.request_id) revalidatePath(`/requests/${input.request_id}`);
  revalidatePath("/tests");
  return { ok: true, id: data.id };
}

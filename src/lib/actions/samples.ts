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
  revalidatePath("/samples");
  revalidatePath("/tests");
  return { ok: true, id: data.id };
}

export type SampleInput = z.infer<typeof SampleSchema>;

/**
 * Correct a registered sample. Chain-of-custody identity (the generated code) is never touched,
 * and neither is which request the sample belongs to — re-parenting a sample would silently move
 * every test hanging off it. Depths, description, location and type are all fair game, because
 * those are exactly what gets mistyped in the field.
 */
export async function updateSampleAction(id: string, input: SampleInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter") && !ctx.can("requests.edit"))
    return { ok: false, error: "ليست لديك صلاحية تعديل العينات." };

  const parsed = SampleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };
  const s = parsed.data;

  const supabase = await createClient();

  // An approved test is a signed result; its sample's description of what was tested must not
  // move underneath it. Reviewed/approved work has to be re-opened first.
  const { data: locked } = await supabase
    .from("tests")
    .select("id")
    .eq("sample_id", id)
    .in("status", ["reviewed", "approved"])
    .is("deleted_at", null)
    .limit(1);
  if (locked && locked.length > 0) {
    return { ok: false, error: "لا يمكن تعديل عينة لها اختبارات مُراجَعة أو معتمدة — أعد فتح الاختبار أولًا." };
  }

  const { error } = await supabase
    .from("samples")
    .update({
      sample_type: s.sample_type as SampleType,
      description: s.description || null,
      source_location: s.source_location || null,
      depth_from: s.depth_from ?? null,
      depth_to: s.depth_to ?? null,
      station: s.station || null,
    })
    .eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/samples");
  revalidatePath("/tests");
  return { ok: true, id };
}

/** Soft-delete a sample. Refused while any test still references it. */
export async function deleteSampleAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("requests.delete")) return { ok: false, error: "ليست لديك صلاحية حذف العينات." };

  const supabase = await createClient();
  const { count } = await supabase
    .from("tests")
    .select("id", { count: "exact", head: true })
    .eq("sample_id", id)
    .is("deleted_at", null);
  if ((count ?? 0) > 0) {
    return { ok: false, error: `لا يمكن حذف العينة: مرتبط بها ${count} اختبار. احذف الاختبارات أولًا.` };
  }

  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "samples", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/samples");
  revalidatePath("/tests");
  return { ok: true, id };
}

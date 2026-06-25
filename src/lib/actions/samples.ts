"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { SampleType } from "@/lib/types";
import type { ActionResult } from "./clients";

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

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("samples")
    .insert({
      request_id: input.request_id || null,
      project_id: input.project_id || null,
      borehole_id: input.borehole_id || null,
      sample_type: input.sample_type,
      description: input.description || null,
      source_location: input.source_location || null,
      depth_from: input.depth_from ?? null,
      depth_to: input.depth_to ?? null,
      station: input.station || null,
    })
    .select("id, code")
    .single();
  if (error) return { ok: false, error: error.message };
  if (input.request_id) revalidatePath(`/requests/${input.request_id}`);
  revalidatePath("/tests");
  return { ok: true, id: data.id };
}

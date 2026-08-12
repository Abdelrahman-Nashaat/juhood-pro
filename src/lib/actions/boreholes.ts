"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { arDbError } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { Database } from "@/lib/supabase/database.types";

type BoreholeWrite = Database["public"]["Tables"]["boreholes"]["Insert"];
type StratumWrite = Database["public"]["Tables"]["borehole_strata"]["Insert"];

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

const BoreholeSchema = z
  .object({
    project_id: z.uuid("اختر المشروع"),
    /** فارغ ⇒ تولّده القاعدة تلقائيًّا BH-01 ضمن المشروع. */
    code: z.string().trim().max(30).optional(),
    location: z.string().trim().optional(),
    easting: z.coerce.number().optional().nullable(),
    northing: z.coerce.number().optional().nullable(),
    latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
    ground_elevation: z.coerce.number().optional().nullable(),
    total_depth: z.coerce.number().positive("العمق الكلي يجب أن يكون أكبر من صفر").optional().nullable(),
    water_table_depth: z.coerce.number().nonnegative().optional().nullable(),
    drilling_method: z.string().trim().optional(),
    drilled_date: z.string().trim().optional().or(z.literal("")),
    notes: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.total_depth != null && v.water_table_depth != null && v.water_table_depth > v.total_depth) {
      ctx.addIssue({
        code: "custom",
        path: ["water_table_depth"],
        message: "منسوب المياه أعمق من عمق الجسّة — راجع الكشف الحقلي",
      });
    }
  });

export type BoreholeInput = z.infer<typeof BoreholeSchema>;

const StratumSchema = z
  .object({
    borehole_id: z.uuid(),
    depth_from: z.coerce.number().nonnegative("العمق من: رقم صفر أو أكبر"),
    depth_to: z.coerce.number().positive("العمق إلى: رقم أكبر من صفر"),
    description_ar: z.string().trim().min(2, "وصف الطبقة مطلوب — هو ما يُقرأ على سجلّ الجسّة"),
    description_en: z.string().trim().optional(),
    uscs: z.string().trim().max(10).optional(),
    consistency: z.string().trim().max(40).optional(),
    color: z.string().trim().max(40).optional(),
    moisture: z.string().trim().max(40).optional(),
    notes: z.string().trim().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.depth_to <= v.depth_from) {
      ctx.addIssue({ code: "custom", path: ["depth_to"], message: "العمق «إلى» يجب أن يتجاوز العمق «من»" });
    }
  });

export type StratumInput = z.infer<typeof StratumSchema>;

function clean<T>(obj: Record<string, unknown>): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === "" || v === undefined ? null : v;
  return out as T;
}

function touch(boreholeId?: string, projectId?: string) {
  revalidatePath("/boreholes");
  revalidatePath("/projects");
  if (projectId) revalidatePath(`/projects/${projectId}`);
  if (boreholeId) revalidatePath(`/boreholes/${boreholeId}`);
}

// ============================================================================
// Boreholes
// ============================================================================

export async function createBoreholeAction(input: BoreholeInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح. الرجاء تسجيل الدخول." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة الجسّات." };

  const parsed = BoreholeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("boreholes")
    .insert(clean<BoreholeWrite>(parsed.data))
    .select("id")
    .single();
  if (error) return { ok: false, error: arDbError(error) };

  touch(data.id, parsed.data.project_id);
  return { ok: true, id: data.id };
}

export async function updateBoreholeAction(id: string, input: BoreholeInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة الجسّات." };

  const parsed = BoreholeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  // نقل جسّة بين مشاريع يفصل عيّناتها واختباراتها عن مشروعها — يُرفض كما في المشاريع.
  const supabase = await createClient();
  const { data: existing } = await supabase.from("boreholes").select("project_id").eq("id", id).single();
  if (existing && existing.project_id !== parsed.data.project_id) {
    return { ok: false, error: "لا يمكن نقل جسّة بين المشاريع — عيّناتها واختباراتها مرتبطة بمشروعها." };
  }

  const { error } = await supabase.from("boreholes").update(clean<BoreholeWrite>(parsed.data)).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  touch(id, parsed.data.project_id);
  return { ok: true, id };
}

/**
 * Soft-delete. Refused while samples or tests still reference the hole: those records are
 * the evidence that a specific hole at a specific depth produced a specific result, and a
 * boring log that lost its hole is a result with no provenance.
 */
export async function deleteBoreholeAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية حذف الجسّات." };

  const supabase = await createClient();
  const [{ count: sampleCount }, { count: testCount }] = await Promise.all([
    supabase.from("samples").select("id", { count: "exact", head: true }).eq("borehole_id", id).is("deleted_at", null),
    supabase.from("tests").select("id", { count: "exact", head: true }).eq("borehole_id", id).is("deleted_at", null),
  ]);
  const attached = (sampleCount ?? 0) + (testCount ?? 0);
  if (attached > 0) {
    return {
      ok: false,
      error: `لا يمكن حذف الجسّة: مرتبط بها ${attached} سجل (عيّنات/اختبارات). هذا الربط هو أثر مصدر النتيجة — احذف السجلات أولًا إن كانت خطأً.`,
    };
  }

  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "boreholes", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  touch();
  return { ok: true, id };
}

// ============================================================================
// Report wiring
// ============================================================================

export type BoreholeLogPull = {
  code: string;
  waterTableM: number | null;
  strata: { fromM: number; toM: number; descriptionAr: string; uscs?: string }[];
};

/**
 * Pull a hole's logged strata into a report's `borehole_log` block.
 *
 * The block keeps its own copy on purpose: an approved report must not change when someone
 * later edits the borehole record, and the existing snapshot/content-hash path depends on the
 * block being self-contained. What this removes is the *retyping* — until now the only way to
 * fill the block was to key the layers in again, so two reports on one hole could disagree
 * about the ground. Now they are pulled from the single logged source and then frozen.
 */
export async function pullBoreholeLogAction(boreholeId: string): Promise<
  { ok: true; data: BoreholeLogPull } | { ok: false; error: string }
> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };

  const supabase = await createClient();
  const [{ data: bh }, { data: strata }] = await Promise.all([
    supabase.from("boreholes").select("code, water_table_depth").eq("id", boreholeId).is("deleted_at", null).maybeSingle(),
    supabase.from("borehole_strata").select("depth_from, depth_to, description_ar, uscs")
      .eq("borehole_id", boreholeId).is("deleted_at", null).order("depth_from"),
  ]);
  if (!bh) return { ok: false, error: "الجسّة غير موجودة أو محذوفة." };
  if (!strata || strata.length === 0) {
    return { ok: false, error: `الجسّة ${bh.code} لا تحتوي طبقات مسجّلة — سجّل المقطع الطبقي من صفحة الجسّة أولًا.` };
  }

  return {
    ok: true,
    data: {
      code: bh.code,
      waterTableM: bh.water_table_depth,
      strata: strata.map((s) => ({
        fromM: Number(s.depth_from),
        toM: Number(s.depth_to),
        descriptionAr: s.description_ar,
        ...(s.uscs ? { uscs: s.uscs } : {}),
      })),
    },
  };
}

// ============================================================================
// Strata (the stratigraphic log)
// ============================================================================

export async function createStratumAction(input: StratumInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية تعديل سجلّ الجسّة." };

  const parsed = StratumSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const overlap = await overlapError(supabase, parsed.data, null);
  if (overlap) return { ok: false, error: overlap };

  const { data, error } = await supabase
    .from("borehole_strata")
    .insert(clean<StratumWrite>(parsed.data))
    .select("id")
    .single();
  if (error) return { ok: false, error: arDbError(error) };

  touch(parsed.data.borehole_id);
  return { ok: true, id: data.id };
}

export async function updateStratumAction(id: string, input: StratumInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية تعديل سجلّ الجسّة." };

  const parsed = StratumSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const overlap = await overlapError(supabase, parsed.data, id);
  if (overlap) return { ok: false, error: overlap };

  const { error } = await supabase.from("borehole_strata").update(clean<StratumWrite>(parsed.data)).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  touch(parsed.data.borehole_id);
  return { ok: true, id };
}

export async function deleteStratumAction(id: string, boreholeId: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية تعديل سجلّ الجسّة." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "borehole_strata", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  touch(boreholeId);
  return { ok: true, id };
}

/**
 * Two layers cannot occupy the same depth in one hole. Checked here rather than by a DB
 * EXCLUDE constraint because editing one boundary at a time would transiently overlap and
 * be refused — friction with no safety gain. Gaps are allowed (unlogged intervals happen)
 * and surfaced as a warning on the log instead.
 */
async function overlapError(
  supabase: Awaited<ReturnType<typeof createClient>>,
  v: StratumInput,
  excludeId: string | null,
): Promise<string | null> {
  let q = supabase
    .from("borehole_strata")
    .select("id, depth_from, depth_to")
    .eq("borehole_id", v.borehole_id)
    .is("deleted_at", null)
    .lt("depth_from", v.depth_to)
    .gt("depth_to", v.depth_from);
  if (excludeId) q = q.neq("id", excludeId);

  const { data, error } = await q;
  if (error) return arDbError(error);
  if (data && data.length) {
    const c = data[0];
    return `تتداخل الطبقة مع طبقة مسجّلة (${c.depth_from} – ${c.depth_to} م). عدّل حدود تلك الطبقة أولًا.`;
  }
  return null;
}

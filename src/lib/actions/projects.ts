"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { arDbError } from "@/lib/db-error";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { Database } from "@/lib/supabase/database.types";

type ProjectWrite = Database["public"]["Tables"]["projects"]["Insert"];

export type ActionResult = { ok: true; id?: string } | { ok: false; error: string };

const ProjectSchema = z
  .object({
    client_id: z.uuid("اختر العميل"),
    name_ar: z.string().trim().min(2, "اسم المشروع (عربي) مطلوب"),
    name_en: z.string().trim().optional(),
    description: z.string().trim().optional(),
    location: z.string().trim().optional(),
    city: z.string().trim().optional(),
    consultant: z.string().trim().optional(),
    contractor: z.string().trim().optional(),
    status: z.enum(["active", "completed", "on_hold", "cancelled"]),
    start_date: z.string().trim().optional().or(z.literal("")),
    end_date: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((v, ctx) => {
    if (v.start_date && v.end_date && v.end_date < v.start_date) {
      ctx.addIssue({
        code: "custom",
        path: ["end_date"],
        message: "تاريخ النهاية لا يمكن أن يسبق تاريخ البداية",
      });
    }
  });

export type ProjectInput = z.infer<typeof ProjectSchema>;

/** Turn "" into null so optional DB columns stay clean (dates especially — "" is not a date). */
function clean(obj: Record<string, unknown>): ProjectWrite {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) out[k] = v === "" || v === undefined ? null : v;
  return out as ProjectWrite;
}

function touch(id?: string) {
  revalidatePath("/projects");
  revalidatePath("/clients");
  if (id) revalidatePath(`/projects/${id}`);
}

export async function createProjectAction(input: ProjectInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح. الرجاء تسجيل الدخول." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة المشاريع." };

  const parsed = ProjectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { data, error } = await supabase.from("projects").insert(clean(parsed.data)).select("id").single();
  if (error) return { ok: false, error: arDbError(error) };

  touch(data.id);
  return { ok: true, id: data.id };
}

export async function updateProjectAction(id: string, input: ProjectInput): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة المشاريع." };

  const parsed = ProjectSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "بيانات غير صالحة." };

  const supabase = await createClient();
  const { error } = await supabase.from("projects").update(clean(parsed.data)).eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  touch(id);
  return { ok: true, id };
}

/**
 * Soft-delete. The DB refuses when work still hangs off the project, so the lab cannot
 * orphan requests, samples or tests by tidying up the project list.
 */
export async function deleteProjectAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("projects.manage")) return { ok: false, error: "ليست لديك صلاحية حذف المشاريع." };

  const supabase = await createClient();

  const [{ count: reqCount }, { count: sampleCount }] = await Promise.all([
    supabase.from("service_requests").select("id", { count: "exact", head: true })
      .eq("project_id", id).is("deleted_at", null),
    supabase.from("samples").select("id", { count: "exact", head: true })
      .eq("project_id", id).is("deleted_at", null),
  ]);
  const attached = (reqCount ?? 0) + (sampleCount ?? 0);
  if (attached > 0) {
    return {
      ok: false,
      error: `لا يمكن حذف المشروع: مرتبط به ${attached} سجل (طلبات/عينات). انقلها أو احذفها أولًا، أو غيّر حالة المشروع إلى «ملغى».`,
    };
  }

  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "projects", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  touch();
  return { ok: true, id };
}

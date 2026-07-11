"use server";

import { arDbError } from "@/lib/db-error";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import type { ActionResult } from "./clients";

export async function createEquipmentAction(input: {
  name_ar: string;
  name_en?: string;
  category: string;
  serial_no?: string;
  manufacturer?: string;
  model?: string;
  location?: string;
  requires_calibration?: boolean;
  notes?: string;
}): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("equipment.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة الأجهزة." };
  if (!input.name_ar?.trim()) return { ok: false, error: "اسم الجهاز مطلوب." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("equipment")
    .insert({
      name_ar: input.name_ar.trim(),
      name_en: input.name_en || null,
      category: input.category,
      serial_no: input.serial_no || null,
      manufacturer: input.manufacturer || null,
      model: input.model || null,
      location: input.location || null,
      requires_calibration: input.requires_calibration ?? true,
      notes: input.notes || null,
    })
    .select("id")
    .single();
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath("/equipment");
  return { ok: true, id: data.id };
}

export async function addCalibrationAction(input: {
  equipment_id: string;
  calibrated_at: string;
  due_at?: string;
  certificate_no?: string;
  calibrated_by?: string;
  result?: string;
  notes?: string;
}): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("equipment.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة المعايرة." };
  if (!input.calibrated_at) return { ok: false, error: "تاريخ المعايرة مطلوب." };

  const supabase = await createClient();
  const { error } = await supabase.from("calibrations").insert({
    equipment_id: input.equipment_id,
    calibrated_at: input.calibrated_at,
    due_at: input.due_at || null,
    certificate_no: input.certificate_no || null,
    calibrated_by: input.calibrated_by || null,
    result: input.result || "pass",
    notes: input.notes || null,
  });
  if (error) return { ok: false, error: arDbError(error) };
  revalidatePath(`/equipment/${input.equipment_id}`);
  revalidatePath("/equipment");
  return { ok: true, id: input.equipment_id };
}

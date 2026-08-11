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

export type EquipmentUpdate = {
  name_ar: string;
  name_en?: string;
  category: string;
  serial_no?: string;
  manufacturer?: string;
  model?: string;
  location?: string;
  status?: string;
  requires_calibration?: boolean;
  notes?: string;
};

/**
 * Edit an instrument. Serial numbers get mistyped, instruments move bench, and one goes out of
 * service the day it fails a calibration — none of which was possible before, so the register
 * drifted away from the shelf it is supposed to describe.
 */
export async function updateEquipmentAction(id: string, input: EquipmentUpdate): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("equipment.manage")) return { ok: false, error: "ليست لديك صلاحية إدارة الأجهزة." };
  if (!input.name_ar?.trim()) return { ok: false, error: "اسم الجهاز مطلوب." };
  if (input.status && !["active", "out_of_service", "retired"].includes(input.status))
    return { ok: false, error: "حالة الجهاز غير صالحة." };

  const supabase = await createClient();
  const { error } = await supabase
    .from("equipment")
    .update({
      name_ar: input.name_ar.trim(),
      name_en: input.name_en || null,
      category: input.category,
      serial_no: input.serial_no || null,
      manufacturer: input.manufacturer || null,
      model: input.model || null,
      location: input.location || null,
      status: input.status || "active",
      requires_calibration: input.requires_calibration ?? true,
      notes: input.notes || null,
    })
    .eq("id", id);
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/equipment");
  revalidatePath(`/equipment/${id}`);
  return { ok: true, id };
}

/**
 * Soft-delete an instrument. Refused once it is linked to any test: that link is the ISO 17025
 * traceability record proving which instrument produced a result, and it must outlive tidying up.
 * Retiring the instrument (status = retired) is the correct move instead.
 */
export async function deleteEquipmentAction(id: string): Promise<ActionResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("equipment.manage")) return { ok: false, error: "ليست لديك صلاحية حذف الأجهزة." };

  const supabase = await createClient();
  const { count } = await supabase
    .from("test_equipment")
    .select("test_id", { count: "exact", head: true })
    .eq("equipment_id", id);
  if ((count ?? 0) > 0) {
    return {
      ok: false,
      error: `لا يمكن حذف الجهاز: مرتبط بـ${count} اختبار كأثر معايرة (ISO 17025). غيّر حالته إلى «خارج الخدمة» أو «مُستبعد» بدلًا من الحذف.`,
    };
  }

  const { error } = await supabase.rpc("app_soft_delete", { p_entity: "equipment", p_id: id });
  if (error) return { ok: false, error: arDbError(error) };

  revalidatePath("/equipment");
  return { ok: true, id };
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

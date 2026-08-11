import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { EQUIPMENT_CATEGORY_AR } from "@/lib/types";
import { calibrationStatus, CAL_STATUS_AR, CAL_STATUS_TONE } from "@/lib/equipment";
import { formatDate } from "@/lib/utils";
import { EquipmentForm, EQUIPMENT_STATUS_AR, type EquipmentRow } from "./equipment-forms";
import { EquipmentRowActions } from "./equipment-row-actions";

export const metadata = { title: "الأجهزة والمعايرة — جهود برو" };

export default async function EquipmentPage() {
  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("equipment.manage") ?? false;

  const supabase = await createClient();
  const { data: rows } = await supabase
    .from("equipment")
    .select("id, code, name_ar, name_en, category, serial_no, manufacturer, model, location, status, requires_calibration, notes, calibrations(calibrated_at, due_at)")
    .is("deleted_at", null)
    .order("code");

  const equipment = (rows ?? []).map((e) => {
    const cals = ((e as typeof e & { calibrations: { calibrated_at: string; due_at: string | null }[] }).calibrations ?? [])
      .slice()
      .sort((a, b) => (a.calibrated_at < b.calibrated_at ? 1 : -1));
    const latest = cals[0] ?? null;
    return { ...e, latest, st: calibrationStatus(e.requires_calibration, latest?.due_at) };
  });
  const overdue = equipment.filter((e) => e.st === "overdue" || e.st === "due_soon").length;

  return (
    <div>
      <PageHeader title="الأجهزة والمعايرة" description="سجل أجهزة المختبر وحالة معايرتها (ISO 17025) — يُستخدم في بوابة اعتماد الشهادات.">
        {canManage && <EquipmentForm />}
      </PageHeader>

      {overdue > 0 && (
        <div className="mb-4 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-700">
          {overdue} جهاز يحتاج إلى معايرة (منتهية أو قريبة الانتهاء).
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>الكود</TableHead>
                <TableHead>الجهاز</TableHead>
                <TableHead>الفئة</TableHead>
                <TableHead>آخر معايرة</TableHead>
                <TableHead>الاستحقاق</TableHead>
                <TableHead>المعايرة</TableHead>
                <TableHead>حالة الجهاز</TableHead>
                <TableHead className="w-12"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {equipment.length === 0 && <TableEmpty colSpan={8}>لا توجد أجهزة مسجّلة بعد.</TableEmpty>}
              {equipment.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-mono text-xs">
                    <Link href={`/equipment/${e.id}`} className="text-navy hover:text-gold-600">{e.code}</Link>
                  </TableCell>
                  <TableCell className="text-sm font-medium text-navy">{e.name_ar}</TableCell>
                  <TableCell className="text-sm">{EQUIPMENT_CATEGORY_AR[e.category] ?? e.category}</TableCell>
                  <TableCell className="text-xs">{e.latest ? formatDate(e.latest.calibrated_at) : "—"}</TableCell>
                  <TableCell className="text-xs">{e.latest?.due_at ? formatDate(e.latest.due_at) : "—"}</TableCell>
                  <TableCell><Badge tone={CAL_STATUS_TONE[e.st]}>{CAL_STATUS_AR[e.st]}</Badge></TableCell>
                  <TableCell>
                    <Badge tone={e.status === "active" ? "success" : e.status === "out_of_service" ? "warning" : "neutral"}>
                      {EQUIPMENT_STATUS_AR[e.status] ?? e.status}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <EquipmentRowActions equipment={e as unknown as EquipmentRow} canManage={canManage} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

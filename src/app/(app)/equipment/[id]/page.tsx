import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { EQUIPMENT_CATEGORY_AR } from "@/lib/types";
import { calibrationStatus, CAL_STATUS_AR, CAL_STATUS_TONE } from "@/lib/equipment";
import { formatDate } from "@/lib/utils";
import { CalibrationForm } from "../equipment-forms";

import type { Metadata } from "next";
import { pageTitle } from "@/lib/seo/page-title";
const RESULT_AR: Record<string, string> = { pass: "ناجحة", conditional: "مشروطة", fail: "راسبة" };

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("equipment").select("code, name_ar").eq("id", id).maybeSingle();
  return { title: pageTitle("جهاز", data?.code, data?.name_ar) };
}

export default async function EquipmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  const canManage = ctx?.can("equipment.manage") ?? false;

  const supabase = await createClient();
  const { data: eq } = await supabase
    .from("equipment")
    .select("*, calibrations(id, calibrated_at, due_at, certificate_no, calibrated_by, result, notes)")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!eq) notFound();

  const cals = ((eq as typeof eq & { calibrations: { id: string; calibrated_at: string; due_at: string | null; certificate_no: string | null; calibrated_by: string | null; result: string; notes: string | null }[] }).calibrations ?? [])
    .slice()
    .sort((a, b) => (a.calibrated_at < b.calibrated_at ? 1 : -1));
  const st = calibrationStatus(eq.requires_calibration, cals[0]?.due_at);

  return (
    <div>
      <PageHeader title={eq.name_ar} description={`${eq.code} · ${EQUIPMENT_CATEGORY_AR[eq.category] ?? eq.category}`} backHref="/equipment" backLabel="كل الأجهزة">
        <Badge tone={CAL_STATUS_TONE[st]}>{CAL_STATUS_AR[st]}</Badge>
      </PageHeader>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader><CardTitle>بيانات الجهاز</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <Info label="الكود" value={eq.code} />
            <Info label="الفئة" value={EQUIPMENT_CATEGORY_AR[eq.category] ?? eq.category} />
            <Info label="الرقم التسلسلي" value={eq.serial_no} />
            <Info label="المُصنّع" value={eq.manufacturer} />
            <Info label="الموديل" value={eq.model} />
            <Info label="الموقع" value={eq.location} />
            <Info label="يتطلب معايرة" value={eq.requires_calibration ? "نعم" : "لا"} />
            {eq.notes && <Info label="ملاحظات" value={eq.notes} />}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>سجل المعايرة</CardTitle>
            {canManage && <CalibrationForm equipmentId={eq.id} />}
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>التاريخ</TableHead>
                  <TableHead>الاستحقاق</TableHead>
                  <TableHead>رقم الشهادة</TableHead>
                  <TableHead>الجهة</TableHead>
                  <TableHead>النتيجة</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {cals.length === 0 && <TableEmpty colSpan={5}>لا توجد سجلات معايرة بعد.</TableEmpty>}
                {cals.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="text-xs">{formatDate(c.calibrated_at)}</TableCell>
                    <TableCell className="text-xs">{c.due_at ? formatDate(c.due_at) : "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{c.certificate_no ?? "—"}</TableCell>
                    <TableCell className="text-xs">{c.calibrated_by ?? "—"}</TableCell>
                    <TableCell>
                      <Badge tone={c.result === "fail" ? "danger" : c.result === "conditional" ? "warning" : "success"}>
                        {RESULT_AR[c.result] ?? c.result}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-end text-sm font-medium text-navy">{value ?? "—"}</span>
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EQUIPMENT_CATEGORY_AR, type TestKey } from "@/lib/types";
import { CAL_STATUS_AR, CAL_STATUS_TONE, type CalStatus } from "@/lib/equipment";
import { evaluateEquipmentGate, type LinkedInstrument } from "@/lib/tests/equipment-requirements";
import { setTestEquipmentAction } from "@/lib/actions/tests";

export type EquipmentOption = { id: string; code: string; name_ar: string; category: string; cal_status: CalStatus };

export function TestEquipmentCard({ testId, testKey, equipment, linkedIds, readOnly }: {
  testId: string; testKey: TestKey; equipment: EquipmentOption[]; linkedIds: string[]; readOnly: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set(linkedIds));
  const [pending, start] = React.useTransition();

  const linked: LinkedInstrument[] = equipment
    .filter((e) => selected.has(e.id))
    .map((e) => ({ equipment_id: e.id, category: e.category, cal_status: e.cal_status }));
  const gate = evaluateEquipmentGate(testKey, linked);

  function toggle(id: string) {
    setSelected((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }
  function save() {
    start(async () => {
      const res = await setTestEquipmentAction(testId, [...selected]);
      if (res.ok) { toast.success("تم تحديث الأجهزة المستخدمة"); router.refresh(); } else toast.error(res.error);
    });
  }

  const dirty = selected.size !== linkedIds.length || [...selected].some((id) => !linkedIds.includes(id));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>الأجهزة المستخدمة والمعايرة</span>
          <Badge tone={gate.blocked ? "warning" : "success"}>
            {gate.blocked ? "متطلبات المعايرة غير مكتملة" : "مستوفٍ لبوابة المعايرة"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* Required-category checklist (live) */}
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">المتطلبات القياسية (ISO 17025) لهذا الاختبار</p>
          <ul className="flex flex-col gap-1.5">
            {gate.results.map((r) => (
              <li key={r.requirement.id} className="flex items-center gap-2 text-sm">
                {r.status === "ok" ? <CheckCircle2 className="h-4 w-4 text-success" />
                  : r.status === "expired" ? <XCircle className="h-4 w-4 text-destructive" />
                  : <AlertTriangle className="h-4 w-4 text-orange-500" />}
                <span className="text-navy">{r.requirement.labelAr}</span>
                <span className="ms-auto text-xs text-muted-foreground">
                  {r.status === "ok" ? "مستوفى" : r.status === "expired" ? "المعايرة منتهية/غير مسجّلة" : "غير مربوط"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">
            تُمنع إصدار الشهادة ما لم تُستوفَ كل المتطلبات بجهاز معاير ساري المعايرة.
          </p>
        </div>

        {/* Registered equipment picker */}
        {equipment.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            لا توجد أجهزة مسجّلة بعد. سجّل أجهزة المختبر ومعايرتها من صفحة «الأجهزة والمعايرة».
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {equipment.map((e) => (
              <label key={e.id} className={`flex items-center gap-2.5 rounded-md border border-border/60 p-2 text-sm ${readOnly ? "opacity-70" : "cursor-pointer hover:bg-muted/40"}`}>
                <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggle(e.id)} disabled={readOnly} />
                <span className="font-mono text-xs text-muted-foreground">{e.code}</span>
                <span className="font-medium text-navy">{e.name_ar}</span>
                <span className="text-xs text-muted-foreground">{EQUIPMENT_CATEGORY_AR[e.category] ?? e.category}</span>
                <Badge tone={CAL_STATUS_TONE[e.cal_status]} className="ms-auto">{CAL_STATUS_AR[e.cal_status]}</Badge>
              </label>
            ))}
          </div>
        )}

        {!readOnly && equipment.length > 0 && (
          <div className="flex justify-end">
            <Button type="button" onClick={save} disabled={pending || !dirty}>حفظ الأجهزة</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

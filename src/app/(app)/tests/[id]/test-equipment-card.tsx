"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, AlertTriangle, XCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EQUIPMENT_CATEGORY_AR, type TestKey } from "@/lib/types";
import { CAL_AT_DATE_AR, CAL_AT_DATE_TONE, type CalAtDate } from "@/lib/equipment";
import { evaluateEquipmentGate, type LinkedInstrument } from "@/lib/tests/equipment-requirements";
import { setTestEquipmentAction } from "@/lib/actions/tests";
import { formatDate } from "@/lib/utils";

/** `cal_at_test` is resolved on the server against this test's performed date — never "now". */
export type EquipmentOption = { id: string; code: string; name_ar: string; category: string; cal_at_test: CalAtDate };

export function TestEquipmentCard({
  testId, testKey, equipment, linkedIds, performedDate, readOnly, lockedReason, postApproval,
}: {
  testId: string; testKey: TestKey; equipment: EquipmentOption[]; linkedIds: string[];
  performedDate: string | null; readOnly: boolean;
  /** ‏سبب الإقفال بالعربية — بطاقةٌ تقول «غير مربوط» وتمنع الربط بلا تفسير هي طريق مسدود. */
  lockedReason?: string | null;
  /** ‏تصحيح بعد الاعتماد: يُقال للمستخدم قبل أن يفعله أنه سيُسجَّل في سجلّ التدقيق. */
  postApproval?: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = React.useState<Set<string>>(new Set(linkedIds));
  const [pending, start] = React.useTransition();

  const linked: LinkedInstrument[] = equipment
    .filter((e) => selected.has(e.id))
    .map((e) => ({ equipment_id: e.id, code: e.code, category: e.category, cal_at_test: e.cal_at_test }));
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
    /* ‏معرّف ثابت للاختبار: صفحة الاختبار تحوي مربّعات اختيار أخرى (الحقول الاختيارية في
       ‏الحاسبة) تُقفَل بالاعتماد **بحقّ** — فأي فحص يقول «أول مربّع» يفحص شيئًا آخر. */
    <Card data-testid="equipment-card">
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>الأجهزة المستخدمة والمعايرة</span>
          <Badge tone={gate.blocked ? "warning" : "success"}>
            {gate.blocked ? "متطلبات المعايرة غير مكتملة" : "مستوفٍ لبوابة المعايرة"}
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {/* The date every verdict below is measured against — stated, not implied. */}
        {performedDate ? (
          <p className="text-xs text-muted-foreground">
            الحالة أدناه محسوبة بتاريخ تنفيذ الاختبار{" "}
            <span className="font-medium text-navy" dir="ltr">{formatDate(performedDate)}</span> — لا بتاريخ اليوم.
          </p>
        ) : (
          <p className="rounded-md border border-orange-200 bg-orange-50 p-2.5 text-xs text-orange-800">
            تاريخ تنفيذ الاختبار غير مسجّل، ولا يمكن إثبات سريان المعايرة يومها بدونه. سجّله من بطاقة
            «معلومات الاختبار» — وبدونه تُمنع الشهادة.
          </p>
        )}

        {/* Required-category checklist (live) */}
        <div className="rounded-lg border border-border bg-muted/30 p-3">
          <p className="mb-2 text-xs font-medium text-muted-foreground">المتطلبات القياسية (ISO 17025) لهذا الاختبار</p>
          <ul className="flex flex-col gap-1.5">
            {gate.results.map((r) => (
              <li key={r.requirement.id} className="flex items-center gap-2 text-sm">
                {r.status === "ok" ? <CheckCircle2 className="h-4 w-4 text-success" />
                  : r.status === "untraceable" ? <XCircle className="h-4 w-4 text-destructive" />
                  : <AlertTriangle className="h-4 w-4 text-orange-500" />}
                <span className="text-navy">{r.requirement.labelAr}</span>
                <span className="ms-auto text-xs text-muted-foreground">
                  {r.status === "ok" ? "مستوفى يوم التنفيذ"
                    : r.status === "untraceable" ? "لا معايرة سارية يوم التنفيذ"
                    : "غير مربوط"}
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
              /*
               * ‏صفٌّ واحد بلا `flex-wrap` ولا `min-w-0` كان **يدفع الصفحة كلَّها جانبًا**:
               * ‏خمسةُ أبناء في سطرٍ واحد، وفيهم اسمُ جهازٍ عربيٌّ طويل لا يُسمح له بالانكماش
               * (‏العنصرُ المرن حدُّه الأدنى `min-content` ما لم يُقَل `min-w-0`). فقياسًا على
               * ‏الإنتاج: **تسعُ صفحات إدخالٍ من تسع** تنزاح أفقيًّا بعرض ٣٩٠ — ٦px في سبعٍ
               * ‏و٢٧px في اثنتين. وهي أكثرُ شاشةٍ يقضي عليها الفنّي يومَه.
               *
               * ‏ولم ترها كنسةُ الوصولية لأنّ الانزياح ليس مخالفةَ وصولية؛ ولمّا أُضيف لها
               * ‏مِسبارٌ ظلّ يكذب حتى صُحِّح مقياسُه — انظر `SIDEWAYS` في `a11y-sweep`.
               */
              <label key={e.id} className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-md border border-border/60 p-2 text-sm ${readOnly ? "opacity-70" : "cursor-pointer hover:bg-muted/40"}`}>
                <input type="checkbox" className="shrink-0" checked={selected.has(e.id)} onChange={() => toggle(e.id)} disabled={readOnly} />
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{e.code}</span>
                {/* ‏`min-w-0` يسمح للاسم بالانكماش والالتفاف بدل دفع الصفّ — ولا `truncate`:
                    ‏اسمُ جهازٍ مقصوصٌ في مختبرٍ يعني اختيارَ الجهاز الخطأ. */}
                <span className="min-w-0 flex-1 font-medium text-navy">{e.name_ar}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{EQUIPMENT_CATEGORY_AR[e.category] ?? e.category}</span>
                <Badge tone={CAL_AT_DATE_TONE[e.cal_at_test]} className="ms-auto shrink-0">{CAL_AT_DATE_AR[e.cal_at_test]}</Badge>
              </label>
            ))}
          </div>
        )}

        {readOnly && lockedReason && (
          <p className="rounded-md border border-border bg-muted/40 p-2.5 text-xs leading-relaxed text-muted-foreground">
            {lockedReason}
          </p>
        )}

        {!readOnly && equipment.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {/* ‏تصحيحٌ بعد توقيع المراجع لا يُفعل خِلسة — يُقال قبله أنه سيُقيَّد. */}
            {postApproval && (
              <p className="me-auto text-xs text-muted-foreground">
                الاختبار معتمد — سيُسجَّل هذا التصحيح في سجلّ التدقيق باسمك.
              </p>
            )}
            <Button type="button" onClick={save} disabled={pending || !dirty}>حفظ الأجهزة</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDate, riyadhTodayIso } from "@/lib/utils";
import { setTestPerformedDateAction } from "@/lib/actions/tests";

/**
 * «تاريخ التنفيذ» — the day the work was actually done, which until now could not be entered
 * anywhere: it silently defaulted to the day someone typed the results in. For field tests
 * (plate load, field density) that is routinely a different day, and the value is printed on
 * the worksheet as DATE TESTED **and** used to decide whether the instruments were in
 * calibration that day. Wrong date → wrong document and a wrong traceability verdict.
 */
export function PerformedDateField({ testId, value, readOnly, lockedReason }: {
  testId: string; value: string | null; readOnly: boolean;
  /** ‏سببُ الإقفال بالعربية. حقلٌ يمنع غيابُه الشهادةَ ولا يُقال لِمَ لا يُعدَّل = طريق مسدود صامت. */
  lockedReason?: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value ?? "");
  const [pending, start] = React.useTransition();

  function save() {
    start(async () => {
      const res = await setTestPerformedDateAction(testId, draft);
      if (res.ok) { toast.success("تم حفظ تاريخ التنفيذ"); setEditing(false); router.refresh(); }
      else toast.error(res.error);
    });
  }

  if (!editing) {
    return (
      <div className="flex flex-col gap-1 border-b border-border/60 py-2 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs text-muted-foreground">تاريخ التنفيذ</span>
        <span className="flex items-center gap-2">
          {value ? (
            <span className="text-end text-sm font-medium text-navy" dir="ltr">{formatDate(value)}</span>
          ) : (
            /* Not «—». A blank date blocks the certificate, so say that where it is noticed. */
            <span className="text-end text-xs font-medium text-destructive">غير مسجّل — يمنع إصدار الشهادة</span>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => { setDraft(value ?? ""); setEditing(true); }}
              /* ‏كان ٢٢×٢٢ — دون الحدّ الأدنى ٢٤×٢٤ في WCAG 2.5.8. والزرّ يفتح الحقل الذي
                 ‏يمنع غيابُه إصدارَ الشهادة، فتفويت الضغطة يوقف الشغل كلّه. */
              className="rounded p-2 text-muted-foreground transition hover:bg-muted hover:text-navy"
              aria-label="تعديل تاريخ التنفيذ"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </span>
      </div>
      {/* ‏زرٌّ غائب بلا تفسير يقرؤه المستخدم «معطوب». والحقل تحديدًا هو ما تطلبه بوابة الشهادة. */}
      {readOnly && !value && lockedReason && (
        <p className="text-xs leading-relaxed text-muted-foreground">{lockedReason}</p>
      )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 border-b border-border/60 py-2 last:border-0">
      <label htmlFor="performed-date" className="flex items-center gap-1.5 text-muted-foreground">
        <CalendarDays className="h-3.5 w-3.5" /> تاريخ تنفيذ الاختبار فعليًّا
      </label>
      <input
        id="performed-date"
        type="date"
        dir="ltr"
        value={draft}
        max={riyadhTodayIso()}
        onChange={(e) => setDraft(e.target.value)}
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm text-navy focus:border-gold-500 focus:outline-none"
      />
      <p className="text-xs text-muted-foreground">
        يوم إجراء الاختبار — لا يوم إدخال البيانات. يُطبع على الكشف وتُقاس عليه صلاحية معايرة الأجهزة.
      </p>
      <div className="flex items-center justify-between gap-2">
        {/* عمل اليوم هو الحالة الشائعة، ولا يجوز أن يكلّف أكثر من نقرة — وإلّا صار الحقل
            عبئًا يُتحايل عليه. لكنها نقرة يقولها المستخدم، لا افتراضٌ يُكتب عنه.

            ‏وكان الحقل يُفتح مملوءًا بتاريخ اليوم فيناقض هذا بعينه: حقلٌ كل غايته أن يقول
            ‏«ليس يوم الإدخال» يبدأ بيوم الإدخال، فنقرةُ «حفظ» بلا انتباه تختم التاريخ
            ‏الخطأ على كشفٍ ترويسته DATE TESTED. يبدأ فارغًا الآن، و«حفظ» معطَّل حتى يُملأ. */}
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(riyadhTodayIso())} disabled={pending}>
          اليوم
        </Button>
        <span className="flex gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={pending}>إلغاء</Button>
          <Button type="button" size="sm" onClick={save} disabled={pending || !draft}>حفظ</Button>
        </span>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { Link2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { setTestRequestAction } from "@/lib/actions/tests";
import { certificatePartyGapReason } from "@/lib/tests/gate-reasons";

/**
 * «الطلب» — ومن خلاله **العميل**، وهو عنصرٌ يوجبه ISO 17025 §7.8.2.1(e) على الوثيقة الصادرة.
 *
 * ‏كان الصفّ يُعرض فقط حين يوجد طلب (`{request?.serial && …}`)، فاختبارٌ بلا طلب لا يقول
 * ‏شيئًا إطلاقًا — لا الحقل ولا نقصه. وشهادته تصدر بلا اسم عميل، وصفحة التحقّق العامة تحذف
 * ‏الصفّ بصمت فتبدو الوثيقة سليمة وهي ناقصة عنصرًا واجبًا.
 *
 * ‏ولذلك يُعرض دائمًا: بقيمته إن وُجد، وبنقصه إن غاب — ومعه وسيلة الإصلاح في المكان نفسه،
 * ‏لأن نقصًا يُقال بلا سبيلٍ إلى رفعه شكوى لا إصلاح.
 */
export function RequestLinkField({ testId, current, requests, readOnly, lockedReason }: {
  testId: string;
  current: { serial: string | null; title: string | null; id?: string | null } | null;
  /** ‏طلبات الخدمة المتاحة للربط — من الخادم، بالصيغة التي تعرضها نافذة الإنشاء. */
  requests: { id: string; label: string }[];
  readOnly: boolean;
  lockedReason?: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState(false);
  const [choice, setChoice] = React.useState("");
  const [pending, start] = React.useTransition();

  const gap = certificatePartyGapReason(!!current?.serial);

  function save() {
    start(async () => {
      const res = await setTestRequestAction(testId, choice);
      if (res.ok) { toast.success("تم ربط الاختبار بالطلب"); setEditing(false); router.refresh(); }
      else toast.error(res.error);
    });
  }

  if (editing) {
    return (
      <div className="flex flex-col gap-2 border-b border-border/60 py-2 last:border-0">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Link2 className="h-3.5 w-3.5" /> طلب الخدمة الذي يتبعه هذا الاختبار
        </span>
        <Select value={choice} onValueChange={setChoice}>
          <SelectTrigger aria-label="طلب الخدمة"><SelectValue placeholder="اختر الطلب" /></SelectTrigger>
          <SelectContent>
            {requests.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">
          منه يُقرأ اسم العميل والمشروع ويُجمَّدان في لقطة الشهادة وقت الإصدار.
        </p>
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={pending}>إلغاء</Button>
          <Button type="button" size="sm" onClick={save} disabled={pending || !choice}>حفظ</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1 border-b border-border/60 py-2 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs text-muted-foreground">الطلب</span>
        <span className="flex items-center gap-2">
          {current?.serial ? (
            <span className="text-end text-sm font-medium text-navy">
              {current.id ? (
                <Link
                  href={`/requests/${current.id}`}
                  /* ‏١٩px ارتفاعًا بلا هذا — دون ٢٤ (WCAG 2.5.8). أدخلتُ هذا العيب بنفسي
                     ‏وأمسكته الكنسة في التشغيل التالي. `-my-1 … py-1` يكبّر الهدف ويلغي
                     ‏أثره في التخطيط، فلا يتحرّك شيء بصريًّا. */
                  className="-my-1 inline-block py-1 hover:text-gold-600 hover:underline"
                >
                  {`${current.serial} ${current.title ?? ""}`.trim()}
                </Link>
              ) : (
                `${current.serial} ${current.title ?? ""}`.trim()
              )}
            </span>
          ) : (
            /* ‏ليست «—»: غيابه يُنقص الشهادةَ عنصرًا واجبًا، فيُقال حيث يُرى. */
            <span className="text-end text-xs font-medium text-amber-700">{gap}</span>
          )}
          {/* ‏يظهر ولو كان مربوطًا: ربطٌ **خاطئ** يُنتج شهادةً باسم عميلٍ آخر، وقيمةٌ خاطئة
              ‏واثقة أسوأ من فراغ. الحدّ هو حدّ أثر القياس نفسه (`readOnly`). */}
          {!readOnly && requests.length > 0 && (
            <button
              type="button"
              onClick={() => { setChoice(""); setEditing(true); }}
              /* ‏٢٤×٢٤ على الأقل (WCAG 2.5.8) — نفس درس زرّ تاريخ التنفيذ. */
              className="rounded p-2 text-muted-foreground transition hover:bg-muted hover:text-navy"
              aria-label={current?.serial ? "تغيير طلب الاختبار" : "ربط الاختبار بطلب خدمة"}
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
        </span>
      </div>
      {/* ‏لا طلبات في النظام بعد ⇒ الزرّ لا يُجدي؛ يُقال أين يُنشأ الطلب بدل زرٍّ يفتح قائمة فارغة. */}
      {!readOnly && !current?.serial && requests.length === 0 && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          لا توجد طلبات خدمة بعد — أنشئ طلبًا من صفحة «الطلبات» ثم اربطه من هنا.
        </p>
      )}
      {readOnly && !current?.serial && lockedReason && (
        <p className="text-xs leading-relaxed text-muted-foreground">{lockedReason}</p>
      )}
    </div>
  );
}

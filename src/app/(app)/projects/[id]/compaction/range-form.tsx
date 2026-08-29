"use client";

import { riyadhTodayIso } from "@/lib/utils";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";

/**
 * ‏اختيار مدّة السجلّ.
 *
 * ‏والمدّة في الرابط لا في حالةٍ داخلية عن قصد: `SAES-A-114 §5.2.1` يطلب تقريرًا
 * ‏كل أسبوعين، فالموظّف يحتاج أن **يحفظ الرابط أو يرسله** لا أن يعيد ضبط الحقول
 * ‏في كل مرّة. وصفحةٌ تنسى ما اختاره المستخدم تُعيده إلى إكسل.
 */
export function CompactionRange({ projectId, from, to }: { projectId: string; from: string; to: string }) {
  const router = useRouter();
  const [f, setF] = React.useState(from);
  const [t, setT] = React.useState(to);

  const go = (nf: string, nt: string) => {
    const q = new URLSearchParams();
    if (nf) q.set("from", nf);
    if (nt) q.set("to", nt);
    router.push(`/projects/${projectId}/compaction${q.toString() ? `?${q}` : ""}`);
  };

  /** ‏آخر أسبوعين — الدورة التي تنصّ عليها المواصفة، بنقرة واحدة. */
  const lastFortnight = () => {
    // ‏«آخر أسبوعين» تنتهي **اليوم بالرياض**: على جهازٍ مضبوطٍ على UTC كانت تنتهي أمس،
    // ‏فيسقط عملُ اليوم من تقرير الدكّ بلا أن يظهر شيء.
    const end = new Date(`${riyadhTodayIso()}T00:00:00Z`);
    const start = new Date(end.getTime() - 13 * 86_400_000);
    const d = (x: Date) => x.toISOString().slice(0, 10);
    setF(d(start)); setT(d(end)); go(d(start), d(end));
  };

  return (
    <div className="mb-4 flex flex-wrap items-end gap-3 rounded-lg border border-border bg-muted/30 p-3">
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs" htmlFor="cmp-from">من تاريخ</Label>
        <Input id="cmp-from" type="date" dir="ltr" value={f} onChange={(e) => setF(e.target.value)} className="w-40" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label className="text-xs" htmlFor="cmp-to">إلى تاريخ</Label>
        <Input id="cmp-to" type="date" dir="ltr" value={t} onChange={(e) => setT(e.target.value)} className="w-40" />
      </div>
      <Button variant="gold" onClick={() => go(f, t)}>عرض</Button>
      <Button variant="outline" onClick={lastFortnight}>آخر أسبوعين</Button>
      {(from || to) && (
        <Button variant="ghost" onClick={() => { setF(""); setT(""); go("", ""); }}>كل المدّة</Button>
      )}
    </div>
  );
}

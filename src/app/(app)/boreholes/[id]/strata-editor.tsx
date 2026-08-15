"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, TriangleAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Table, TableBody, TableCell, TableEmpty, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { createStratumAction, updateStratumAction, deleteStratumAction, type StratumInput } from "@/lib/actions/boreholes";

export type Stratum = {
  id: string;
  borehole_id: string;
  depth_from: number;
  depth_to: number;
  description_ar: string;
  uscs: string | null;
  consistency: string | null;
  color: string | null;
  moisture: string | null;
  notes: string | null;
};

/** فجوة غير مسجّلة بين طبقتين — تُعرض تنبيهًا ولا تُمنع (تحدث فعلًا في الحقل). */
function gaps(strata: Stratum[], totalDepth: number | null): string[] {
  const sorted = [...strata].sort((a, b) => a.depth_from - b.depth_from);
  const out: string[] = [];
  if (sorted.length && sorted[0].depth_from > 0) out.push(`0 – ${sorted[0].depth_from} م`);
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].depth_from > sorted[i - 1].depth_to) out.push(`${sorted[i - 1].depth_to} – ${sorted[i].depth_from} م`);
  }
  const deepest = sorted.length ? sorted[sorted.length - 1].depth_to : 0;
  if (totalDepth != null && deepest < totalDepth) out.push(`${deepest} – ${totalDepth} م`);
  return out;
}

function StratumDialog({
  boreholeId, stratum, open, onOpenChange,
}: {
  boreholeId: string; stratum?: Stratum; open: boolean; onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      borehole_id: boreholeId,
      depth_from: Number(fd.get("depth_from") ?? 0),
      depth_to: Number(fd.get("depth_to") ?? 0),
      description_ar: String(fd.get("description_ar") ?? ""),
      uscs: String(fd.get("uscs") ?? ""),
      consistency: String(fd.get("consistency") ?? ""),
      color: String(fd.get("color") ?? ""),
      moisture: String(fd.get("moisture") ?? ""),
      notes: String(fd.get("notes") ?? ""),
    } as StratumInput;

    start(async () => {
      const res = stratum ? await updateStratumAction(stratum.id, input) : await createStratumAction(input);
      if (res.ok) {
        toast.success(stratum ? "تم تحديث الطبقة" : "تمت إضافة الطبقة");
        onOpenChange(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{stratum ? "تعديل الطبقة" : "إضافة طبقة"}</DialogTitle>
          <DialogDescription>
            وصف الطبقة هو ما يُقرأ على سجلّ الجسّة المطبوع وفي التقرير الجيوتقني — اكتبه كما يُسلَّم للعميل.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="depth_from">العمق من (م) *</Label>
            <Input id="depth_from" name="depth_from" type="number" dir="ltr" step="0.01" min="0" required defaultValue={stratum?.depth_from ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="depth_to">العمق إلى (م) *</Label>
            <Input id="depth_to" name="depth_to" type="number" dir="ltr" step="0.01" min="0" required defaultValue={stratum?.depth_to ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="description_ar">وصف الطبقة *</Label>
            <Textarea id="description_ar" name="description_ar" required defaultValue={stratum?.description_ar ?? ""} placeholder="رمل متوسط إلى ناعم، بني فاتح، مع نسبة غرين…" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="uscs">رمز USCS</Label>
            <Input id="uscs" name="uscs" dir="ltr" defaultValue={stratum?.uscs ?? ""} placeholder="SM / CL / GW" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="consistency">القوام / الكثافة</Label>
            <Input id="consistency" name="consistency" defaultValue={stratum?.consistency ?? ""} placeholder="متوسطة الكثافة" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="color">اللون</Label>
            <Input id="color" name="color" defaultValue={stratum?.color ?? ""} placeholder="بني فاتح" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="moisture">الرطوبة</Label>
            <Input id="moisture" name="moisture" defaultValue={stratum?.moisture ?? ""} placeholder="جافة / رطبة / مشبعة" />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="notes">ملاحظات</Label>
            <Textarea id="notes" name="notes" defaultValue={stratum?.notes ?? ""} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "جارٍ الحفظ…" : stratum ? "حفظ التعديلات" : "إضافة"}</Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StrataEditor({
  boreholeId, strata, totalDepth, canManage,
}: {
  boreholeId: string; strata: Stratum[]; totalDepth: number | null; canManage: boolean;
}) {
  const router = useRouter();
  const [addOpen, setAddOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Stratum | null>(null);
  const [pending, start] = React.useTransition();

  const sorted = React.useMemo(() => [...strata].sort((a, b) => a.depth_from - b.depth_from), [strata]);
  const missing = React.useMemo(() => gaps(sorted, totalDepth), [sorted, totalDepth]);

  function onDelete(id: string) {
    start(async () => {
      const res = await deleteStratumAction(id, boreholeId);
      if (res.ok) { toast.success("تم حذف الطبقة"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3">
        <CardTitle>المقطع الطبقي</CardTitle>
        {canManage && (
          <Button size="sm" variant="outline" onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> طبقة
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {missing.length > 0 && (
          <div className="flex items-start gap-2 rounded-lg border border-gold/40 bg-gold/5 p-3 text-xs text-navy">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-gold-600" />
            <span>
              أعماق غير مُوصَّفة في السجلّ: {missing.join("، ")}. الفجوة مسموحة، لكن التقرير الجيوتقني
              يُفترض أن يصف الطبقات حتى عمق الجسّة.
            </span>
          </div>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>من (م)</TableHead>
              <TableHead>إلى (م)</TableHead>
              <TableHead>الوصف</TableHead>
              <TableHead>USCS</TableHead>
              <TableHead>القوام</TableHead>
              <TableHead className="w-20"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 && (
              <TableEmpty colSpan={6}>لم تُسجَّل طبقات بعد — أضف أول طبقة من زر «طبقة».</TableEmpty>
            )}
            {sorted.map((s) => (
              <TableRow key={s.id}>
                <TableCell dir="ltr" className="text-sm">{s.depth_from}</TableCell>
                <TableCell dir="ltr" className="text-sm">{s.depth_to}</TableCell>
                <TableCell className="text-sm">{s.description_ar}</TableCell>
                <TableCell dir="ltr" className="font-mono text-xs">{s.uscs ?? "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{s.consistency ?? "—"}</TableCell>
                <TableCell>
                  {canManage && (
                    <div className="flex items-center gap-1">
                      <button type="button" onClick={() => setEditing(s)} aria-label={`تعديل الطبقة ${s.depth_from}-${s.depth_to}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-navy"><Pencil className="h-4 w-4" /></button>
                      <button type="button" onClick={() => onDelete(s.id)} disabled={pending} aria-label={`حذف الطبقة ${s.depth_from}-${s.depth_to}`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive disabled:opacity-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>

      <StratumDialog boreholeId={boreholeId} open={addOpen} onOpenChange={setAddOpen} />
      {editing && (
        <StratumDialog boreholeId={boreholeId} stratum={editing} open onOpenChange={(v) => !v && setEditing(null)} />
      )}
    </Card>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { MoreHorizontal, Eye, Pencil, Printer, Trash2, FileText } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SAMPLE_TYPE_AR, type Sample, type SampleType } from "@/lib/types";
import { updateSampleAction, deleteSampleAction } from "@/lib/actions/samples";

/** Numeric field that must stay null when blank — "" is not a number, and 0 is a real depth. */
function num(v: FormDataEntryValue | null): number | null {
  const s = String(v ?? "").trim();
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function SampleEditDialog({
  sample,
  open,
  onOpenChange,
}: {
  sample: Sample;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [type, setType] = React.useState<SampleType>(sample.sample_type);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await updateSampleAction(sample.id, {
        sample_type: type,
        description: String(fd.get("description") ?? ""),
        source_location: String(fd.get("source_location") ?? ""),
        station: String(fd.get("station") ?? ""),
        depth_from: num(fd.get("depth_from")),
        depth_to: num(fd.get("depth_to")),
      });
      if (res.ok) {
        toast.success("تم تحديث العينة");
        onOpenChange(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>تعديل العينة {sample.code}</DialogTitle>
          <DialogDescription>
            كود العينة والطلب المرتبط بها لا يتغيّران — هما سلسلة الحيازة. ما يُصحَّح هنا هو ما
            يُخطئ فيه الإدخال الميداني: النوع والأعماق والموقع والوصف.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label>نوع العينة</Label>
            <Select value={type} onValueChange={(v) => setType(v as SampleType)}>
              <SelectTrigger aria-label="نوع العينة"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(SAMPLE_TYPE_AR) as SampleType[]).map((t) => (
                  <SelectItem key={t} value={t}>{SAMPLE_TYPE_AR[t]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="depth_from">العمق من (م)</Label>
            <Input id="depth_from" name="depth_from" type="number" step="0.01" min="0" dir="ltr" defaultValue={sample.depth_from ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="depth_to">العمق إلى (م)</Label>
            <Input id="depth_to" name="depth_to" type="number" step="0.01" min="0" dir="ltr" defaultValue={sample.depth_to ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="source_location">موقع الأخذ</Label>
            <Input id="source_location" name="source_location" defaultValue={sample.source_location ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="station">المحطة / النقطة</Label>
            <Input id="station" name="station" defaultValue={sample.station ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="description">الوصف</Label>
            <Textarea id="description" name="description" defaultValue={sample.description ?? ""} />
          </div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "جارٍ الحفظ…" : "حفظ التعديلات"}</Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SampleRowActions({
  sample,
  requestId,
  canEdit,
  canDelete,
}: {
  sample: Sample;
  requestId: string | null;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  function onDelete() {
    start(async () => {
      const res = await deleteSampleAction(sample.id);
      if (res.ok) {
        toast.success("تم حذف العينة");
        setDelOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="إجراءات">
            <MoreHorizontal className="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/samples/${sample.id}`}>
              <Eye className="h-4 w-4" /> فتح العيّنة
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={`/samples/labels?ids=${sample.id}`}>
              <Printer className="h-4 w-4" /> طباعة ملصق
            </Link>
          </DropdownMenuItem>
          {requestId && (
            <DropdownMenuItem asChild>
              <Link href={`/requests/${requestId}`}>
                <FileText className="h-4 w-4" /> الطلب المرتبط
              </Link>
            </DropdownMenuItem>
          )}
          {canEdit && (
            <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setEditOpen(true); }}>
              <Pencil className="h-4 w-4" /> تعديل
            </DropdownMenuItem>
          )}
          {canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={(e) => { e.preventDefault(); setDelOpen(true); }}>
                <Trash2 className="h-4 w-4" /> حذف
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <SampleEditDialog sample={sample} open={editOpen} onOpenChange={setEditOpen} />

      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف العينة</DialogTitle>
            <DialogDescription>
              سيتم حذف العينة «{sample.code}». الحذف يُرفض إذا كان لها أي اختبار مسجّل.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={onDelete} disabled={pending}>
              {pending ? "جارٍ الحذف…" : "نعم، حذف"}
            </Button>
            <Button variant="outline" onClick={() => setDelOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

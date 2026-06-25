"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { EQUIPMENT_CATEGORY_AR } from "@/lib/types";
import { createEquipmentAction, addCalibrationAction } from "@/lib/actions/equipment";

export function EquipmentForm() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [category, setCategory] = React.useState("balance");
  const [requires, setRequires] = React.useState(true);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await createEquipmentAction({
        name_ar: String(fd.get("name_ar") ?? ""),
        name_en: String(fd.get("name_en") ?? ""),
        category,
        serial_no: String(fd.get("serial_no") ?? ""),
        manufacturer: String(fd.get("manufacturer") ?? ""),
        model: String(fd.get("model") ?? ""),
        location: String(fd.get("location") ?? ""),
        requires_calibration: requires,
        notes: String(fd.get("notes") ?? ""),
      });
      if (res.ok) { toast.success("تمت إضافة الجهاز"); setOpen(false); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="gold"><Plus className="h-4 w-4" /> جهاز جديد</Button></DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>إضافة جهاز</DialogTitle><DialogDescription>سيُنشأ كود تلقائي JPR-EQ-XXXXX.</DialogDescription></DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="name_ar">اسم الجهاز *</Label><Input id="name_ar" name="name_ar" required /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="name_en">الاسم (EN)</Label><Input id="name_en" name="name_en" dir="ltr" /></div>
          <div className="flex flex-col gap-1.5">
            <Label>الفئة</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(EQUIPMENT_CATEGORY_AR).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="serial_no">الرقم التسلسلي</Label><Input id="serial_no" name="serial_no" dir="ltr" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="manufacturer">المُصنّع</Label><Input id="manufacturer" name="manufacturer" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="model">الموديل</Label><Input id="model" name="model" dir="ltr" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="location">الموقع</Label><Input id="location" name="location" /></div>
          <label className="flex items-center gap-2 text-sm text-navy sm:col-span-2">
            <input type="checkbox" checked={requires} onChange={(e) => setRequires(e.target.checked)} /> يتطلب معايرة دورية
          </label>
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="notes">ملاحظات</Label><Textarea id="notes" name="notes" /></div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "جارٍ الحفظ…" : "إضافة"}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CalibrationForm({ equipmentId }: { equipmentId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [result, setResult] = React.useState("pass");

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      const res = await addCalibrationAction({
        equipment_id: equipmentId,
        calibrated_at: String(fd.get("calibrated_at") ?? ""),
        due_at: String(fd.get("due_at") ?? ""),
        certificate_no: String(fd.get("certificate_no") ?? ""),
        calibrated_by: String(fd.get("calibrated_by") ?? ""),
        result,
        notes: String(fd.get("notes") ?? ""),
      });
      if (res.ok) { toast.success("تم تسجيل المعايرة"); setOpen(false); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="outline"><Plus className="h-4 w-4" /> تسجيل معايرة</Button></DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>تسجيل معايرة</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5"><Label htmlFor="calibrated_at">تاريخ المعايرة *</Label><Input id="calibrated_at" name="calibrated_at" type="date" dir="ltr" required /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="due_at">تاريخ الاستحقاق</Label><Input id="due_at" name="due_at" type="date" dir="ltr" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="certificate_no">رقم الشهادة</Label><Input id="certificate_no" name="certificate_no" dir="ltr" /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="calibrated_by">جهة المعايرة</Label><Input id="calibrated_by" name="calibrated_by" /></div>
          <div className="flex flex-col gap-1.5">
            <Label>النتيجة</Label>
            <Select value={result} onValueChange={setResult}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="pass">ناجحة</SelectItem>
                <SelectItem value="conditional">مشروطة</SelectItem>
                <SelectItem value="fail">راسبة</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="notes">ملاحظات</Label><Textarea id="notes" name="notes" /></div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "جارٍ الحفظ…" : "حفظ"}</Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

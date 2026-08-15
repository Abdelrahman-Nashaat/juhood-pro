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
import { createEquipmentAction, updateEquipmentAction, addCalibrationAction } from "@/lib/actions/equipment";

export type EquipmentRow = {
  id: string;
  name_ar: string;
  name_en: string | null;
  category: string;
  serial_no: string | null;
  manufacturer: string | null;
  model: string | null;
  location: string | null;
  status: string;
  requires_calibration: boolean;
  notes: string | null;
};

export const EQUIPMENT_STATUS_AR: Record<string, string> = {
  active: "في الخدمة",
  out_of_service: "خارج الخدمة",
  retired: "مُستبعد",
};

export function EquipmentForm({
  mode = "create",
  equipment,
  open: openProp,
  onOpenChange,
}: {
  mode?: "create" | "edit";
  equipment?: EquipmentRow;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [pending, start] = React.useTransition();
  const [category, setCategory] = React.useState(equipment?.category ?? "balance");
  const [status, setStatus] = React.useState(equipment?.status ?? "active");
  const [requires, setRequires] = React.useState(equipment?.requires_calibration ?? true);

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const payload = {
      name_ar: String(fd.get("name_ar") ?? ""),
      name_en: String(fd.get("name_en") ?? ""),
      category,
      serial_no: String(fd.get("serial_no") ?? ""),
      manufacturer: String(fd.get("manufacturer") ?? ""),
      model: String(fd.get("model") ?? ""),
      location: String(fd.get("location") ?? ""),
      requires_calibration: requires,
      notes: String(fd.get("notes") ?? ""),
    };
    start(async () => {
      const res =
        mode === "edit" && equipment
          ? await updateEquipmentAction(equipment.id, { ...payload, status })
          : await createEquipmentAction(payload);
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث الجهاز" : "تمت إضافة الجهاز");
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild><Button variant="gold"><Plus className="h-4 w-4" /> جهاز جديد</Button></DialogTrigger>
      )}
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل الجهاز" : "إضافة جهاز"}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "سجل الأجهزة هو أثر المعايرة المعتمد (ISO 17025) — أبقِه مطابقًا لما على الرف."
              : "سيُنشأ كود تلقائي JPR-EQ-XXXXX."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="name_ar">اسم الجهاز *</Label><Input id="name_ar" name="name_ar" required defaultValue={equipment?.name_ar ?? ""} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="name_en">الاسم (EN)</Label><Input id="name_en" name="name_en" dir="ltr" defaultValue={equipment?.name_en ?? ""} /></div>
          <div className="flex flex-col gap-1.5">
            <Label>الفئة</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger aria-label="الفئة"><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(EQUIPMENT_CATEGORY_AR).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="serial_no">الرقم التسلسلي</Label><Input id="serial_no" name="serial_no" dir="ltr" defaultValue={equipment?.serial_no ?? ""} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="manufacturer">المُصنّع</Label><Input id="manufacturer" name="manufacturer" defaultValue={equipment?.manufacturer ?? ""} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="model">الموديل</Label><Input id="model" name="model" dir="ltr" defaultValue={equipment?.model ?? ""} /></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="location">الموقع</Label><Input id="location" name="location" defaultValue={equipment?.location ?? ""} /></div>
          {mode === "edit" && (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label>حالة الجهاز</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger aria-label="حالة الجهاز"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(EQUIPMENT_STATUS_AR).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                جهاز خارج الخدمة أو مُستبعد يبقى في السجل مع كل اختباراته — لا يُحذف.
              </p>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-navy sm:col-span-2">
            <input type="checkbox" checked={requires} onChange={(e) => setRequires(e.target.checked)} /> يتطلب معايرة دورية
          </label>
          <div className="flex flex-col gap-1.5 sm:col-span-2"><Label htmlFor="notes">ملاحظات</Label><Textarea id="notes" name="notes" defaultValue={equipment?.notes ?? ""} /></div>
          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>{pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ التعديلات" : "إضافة"}</Button>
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
              <SelectTrigger aria-label="النتيجة"><SelectValue /></SelectTrigger>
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

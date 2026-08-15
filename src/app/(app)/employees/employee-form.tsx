"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ROLE_LABELS_AR, type AppRole, type Employee } from "@/lib/types";
import {
  createEmployeeAction, updateEmployeeAction,
  type CreateEmployeeInput, type UpdateEmployeeInput,
} from "@/lib/actions/employees";

export function EmployeeForm({
  mode = "create", employee, trigger, open: openProp, onOpenChange,
}: {
  mode?: "create" | "edit";
  employee?: Employee;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : openState;
  const setOpen = (v: boolean) => (controlled ? onOpenChange?.(v) : setOpenState(v));
  const [pending, start] = React.useTransition();
  const [role, setRole] = React.useState<AppRole>(employee?.role ?? "technician");
  const [active, setActive] = React.useState(employee?.is_active ?? true);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    start(async () => {
      if (mode === "edit" && employee) {
        const input: UpdateEmployeeInput = {
          full_name: String(fd.get("full_name") ?? ""),
          role,
          phone: String(fd.get("phone") ?? ""),
          job_title: String(fd.get("job_title") ?? ""),
          is_active: active,
        };
        const res = await updateEmployeeAction(employee.id, input);
        if (res.ok) { toast.success("تم تحديث الموظف"); setOpen(false); router.refresh(); }
        else toast.error(res.error);
      } else {
        const input: CreateEmployeeInput = {
          full_name: String(fd.get("full_name") ?? ""),
          email: String(fd.get("email") ?? ""),
          password: String(fd.get("password") ?? ""),
          role,
          phone: String(fd.get("phone") ?? ""),
          job_title: String(fd.get("job_title") ?? ""),
        };
        const res = await createEmployeeAction(input);
        if (res.ok) { toast.success("تمت إضافة الموظف"); setOpen(false); router.refresh(); }
        else toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل بيانات الموظف" : "إضافة موظف جديد"}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "تُدار الصلاحيات التفصيلية من زر «الصلاحيات»."
              : "سيُنشأ حساب دخول للموظف. يمكنه تسجيل الدخول بالبريد وكلمة المرور."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="full_name">الاسم الكامل *</Label>
            <Input id="full_name" name="full_name" defaultValue={employee?.full_name ?? ""} />
          </div>

          {mode === "create" && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">البريد الإلكتروني *</Label>
                <Input id="email" name="email" type="email" dir="ltr" placeholder="name@jpro.sa" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">كلمة المرور *</Label>
                <Input id="password" name="password" type="text" dir="ltr" placeholder="8 أحرف على الأقل" />
              </div>
            </>
          )}

          <div className="flex flex-col gap-1.5">
            <Label>الدور</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
              <SelectTrigger aria-label="الدور"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(ROLE_LABELS_AR) as AppRole[]).map((r) => (
                  <SelectItem key={r} value={r}>{ROLE_LABELS_AR[r]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="job_title">المسمّى الوظيفي</Label>
            <Input id="job_title" name="job_title" defaultValue={employee?.job_title ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">الهاتف</Label>
            <Input id="phone" name="phone" dir="ltr" defaultValue={employee?.phone ?? ""} />
          </div>

          {mode === "edit" && (
            <div className="flex flex-col gap-1.5">
              <Label>الحالة</Label>
              <Select value={active ? "active" : "inactive"} onValueChange={(v) => setActive(v === "active")}>
                <SelectTrigger aria-label="الحالة"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">نشط</SelectItem>
                  <SelectItem value="inactive">معطّل</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending}>
              {pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ" : "إضافة الموظف"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

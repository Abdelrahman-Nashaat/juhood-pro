"use client";

import { riyadhTodayIso } from "@/lib/utils";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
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
import { REQUEST_PRIORITY_AR, type ServiceRequest, type RequestPriority } from "@/lib/types";
import { createRequestAction, updateRequestAction, type RequestInput } from "@/lib/actions/requests";

type Option = { id: string; label: string };
export type ProjectOption = Option & { client_id: string };

const REQUEST_TYPES = [
  "فحص تربة", "فحص خرسانة", "فحص أسفلت", "فحص ركام", "تحليل كيميائي", "اختبار تحميل بالصفيحة", "دراسة جيوتقنية", "أخرى",
];

export function RequestForm({
  mode = "create", request, clients, projects = [], employees, trigger, open: openProp, onOpenChange,
}: {
  mode?: "create" | "edit";
  request?: ServiceRequest;
  clients: Option[];
  /** All active projects; the picker narrows them to the chosen client. */
  projects?: ProjectOption[];
  employees: Option[];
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

  const [clientId, setClientId] = React.useState(request?.client_id ?? "");
  const [projectId, setProjectId] = React.useState(request?.project_id ?? "");
  const [priority, setPriority] = React.useState<RequestPriority>(request?.priority ?? "normal");
  const [requestType, setRequestType] = React.useState(request?.request_type ?? "");
  const [assignedTo, setAssignedTo] = React.useState(request?.assigned_to ?? "");

  const clientProjects = React.useMemo(
    () => projects.filter((p) => p.client_id === clientId),
    [projects, clientId]
  );

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input: RequestInput = {
      client_id: clientId,
      project_id: projectId,
      title: String(fd.get("title") ?? ""),
      request_type: requestType,
      priority,
      received_date: String(fd.get("received_date") ?? "") || undefined,
      due_date: String(fd.get("due_date") ?? ""),
      assigned_to: assignedTo,
      description: String(fd.get("description") ?? ""),
    };
    start(async () => {
      const res = mode === "edit" && request
        ? await updateRequestAction(request.id, input)
        : await createRequestAction(input);
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث الطلب" : "تم إنشاء الطلب");
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  // ‏`riyadhTodayIso` لا `new Date()`: هذا مكوّنٌ عميلٌ، فالساعة ساعةُ الجهاز —
  // ‏وجهازٌ مضبوطٌ على UTC أو موظّفٌ مسافر يُدخِل تاريخَ يومٍ آخر. وتوحيدُ
  // ‏المصدر يجعل «اليوم» واحدًا في المتصفّح والخادم والقاعدة.
  const today = riyadhTodayIso();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل الطلب" : "طلب خدمة جديد"}</DialogTitle>
          <DialogDescription>سيُنشأ رقم تسلسلي تلقائيًا بالصيغة JPR-2026-XXXXX.</DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>العميل *</Label>
            <Select
              value={clientId}
              onValueChange={(v) => {
                setClientId(v);
                // A project belongs to one client, so a client change invalidates the choice.
                setProjectId("");
              }}
            >
              <SelectTrigger aria-label="العميل"><SelectValue placeholder="اختر العميل" /></SelectTrigger>
              <SelectContent>
                {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>المشروع</Label>
            <Select value={projectId} onValueChange={setProjectId} disabled={!clientId || clientProjects.length === 0}>
              <SelectTrigger aria-label="المشروع">
                <SelectValue placeholder={!clientId ? "اختر العميل أولًا" : clientProjects.length ? "بدون مشروع" : "لا مشاريع لهذا العميل"} />
              </SelectTrigger>
              <SelectContent>
                {clientProjects.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-[11px] text-muted-foreground">
              ربط الطلب بمشروع يجمع طلباته وعيّناته وجسّاته في مكان واحد.
            </p>
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="title">عنوان الطلب *</Label>
            <Input id="title" name="title" defaultValue={request?.title ?? ""} placeholder="مثال: فحص تربة لمشروع الفيصلية" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>نوع الخدمة</Label>
            <Select value={requestType} onValueChange={setRequestType}>
              <SelectTrigger aria-label="نوع الخدمة"><SelectValue placeholder="اختر النوع" /></SelectTrigger>
              <SelectContent>
                {REQUEST_TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label>الأولوية</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as RequestPriority)}>
              <SelectTrigger aria-label="الأولوية"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(REQUEST_PRIORITY_AR) as RequestPriority[]).map((p) => (
                  <SelectItem key={p} value={p}>{REQUEST_PRIORITY_AR[p]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="received_date">تاريخ الاستلام</Label>
            <Input id="received_date" name="received_date" type="date" dir="ltr" defaultValue={request?.received_date ?? today} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="due_date">تاريخ التسليم المتوقع</Label>
            <Input id="due_date" name="due_date" type="date" dir="ltr" defaultValue={request?.due_date ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label>الموظف المسؤول</Label>
            <Select value={assignedTo} onValueChange={setAssignedTo}>
              <SelectTrigger aria-label="الموظف المسؤول"><SelectValue placeholder="بدون إسناد" /></SelectTrigger>
              <SelectContent>
                {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="description">وصف / ملاحظات</Label>
            <Textarea id="description" name="description" defaultValue={request?.description ?? ""} />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending || !clientId}>
              {pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ" : "إنشاء الطلب"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

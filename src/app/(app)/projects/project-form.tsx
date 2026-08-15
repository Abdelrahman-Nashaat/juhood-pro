"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PROJECT_STATUS_AR, type Project, type ProjectStatus } from "@/lib/types";
import { createProjectAction, updateProjectAction, type ProjectInput } from "@/lib/actions/projects";

export type ClientOption = { id: string; name_ar: string; code: string | null };

type Props = {
  mode?: "create" | "edit";
  project?: Project;
  clients: ClientOption[];
  /** Pre-select (and lock) the client — used when adding a project from a client's page. */
  fixedClientId?: string;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
};

const TEXT_FIELDS: { name: keyof ProjectInput; label: string; dir?: "ltr" | "rtl"; placeholder?: string }[] = [
  { name: "name_ar", label: "اسم المشروع (عربي) *" },
  { name: "name_en", label: "الاسم (إنجليزي)", dir: "ltr" },
  { name: "city", label: "المدينة" },
  { name: "location", label: "الموقع / الإحداثيات", placeholder: "حي، شارع، أو إحداثيات" },
  { name: "consultant", label: "الاستشاري" },
  { name: "contractor", label: "المقاول" },
];

export function ProjectForm({
  mode = "create",
  project,
  clients,
  fixedClientId,
  trigger,
  open: openProp,
  onOpenChange,
}: Props) {
  const router = useRouter();
  const [openState, setOpenState] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openState;
  const setOpen = React.useCallback(
    (v: boolean) => (isControlled ? onOpenChange?.(v) : setOpenState(v)),
    [isControlled, onOpenChange]
  );
  const [pending, startTransition] = React.useTransition();
  const [clientId, setClientId] = React.useState<string>(project?.client_id ?? fixedClientId ?? "");
  const [status, setStatus] = React.useState<ProjectStatus>(project?.status ?? "active");

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const input = {
      client_id: clientId,
      status,
      name_ar: String(fd.get("name_ar") ?? ""),
      name_en: String(fd.get("name_en") ?? ""),
      description: String(fd.get("description") ?? ""),
      location: String(fd.get("location") ?? ""),
      city: String(fd.get("city") ?? ""),
      consultant: String(fd.get("consultant") ?? ""),
      contractor: String(fd.get("contractor") ?? ""),
      start_date: String(fd.get("start_date") ?? ""),
      end_date: String(fd.get("end_date") ?? ""),
    } as ProjectInput;

    startTransition(async () => {
      const res =
        mode === "edit" && project
          ? await updateProjectAction(project.id, input)
          : await createProjectAction(input);
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث المشروع" : "تمت إضافة المشروع");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? "تعديل المشروع" : "إضافة مشروع جديد"}</DialogTitle>
          <DialogDescription>
            المشروع يجمع طلبات الفحص والعينات والجسّات تحت عميل واحد. كود المشروع يُنشأ تلقائيًا.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={onSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="client_id">العميل *</Label>
            <Select value={clientId} onValueChange={setClientId} disabled={!!fixedClientId || mode === "edit"}>
              <SelectTrigger aria-label="العميل" id="client_id">
                <SelectValue placeholder="اختر العميل" />
              </SelectTrigger>
              <SelectContent>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name_ar}
                    {c.code ? ` — ${c.code}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {mode === "edit" && (
              <p className="text-[11px] text-muted-foreground">
                لا يمكن نقل مشروع بين العملاء — أنشئ مشروعًا جديدًا بدلًا من ذلك.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="status">حالة المشروع</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as ProjectStatus)}>
              <SelectTrigger aria-label="حالة المشروع" id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(PROJECT_STATUS_AR) as ProjectStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>
                    {PROJECT_STATUS_AR[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {TEXT_FIELDS.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <Label htmlFor={f.name}>{f.label}</Label>
              <Input
                id={f.name}
                name={f.name}
                dir={f.dir}
                placeholder={f.placeholder}
                defaultValue={(project?.[f.name as keyof Project] as string) ?? ""}
              />
            </div>
          ))}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="start_date">تاريخ البداية</Label>
            <Input id="start_date" name="start_date" type="date" dir="ltr" defaultValue={project?.start_date ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="end_date">تاريخ النهاية</Label>
            <Input id="end_date" name="end_date" type="date" dir="ltr" defaultValue={project?.end_date ?? ""} />
          </div>

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="description">وصف المشروع</Label>
            <Textarea id="description" name="description" defaultValue={project?.description ?? ""} />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending || !clientId}>
              {pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ التعديلات" : "إضافة المشروع"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              إلغاء
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

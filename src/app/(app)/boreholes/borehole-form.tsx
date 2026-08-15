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
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { createBoreholeAction, updateBoreholeAction, type BoreholeInput } from "@/lib/actions/boreholes";

export type ProjectOption = { id: string; name_ar: string; code: string | null };

export type BoreholeRow = {
  id: string;
  project_id: string;
  code: string;
  location: string | null;
  easting: number | null;
  northing: number | null;
  latitude: number | null;
  longitude: number | null;
  ground_elevation: number | null;
  total_depth: number | null;
  water_table_depth: number | null;
  drilling_method: string | null;
  drilled_date: string | null;
  notes: string | null;
};

const NUM_FIELDS: { name: string; label: string; step?: string }[] = [
  { name: "total_depth", label: "العمق الكلي (م)" },
  { name: "water_table_depth", label: "منسوب المياه الجوفية (م)" },
  { name: "ground_elevation", label: "منسوب سطح الأرض (م)" },
  { name: "easting", label: "الإحداثي الشرقي (Easting)" },
  { name: "northing", label: "الإحداثي الشمالي (Northing)" },
  { name: "latitude", label: "خط العرض", step: "0.000001" },
  { name: "longitude", label: "خط الطول", step: "0.000001" },
];

export function BoreholeForm({
  mode = "create",
  borehole,
  projects,
  fixedProjectId,
  trigger,
  open: openProp,
  onOpenChange,
}: {
  mode?: "create" | "edit";
  borehole?: BoreholeRow;
  projects: ProjectOption[];
  fixedProjectId?: string;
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
  const [projectId, setProjectId] = React.useState(borehole?.project_id ?? fixedProjectId ?? "");

  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const numOf = (k: string) => {
      const s = String(fd.get(k) ?? "").trim();
      return s === "" ? null : Number(s);
    };
    const input = {
      project_id: projectId,
      code: String(fd.get("code") ?? "").trim(),
      location: String(fd.get("location") ?? ""),
      drilling_method: String(fd.get("drilling_method") ?? ""),
      drilled_date: String(fd.get("drilled_date") ?? ""),
      notes: String(fd.get("notes") ?? ""),
      total_depth: numOf("total_depth"),
      water_table_depth: numOf("water_table_depth"),
      ground_elevation: numOf("ground_elevation"),
      easting: numOf("easting"),
      northing: numOf("northing"),
      latitude: numOf("latitude"),
      longitude: numOf("longitude"),
    } as BoreholeInput;

    start(async () => {
      const res =
        mode === "edit" && borehole
          ? await updateBoreholeAction(borehole.id, input)
          : await createBoreholeAction(input);
      if (res.ok) {
        toast.success(mode === "edit" ? "تم تحديث الجسّة" : "تمت إضافة الجسّة");
        setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "edit" ? `تعديل الجسّة ${borehole?.code ?? ""}` : "إضافة جسّة"}</DialogTitle>
          <DialogDescription>
            {mode === "edit"
              ? "الجسّة تُعرِّف مصدر كل عيّنة وكل قراءة SPT — أبقِها مطابقة لكشف الحفر الحقلي."
              : "اترك الكود فارغًا ليُولَّد تلقائيًّا (BH-01، BH-02 …) ضمن المشروع."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="project_id">المشروع *</Label>
            <Select value={projectId} onValueChange={setProjectId} disabled={!!fixedProjectId || mode === "edit"}>
              <SelectTrigger aria-label="المشروع" id="project_id"><SelectValue placeholder="اختر المشروع" /></SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name_ar}{p.code ? ` — ${p.code}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {mode === "edit" && (
              <p className="text-[11px] text-muted-foreground">
                لا يمكن نقل جسّة بين المشاريع — عيّناتها واختباراتها مرتبطة بمشروعها.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="code">كود الجسّة</Label>
            <Input id="code" name="code" dir="ltr" defaultValue={borehole?.code ?? ""} placeholder="تلقائي (BH-01)" />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="location">موقع الجسّة</Label>
            <Input id="location" name="location" defaultValue={borehole?.location ?? ""} placeholder="ركن المبنى الشمالي الشرقي…" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="drilled_date">تاريخ الحفر</Label>
            <Input id="drilled_date" name="drilled_date" type="date" dir="ltr" defaultValue={borehole?.drilled_date ?? ""} />
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="drilling_method">طريقة الحفر</Label>
            <Input id="drilling_method" name="drilling_method" defaultValue={borehole?.drilling_method ?? ""} placeholder="دوراني بالطين / بالهواء / يدوي…" />
          </div>

          {NUM_FIELDS.map((f) => (
            <div key={f.name} className="flex flex-col gap-1.5">
              <Label htmlFor={f.name}>{f.label}</Label>
              <Input
                id={f.name} name={f.name} type="number" dir="ltr" step={f.step ?? "any"} inputMode="decimal"
                defaultValue={(borehole?.[f.name as keyof BoreholeRow] as number | null) ?? ""}
              />
            </div>
          ))}

          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="notes">ملاحظات</Label>
            <Textarea id="notes" name="notes" defaultValue={borehole?.notes ?? ""} />
          </div>

          <DialogFooter className="sm:col-span-2">
            <Button type="submit" disabled={pending || !projectId}>
              {pending ? "جارٍ الحفظ…" : mode === "edit" ? "حفظ التعديلات" : "إضافة الجسّة"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { MoreHorizontal, Eye, Pencil, Trash2 } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { BoreholeForm, type BoreholeRow, type ProjectOption } from "./borehole-form";
import { deleteBoreholeAction } from "@/lib/actions/boreholes";

export function BoreholeRowActions({
  borehole,
  projects,
  canManage,
}: {
  borehole: BoreholeRow;
  projects: ProjectOption[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  function onDelete() {
    start(async () => {
      const res = await deleteBoreholeAction(borehole.id);
      if (res.ok) {
        toast.success("تم حذف الجسّة");
        setDelOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="إجراءات"><MoreHorizontal className="h-4 w-4" /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem asChild>
            <Link href={`/boreholes/${borehole.id}`}><Eye className="h-4 w-4" /> سجلّ الجسّة</Link>
          </DropdownMenuItem>
          {canManage && (
            <>
              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setEditOpen(true); }}>
                <Pencil className="h-4 w-4" /> تعديل
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={(e) => { e.preventDefault(); setDelOpen(true); }}>
                <Trash2 className="h-4 w-4" /> حذف
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <BoreholeForm mode="edit" borehole={borehole} projects={projects} open={editOpen} onOpenChange={setEditOpen} />

      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف الجسّة</DialogTitle>
            <DialogDescription>
              سيتم حذف «{borehole.code}» وطبقاتها المسجّلة. الحذف يُرفض إذا كانت مرتبطة بأي عيّنة أو
              اختبار، لأن ذلك الربط هو ما يُثبت مصدر النتيجة وعمقها.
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

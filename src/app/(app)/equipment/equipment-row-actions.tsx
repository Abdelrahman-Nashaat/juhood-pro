"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { MoreHorizontal, Eye, Pencil, Trash2 } from "lucide-react";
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
import { EquipmentForm, type EquipmentRow } from "./equipment-forms";
import { deleteEquipmentAction } from "@/lib/actions/equipment";

export function EquipmentRowActions({
  equipment,
  canManage,
}: {
  equipment: EquipmentRow;
  canManage: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [pending, startTransition] = React.useTransition();

  function onDelete() {
    startTransition(async () => {
      const res = await deleteEquipmentAction(equipment.id);
      if (res.ok) {
        toast.success("تم حذف الجهاز");
        setDelOpen(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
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
            <Link href={`/equipment/${equipment.id}`}>
              <Eye className="h-4 w-4" /> سجل المعايرة
            </Link>
          </DropdownMenuItem>
          {canManage && (
            <>
              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setEditOpen(true); }}>
                <Pencil className="h-4 w-4" /> تعديل
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onSelect={(e) => { e.preventDefault(); setDelOpen(true); }}
              >
                <Trash2 className="h-4 w-4" /> حذف
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <EquipmentForm mode="edit" equipment={equipment} open={editOpen} onOpenChange={setEditOpen} />

      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف الجهاز</DialogTitle>
            <DialogDescription>
              سيتم حذف «{equipment.name_ar}». الحذف يُرفض إذا كان الجهاز مرتبطًا بأي اختبار، لأن
              ذلك الربط هو أثر المعايرة الذي يُثبت أي جهاز أنتج النتيجة. للأجهزة المستعملة، غيّر
              الحالة إلى «خارج الخدمة» بدل الحذف.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={onDelete} disabled={pending}>
              {pending ? "جارٍ الحذف…" : "نعم، حذف"}
            </Button>
            <Button variant="outline" onClick={() => setDelOpen(false)}>
              إلغاء
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

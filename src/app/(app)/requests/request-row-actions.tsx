"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { MoreHorizontal, Eye, Pencil, Trash2, Printer } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { RequestForm, type ProjectOption } from "./request-form";
import { deleteRequestAction, updateRequestStatusAction } from "@/lib/actions/requests";
import { REQUEST_STATUS_AR, type ServiceRequest, type RequestStatus } from "@/lib/types";

type Option = { id: string; label: string };

export function RequestRowActions({
  request, clients, projects = [], employees, canEdit, canDelete,
}: {
  request: ServiceRequest;
  clients: Option[];
  projects?: ProjectOption[];
  employees: Option[];
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [editOpen, setEditOpen] = React.useState(false);
  const [delOpen, setDelOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  function setStatus(status: RequestStatus) {
    start(async () => {
      const res = await updateRequestStatusAction(request.id, status);
      if (res.ok) { toast.success("تم تحديث الحالة"); router.refresh(); } else toast.error(res.error);
    });
  }
  function del() {
    start(async () => {
      const res = await deleteRequestAction(request.id);
      if (res.ok) { toast.success("تم حذف الطلب"); setDelOpen(false); router.refresh(); } else toast.error(res.error);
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
            <Link href={`/requests/${request.id}`}><Eye className="h-4 w-4" /> عرض الطلب</Link>
          </DropdownMenuItem>
          {/* ‏من القائمة مباشرةً: كاتبٌ يطبع ملصقات شغل اليوم لا يفتح كل معاملةٍ على حدة. */}
          <DropdownMenuItem asChild>
            <Link href={`/requests/labels?ids=${request.id}`}><Printer className="h-4 w-4" /> طباعة ملصق التتبّع</Link>
          </DropdownMenuItem>
          {canEdit && (
            <>
              <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setEditOpen(true); }}>
                <Pencil className="h-4 w-4" /> تعديل
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>تغيير الحالة</DropdownMenuLabel>
              {(Object.keys(REQUEST_STATUS_AR) as RequestStatus[]).map((s) => (
                <DropdownMenuItem key={s} disabled={pending || s === request.status} onSelect={(e) => { e.preventDefault(); setStatus(s); }}>
                  {REQUEST_STATUS_AR[s]}
                </DropdownMenuItem>
              ))}
            </>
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

      {canEdit && (
        <RequestForm mode="edit" request={request} clients={clients} projects={projects} employees={employees} open={editOpen} onOpenChange={setEditOpen} />
      )}

      <Dialog open={delOpen} onOpenChange={setDelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف الطلب</DialogTitle>
            <DialogDescription>سيتم حذف الطلب «{request.serial}». يمكن استرجاعه لاحقًا. هل أنت متأكد؟</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={del} disabled={pending}>{pending ? "جارٍ الحذف…" : "نعم، حذف"}</Button>
            <Button variant="outline" onClick={() => setDelOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

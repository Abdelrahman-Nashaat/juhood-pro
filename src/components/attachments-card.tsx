"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, Download, Trash2, Upload } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { addAttachmentAction, deleteAttachmentAction, attachmentUrlAction } from "@/lib/actions/attachments";

export type AttachmentItem = {
  id: string;
  name: string;
  doc_type: string;
  mime_type: string | null;
  size_bytes: number | null;
  created_at: string;
};

export const DOC_TYPE_AR: Record<string, string> = {
  contract: "عقد",
  field_sheet: "كشف حقلي",
  photo: "صورة",
  correspondence: "مراسلة",
  other: "أخرى",
};

function fmtSize(bytes: number | null): string {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Archive attachments card (spec §4) — drop-in for client/request/test detail pages. */
export function AttachmentsCard({
  entityType, entityId, items, revalidate, title = "الأرشيف والمرفقات",
}: {
  entityType: "client" | "service_request" | "test" | "project" | "sample";
  entityId: string;
  items: AttachmentItem[];
  /** Path to revalidate after mutations (the hosting page). */
  revalidate: string;
  title?: string;
}) {
  const router = useRouter();
  const [docType, setDocType] = React.useState("other");
  const [busy, setBusy] = React.useState(false);
  const [toDelete, setToDelete] = React.useState<AttachmentItem | null>(null);
  const [pending, start] = React.useTransition();

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await addAttachmentAction({ entityType, entityId, docType, revalidate }, fd);
      if (res.ok) { toast.success("أُضيف المرفق للأرشيف"); router.refresh(); }
      else toast.error(res.error);
    } catch {
      toast.error("تعذّر رفع الملف — تحقّق من الاتصال وأعد المحاولة.");
    } finally {
      setBusy(false);
    }
  };

  const download = async (id: string) => {
    try {
      const res = await attachmentUrlAction(id);
      if (res.ok) window.open(res.url, "_blank", "noopener");
      else toast.error(res.error);
    } catch {
      toast.error("تعذّر إنشاء رابط التنزيل.");
    }
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    start(async () => {
      const res = await deleteAttachmentAction(toDelete.id, revalidate);
      if (res.ok) { toast.success("حُذف المرفق"); setToDelete(null); router.refresh(); }
      else { toast.error(res.error); setToDelete(null); }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Archive className="h-4 w-4 text-gold-600" /> {title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-40 flex-col gap-1.5">
            <span className="text-xs text-muted-foreground">نوع المستند</span>
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger aria-label="نوع المستند"><SelectValue /></SelectTrigger>
              <SelectContent>
                {Object.entries(DOC_TYPE_AR).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-sm text-navy hover:bg-muted ${busy ? "opacity-60" : ""}`}>
            <Upload className="h-4 w-4" /> {busy ? "جارٍ الرفع…" : "رفع ملف (PDF / صور / Office)"}
            <input
              type="file" className="hidden" disabled={busy}
              accept="application/pdf,image/png,image/jpeg,image/webp,image/gif,.docx,.doc,.xlsx,.xls,.csv,.txt"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.currentTarget.value = ""; }}
            />
          </label>
        </div>

        <ul className="divide-y divide-border/60">
          {items.length === 0 && <li className="py-4 text-center text-sm text-muted-foreground">لا مستندات مؤرشفة بعد.</li>}
          {items.map((a) => (
            <li key={a.id} className="flex items-center justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy" title={a.name}>{a.name}</p>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-muted-foreground">
                  <Badge tone={a.doc_type === "contract" ? "gold" : "neutral"}>{DOC_TYPE_AR[a.doc_type] ?? a.doc_type}</Badge>
                  <span>{fmtSize(a.size_bytes)}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="ghost" size="icon" aria-label="تنزيل" onClick={() => void download(a.id)}>
                  <Download className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" aria-label="حذف" onClick={() => setToDelete(a)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>

      <Dialog open={!!toDelete} onOpenChange={(o) => { if (!o) setToDelete(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف المرفق</DialogTitle>
            <DialogDescription>سيُحذف «{toDelete?.name}» من الأرشيف. هل أنت متأكد؟</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={confirmDelete} disabled={pending}>
              {pending ? "جارٍ الحذف…" : "نعم، حذف"}
            </Button>
            <Button variant="outline" onClick={() => setToDelete(null)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

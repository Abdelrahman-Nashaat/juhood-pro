"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { addReportAttachmentAction, deleteReportAttachmentAction } from "@/lib/actions/reports";

export type AttachmentRow = { id: string; name: string; size_bytes: number | null };

export function AttachmentsPanel({ reportId, attachments }: { reportId: string; attachments: AttachmentRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [pending, startTransition] = useTransition();

  const upload = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await addReportAttachmentAction(reportId, fd);
      if (res.ok) { toast.success("تمت إضافة المرفق"); router.refresh(); }
      else toast.error(res.error);
    } catch {
      toast.error("تعذّر رفع الملف — تحقّق من الاتصال وأعد المحاولة.");
    } finally {
      setBusy(false);
    }
  };

  const remove = (id: string) =>
    startTransition(async () => {
      const res = await deleteReportAttachmentAction(id, reportId);
      if (res.ok) { toast.success("حُذف المرفق"); router.refresh(); }
      else toast.error(res.error);
    });

  return (
    <div className="rounded-lg border border-border bg-white p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-navy"><Paperclip className="h-3.5 w-3.5" /> المرفقات (الأرشيف)</p>
      <label className="mb-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded border border-dashed border-border px-2 py-2 text-xs text-navy hover:bg-muted">
        <Upload className="h-3.5 w-3.5" /> {busy ? "جارٍ الرفع…" : "رفع ملف"}
        <input type="file" className="hidden" disabled={busy}
          accept="image/png,image/jpeg,image/webp,image/gif,application/pdf,.xlsx,.xls,.csv,.docx,.txt"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.currentTarget.value = ""; }} />
      </label>
      <ul className="space-y-1">
        {attachments.length === 0 && <li className="text-[11px] text-muted-foreground">لا مرفقات.</li>}
        {attachments.map((a) => (
          <li key={a.id} className="flex items-center justify-between gap-2 rounded bg-muted/40 px-2 py-1 text-[11px]">
            <span className="truncate text-navy" title={a.name}>{a.name}</span>
            <button onClick={() => remove(a.id)} disabled={pending} className="text-red-500 hover:text-red-700" aria-label="حذف المرفق"><X className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
    </div>
  );
}

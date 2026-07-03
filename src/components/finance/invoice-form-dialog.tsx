"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatSAR } from "@/lib/utils";
import { createInvoiceAction } from "@/lib/actions/finance";

type LineRow = { description: string; quantity: string; unit_price: string; vat_rate: string };
const EMPTY_ROW: LineRow = { description: "", quantity: "1", unit_price: "", vat_rate: "15" };

/** Create an invoice with dynamic line items. Shared by the client tab and the /finance module. */
export function InvoiceFormDialog({
  clientId, requests, trigger,
}: {
  clientId: string;
  requests: { id: string; serial: string | null; title: string | null }[];
  trigger?: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [rows, setRows] = React.useState<LineRow[]>([{ ...EMPTY_ROW }]);
  const [dueDate, setDueDate] = React.useState("");
  const [requestId, setRequestId] = React.useState<string>("");

  const subtotal = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0), 0);
  const vat = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unit_price) || 0) * (Number(r.vat_rate) || 0) / 100, 0);

  function update(i: number, key: keyof LineRow, val: string) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: val } : r)));
  }

  function submit() {
    start(async () => {
      const res = await createInvoiceAction({
        client_id: clientId,
        due_date: dueDate,
        service_request_id: requestId || "",
        items: rows
          .filter((r) => r.description.trim())
          .map((r) => ({
            description: r.description,
            quantity: Number(r.quantity) || 1,
            unit_price: Number(r.unit_price) || 0,
            vat_rate: Number(r.vat_rate) || 15,
            discount: 0,
          })),
      });
      if (res.ok) {
        toast.success("تم إنشاء الفاتورة");
        setRows([{ ...EMPTY_ROW }]); setDueDate(""); setRequestId(""); setOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? <Button size="sm"><Plus className="h-4 w-4" /> فاتورة جديدة</Button>}
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>فاتورة جديدة</DialogTitle>
          <DialogDescription>أضف بنود الخدمات. تُحسب الضريبة (15%) والإجمالي تلقائيًا.</DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ الاستحقاق</Label>
            <Input type="date" dir="ltr" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          {requests.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>ربط بطلب (اختياري)</Label>
              <Select value={requestId} onValueChange={setRequestId}>
                <SelectTrigger><SelectValue placeholder="بدون" /></SelectTrigger>
                <SelectContent>
                  {requests.map((r) => (
                    <SelectItem key={r.id} value={r.id}>{r.serial} — {r.title ?? "طلب"}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <div className="hidden gap-2 text-xs font-semibold text-muted-foreground sm:grid sm:grid-cols-[1fr_5rem_7rem_5rem_2rem]">
            <span>الوصف</span><span>الكمية</span><span>سعر الوحدة</span><span>الضريبة %</span><span></span>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_5rem_7rem_5rem_2rem] sm:items-center">
              <Input placeholder="وصف الخدمة" value={r.description} onChange={(e) => update(i, "description", e.target.value)} />
              <Input type="number" min="0" step="0.001" dir="ltr" value={r.quantity} onChange={(e) => update(i, "quantity", e.target.value)} />
              <Input type="number" min="0" step="0.01" dir="ltr" value={r.unit_price} onChange={(e) => update(i, "unit_price", e.target.value)} />
              <Input type="number" min="0" max="100" step="0.01" dir="ltr" value={r.vat_rate} onChange={(e) => update(i, "vat_rate", e.target.value)} />
              <Button type="button" variant="ghost" size="icon" onClick={() => setRows((rs) => rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs)} aria-label="حذف البند">
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRows((rs) => [...rs, { ...EMPTY_ROW }])}>
            <Plus className="h-4 w-4" /> إضافة بند
          </Button>
        </div>

        <div className="flex flex-col items-end gap-1 border-t border-border pt-3 text-sm">
          <div className="flex w-56 justify-between"><span className="text-muted-foreground">المجموع قبل الضريبة</span><span>{formatSAR(subtotal)}</span></div>
          <div className="flex w-56 justify-between"><span className="text-muted-foreground">ضريبة القيمة المضافة</span><span>{formatSAR(vat)}</span></div>
          <div className="flex w-56 justify-between font-bold text-navy"><span>الإجمالي</span><span>{formatSAR(subtotal + vat)}</span></div>
        </div>

        <DialogFooter>
          <Button onClick={submit} disabled={pending || subtotal <= 0}>{pending ? "جارٍ الحفظ…" : "إنشاء الفاتورة"}</Button>
          <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatSAR, formatDate, riyadhTodayIso } from "@/lib/utils";
import { INSTALLMENT_STATUS_AR, type Invoice, type Installment } from "@/lib/types";
import { createInstallmentsAction } from "@/lib/actions/finance";

/** Generate / regenerate an installment schedule for an invoice. */
export function InstallmentsDialog({
  clientId, invoice, installments, open, onOpenChange,
}: {
  clientId: string;
  invoice: Invoice;
  installments: Installment[];
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [count, setCount] = React.useState("3");
  const [startDate, setStartDate] = React.useState("");
  const [frequency, setFrequency] = React.useState<"monthly" | "biweekly">("monthly");

  function generate() {
    start(async () => {
      const res = await createInstallmentsAction(
        // ‏واليومُ الافتراضيّ يومُ الرياض — منه تُشتقّ تواريخُ الأقساط كلّها.
        invoice.id, clientId, Number(count), startDate || riyadhTodayIso(), frequency,
      );
      if (res.ok) { toast.success("تم إنشاء جدول الأقساط"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>أقساط الفاتورة {invoice.invoice_number}</DialogTitle>
          <DialogDescription>الإجمالي {formatSAR(invoice.total)}. سيُقسَّم بالتساوي مع جبر الكسور في القسط الأخير.</DialogDescription>
        </DialogHeader>

        {installments.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow><TableHead>#</TableHead><TableHead>الاستحقاق</TableHead><TableHead>المبلغ</TableHead><TableHead>الحالة</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {installments.map((x) => (
                <TableRow key={x.id}>
                  <TableCell>{x.seq}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(x.due_date)}</TableCell>
                  <TableCell>{formatSAR(x.amount)}</TableCell>
                  <TableCell>
                    <Badge tone={x.status === "paid" ? "success" : x.status === "partial" ? "warning" : "neutral"}>
                      {INSTALLMENT_STATUS_AR[x.status]}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label>عدد الأقساط</Label>
            <Input type="number" min="1" max="60" dir="ltr" value={count} onChange={(e) => setCount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>تاريخ أول قسط</Label>
            <Input type="date" dir="ltr" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>التكرار</Label>
            <Select value={frequency} onValueChange={(v) => setFrequency(v as "monthly" | "biweekly")}>
              <SelectTrigger aria-label="التكرار"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">شهري</SelectItem>
                <SelectItem value="biweekly">كل أسبوعين</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button onClick={generate} disabled={pending}>
            {pending ? "جارٍ…" : installments.length > 0 ? "إعادة إنشاء الجدول" : "إنشاء جدول الأقساط"}
          </Button>
          <Button variant="outline" onClick={() => onOpenChange(false)}>إغلاق</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

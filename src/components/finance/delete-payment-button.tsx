"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { formatSAR } from "@/lib/utils";
import { deletePaymentAction } from "@/lib/actions/finance";

/**
 * ‏حذفُ سند قبض — **نسخةٌ واحدة يقرؤها الموضعان**.
 *
 * ‏كان يعيش داخل `client-financials.tsx` وحدها، فكان الحذف متاحًا في تبويب العميل
 * ‏وغائبًا عن صفحة الفاتورة. ثمّ صارت هجرةُ `0035` تقول للمحاسب — **وهو واقفٌ على صفحة
 * ‏الفاتورة** — «لا تُلغى فاتورةٌ عليها دفعات مسجَّلة، احذف الدفعات أوّلًا». فرسالةٌ
 * ‏تُرشد إلى طريقٍ لا يوجد بابُه في الصفحة التي تُقرأ فيها.
 *
 * ‏ونسخُ الزرّ إلى الملفّ الثاني كان يُنتج نسختين تتباعدان — وهو العطبُ الذي أنتج
 * ‏شرطَي دفعةٍ مختلفَين في موضعين. فمكوّنٌ واحد، و`invoiceId` اختياريّ ليُحدَّث موضعُ
 * ‏القراءة كما يُحدَّث موضعُ العميل.
 */
export function DeletePaymentButton({
  clientId, paymentId, receipt, amount, invoiceId,
}: { clientId: string; paymentId: string; receipt: string | null; amount: number; invoiceId?: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();

  function onDelete() {
    start(async () => {
      const res = await deletePaymentAction(paymentId, clientId, invoiceId);
      if (res.ok) { toast.success("تم حذف الدفعة"); setOpen(false); router.refresh(); }
      else { toast.error(res.error); setOpen(false); }
    });
  }

  return (
    <>
      <Button variant="ghost" size="icon" aria-label="حذف الدفعة" onClick={() => setOpen(true)}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف سند القبض</DialogTitle>
            <DialogDescription>
              سيتم حذف الدفعة {receipt ? `«${receipt}»` : ""} بمبلغ {formatSAR(amount)} وسيتغيّر رصيد الفاتورة والعميل فورًا. هل أنت متأكد؟
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="destructive" onClick={onDelete} disabled={pending}>
              {pending ? "جارٍ الحذف…" : "نعم، حذف"}
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

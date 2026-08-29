"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { cancelInvoiceAction } from "@/lib/actions/finance";

/**
 * ‏إلغاءُ فاتورةٍ صدرت — المسارُ الذي لم يكن موجودًا.
 *
 * ‏المنتجُ كان يعرف الحالة «ملغاة» في ثلاثة مواضع (التسمية · حارسُ القاعدة ·
 * `canRecordPaymentOn`) ‏ولا يملك زرًّا يبلغها. فمسودّةٌ نقيّة تُحذف، وفاتورةٌ صدرت
 * ‏خطأً تبقى قائمةً أبدًا. انكشف حين مشيتُ حارسَ `0035`: طريقٌ محروسٌ لا يسلكه أحد.
 *
 * ‏والسببُ إلزاميّ ويُلحق بالملاحظات — لا لتزيين الشاشة، بل لأنّ وثيقةً ضريبيّة تُلغى
 * ‏بلا سببٍ مكتوب لا يُدافَع عنها أمام مراجع.
 */
export function CancelInvoiceButton({ invoiceId }: { invoiceId: string }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [pending, start] = React.useTransition();
  const id = React.useId();

  function onCancel() {
    start(async () => {
      const res = await cancelInvoiceAction(invoiceId, reason);
      if (res.ok) { toast.success("أُلغيت الفاتورة"); setOpen(false); setReason(""); router.refresh(); }
      // ‏الرسالةُ تبقى والحوارُ مفتوح: منعُ القاعدة يقول المخرج («احذف الدفعات أوّلًا»)،
      // ‏وإغلاقُ الحوار يُخفي ما يجب أن يُقرأ.
      else toast.error(res.error);
    });
  }

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Ban className="h-4 w-4" /> إلغاء الفاتورة
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>إلغاء الفاتورة</DialogTitle>
            <DialogDescription>
              ستُصبح الفاتورة «ملغاة» فلا تُسجَّل عليها دفعات ولا أقساط. والسببُ يُحفظ في
              ملاحظاتها وفي سجلّ التدقيق.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor={id}>سبب الإلغاء</Label>
            <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="مثال: صدرت لعميل خطأ" />
          </div>
          <DialogFooter>
            <Button variant="destructive" onClick={onCancel} disabled={pending || reason.trim().length < 3}>
              {pending ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>تراجع</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Printer, Ban, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { revokeCertificateAction, logCertificatePrintAction } from "@/lib/actions/certificates";

export function CertActions({
  certId,
  status,
  verifyUrl,
  canRevoke,
}: {
  certId: string;
  status: string;
  verifyUrl: string;
  canRevoke: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");
  const [pending, setPending] = React.useState(false);

  async function revoke() {
    if (!reason.trim()) {
      toast.error("اكتب سبب الإلغاء.");
      return;
    }
    setPending(true);
    try {
      const res = await revokeCertificateAction(certId, reason);
      if (res.ok) {
        toast.success("تم إلغاء الشهادة. صفحة التحقق العامة ستُظهرها كملغاة.");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.error);
      }
    } catch {
      toast.error("تعذّر الاتصال بالخادم — أعد المحاولة.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Button variant="gold" onClick={() => { void logCertificatePrintAction(certId); window.print(); }}>
        <Printer className="h-4 w-4" /> طباعة الشهادة
      </Button>
      <Button variant="outline" asChild>
        <a href={verifyUrl} target="_blank" rel="noopener noreferrer">
          <ExternalLink className="h-4 w-4" /> صفحة التحقق العامة
        </a>
      </Button>
      {canRevoke && status === "valid" && (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="destructive">
              <Ban className="h-4 w-4" /> إلغاء الاعتماد
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>إلغاء اعتماد الشهادة</DialogTitle>
              <DialogDescription>
                لا يمكن التراجع. بعد الإلغاء ستُظهر صفحة التحقق العامة أن الشهادة «ملغاة» وغير معتمدة.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label htmlFor="revoke-reason">سبب الإلغاء</Label>
              <Textarea
                id="revoke-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: خطأ في بيانات العميل / صدرت شهادة بديلة."
                rows={3}
              />
            </div>
            <DialogFooter>
              <Button variant="destructive" onClick={revoke} disabled={pending || !reason.trim()}>
                {pending ? "جارٍ الإلغاء…" : "تأكيد الإلغاء"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

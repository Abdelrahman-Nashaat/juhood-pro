"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { reviewTestAction } from "@/lib/actions/tests";

export function ReviewActions({ testId }: { testId: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [rejectOpen, setRejectOpen] = React.useState(false);
  const [reason, setReason] = React.useState("");

  function decide(decision: "approve" | "reject", remarks?: string) {
    start(async () => {
      const res = await reviewTestAction(testId, decision, remarks);
      if (res.ok) {
        toast.success(decision === "approve" ? "تم اعتماد الاختبار" : "تم رفض الاختبار");
        setRejectOpen(false);
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Card className="border-gold/30 bg-gold/5">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="text-sm font-semibold text-navy">مراجعة واعتماد</p>
          <p className="text-xs text-muted-foreground">راجِع النتائج المُعاد حسابها على الخادم ثم اعتمد أو ارفض.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => decide("approve")} disabled={pending}>اعتماد</Button>
          <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
            <DialogTrigger asChild><Button variant="outline" disabled={pending}>رفض</Button></DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader><DialogTitle>رفض الاختبار</DialogTitle></DialogHeader>
              <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="سبب الرفض…" />
              <DialogFooter>
                <Button variant="destructive" onClick={() => decide("reject", reason)} disabled={pending || !reason.trim()}>تأكيد الرفض</Button>
                <Button variant="outline" onClick={() => setRejectOpen(false)}>إلغاء</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </CardContent>
    </Card>
  );
}

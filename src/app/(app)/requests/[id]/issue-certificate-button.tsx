"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { issueCertificateForRequestAction } from "@/lib/actions/certificates";

export function IssueCertificateButton({
  requestId,
  reissue,
}: {
  requestId: string;
  reissue?: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = React.useState(false);

  async function issue() {
    setPending(true);
    try {
      const res = await issueCertificateForRequestAction(requestId);
      if (res.ok && res.id) {
        toast.success("تم إصدار شهادة الاعتماد بنجاح.");
        router.push(`/certificates/${res.id}`);
      } else {
        toast.error(res.ok ? "تعذّر فتح الشهادة." : res.error);
      }
    } catch {
      toast.error("تعذّر الاتصال بالخادم — أعد المحاولة.");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button variant={reissue ? "outline" : "gold"} onClick={issue} disabled={pending}>
      <BadgeCheck className="h-4 w-4" />
      {pending ? "جارٍ الإصدار…" : reissue ? "إصدار شهادة محدّثة" : "إصدار شهادة اعتماد"}
    </Button>
  );
}

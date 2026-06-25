"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BadgeCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { issueCertificateForTestAction } from "@/lib/actions/certificates";

export function IssueTestCertButton({ testId, reissue }: { testId: string; reissue?: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button
      variant={reissue ? "outline" : "gold"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await issueCertificateForTestAction(testId);
          if (res.ok && res.id) {
            toast.success("تم إصدار الشهادة");
            router.push(`/certificates/${res.id}`);
          } else if (!res.ok) toast.error(res.error);
        })
      }
    >
      <BadgeCheck className="h-4 w-4" /> {pending ? "جارٍ الإصدار…" : reissue ? "إعادة إصدار الشهادة" : "إصدار شهادة اعتماد"}
    </Button>
  );
}

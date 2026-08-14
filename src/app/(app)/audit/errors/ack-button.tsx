"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acknowledgeErrorGroupAction } from "@/lib/actions/observability";

export function AckGroupButton({ fingerprint }: { fingerprint: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();

  function onAck() {
    start(async () => {
      const res = await acknowledgeErrorGroupAction(fingerprint);
      if (res.ok) {
        toast.success("تم تأشير المجموعة كمُعالَجة");
        router.refresh();
      } else toast.error(res.error);
    });
  }

  return (
    <Button size="sm" variant="outline" onClick={onAck} disabled={pending}>
      <Check className="h-4 w-4" /> معالَج
    </Button>
  );
}

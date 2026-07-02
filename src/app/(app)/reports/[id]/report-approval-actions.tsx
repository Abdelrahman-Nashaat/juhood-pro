"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BadgeCheck, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { approveReportAction, rejectReportAction } from "@/lib/actions/reports";
import { issueCertificateForReportAction } from "@/lib/actions/certificates";
import type { ReportStatus } from "@/lib/types";

/** Approve / reject / issue-certificate — shown to reports.approve holders on the view page. */
export function ReportApprovalActions({ reportId, status, certId }: { reportId: string; status: ReportStatus; certId: string | null }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okMsg: string) =>
    startTransition(async () => {
      const r = await fn();
      if (r.ok) { toast.success(okMsg); router.refresh(); }
      else toast.error(r.error ?? "تعذّرت العملية.");
    });

  const reject = () => {
    const reason = window.prompt("سبب الرفض:");
    if (!reason) return;
    run(() => rejectReportAction(reportId, reason), "تم الرفض");
  };

  if (status === "approved") {
    return certId ? (
      <Link href={`/certificates/${certId}`} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-sm font-medium text-navy hover:bg-muted">
        <BadgeCheck className="h-4 w-4 text-gold-600" /> الشهادة
      </Link>
    ) : (
      <Button onClick={() => run(() => issueCertificateForReportAction(reportId), "صدرت شهادة الاعتماد")} disabled={pending} variant="gold">
        <BadgeCheck className="h-4 w-4" /> إصدار شهادة اعتماد
      </Button>
    );
  }

  return (
    <>
      <Button onClick={() => run(() => approveReportAction(reportId), "تم اعتماد التقرير")} disabled={pending} variant="gold">
        <Check className="h-4 w-4" /> اعتماد
      </Button>
      <Button onClick={reject} disabled={pending} variant="outline">
        <X className="h-4 w-4" /> رفض
      </Button>
    </>
  );
}

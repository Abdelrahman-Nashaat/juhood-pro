"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logReportPrintAction } from "@/lib/actions/reports";

/** Print/PDF button. When `reportId` is set, the print is audit-logged (spec §4:
 *  distribution traceability) — fire-and-forget so printing never blocks on it. */
export function PrintButton({ reportId }: { reportId?: string }) {
  return (
    <Button
      onClick={() => {
        if (reportId) void logReportPrintAction(reportId).catch(() => {});
        window.print();
      }}
      variant="gold"
    >
      <Printer className="h-4 w-4" /> طباعة / PDF
    </Button>
  );
}

"use client";

import * as React from "react";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { logReportPrintAction } from "@/lib/actions/reports";
import { logTestPrintAction } from "@/lib/actions/tests";
import { logInvoicePrintAction } from "@/lib/actions/finance";
import { logError } from "@/lib/observability/log";

/**
 * Print/PDF button. When `reportId` or `testId` or `invoiceId` is set, the print is audit-logged
 * (spec §4: distribution traceability).
 *
 * ‏**ثلاثة أشياء تغيّرت هنا، وكلّها عن الفرق بين «سُجِّل» و«ظنّ أنه سُجِّل»:**
 *
 * ‏١. **كشف الاختبار يُسجَّل الآن.** كان `reportId` وحده مدعومًا، والكشف — وهو أكثر ما
 *    ‏يُطبع ويُسلَّم للعميل — يُطبع بلا أثر. والجدول الذي وافق عليه م. حمزة يقول «سجل
 *    ‏كامل لكل من فتح أو **طبع** الوثيقة».
 *
 * ‏٢. **يُنتظر التسجيل قبل الطباعة.** كان `void …` ثم `window.print()` فورًا، و`print()`
 *    ‏يحجب الخيط الرئيسي — فالطلب المُرسَل قبله بميلي‌ثانية قد لا يكتمل. تأخيرُ ذهابٍ
 *    ‏وإياب واحد ثمنٌ زهيد لسجلٍّ يُعتمد عليه.
 *
 * ‏٣. **لا ابتلاع صامت.** كان `.catch(() => {})`: فشلُ التسجيل يختفي تمامًا فتخرج وثيقة
 *    ‏ويُظنّ أثرها محفوظًا. الآن يُبلَّغ إلى صندوق الأخطاء (`/audit/errors`). **والطباعة
 *    ‏لا تُمنع بحال** — منعُ موظّفٍ من طباعة وثيقةٍ لأن سطر تدقيقٍ تعثّر خطأٌ في الاتجاه
 *    ‏الآخر، والمطلوب أن يُرى العطب لا أن يُوقف العمل.
 */
export function PrintButton({ reportId, testId, invoiceId }: { reportId?: string; testId?: string; invoiceId?: string }) {
  const [busy, setBusy] = React.useState(false);

  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (reportId) await logReportPrintAction(reportId);
      else if (testId) await logTestPrintAction(testId);
      // ‏والفاتورة: وثيقةٌ ضريبية تخرج للعميل، وكانت تُطبع بلا أثر.
      else if (invoiceId) await logInvoicePrintAction(invoiceId);
    } catch (error) {
      logError("print.audit_failed", { reportId, testId, invoiceId, error });
    } finally {
      setBusy(false);
      window.print();
    }
  };

  return (
    <Button onClick={onClick} variant="gold" disabled={busy}>
      <Printer className="h-4 w-4" /> طباعة / PDF
    </Button>
  );
}

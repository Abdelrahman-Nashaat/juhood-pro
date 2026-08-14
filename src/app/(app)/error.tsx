"use client";

import * as React from "react";
import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportClientError } from "@/lib/observability/client";

const AR_RE = /[؀-ۿ]/;

/** In-shell error boundary: Arabic, retryable, and never Next's unstyled English screen. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [ref, setRef] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    void reportClientError(error, { digest: error.digest, where: "app_shell" }).then((r) => {
      if (alive) setRef(r);
    });
    return () => { alive = false; };
  }, [error]);
  // ‏بصمة Next تُولَّد لأخطاء تصيير الصفحات فقط؛ ما عداها لا رمز له إلا الذي نصدره نحن.
  const trace = error.digest ?? ref;

  // Our own thrown messages are Arabic and user-facing; anything else gets the generic copy.
  const message = AR_RE.test(error.message) ? error.message : "حدث خطأ غير متوقع أثناء تحميل هذه الصفحة.";

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-border bg-card p-8 text-center shadow-sm">
        <CircleAlert className="h-10 w-10 text-destructive" />
        <h1 className="text-lg font-bold text-navy">تعذّر عرض الصفحة</h1>
        <p className="text-sm leading-7 text-muted-foreground">{message}</p>
        <div className="mt-2 flex gap-2">
          <Button onClick={reset}><RotateCcw className="h-4 w-4" /> إعادة المحاولة</Button>
          <Button variant="outline" onClick={() => (window.location.href = "/dashboard")}>الرئيسية</Button>
        </div>
        {trace && <p className="mt-2 text-[11px] text-muted-foreground/70" dir="ltr">رمز المتابعة: {trace}</p>}
      </div>
    </div>
  );
}

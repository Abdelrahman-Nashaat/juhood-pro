"use client";

import * as React from "react";
import { CircleAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

const AR_RE = /[؀-ۿ]/;

/** In-shell error boundary: Arabic, retryable, and never Next's unstyled English screen. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  React.useEffect(() => {
    console.error("[app-error]", error);
  }, [error]);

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
        {error.digest && <p className="mt-2 text-[11px] text-muted-foreground/70" dir="ltr">رمز المتابعة: {error.digest}</p>}
      </div>
    </div>
  );
}

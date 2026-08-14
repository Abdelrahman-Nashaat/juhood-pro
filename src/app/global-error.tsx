"use client";

import * as React from "react";
import { reportClientError } from "@/lib/observability/client";

/**
 * Last-resort boundary (root layout itself failed). Must render its own <html>/<body> and
 * cannot rely on app CSS — inline styles only, Arabic RTL, never Next's English default.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [ref, setRef] = React.useState<string | null>(null);
  React.useEffect(() => {
    let alive = true;
    void reportClientError(error, { digest: error.digest, where: "root_layout" }).then((r) => {
      if (alive) setRef(r);
    });
    return () => { alive = false; };
  }, [error]);
  const trace = error.digest ?? ref;

  return (
    <html lang="ar" dir="rtl">
      <body style={{ margin: 0, fontFamily: "Tajawal, Tahoma, Arial, sans-serif", background: "#f7f6f3", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center" }}>
        <div style={{ textAlign: "center", padding: "2rem", maxWidth: "28rem" }}>
          <p style={{ fontSize: "2.5rem", margin: 0 }}>⚠️</p>
          <h1 style={{ color: "#01122C", fontSize: "1.2rem", margin: "0.5rem 0" }}>حدث خطأ غير متوقع</h1>
          <p style={{ color: "#555", fontSize: "0.95rem", lineHeight: 1.7 }}>
            تعذّر تشغيل التطبيق. أعد المحاولة، وإذا استمرت المشكلة تواصل مع مدير النظام.
          </p>
          <button
            onClick={reset}
            style={{ marginTop: "1rem", background: "#01122C", color: "#C9A24B", border: 0, borderRadius: "0.5rem", padding: "0.6rem 1.5rem", fontSize: "0.95rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            إعادة المحاولة
          </button>
          {trace && <p style={{ marginTop: "1rem", fontSize: "11px", color: "#999" }} dir="ltr">رمز المتابعة: {trace}</p>}
        </div>
      </body>
    </html>
  );
}

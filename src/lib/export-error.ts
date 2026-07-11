import { NextResponse } from "next/server";

/**
 * Arabic RTL error page for export routes. Export links are plain <a> navigations, so a JSON
 * body would face the user raw — and an empty-but-valid document on failure would be worse
 * (an official file that silently lost its content).
 */
export function exportErrorResponse(status: number, message: string) {
  const html = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>تعذّر التصدير — جهود برو</title><meta name="robots" content="noindex"></head>
<body style="font-family:Tahoma,Arial,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#f7f6f3;margin:0">
<div style="text-align:center;padding:2rem;max-width:30rem">
<p style="font-size:2.5rem;margin:0 0 .5rem">⚠️</p>
<h1 style="color:#01122C;font-size:1.15rem;margin:0 0 .5rem">تعذّر التصدير</h1>
<p style="color:#555;font-size:.95rem;line-height:1.7;margin:0 0 1rem">${message}</p>
<a href="javascript:history.back()" style="color:#01122C;font-weight:700;text-decoration:underline">العودة للصفحة السابقة</a>
</div></body></html>`;
  return new NextResponse(html, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

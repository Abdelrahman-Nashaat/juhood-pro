/**
 * ‏**قياسُ حدِّ أعمدة المواصفة على ورق A4** — لا اختيارُه.
 *
 * ‏كشفُ التدرّج المطبوع ٦ أعمدة ثابتة + عمودُ حدودٍ لكلّ مغلَّف مواصفة معلَن. والعرضُ
 * ‏المتاح 186مم (‏A4 عرضُها 210 وهامشا `@page` 12مم لكلٍّ). الجدولُ يُضغط ولا يخرج عن
 * ‏الورقة، فالعطبُ هنا ليس فيضانًا بل **لفًّا**: رقمٌ يلتفّ إلى سطرين في وثيقةٍ رسمية.
 *
 * ‏هذا السكربت يقيس ذلك فعليًّا في كروم بوسيط الطباعة، ويرسب إن لفّت خليّةُ بياناتٍ
 * ‏عند الحدّ المُعلَن `MAX` — فالحدُّ يبقى رقمًا مقيسًا لا رقمًا مختارًا.
 * (‏السبب: كلُّ وثيقةٍ مطبوعة كانت ٢١٧مم على ورقة ٢١٠مم شهرًا كاملًا وكلُّ اختبارٍ أخضر.)
 *
 *   npm run build   # ‏يلزم CSS مبنيّ
 *   npx tsx scripts/print-sieve-spec-width.mts [MAX]
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calcSieve } from "@/lib/tests/sieve/calc";
import { SieveRawSchema } from "@/lib/tests/sieve/schema";
import { SieveWorksheet } from "@/app/(app)/tests/[id]/report/worksheets-lab";

import { readdirSync, statSync } from "node:fs";
/** ‏أحدثُ ملفّ CSS مبنيّ — اسمُه مُجزَّأ، وتثبيتُه في السكربت يجعله يقيس بناءً قديمًا. */
function builtCss(): string {
  const dir = ".next/static/chunks";
  const files = readdirSync(dir).filter((f) => f.endsWith(".css")).map((f) => join(dir, f));
  if (!files.length) throw new Error("‏لا CSS مبنيّ — شغّل `npm run build` أوّلًا");
  files.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
  return readFileSync(files[0], "utf8");
}
const CSS = builtCss();
const MEMPHIS = {
  mode: "soil" as const, total_mass_g: 617,
  sieves: [
    { label: "No.4", opening_mm: 4.75, mass_retained_g: 28 },
    { label: "No.10", opening_mm: 2.0, mass_retained_g: 42 },
    { label: "No.20", opening_mm: 0.85, mass_retained_g: 48 },
    { label: "No.40", opening_mm: 0.425, mass_retained_g: 128 },
    { label: "No.60", opening_mm: 0.25, mass_retained_g: 221 },
    { label: "No.100", opening_mm: 0.15, mass_retained_g: 86 },
    { label: "No.200", opening_mm: 0.075, mass_retained_g: 40 },
    { label: "Pan", opening_mm: 0, mass_retained_g: 24 },
  ],
};
const env = [
  { opening_mm: 4.75, min_passing: 90, max_passing: 100 },
  { opening_mm: 0.425, min_passing: 40, max_passing: 70 },
  { opening_mm: 0.075, min_passing: 0, max_passing: 10 },
];
const N = Number(process.argv[2] ?? 4);   // ‏الحدُّ المُعلَن في `MAX_SPECS` و`SieveRawSchema`
/*
 * ‏يتجاوز حدَّ المخطَّط عمدًا: هذه الأداةُ هي التي **تحدّد** الحدّ، فلو خضعت له لَما
 * ‏استطاعت أن تُظهر أين ينكسر. تشغيلُها برقمٍ فوق الحدّ هو ضبطُها السالب.
 */
const raw = {
  ...SieveRawSchema.parse(MEMPHIS),
  spec_name: "MOT Base Course Class A",
  spec_envelope: env,
  specs: Array.from({ length: N - 1 }, (_, i) => ({ name: `Consultant Spec ${i + 1}`, envelope: env })),
};
const r = calcSieve(raw);
const body = renderToStaticMarkup(createElement(SieveWorksheet, {
  summary: r.summary as Record<string, unknown>, raw: null,
  ctx: { standard: "ASTM D6913", clientName: "شركة", projectName: "مشروع", passed: r.passed },
}));

const dir = mkdtempSync(join(tmpdir(), "sieve-print-"));
const file = join(dir, "p.html");
writeFileSync(file, `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<style>${CSS}</style>
<style>@page{size:A4;margin:16mm 12mm}html,body{margin:0;padding:0}#test-report{width:186mm}</style>
</head><body><div id="test-report">${body}</div></body></html>`, "utf8");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto("file:///" + file.split(String.fromCharCode(92)).join("/"));
await page.emulateMedia({ media: "print" });
const m = await page.evaluate(`(() => {
  const K = 25.4 / 96;
  const host = document.querySelector("#test-report");
  const tables = Array.prototype.slice.call(document.querySelectorAll("#test-report table"));
  let t = null;
  for (let i = 0; i < tables.length; i++) {
    if (tables[i].textContent.indexOf("PASSING") >= 0) { t = tables[i]; break; }
  }
  if (!t) return { error: "‏لم يُعثر على جدول التدرّج" };
  const cols = t.querySelectorAll("thead th").length;
  const tb = t.getBoundingClientRect();
  // ‏العرضُ **الطبيعيّ** الذي يطلبه المحتوى: بلا ضغطٍ ولا لفّ. هو الحكم، لا العرضُ المفروض.
  const prevW = t.style.width, prevTL = t.style.tableLayout;
  t.style.width = "max-content";
  t.style.tableLayout = "auto";
  const naturalMm = t.getBoundingClientRect().width * K;
  t.style.width = prevW; t.style.tableLayout = prevTL;
  // ‏أضيقُ عمودٍ فعليًّا بعد الضغط + هل لفّ نصُّ رأسٍ إلى أكثر من سطرين.
  const ths = Array.prototype.slice.call(t.querySelectorAll("thead th"));
  const narrowestThMm = Math.min.apply(null, ths.map((c) => c.getBoundingClientRect().width * K));
  const tallestThPx = Math.max.apply(null, ths.map((c) => c.getBoundingClientRect().height));
  return {
    hostMm: host.getBoundingClientRect().width * K,
    tableMm: tb.width * K,
    naturalMm: naturalMm,
    cols: cols,
    narrowestThMm: narrowestThMm,
    tallestThPx: tallestThPx,
    tallestTdPx: Math.max.apply(null, Array.prototype.slice.call(t.querySelectorAll("tbody td")).map((c) => c.getBoundingClientRect().height)),
    tableRightOverflowMm: (t.getBoundingClientRect().right - host.getBoundingClientRect().right) * K,
  };
})()`);
await browser.close();

const mm = m as Record<string, number>;
console.log(JSON.stringify({ envelopes: N, ...mm }, null, 2));

const problems: string[] = [];
// ‏سطرُ خليّةٍ واحدٍ ≈ 15.6px عند 10px خطًّا. ما تجاوز 20 لفَّ.
if (mm.tallestTdPx > 20) problems.push(`‏خليّةُ بياناتٍ لفّت إلى أكثر من سطر (${mm.tallestTdPx.toFixed(1)}px)`);
if (mm.tableRightOverflowMm > 0.5) problems.push(`‏الجدول تجاوز عرض الورقة بـ${mm.tableRightOverflowMm.toFixed(2)}مم`);
if (mm.tallestThPx > 34) problems.push(`‏رأسُ العمود تجاوز سطرين (${mm.tallestThPx.toFixed(1)}px)`);
if (problems.length) {
  console.error(String.fromCharCode(10) + "‏رسب القياس عند " + N + " مغلَّفات:");
  for (const p of problems) console.error("  ✗ " + p);
  console.error("‏أنقص الحدَّ في `MAX_SPECS` و`SieveRawSchema.specs.max()` أو وسّع التخطيط.");
  process.exit(1);
}
console.log(String.fromCharCode(10) + `‏✓ ${N} مغلَّفات تسع ورقةَ A4: لا فيضان، ولا لفَّ في أيّ خليّة بيانات.`);

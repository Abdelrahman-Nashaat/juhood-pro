import "server-only";
import type { CalcResult } from "@/lib/tests/types";
import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import { TEST_KEY_AR, EQUIPMENT_CATEGORY_AR, REPORT_TYPE_AR, type CompanySettings, type Report, type ReportType, type TestKey } from "@/lib/types";
import { CAL_AT_DATE_AR, type CalAtDate } from "@/lib/equipment";
import { formatDate, formatHijri } from "@/lib/utils";
import { verifyHomeLabel } from "@/lib/cert/qr";
import { printedStamp, STAMP_ALT_AR } from "@/lib/company/stamp";
import { logWarn } from "@/lib/observability/log";
import { renderTiptapToSafeHtml, tiptapHasContent } from "./sanitize-core";
import { equationsFor } from "./equations";
import { autoReferences } from "./references";
import type { AccreditationClaim } from "@/lib/company/accreditation";
import { DECISION_RULE_AR, DECISION_RULE_EN, DECISION_RULE_CITATION } from "@/lib/reports/decision-rule";
import { blockTestIds, type Block, type ReportContent } from "./blocks";
import { selectFields, type ResolvedTest } from "./resolve";
import { customChartOption, optionToPngDataUrl } from "./chart-image";
import { chartsFor, NO_CHART_REASON } from "@/lib/tests/charts";

/** `status` is the calibration verdict AT THE TEST DATE, not as of export time. */
export type ExportEq = { code: string; name_ar: string; category: string; status: CalAtDate; due_at: string | null };
export type ExportModel = {
  report: Report;
  content: ReportContent;
  company: Partial<CompanySettings>;
  clientName: string | null;
  projectName: string | null;
  requestSerial: string | null;
  actors: { performed: string | null; reviewed: string | null; approved: string | null };
  resolveTest: (id: string) => ResolvedTest;
  testMeta: Map<string, { test_key: string; standard: string | null }>;
  equipmentByTest: Map<string, ExportEq[]>;
  imageDataUris: Map<string, string>;
  cert: { cert_number: string; verify_token: string; qr: string; barcode: string } | null;
  /**
   * ‏قرارُ الاعتماد لهذه الوثيقة — اختياريّ، وغيابُه يعني «لا ادّعاء».
   *
   * ‏**لماذا هنا أصلًا:** تصدير DOCX هو **نفس الوثيقة عبر قناةٍ أخرى**. وحين حملت
   * ‏النسخةُ المطبوعة قاعدةَ القرار وكتلةَ الاعتماد ولم تحملهما نسخةُ Word، صار
   * ‏لوثيقةٍ واحدة محتوَيان حسب طريقة التسليم — وهو نمط العطب الذي أنتج زرَّ طباعةٍ
   * ‏مكرَّرًا لا يُسجِّل.
   */
  claim?: AccreditationClaim;
};

const RULE_BLOCK = (
  `<p style="font-size:9px;color:#555;border:1px solid #ddd;padding:6px;margin-top:10px">` +
  `<b style="color:#01122C">${DECISION_RULE_AR}</b><br/>` +
  `<span dir="ltr">${DECISION_RULE_EN}</span><br/>` +
  `<span dir="ltr" style="opacity:.7">${DECISION_RULE_CITATION}</span></p>`
);

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const fmt = (v: number | string | null) => (v == null ? "—" : String(v));
const SPECIAL_SOIL_RE = /سبخ|انتفاخ|انهيار|جبس|كبريتات|تآكل|كلوريد|عضوي/;
const testTitle = (k: string) => TEST_KEY_AR[k as TestKey] ?? k;

/** Full DOCX-ready HTML for a report (decision H). Charts embed as PNG data-URIs. */
export function reportToHtml(m: ExportModel): { body: string; header: string; footer: string } {
  const co = m.company;
  const parts: string[] = [];

  parts.push(`<h1 style="text-align:center;color:#01122C;font-size:20px;margin:0 0 2px">${esc(m.report.title)}</h1>`);
  parts.push(`<p style="text-align:center;color:#C9A24B;font-size:12px;margin:0">${esc(REPORT_TYPE_AR[m.report.report_type as ReportType] ?? "")} · ${esc(m.report.serial ?? "مسودة")}</p>`);
  if (m.report.status !== "approved") parts.push(`<p style="text-align:center;color:#c2410c;font-size:11px">مسودة — غير معتمد بعد</p>`);

  parts.push(metaTable(m));

  for (const b of m.content.blocks) parts.push(renderBlock(b, m));

  // §7.8.6.2 — ‏القاعدة حيث يوجد حكم مطابقة، وإلّا فلا سطر.
  const hasVerdict = m.content.blocks.some((b) =>
    blockTestIds(b).some((id) => { const r = m.resolveTest(id); return r.ok && r.result.passed != null; }),
  );
  if (hasVerdict) parts.push(RULE_BLOCK);
  if (m.claim?.ok) parts.push(accreditationHtml(m.claim));

  /*
   * ‏ترويسة Word الجارية — **مضمون** ترويسة الورق لا هندستها.
   *
   * ‏شريط `PrintedDocument` مرسوم بـ`clip-path`، وWord لا يعرفه: اللسان المتدلّي غير قابل
   * ‏للنقل إلى `word/header1.xml` أصلًا. فالمنقول هو ما يُقرأ — الاسم عربيًّا ثم إنجليزيًّا
   * ‏ثم سطر الخدمات — بلوني الهوية، على أرضية كحليّة إن قبِلها المحوّل.
   *
   * ‏وقول ذلك هنا أصدق من ادّعاء تطابقٍ لا يوجد: العميل الذي يفتح ملفّ Word يرى ترويسة
   * ‏أبسط من التي يراها من يطبع من المتصفّح، وهذا فرقٌ معلوم لا عطبٌ مجهول.
   */
  const header =
    `<div style="background:#01122C;color:#ffffff;padding:6px 8px;text-align:center">` +
    `<div style="font-size:13px;font-weight:bold">${esc(co.name_ar ?? "شركة جهود برو المحدودة")}</div>` +
    (co.name_en ? `<div style="font-size:10px;color:#C9A24B">${esc(co.name_en)}</div>` : "") +
    (co.report_footer_ar ? `<div style="font-size:8px;color:#ffffff">${esc(co.report_footer_ar)}</div>` : "") +
    `</div>` +
    `<div style="font-size:9px;color:#01122C;border-bottom:1px solid #C9A24B;padding:2px 0">` +
    // ‏مُعرّف الوثيقة على كل صفحة — ISO 17025 §7.8.2.1(b)، وهو تذييلٌ جارٍ في Word فعلًا.
    `<span style="float:left;font-family:monospace">${esc(m.report.serial ?? "")}</span>` +
    `<span>${esc([co.phone, co.address].filter(Boolean).join(" · "))}</span></div>`;
  // ‏الختم في **التذييل الجاري** لا في المتن: في وثيقة المالك المُصدَرة يتكرر الختم على كل
  // ‏صفحة أسفل يسارها. وهذا النصّ نفسه يذهب إلى `word/footer1.xml` في تصدير DOCX —
  // ‏تحقّقتُ من أن turbodocx يضمّن الصورة هناك فعلًا (<drawing> + word/media) قبل الاعتماد عليه.
  const stamp = printedStamp({ stampUrl: co.stamp_url ?? null, endorsed: m.report.status === "approved" });
  const footer =
    `<div style="font-size:9px;color:#888;border-top:1px solid #eee;padding-top:3px">` +
    `«${esc(co.slogan_ar ?? "جودة نختبرها.. وثقة نبني عليها")}»` +
    (co.report_footer_ar ? ` — ${esc(co.report_footer_ar)}` : "") +
    /*
     * ‏`HTMLtoDOCX` يحقن رقمَ الصفحة **بنهاية أوّل فقرة** في التذييل، بلا فاصل — فطُبع
     * ‏في Word «… اختبارات جيوتقنية3» ملتصقًا. رُئي بالعين في الملفّ مفتوحًا (حُوّل
     * ‏بـLibreOffice وصُيِّر صورًا). ووضعُ الفاصل في آخر الـ`div` لم ينفع — الرقمُ لا
     * ‏يأتي هناك. فمكانُه هنا بالضبط، ملاصقًا لموضع الحقن.
     */
    ` · صفحة ` +
    // ‏نفس تصحيح الكشف المطبوع: الرمز المبهم مكانه داخل الـQR لا في سطرٍ يُقرأ بالعين.
    // ‏وما يُكتب بيدٍ هو رقم الشهادة، ويردّ حالة الاعتماد.
    (m.cert
      ? `<span style="float:left">${esc(`للتحقّق: ${m.cert.cert_number} على ${verifyHomeLabel()}`)}</span>`
      : "") +
    `</div>` +
    (stamp ? `<div style="text-align:left"><img src="${esc(stamp)}" alt="${esc(STAMP_ALT_AR)}" width="90" height="90" /></div>` : "");

  return { body: parts.join("\n"), header, footer };
}

function metaTable(m: ExportModel) {
  const rows: [string, string][] = [
    ["العميل", m.clientName ?? "—"],
    ["المشروع", m.projectName ?? "—"],
    ["رقم الطلب", m.requestSerial ?? "—"],
    ["تاريخ الإصدار", formatDate(m.report.approved_at ?? m.report.created_at)],
    ["التاريخ الهجري", formatHijri(m.report.approved_at ?? m.report.created_at)],
    ["الإصدار", String(m.report.version)],
  ];
  return `<table style="width:100%;border-collapse:collapse;margin:8px 0;font-size:12px">${rows
    .map(([k, v]) => `<tr><td style="border:1px solid #e2e5ed;padding:4px;color:#666">${esc(k)}</td><td style="border:1px solid #e2e5ed;padding:4px;font-weight:bold;color:#01122C">${esc(v)}</td></tr>`)
    .join("")}</table>`;
}

function sectionH(t: string) {
  return `<h2 style="background:#01122C;color:#C9A24B;padding:4px 8px;font-size:13px;margin:12px 0 6px">${esc(t)}</h2>`;
}

function fieldsTable(result: CalcResult, fields: "all" | string[]) {
  const rows = selectFields(result, fields).map((f) => {
    const tierB = f.trust === "B" ? ` <i style="color:#b45309">(${esc(TIER_B_LABEL_AR)})</i>` : "";
    return `<tr><td style="border:1px solid #e2e5ed;padding:4px">${esc(f.labelAr)}${tierB}</td><td style="border:1px solid #e2e5ed;padding:4px;text-align:left;font-weight:bold">${esc(fmt(f.value))}${f.value != null && f.unit ? ` ${esc(f.unit)}` : ""}</td></tr>`;
  }).join("");
  return `<table style="width:100%;border-collapse:collapse;font-size:12px">${rows}</table>`;
}

/**
 * ‏صورُ مخطّطات الفحص للمطبوع والمصدَّر، ومعها **تعليقٌ باسم كل مخطّط**.
 *
 * ‏كان التعليق أعلاه يقول «لا تُفرِّغ وثيقةً رسمية بصمت»، وكان `catch` وحده يحرسه — فلا
 * ‏يلتقط إلّا الاستثناء. أمّا الحالة الفعلية فكانت **قائمةً فارغة**: وحدةٌ بلا مخطّطٍ في
 * ‏السجلّ تُعيد `[]`، فيصير `join("")` نصًّا فارغًا، فتُطبع كتلةُ «رسم بياني» بلا شيءٍ
 * ‏إطلاقًا ولا كلمةَ تفسير. وقع ذلك على الكثافة الحقلية — أحد تقريرَي المالك الحقيقيَّين.
 */
function chartImgs(testKey: string, summary: Record<string, unknown>) {
  try {
    const charts = chartsFor(testKey, summary);
    if (charts.length) {
      return charts
        .map(({ def, option }) =>
          // ‏كلّ مخطّطٍ بارتفاعه المُعلن في السجلّ — مخطّطُ فئة التعرّض شريطٌ منخفض، ومقطعُ
          // ‏الجسّة عمودٌ طويل؛ ارتفاعٌ واحدٌ للجميع يمطّ أحدهما ويخنق الآخر.
          `<figure style="margin:6px 0"><img src="${optionToPngDataUrl(option, 900, def.height + 80)}" style="width:100%;max-width:640px" />` +
          `<figcaption style="font-size:11px;color:#666;text-align:center;margin-top:2px">${esc(def.titleAr)}</figcaption></figure>`,
        )
        .join("");
    }
    // ‏لا مخطّط: يُقال السبب صراحةً. غيابٌ معلَّلٌ خيرٌ من مساحةٍ بيضاء يظنّها القارئ عطبًا.
    const declared = NO_CHART_REASON[testKey as keyof typeof NO_CHART_REASON];
    logWarn("report_html.chart_none", { test_key: testKey, declared: Boolean(declared) });
    return failNote(
      declared
        ? `لا يتضمّن هذا الفحص مخطّطًا علميًّا — ${declared} أزل كتلة الرسم البياني من التقرير.`
        : "تعذّر رسم مخطّط لهذا الفحص من البيانات المُدخَلة — أكمل نقاط القياس أو أزل كتلة الرسم البياني.",
    );
  } catch (e) {
    // Never blank an official document silently — say the chart failed.
    logWarn("report_html.chart_render_failed", { test_key: testKey, error: e });
    return failNote("تعذّر توليد المخطط لهذا الاختبار.");
  }
}

/** Visible failure marker inside official exports — a silent "" hides missing content. */
function failNote(msg: string) {
  return `<p style="color:#c2410c;font-size:12px;border:1px dashed #f5b48a;padding:6px;background:#fff8f4">⚠ ${esc(msg)}</p>`;
}

function renderBlock(b: Block, m: ExportModel): string {
  switch (b.type) {
    case "cover":
      return `<div style="background:#01122C;color:#fff;text-align:center;padding:28px;border-radius:6px;margin:8px 0"><div style="color:#C9A24B;font-size:22px;font-weight:bold">${esc(b.titleAr)}</div>${b.subtitleAr ? `<div style="font-size:13px;margin-top:6px">${esc(b.subtitleAr)}</div>` : ""}${m.projectName ? `<div style="margin-top:8px">المشروع: ${esc(m.projectName)}</div>` : ""}${m.clientName ? `<div>العميل: ${esc(m.clientName)}</div>` : ""}</div>`;
    case "heading": {
      if (!b.textAr && !b.textEn) return "";
      const sz = b.level === 1 ? 18 : b.level === 2 ? 15 : 13;
      return `<h3 style="color:#01122C;font-size:${sz}px;margin:10px 0 4px">${esc(b.textAr)}${b.textEn ? ` <span style="color:#888;font-size:11px">${esc(b.textEn)}</span>` : ""}</h3>`;
    }
    case "richtext":
      return tiptapHasContent(b.doc) ? `<div style="font-size:12px;line-height:1.7">${renderTiptapToSafeHtml(b.doc)}</div>` : "";
    case "page_break":
      return `<div style="page-break-before:always"></div>`;
    case "test_results": {
      const r = m.resolveTest(b.test_id); const meta = m.testMeta.get(b.test_id);
      if (!r.ok) return sectionH(b.titleAr ?? `نتائج — ${meta ? testTitle(meta.test_key) : ""}`) + `<p style="color:#c2410c">${esc(r.error)}</p>`;
      let out = sectionH(b.titleAr ?? `نتائج — ${meta ? testTitle(meta.test_key) : ""}`) + fieldsTable(r.result, b.fields);
      if (b.showPassFail && r.result.passed != null) out += passFail(r.result.passed);
      return out;
    }
    case "test_chart": {
      const r = m.resolveTest(b.test_id); const meta = m.testMeta.get(b.test_id);
      if (!r.ok || !meta) return (b.titleAr ? sectionH(b.titleAr) : "") + failNote(!meta ? "مصدر المخطط غير متوفر — أزل هذه الكتلة أو أعد ربط الاختبار." : r.ok ? "" : r.error);
      return (b.titleAr ? sectionH(b.titleAr) : "") + chartImgs(meta.test_key, r.result.summary as Record<string, unknown>);
    }
    case "classification": {
      const r = m.resolveTest(b.test_id);
      if (!r.ok) return sectionH("التصنيف الهندسي للتربة") + failNote(r.error);
      const fs = r.result.fields.filter((f) => f.key === "uscs" || f.key === "aashto");
      if (!fs.length) return sectionH("التصنيف الهندسي للتربة") + failNote("لا يتضمن هذا الاختبار تصنيفًا — فعِّل خيار التصنيف في الحاسبة أو أزل هذه الكتلة.");
      return sectionH("التصنيف الهندسي للتربة") + `<table style="width:100%;border-collapse:collapse;font-size:12px">${fs.map((f) => `<tr><td style="border:1px solid #e2e5ed;padding:4px">${esc(f.labelAr)}</td><td style="border:1px solid #e2e5ed;padding:4px;font-weight:bold">${esc(fmt(f.value))}</td></tr>`).join("")}</table>`;
    }
    case "method_equation": {
      const meta = m.testMeta.get(b.test_id); if (!meta) return "";
      const eqs = equationsFor(meta.test_key); if (!eqs.length) return "";
      return sectionH(`الشروحات والمعادلات — ${testTitle(meta.test_key)}`) +
        `<table style="width:100%;border-collapse:collapse;font-size:12px">${eqs.map((e) => `<tr><td style="border:1px solid #e2e5ed;padding:4px;font-weight:bold">${esc(e.label)}</td><td style="border:1px solid #e2e5ed;padding:4px;font-family:monospace" dir="ltr">${esc(e.expr)}</td><td style="border:1px solid #e2e5ed;padding:4px;color:#888" dir="ltr">${esc(e.ref)}</td></tr>`).join("")}</table>`;
    }
    case "summary_table": {
      if (!b.test_ids.length) return "";
      const rows = b.test_ids.map((tid) => {
        const meta = m.testMeta.get(tid); const r = m.resolveTest(tid);
        const head = r.ok ? (r.result.fields.find((f) => f.certified && f.trust === "A") ?? r.result.fields[0]) : null;
        const headline = !r.ok ? "تعذّر الحساب — راجع الاختبار" : head ? `${head.labelAr}: ${fmt(head.value)}${head.value != null && head.unit ? ` ${head.unit}` : ""}` : "—";
        const pass = r.ok && r.result.passed != null ? (r.result.passed ? "✓" : "✗") : "—";
        return `<tr><td style="border:1px solid #e2e5ed;padding:4px">${esc(meta ? testTitle(meta.test_key) : "—")}</td><td style="border:1px solid #e2e5ed;padding:4px" dir="ltr">${esc(meta?.standard ?? "—")}</td><td style="border:1px solid #e2e5ed;padding:4px">${esc(headline)}</td><td style="border:1px solid #e2e5ed;padding:4px;text-align:center">${pass}</td></tr>`;
      }).join("");
      return sectionH(b.titleAr ?? "ملخّص نتائج الاختبارات") + `<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#01122C;color:#C9A24B"><th style="border:1px solid #999;padding:4px">الاختبار</th><th style="border:1px solid #999;padding:4px">المواصفة</th><th style="border:1px solid #999;padding:4px">النتيجة</th><th style="border:1px solid #999;padding:4px">المطابقة</th></tr>${rows}</table>`;
    }
    case "equipment_used": {
      const seen = new Set<string>(); const rows: ExportEq[] = [];
      for (const tid of b.test_ids) for (const e of m.equipmentByTest.get(tid) ?? []) if (!seen.has(e.code)) { seen.add(e.code); rows.push(e); }
      if (!rows.length) return "";
      return sectionH("الأجهزة المستخدمة ومعايرتها (ISO 17025)") + `<table style="width:100%;border-collapse:collapse;font-size:11px">${rows.map((e) => `<tr><td style="border:1px solid #e2e5ed;padding:3px;font-family:monospace">${esc(e.code)}</td><td style="border:1px solid #e2e5ed;padding:3px">${esc(e.name_ar)}</td><td style="border:1px solid #e2e5ed;padding:3px">${esc(EQUIPMENT_CATEGORY_AR[e.category] ?? e.category)}</td><td style="border:1px solid #e2e5ed;padding:3px">${esc(CAL_AT_DATE_AR[e.status])}${e.due_at ? ` — حتى ${esc(formatDate(e.due_at))}` : ""}</td></tr>`).join("")}</table>`;
    }
    case "special_soils": {
      const items: string[] = [];
      for (const tid of b.test_ids) {
        const r = m.resolveTest(tid);
        // A test that fails to resolve may be hiding a safety alert — flag it, don't skip it.
        if (!r.ok) { items.push("تعذّر حساب أحد الاختبارات المرتبطة — راجع مصدره قبل اعتماد التنبيهات."); continue; }
        for (const g of r.result.gates) if (g.severity !== "error" && SPECIAL_SOIL_RE.test(g.labelAr)) items.push(g.labelAr);
        for (const f of r.result.fields) if (f.key === "exposure") items.push(`${f.labelAr}: ${fmt(f.value)}`);
      }
      return sectionH("تنبيهات التربة الخاصة") + (items.length ? `<ul style="font-size:11px;color:#92400e">${items.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : `<p style="font-size:11px;color:#666">لا توجد تنبيهات.</p>`) + (b.notesAr ? `<p style="font-size:12px">${esc(b.notesAr)}</p>` : "") + `<p style="font-size:9px;color:#888">قيم استرشادية غير معتمدة — تُراجَع وفق SBC 303/304.</p>`;
    }
    case "manual_data_table": {
      if (!b.rows.length) return "";
      const thead = b.headers.length ? `<tr style="background:#01122C;color:#C9A24B">${b.headers.map((h) => `<th style="border:1px solid #999;padding:4px">${esc(h)}</th>`).join("")}</tr>` : "";
      const body = b.rows.map((row) => `<tr>${row.map((c) => `<td style="border:1px solid #e2e5ed;padding:4px">${esc(c)}</td>`).join("")}</tr>`).join("");
      return (b.titleAr ? sectionH(b.titleAr) : "") + `<table style="width:100%;border-collapse:collapse;font-size:12px">${thead}${body}</table>`;
    }
    case "custom_chart": {
      if (!b.categories.length || !b.series.length) return "";
      try { return (b.titleAr ? sectionH(b.titleAr) : "") + `<img src="${optionToPngDataUrl(customChartOption(b.chartType, b.categories, b.series))}" style="width:100%;max-width:640px" />`; } catch { return ""; }
    }
    case "borehole_log": {
      if (!b.strata.length && b.waterTableM == null) return "";
      const wt = b.waterTableM != null ? `<p style="font-size:12px">منسوب المياه الجوفية: <b>${esc(b.waterTableM)} م</b></p>` : "";
      const tbl = b.strata.length ? `<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="background:#01122C;color:#C9A24B"><th style="border:1px solid #999;padding:4px">من (م)</th><th style="border:1px solid #999;padding:4px">إلى (م)</th><th style="border:1px solid #999;padding:4px">وصف الطبقة</th><th style="border:1px solid #999;padding:4px">USCS</th></tr>${b.strata.map((s) => `<tr><td style="border:1px solid #e2e5ed;padding:4px;text-align:center">${esc(s.fromM)}</td><td style="border:1px solid #e2e5ed;padding:4px;text-align:center">${esc(s.toM)}</td><td style="border:1px solid #e2e5ed;padding:4px">${esc(s.descriptionAr)}</td><td style="border:1px solid #e2e5ed;padding:4px;text-align:center">${esc(s.uscs ?? "—")}</td></tr>`).join("")}</table>` : "";
      return sectionH(b.titleAr ?? "سجلّ الجسّة / المقطع الطبقي") + wt + tbl;
    }
    case "references": {
      // ‏نفس مصدر الشاشة بالضبط (`autoReferences`) — لا اشتقاقٌ ثانٍ هنا. عارضان
      // ‏يشتقّان الخريطة نفسها يتباعدان، وقد حدث ذلك في سجلّ المخطّطات.
      let items: { code: string; descAr?: string; roleAr?: string }[] = b.items;
      if (!items.length) {
        const keys: string[] = []; const applied: string[] = [];
        for (const bl of m.content.blocks) for (const tid of blockTestIds(bl)) {
          const meta = m.testMeta.get(tid);
          if (!meta) continue;
          keys.push(meta.test_key);
          if (meta.standard) applied.push(meta.standard);
        }
        items = autoReferences(keys, applied).map((r) => ({ code: r.code, descAr: r.titleAr, roleAr: r.roleAr }));
      }
      if (!items.length) return "";
      return sectionH("الأكواد المرجعية") + `<ul style="font-size:11px">${items.map((it) => `<li><b dir="ltr" style="white-space:nowrap">${esc(it.code)}</b>${it.descAr ? ` — ${esc(it.descAr)}` : ""}${it.roleAr ? ` <span style="color:#888">(${esc(it.roleAr)})</span>` : ""}</li>`).join("")}</ul>`;
    }
    case "image": {
      const uri = m.imageDataUris.get(b.path); if (!uri) return "";
      return `<div style="text-align:center;margin:8px 0"><img src="${uri}" style="width:${b.widthPct}%" />${b.captionAr ? `<div style="font-size:11px;color:#666">${esc(b.captionAr)}</div>` : ""}</div>`;
    }
    case "conclusion": {
      const has = tiptapHasContent(b.doc);
      if (!has && b.passed == null) return "";
      return sectionH("الاستنتاج والتوصية") + `<div style="font-size:12px;line-height:1.7">${has ? renderTiptapToSafeHtml(b.doc) : ""}${b.passed != null ? `<p style="font-weight:bold;color:${b.passed ? "#15803d" : "#b91c1c"}">${b.passed ? "النتيجة: مطابقة للمواصفة ✓" : "النتيجة: غير مطابقة للمواصفة ✗"}</p>` : ""}</div>`;
    }
    case "bearing_foundation": {
      const has = tiptapHasContent(b.doc); const p = b.presumptive;
      const hasP = p && (p.bearingKpa != null || p.settlementMm != null || p.note);
      if (!has && !hasP) return "";
      let out = sectionH("قدرة التحمّل والتوصيات الإنشائية");
      if (hasP) out += `<div style="background:#fffbeb;border:1px solid #fde68a;padding:8px;font-size:11px;color:#92400e"><b>قيم استرشادية (SBC 303 — غير معتمدة):</b>${p!.bearingKpa != null ? `<div>قدرة التحمّل المفترضة ≈ ${esc(p!.bearingKpa)} kPa</div>` : ""}${p!.settlementMm != null ? `<div>الهبوط المسموح ≈ ${esc(p!.settlementMm)} mm</div>` : ""}${p!.note ? `<div>${esc(p!.note)}</div>` : ""}</div>`;
      if (has) out += `<div style="font-size:12px;line-height:1.7">${renderTiptapToSafeHtml(b.doc)}</div>`;
      return out;
    }
    case "signatures": {
      const cell = (title: string, name: string | null) => `<td style="text-align:center;padding:16px 8px;font-size:11px"><div style="border-bottom:1px dashed #01122C;height:28px;margin-bottom:4px"></div><b>${esc(name ?? "— / قيد الإسناد")}</b><br><span style="color:#666">${esc(title)}</span></td>`;
      return `<table style="width:100%;margin-top:12px"><tr>${cell("الفني المنفّذ", m.actors.performed)}${cell("المهندس المراجع", m.actors.reviewed)}${cell("مدير الجودة", m.actors.approved)}</tr></table>`;
    }
    case "qr_serial": {
      if (!m.cert) return `<p style="font-size:11px;color:#c2410c">الرقم التسلسلي: ${esc(m.report.serial ?? "مسودة")} — يظهر ختم QR/الباركود بعد إصدار الشهادة.</p>`;
      return `<div style="text-align:center;margin-top:10px">${b.showBarcode && m.cert.barcode ? `<img src="${m.cert.barcode}" style="height:44px" /><br>` : ""}<img src="${m.cert.qr}" style="width:90px;height:90px" /><div style="font-family:monospace;font-size:10px">${esc(m.cert.cert_number)}</div></div>`;
    }
    default: return "";
  }
}

function passFail(passed: boolean) {
  return `<p style="font-weight:bold;color:${passed ? "#15803d" : "#b91c1c"};font-size:12px">${passed ? "مطابق للمواصفة المطلوبة ✓" : "غير مطابق للمواصفة المطلوبة ✗"}</p>`;
}

/**
 * ‏كتلة الاعتماد بصيغة HTML لتصدير Word — نفس محتوى `AccreditationBlock` المطبوع.
 * ‏والرمز لا يُدرج هنا: ملفّ Word يُعاد تحريره، وصورةُ اعتمادٍ في مستندٍ قابل للتعديل
 * ‏تُنقل إلى وثيقةٍ أخرى بنسخٍ ولصق. الرقم والنصّ يبقيان — وهما ما يُتحقَّق منه.
 */
function accreditationHtml(claim: Extract<AccreditationClaim, { ok: true }>): string {
  const rows = [
    `<b style="color:#01122C">معتمد من ${esc(claim.bodyLabelAr)} — شهادة رقم <span dir="ltr">${esc(claim.certNo)}</span></b>`,
    claim.name ? `الاسم في وثيقة النطاق: ${esc(claim.name)}` : "",
    claim.location ? `الموقع المعتمَد: ${esc(claim.location)}` : "",
    claim.statementAr ? `<i>${esc(claim.statementAr)}</i>` : "",
    claim.statementEn ? `<i dir="ltr">${esc(claim.statementEn)}</i>` : "",
    claim.communiqueUrl ? `<span dir="ltr">Joint ISO-ILAC-IAF Communiqué: ${esc(claim.communiqueUrl)}</span>` : "",
    claim.outOfScope.length
      ? `<b style="color:#9a3412">خارج نطاق الاعتماد: ${esc(claim.outOfScope.map((k) => testTitle(k)).join(" · "))} — النتائج المذكورة لها غير مشمولة بالاعتماد أعلاه.</b>`
      : "",
  ].filter(Boolean);
  return `<p style="font-size:9px;color:#555;border:1px solid #ccd;padding:6px;margin-top:8px">${rows.join("<br/>")}</p>`;
}

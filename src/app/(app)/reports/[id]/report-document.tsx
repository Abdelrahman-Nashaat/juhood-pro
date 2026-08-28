import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import type { CalcResult } from "@/lib/tests/types";
import {
  ROLE_LABELS_AR, EQUIPMENT_CATEGORY_AR, TEST_KEY_AR, REPORT_TYPE_AR,
  type AppRole, type CompanySettings, type Report, type ReportType, type TestKey,
} from "@/lib/types";
import { CAL_AT_DATE_AR, type CalAtDate } from "@/lib/equipment";
import { formatDate, formatHijri } from "@/lib/utils";
import { verifyHomeLabel } from "@/lib/cert/site-url";
import { renderTiptapToSafeHtml, tiptapHasContent } from "@/lib/reports/sanitize";
import { equationsFor } from "@/lib/reports/equations";
import { autoReferences } from "@/lib/reports/references";
import { selectFields, type ResolvedTest } from "@/lib/reports/resolve";
import type { Block, ReportContent, TiptapDoc } from "@/lib/reports/blocks";
import { blockTestIds } from "@/lib/reports/blocks";
import { TestReportChart } from "@/app/(app)/tests/[id]/report/report-chart";
import { CustomChart } from "@/components/reports/custom-chart";
import { LetterheadBand, LetterFooterBand, PaperClamp } from "@/components/company/letterhead";
import { AccreditationBlock, DecisionRuleNote } from "@/components/company/document-endorsements";
import { needsDecisionRule } from "@/lib/reports/decision-rule";
import type { AccreditationClaim } from "@/lib/company/accreditation";

export type ReportActor = { full_name: string; role: AppRole } | null;
/** `status` is the calibration verdict AT THE TEST DATE, not as of printing. */
export type EqUsed = { code: string; name_ar: string; category: string; status: CalAtDate; due_at: string | null };
export type TestMeta = { test_key: string; standard: string | null; sample_code: string | null };

export type ReportModel = {
  report: Report;
  content: ReportContent;
  company: Partial<CompanySettings>;
  clientName: string | null;
  projectName: string | null;
  requestSerial: string | null;
  actors: { performed: ReportActor; reviewed: ReportActor; approved: ReportActor };
  resolveTest: (id: string) => ResolvedTest;
  testMeta: Map<string, TestMeta>;
  equipmentByTest: Map<string, EqUsed[]>;
  signedUrls: Map<string, string>;         // image storage path → signed URL
  cert: { cert_number: string; verify_token: string; url?: string; qr: string | null; barcode: string | null } | null;
  /** ‏رمز تتبّع داخليّ للمسودّة — يظهر حين لا شهادة، ولا يدّعي اعتمادًا. */
  trackCode?: string | null;
  /**
   * ‏قرار ادّعاء الاعتماد لهذه الوثيقة — يُحسب في الصفحة لا هنا، فالمكوّن يعرض ولا يقرّر.
   * ‏اختياريّ لأن مسار تصدير DOCX يبني نموذجه بنفسه؛ وغيابُه يعني **لا ادّعاء**.
   */
  claim?: AccreditationClaim;
};

const SPECIAL_SOIL_RE = /سبخ|انتفاخ|انهيار|جبس|كبريتات|تآكل|كلوريد|عضوي/;

export function ReportDocument({ model }: { model: ReportModel }) {
  const { report, content, company: co, cert } = model;
  const isDraft = report.status !== "approved";

  /*
      ‏وثيقة A4 لا تخطيط شاشة: كشوف المختبر (قرص التحميل والكثافة الحقلية) جداول ذات عرض
      ‏أدنى لا يتقلّص إلى ٣٨٠px، وتقليصها يفسد مطابقتها لورقة المالك. فالوثيقة تُمرّر داخل
      ‏إطارها ولا تدفع الصفحة — وإلا انزاح شريط الأزرار معها خارج الشاشة. `print:overflow-visible`
      ‏لئلا يقصّ الإطار المحتوى عند الطباعة.
  */
  return (
    <div className="overflow-x-auto print:overflow-visible">
    <div id="report" data-print-root className="mx-auto max-w-[820px] rounded-lg border border-border bg-white p-8 shadow-sm print:border-0 print:shadow-none">
      <PaperClamp id="report" />
      {/* Single-column layout table: browsers repeat <thead>/<tfoot> at the top/bottom of EVERY
          printed page, which is what puts the branded header + serial footer on each A4 sheet
          (spec §4.1). On screen it renders as normal stacked flow. DOCX injects its own
          running header/footer separately. */}
      <table className="w-full">
        <thead>
          <tr>
            <td>
              <LetterheadBand company={co} />
            </td>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              {/* Title + serial */}
              <div className="mt-5 text-center">
                <p className="text-[11px] font-semibold text-gold-600">{REPORT_TYPE_AR[report.report_type as ReportType] ?? ""}</p>
                <h1 className="font-display text-xl font-bold text-navy">{report.title}</h1>
                <p className="mt-0.5 font-mono text-xs text-muted-foreground">{report.serial ?? "— مسودة بلا رقم —"}</p>
                {isDraft && <p className="mt-1 text-xs font-semibold text-orange-600">مسودة — غير معتمد بعد</p>}
              </div>

              {/* Meta grid */}
              <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-2 text-sm">
                <Meta label="العميل" value={model.clientName} />
                <Meta label="المشروع" value={model.projectName} />
                <Meta label="رقم الطلب" value={model.requestSerial} />
                <Meta label="تاريخ الإصدار (ميلادي)" value={formatDate(report.approved_at ?? report.created_at)} />
                <Meta label="التاريخ الهجري" value={formatHijri(report.approved_at ?? report.created_at)} />
                <Meta label="الإصدار" value={`${report.version}`} />
              </dl>

              {/* Blocks */}
              <div className="mt-4 space-y-4">
                {content.blocks.map((b) => (
                  <div key={b.id} className={b.type === "page_break" ? "page-break" : "block-avoid-break"}>
                    {renderBlock(b, model)}
                  </div>
                ))}
              </div>

              {/* ‏الإسنادان مرّةً واحدة في نهاية المتن — لا في `<tfoot>`: ذاك يتكرّر على
                  ‏كل صفحة، ونصُّ الاعتماد المنصوص عليه مطبوعًا خمس مرّات يصير ضجيجًا
                  ‏يُعلِّم القارئ تخطّيه، وهو عكس الغرض منه. */}
              <div className="block-avoid-break">
                {needsDecisionRule(...anyVerdicts(model)) && <DecisionRuleNote />}
                {model.claim && <AccreditationBlock claim={model.claim} />}
              </div>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td>
              <div className="report-footer mt-8 flex items-end justify-between border-t border-border pt-4">
                <div className="text-[11px] text-muted-foreground">
                  <p className="font-semibold text-gold-600">«{co.slogan_ar ?? "جودة نختبرها.. وثقة نبني عليها"}»</p>
                  {/* ‏هذا التذييل في `<tfoot>` أي **يتكرّر على كل صفحة** — فالرابط الكامل
                      ‏بالرمز المبهم كان يُطبع أربعين خانةً سداسية على كل ورقة من التقرير. */}
                  {cert ? (
                    <p className="mt-1 leading-5">
                      للتحقّق: امسح الرمز، أو أدخل{" "}
                      <bdi dir="ltr" className="whitespace-nowrap font-mono">{cert.cert_number}</bdi> على{" "}
                      <bdi dir="ltr" className="whitespace-nowrap font-mono">{verifyHomeLabel()}</bdi>
                    </p>
                  ) : (
                    <p className="mt-1">يصبح هذا التقرير قابلًا للتحقق العام بعد إصدار شهادة الاعتماد.</p>
                  )}
                </div>
                {/* ‏نهاية صريحة — ISO 17025 §7.8.2.1(b). ورقم التقرير صار في الشريط نفسه
                    ‏فيتكرّر على كل صفحة بدل أن يُطبع مرّةً في آخر ورقة. */}
                <p className="text-[10px] tracking-[0.3em] text-muted-foreground">— نهاية التقرير —</p>
              </div>
              {/* ‏شريط الورق الرسميّ — يتكرّر على كل صفحة، وفيه الختم أسفل اليسار كقالب المالك. */}
              <LetterFooterBand company={co} endorsed={!isDraft} docRef={report.serial} />
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
    </div>
  );
}

// ── Block dispatch ───────────────────────────────────────────────────────────
function renderBlock(b: Block, m: ReportModel) {
  switch (b.type) {
    case "cover": return <Cover titleAr={b.titleAr} subtitleAr={b.subtitleAr} m={m} />;
    case "heading": return <Heading level={b.level} textAr={b.textAr} textEn={b.textEn} />;
    case "richtext": return <SafeHtml doc={b.doc} />;
    case "page_break": return null;
    case "test_results": return <TestResults block={b} m={m} />;
    case "test_chart": return <TestChart block={b} m={m} />;
    case "classification": return <Classification block={b} m={m} />;
    case "method_equation": return <MethodEquation block={b} m={m} />;
    case "summary_table": return <SummaryTable block={b} m={m} />;
    case "equipment_used": return <EquipmentUsed block={b} m={m} />;
    case "special_soils": return <SpecialSoils block={b} m={m} />;
    case "manual_data_table": return <ManualTable block={b} />;
    case "custom_chart": return <CustomChartBlock block={b} />;
    case "borehole_log": return <BoreholeLog block={b} />;
    case "references": return <References block={b} m={m} />;
    case "image": return <ImageBlock block={b} m={m} />;
    case "conclusion": return <Conclusion doc={b.doc} passed={b.passed ?? null} />;
    case "bearing_foundation": return <BearingFoundation doc={b.doc} presumptive={b.presumptive} />;
    case "signatures": return <Signatures m={m} />;
    case "qr_serial": return <QrSerial block={b} m={m} />;
    default: return null;
  }
}

// ── Shared bits ──────────────────────────────────────────────────────────────
function Meta({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between border-b border-border/40 pb-1">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-navy">{value || "—"}</dd>
    </div>
  );
}
function SectionH({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 rounded bg-navy px-2.5 py-1 font-display text-sm font-bold text-gold">{children}</h2>;
}
function Warn({ children }: { children: React.ReactNode }) {
  return <p className="rounded border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-700">{children}</p>;
}
function testTitle(testKey: string) {
  return TEST_KEY_AR[testKey as TestKey] ?? testKey;
}

function Heading({ level, textAr, textEn }: { level: number; textAr: string; textEn?: string }) {
  if (!textAr && !textEn) return null;
  const cls = level === 1 ? "text-lg" : level === 2 ? "text-base" : "text-sm";
  return (
    <div className="mt-2">
      <h3 className={`font-display font-bold text-navy ${cls}`}>{textAr}</h3>
      {textEn && <p className="text-xs text-muted-foreground" dir="ltr">{textEn}</p>}
    </div>
  );
}

function SafeHtml({ doc }: { doc: TiptapDoc }) {
  if (!tiptapHasContent(doc)) return null;
  return <div className="prose-report text-sm leading-7 text-navy" dangerouslySetInnerHTML={{ __html: renderTiptapToSafeHtml(doc) }} />;
}

function Cover({ titleAr, subtitleAr, m }: { titleAr: string; subtitleAr?: string; m: ReportModel }) {
  return (
    <div className="rounded-lg border border-gold/40 bg-gradient-to-b from-navy to-navy/90 px-6 py-10 text-center text-white">
      <p className="font-display text-2xl font-bold text-gold">{titleAr}</p>
      {subtitleAr && <p className="mt-2 text-sm text-white/80">{subtitleAr}</p>}
      <div className="mx-auto mt-5 max-w-sm space-y-1 text-sm">
        {m.projectName && <p>المشروع: <span className="font-semibold text-gold-300">{m.projectName}</span></p>}
        {m.clientName && <p>العميل: <span className="font-semibold text-gold-300">{m.clientName}</span></p>}
      </div>
    </div>
  );
}

// ── Computed blocks (always recompute via resolveTest) ───────────────────────
function TestResults({ block, m }: { block: Extract<Block, { type: "test_results" }>; m: ReportModel }) {
  const r = m.resolveTest(block.test_id);
  const meta = m.testMeta.get(block.test_id);
  const title = block.titleAr ?? `نتائج — ${meta ? testTitle(meta.test_key) : ""}`;
  if (!r.ok) return <><SectionH>{title}</SectionH><Warn>{r.error}</Warn></>;
  const fields = selectFields(r.result, block.fields);

  return (
    <>
      <SectionH>{title}</SectionH>
      {block.layout === "cards" ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {fields.map((f) => (
            <div key={f.key} className="rounded border border-border bg-muted/40 p-2 text-center">
              <p className="text-[10px] text-muted-foreground">{f.labelAr}{f.trust === "B" && <TierB />}</p>
              <p className="font-mono text-base font-bold text-navy">{fmt(f.value)}{f.unit ? ` ${f.unit}` : ""}</p>
            </div>
          ))}
        </div>
      ) : (
        <table className="w-full border-collapse text-sm">
          <tbody>
            {fields.map((f) => (
              <tr key={f.key} className="border-b border-border/60">
                <td className="py-1.5 text-muted-foreground">{f.labelAr}{f.trust === "B" && <TierB />}</td>
                <td className="py-1.5 text-end font-semibold text-navy">{fmt(f.value)}{f.value != null && f.unit ? ` ${f.unit}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {block.showPassFail && r.result.passed != null && <PassFail passed={r.result.passed} />}
    </>
  );
}

function TestChart({ block, m }: { block: Extract<Block, { type: "test_chart" }>; m: ReportModel }) {
  const r = m.resolveTest(block.test_id);
  const meta = m.testMeta.get(block.test_id);
  if (!r.ok || !meta) return null;
  return (
    <div>
      {block.titleAr && <SectionH>{block.titleAr}</SectionH>}
      <TestReportChart testKey={meta.test_key} summary={r.result.summary as Record<string, unknown>} />
    </div>
  );
}

function Classification({ block, m }: { block: Extract<Block, { type: "classification" }>; m: ReportModel }) {
  const r = m.resolveTest(block.test_id);
  if (!r.ok) return null;
  const fields = r.result.fields.filter((f) => f.key === "uscs" || f.key === "aashto");
  if (!fields.length) return null;
  return (
    <>
      <SectionH>التصنيف الهندسي للتربة</SectionH>
      <div className="grid grid-cols-2 gap-3">
        {fields.map((f) => (
          <div key={f.key} className="rounded border border-border bg-muted/40 p-3 text-center">
            <p className="text-xs text-muted-foreground">{f.labelAr}</p>
            <p className="font-mono text-lg font-bold text-navy">{fmt(f.value)}</p>
          </div>
        ))}
      </div>
    </>
  );
}

function MethodEquation({ block, m }: { block: Extract<Block, { type: "method_equation" }>; m: ReportModel }) {
  const meta = m.testMeta.get(block.test_id);
  if (!meta) return null;
  const eqs = equationsFor(meta.test_key);
  const r = m.resolveTest(block.test_id);
  const citations = r.ok ? [...new Set(r.result.fields.map((f) => f.citation).filter(Boolean))] as string[] : [];
  if (!eqs.length && !citations.length) return null;
  return (
    <>
      <SectionH>الشروحات والمعادلات — {testTitle(meta.test_key)}</SectionH>
      <div className="space-y-1.5 rounded border border-blue-200 bg-blue-50/60 p-3">
        {eqs.map((e, i) => (
          <div key={i} className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <span className="min-w-[150px] font-semibold text-navy">{e.label}:</span>
            <span className="font-mono text-blue-900" dir="ltr">{e.expr}</span>
            <span className="text-[10px] text-muted-foreground" dir="ltr">[{e.ref}]</span>
          </div>
        ))}
      </div>
      {citations.length > 0 && (
        <p className="mt-2 text-[11px] text-muted-foreground">الأكواد المرجعية المعتمدة: {citations.join(" · ")}</p>
      )}
    </>
  );
}

function SummaryTable({ block, m }: { block: Extract<Block, { type: "summary_table" }>; m: ReportModel }) {
  if (!block.test_ids.length) return null;
  return (
    <>
      <SectionH>{block.titleAr ?? "ملخّص نتائج الاختبارات"}</SectionH>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-navy text-gold">
            <th className="border border-navy/40 px-2 py-1.5 text-start">الاختبار</th>
            <th className="border border-navy/40 px-2 py-1.5 text-start">المواصفة</th>
            <th className="border border-navy/40 px-2 py-1.5 text-start">النتيجة الرئيسية</th>
            <th className="border border-navy/40 px-2 py-1.5">المطابقة</th>
          </tr>
        </thead>
        <tbody>
          {block.test_ids.map((tid) => {
            const meta = m.testMeta.get(tid);
            const r = m.resolveTest(tid);
            const headline = r.ok ? headlineOf(r.result) : "—";
            const passed = r.ok ? r.result.passed : null;
            return (
              <tr key={tid} className="border-b border-border/60">
                <td className="border border-border px-2 py-1.5 font-medium text-navy">{meta ? testTitle(meta.test_key) : "—"}</td>
                <td className="border border-border px-2 py-1.5 font-mono text-xs text-muted-foreground">{meta?.standard ?? "—"}</td>
                <td className="border border-border px-2 py-1.5">{headline}</td>
                <td className="border border-border px-2 py-1.5 text-center">
                  {passed == null ? "—" : passed ? <span className="text-green-700">✓</span> : <span className="text-red-700">✗</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

function EquipmentUsed({ block, m }: { block: Extract<Block, { type: "equipment_used" }>; m: ReportModel }) {
  const seen = new Set<string>();
  const rows: EqUsed[] = [];
  for (const tid of block.test_ids) for (const e of m.equipmentByTest.get(tid) ?? []) {
    if (!seen.has(e.code)) { seen.add(e.code); rows.push(e); }
  }
  if (!rows.length) return null;
  return (
    <>
      <SectionH>الأجهزة المستخدمة ومعايرتها (ISO 17025)</SectionH>
      <table className="w-full border-collapse text-xs">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 text-start font-medium">الكود</th>
            <th className="py-1 text-start font-medium">الجهاز</th>
            <th className="py-1 text-start font-medium">الفئة</th>
            <th className="py-1 text-start font-medium">المعايرة</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((e) => (
            <tr key={e.code} className="border-b border-border/50">
              <td className="py-1 font-mono">{e.code}</td>
              <td className="py-1 text-navy">{e.name_ar}</td>
              <td className="py-1">{EQUIPMENT_CATEGORY_AR[e.category] ?? e.category}</td>
              <td className="py-1">{CAL_AT_DATE_AR[e.status]}{e.due_at ? ` — حتى ${formatDate(e.due_at)}` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function SpecialSoils({ block, m }: { block: Extract<Block, { type: "special_soils" }>; m: ReportModel }) {
  const items: string[] = [];
  for (const tid of block.test_ids) {
    const r = m.resolveTest(tid);
    if (!r.ok) continue;
    for (const g of r.result.gates) if (g.severity !== "error" && SPECIAL_SOIL_RE.test(g.labelAr)) items.push(g.labelAr);
    for (const f of r.result.fields) if (f.key === "exposure") items.push(`${f.labelAr}: ${fmt(f.value)}`);
  }
  return (
    <>
      <SectionH>تنبيهات التربة الخاصة (انتفاخية / انهيارية / سبخة)</SectionH>
      {items.length ? (
        <ul className="list-inside list-disc space-y-1 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          {items.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      ) : (
        <p className="text-xs text-muted-foreground">لا توجد تنبيهات تربة خاصة من نتائج الاختبارات المُدرجة.</p>
      )}
      {block.notesAr && <p className="mt-2 text-sm leading-7 text-navy">{block.notesAr}</p>}
      <p className="mt-1 text-[10px] text-muted-foreground">قيم استرشادية غير معتمدة — تُراجَع وفق SBC 303/304 الإصدار الحالي.</p>
    </>
  );
}

// ── Narrative blocks ─────────────────────────────────────────────────────────
function Conclusion({ doc, passed }: { doc: TiptapDoc; passed: boolean | null }) {
  const has = tiptapHasContent(doc);
  if (!has && passed == null) return null;
  const tone = passed == null ? "border-border bg-muted/40 text-navy" : passed ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-800";
  return (
    <>
      <SectionH>الاستنتاج والتوصية</SectionH>
      <div className={`rounded border p-3 text-sm leading-7 ${tone}`}>
        {has ? <div className="prose-report" dangerouslySetInnerHTML={{ __html: renderTiptapToSafeHtml(doc) }} /> : null}
        {passed != null && <p className="mt-1 font-semibold">{passed ? "النتيجة: مطابقة للمواصفة المطلوبة ✓" : "النتيجة: غير مطابقة للمواصفة المطلوبة ✗"}</p>}
      </div>
    </>
  );
}

function BearingFoundation({ doc, presumptive }: { doc: TiptapDoc; presumptive?: { bearingKpa?: number | null; settlementMm?: number | null; note?: string } }) {
  const has = tiptapHasContent(doc);
  const hasP = presumptive && (presumptive.bearingKpa != null || presumptive.settlementMm != null || presumptive.note);
  if (!has && !hasP) return null;
  return (
    <>
      <SectionH>قدرة التحمّل والتوصيات الإنشائية</SectionH>
      {hasP && (
        <div className="mb-2 rounded border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          <p className="font-semibold">قيم استرشادية (SBC 303 — غير معتمدة، تُراجَع وفق الإصدار الحالي):</p>
          {presumptive!.bearingKpa != null && <p>قدرة التحمّل المفترضة ≈ {presumptive!.bearingKpa} kPa</p>}
          {presumptive!.settlementMm != null && <p>الهبوط المسموح ≈ {presumptive!.settlementMm} mm</p>}
          {presumptive!.note && <p>{presumptive!.note}</p>}
        </div>
      )}
      {has && <div className="prose-report text-sm leading-7 text-navy" dangerouslySetInnerHTML={{ __html: renderTiptapToSafeHtml(doc) }} />}
    </>
  );
}

function ManualTable({ block }: { block: Extract<Block, { type: "manual_data_table" }> }) {
  if (!block.rows.length) return null;
  return (
    <>
      {block.titleAr && <SectionH>{block.titleAr}</SectionH>}
      <table className="w-full border-collapse text-sm">
        {block.headers.length > 0 && (
          <thead>
            <tr className="bg-navy text-gold">
              {block.headers.map((h, i) => <th key={i} className="border border-navy/40 px-2 py-1.5 text-start">{h}</th>)}
            </tr>
          </thead>
        )}
        <tbody>
          {block.rows.map((row, ri) => (
            <tr key={ri} className="border-b border-border/60">
              {row.map((c, ci) => <td key={ci} className="border border-border px-2 py-1.5">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function CustomChartBlock({ block }: { block: Extract<Block, { type: "custom_chart" }> }) {
  if (!block.categories.length || !block.series.length) return null;
  return (
    <div>
      {block.titleAr && <SectionH>{block.titleAr}</SectionH>}
      <CustomChart chartType={block.chartType} categories={block.categories} series={block.series} />
    </div>
  );
}

function BoreholeLog({ block }: { block: Extract<Block, { type: "borehole_log" }> }) {
  if (!block.strata.length && block.waterTableM == null) return null;
  return (
    <>
      <SectionH>{block.titleAr ?? "سجلّ الجسّة / المقطع الطبقي"}</SectionH>
      {block.waterTableM != null && <p className="mb-2 text-sm text-navy">منسوب المياه الجوفية: <span className="font-semibold">{block.waterTableM} م</span></p>}
      {block.strata.length > 0 && (
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-navy text-gold">
              <th className="border border-navy/40 px-2 py-1.5">من (م)</th>
              <th className="border border-navy/40 px-2 py-1.5">إلى (م)</th>
              <th className="border border-navy/40 px-2 py-1.5 text-start">وصف الطبقة</th>
              <th className="border border-navy/40 px-2 py-1.5">USCS</th>
            </tr>
          </thead>
          <tbody>
            {block.strata.map((s, i) => (
              <tr key={i} className="border-b border-border/60">
                <td className="border border-border px-2 py-1.5 text-center">{s.fromM}</td>
                <td className="border border-border px-2 py-1.5 text-center">{s.toM}</td>
                <td className="border border-border px-2 py-1.5">{s.descriptionAr}</td>
                <td className="border border-border px-2 py-1.5 text-center font-mono">{s.uscs ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}

function References({ block, m }: { block: Extract<Block, { type: "references" }>; m: ReportModel }) {
  // ‏قائمةٌ كُتبت باليد تسبق التلقائية. وإلّا: سجلُّ `references.ts` — لا مجموعةُ
  // ‏نصوص `ref` من المعادلات، فتلك كانت تطبع المعيار نفسه ثلاثة أسطر بلا وصف.
  let items: { code: string; descAr?: string; roleAr?: string }[] = block.items;
  if (!items.length) {
    const keys: string[] = [];
    const applied: string[] = [];
    for (const b of m.content.blocks) for (const tid of blockTestIds(b)) {
      const meta = m.testMeta.get(tid);
      if (!meta) continue;
      keys.push(meta.test_key);
      if (meta.standard) applied.push(meta.standard);
    }
    items = autoReferences(keys, applied).map((r) => ({ code: r.code, descAr: r.titleAr, roleAr: r.roleAr }));
  }
  if (!items.length) return null;
  return (
    <>
      <SectionH>الأكواد المرجعية</SectionH>
      <ul className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-2">
        {items.map((it, i) => (
          <li key={i} className="flex gap-2">
            {/* ‏`whitespace-nowrap`: بلا هذا يُكسر رمزُ المعيار سطرين على الورق —
                «ASTM» ثمّ «D698» — ورمزٌ مقطوعٌ في وثيقةٍ تُسلَّم لا يُقرأ رمزًا. */}
            <span className="shrink-0 whitespace-nowrap font-mono font-semibold text-gold-600" dir="ltr">{it.code}</span>
            {it.descAr && <span className="text-muted-foreground">— {it.descAr}</span>}
            {it.roleAr && <span className="whitespace-nowrap text-[10px] text-muted-foreground/70">({it.roleAr})</span>}
          </li>
        ))}
      </ul>
    </>
  );
}

function ImageBlock({ block, m }: { block: Extract<Block, { type: "image" }>; m: ReportModel }) {
  const url = m.signedUrls.get(block.path);
  if (!url) return null;
  return (
    <figure className="text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt={block.captionAr ?? ""} style={{ width: `${block.widthPct}%` }} className="mx-auto rounded border border-border" />
      {block.captionAr && <figcaption className="mt-1 text-xs text-muted-foreground">{block.captionAr}</figcaption>}
    </figure>
  );
}

function Signatures({ m }: { m: ReportModel }) {
  const sig = (a: ReportActor, fallbackRole: string) => ({
    name: a?.full_name ?? "— / قيد الإسناد",
    role: a ? ROLE_LABELS_AR[a.role] : fallbackRole,
  });
  const rows = [
    { title: "الفني المنفّذ", ...sig(m.actors.performed, "فني") },
    { title: "المهندس المراجع", ...sig(m.actors.reviewed, "مهندس") },
    { title: "مدير الجودة", ...sig(m.actors.approved, "مدير الجودة") },
  ];
  return (
    <div className="mt-4 grid grid-cols-3 gap-4">
      {rows.map((s) => (
        <div key={s.title} className="text-center">
          <div className="mb-1 h-10 border-b border-dashed border-navy/40" />
          <p className="text-xs font-semibold text-navy">{s.name}</p>
          <p className="text-[10px] text-muted-foreground">{s.title}</p>
        </div>
      ))}
    </div>
  );
}

function QrSerial({ block, m }: { block: Extract<Block, { type: "qr_serial" }>; m: ReportModel }) {
  const { cert, report } = m;
  return (
    /* ‏`flex-wrap` و`shrink-0` على الرمز — لا زينة.
       ‏قِيست الورقة المطبوعة فخرج الـQR عند `x=2pt` من حافّة الورقة، **مقصوصًا من يساره
       ‏ومعه نقشُ التموضع السفليّ**، فلم يفكّه فاكٌّ أصلًا: رمزٌ مطبوع لا يُمسح. والسبب
       ‏أن الباركود يخرج بعرض 191pt (‏`includetext` ونصّ من ثماني عشرة خانة)، وصفٌّ
       ‏`justify-between` بلا التفاف يدفع أوّل عناصره خارج الإطار، و`overflow:hidden`
       ‏على الوثيقة يقصّه بصمت. والـQR هو ما لا يجوز أن يُقصّ: الباركود يُقرأ بالعين
       ‏لأن رقمه مطبوع تحته، والمربّع لا بديل عنه.
       ‏ولم يره أيُّ فحصٍ سابق لأن القياس كان على `document.body` لا على جذر الوثيقة. */
    <div className="flex flex-wrap items-end justify-between gap-3 rounded border border-border bg-muted/30 p-3">
      <div className="min-w-0 text-xs">
        <p className="font-semibold text-navy">الرقم التسلسلي</p>
        <p className="font-mono text-muted-foreground">{report.serial ?? "— مسودة —"}</p>
        {!cert && (
          <div className="mt-1 flex items-center gap-2">
            {m.trackCode && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={m.trackCode} alt={`رمز تتبّع داخليّ للتقرير ${report.serial ?? ""}`} width={44} height={44} />
            )}
            <p className="text-[10px] leading-4 text-orange-600">
              رمز تتبّع داخليّ — <strong>هذا التقرير غير معتمد بعد</strong>.
              <br />
              يظهر ختم التحقّق العام بعد إصدار شهادة الاعتماد.
            </p>
          </div>
        )}
      </div>
      {cert && (
        <div className="flex min-w-0 max-w-full flex-wrap items-center justify-end gap-4">
          {block.showBarcode && cert.barcode && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={cert.barcode} alt="الباركود" className="h-12 min-w-0 max-w-full shrink object-contain" />
          )}
          {cert.qr && (
            <div className="shrink-0 text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={cert.qr} data-verify-url={cert.url} alt={`رمز QR للتحقّق من الشهادة ${cert.cert_number}`} width={92} height={92} />
              <p className="mt-0.5 text-[9px] font-semibold text-navy">امسح للتحقّق</p>
              <p className="font-mono text-[9px] text-muted-foreground">{cert.cert_number}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── helpers ──────────────────────────────────────────────────────────────────
function TierB() {
  return <span className="ms-2 rounded bg-orange-100 px-1 py-0.5 text-[9px] text-orange-700">{TIER_B_LABEL_AR}</span>;
}
function PassFail({ passed }: { passed: boolean }) {
  return (
    <p className={`mt-3 inline-block rounded px-2 py-1 text-sm font-semibold ${passed ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>
      {passed ? "مطابق للمواصفة المطلوبة ✓" : "غير مطابق للمواصفة المطلوبة ✗"}
    </p>
  );
}
function fmt(v: number | string | null): string {
  if (v == null) return "—";
  return typeof v === "number" ? String(v) : v;
}
function headlineOf(result: CalcResult): string {
  const f = result.fields.find((x) => x.certified && x.trust === "A") ?? result.fields[0];
  if (!f) return "—";
  return `${f.labelAr}: ${fmt(f.value)}${f.value != null && f.unit ? ` ${f.unit}` : ""}`;
}

/**
 * ‏أحكامُ المطابقة الواردة في هذه الوثيقة — تُجمع لتقرير ما إذا كان سطر قاعدة القرار
 * ‏لازمًا. و`§7.8.6` يعلّق الشرط على **وجود حكم**، فوثيقةٌ عرضٌ محضٌ لا تحمل السطر.
 */
function anyVerdicts(model: ReportModel): (boolean | null | undefined)[] {
  const out: (boolean | null | undefined)[] = [];
  for (const b of model.content.blocks) {
    for (const id of blockTestIds(b)) {
      const r = model.resolveTest(id);
      if (r.ok) out.push(r.result.passed);
    }
  }
  return out;
}

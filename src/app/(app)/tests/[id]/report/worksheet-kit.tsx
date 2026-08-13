import type { ReactNode } from "react";

/**
 * نحو الكشف — مستخلص من ورقتَي المختبر اللتين أصدرهما جهود برو فعلًا ورفض المالك ما دونهما:
 * `_spec_source/real_reports/2026-07-13_field-density_3rd-layer_alkuhaili.pdf`
 * `_spec_source/real_reports/2026-07-13_plate-load_JHDPRO-26-7-004_alamri.pdf`
 *
 * القواعد الستّ التي تشترك فيها الورقتان، وهي ما يجعل الورقة «كشف مختبر» لا «تقرير برنامج»:
 *  ١) إطار واحد محدَّد بحدّ سميك، وعنوان الفحص بالإنجليزية داخل شريط، والمواصفة تحته.
 *  ٢) ترويسة: المشروع/العميل · الموقع · وصف العمل — مع تاريخ الفحص ورمز العينة على اليمين.
 *  ٣) **عمود لكل نقطة أو مرحلة**، والصفوف هي القراءات: الخام أولًا ثم المشتقّ منها بالترتيب
 *     الذي يحسب به الفني — لا جدول «نتيجة نهائية» فقط. هذا جوهر ما ينظر إليه المهندس.
 *  ٤) صندوق مرجعي عند اللزوم (كتلة بروكتور المرجعية في كشف الكثافة مثلًا).
 *  ٥) كتلة ملاحظات تنصّ على **حدّ المواصفة** ثم جملة المطابقة الصريحة.
 *  ٦) شريط تواقيع بالأدوار الفعلية (نفّذ / راجع / اعتمد).
 *
 * كل كشف في هذا المجلد يُبنى من هذه القطع، فتخرج الفحوص التسعة بورقة واحدة متسقة.
 */

export const th = "border border-navy/50 bg-muted/60 p-1.5 text-start align-middle";
export const thc = "border border-navy/50 bg-muted/60 p-1.5 text-center align-middle";
export const td = "border border-navy/40 p-1.5 text-center font-mono";
/** صفّ لا ينقسم عبر صفحتين عند الطباعة — رقمٌ منفصلٌ عن تسميته لا يُقرأ. */
export const trPrint = "break-inside-avoid";

export const fmtN = (v: number | string | null | undefined) => (v == null || v === "" ? "—" : String(v));

/** كل صفٍّ يحمل اسمه بالإنجليزية (كما في ورقة المختبر) وبالعربية تحته. */
export function RowLabel({ en, ar }: { en: string; ar: string }) {
  return (
    <>
      <span className="block text-[10px] font-bold leading-4 text-navy" dir="ltr">{en}</span>
      <span className="block text-[10px] leading-4 text-muted-foreground">{ar}</span>
    </>
  );
}

/** السياق المشترك الذي تستقبله كل الكشوف — يأتي كله من صفحة التقرير. */
export type WorksheetCtx = {
  clientName?: string | null;
  projectName?: string | null;
  location?: string | null;
  description?: string | null;
  sampleCode?: string | null;
  performedDate?: string | null;
  testNo?: string | null;
  standard?: string | null;
  passed?: boolean | null;
};

export type WorksheetProps = {
  /** ناتج runTestCalc — المصدر الوحيد لأي قيمة محسوبة. */
  summary: Record<string, unknown>;
  /** المدخلات الخام كما حفظها الفني — تُطبع القراءات منها كما هي على الورقة. */
  raw: Record<string, unknown> | null;
  ctx: WorksheetCtx;
};

/** الإطار: شريط العنوان + سطر المواصفة + الحدّ السميك. */
export function WorksheetFrame({
  titleEn, standard, children,
}: {
  titleEn: string;
  standard?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="mt-5">
      <div className="border-2 border-navy">
        <p className="border-b-2 border-navy bg-navy p-1.5 text-center text-sm font-bold text-white" dir="ltr">
          {titleEn}
        </p>
        {standard && (
          <p className="border-b border-navy/50 p-1 text-center text-[11px] font-semibold text-navy" dir="ltr">
            {standard}
          </p>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * عرض عمود التسميات. الترويسة والجدول جدولان منفصلان، فبلا `table-fixed` وcolgroup موحّدين
 * يوزّع المتصفح العرض لكلٍّ على حدة فتنزاح خانات الترويسة عن أعمدة البيانات تحتها.
 */
const LABEL_W = "32%";

function Cols({ cols }: { cols: number }) {
  return (
    <colgroup>
      <col style={{ width: LABEL_W }} />
      {Array.from({ length: cols }, (_, i) => <col key={i} />)}
    </colgroup>
  );
}

/** ترويسة الورقة: المشروع/الموقع/الوصف، وتاريخ الفحص ورمز العينة في الطرف المقابل. */
export function WorksheetHeader({ ctx, cols }: { ctx: WorksheetCtx; cols: number }) {
  const span = Math.max(cols - 1, 1);
  return (
    <table className="w-full table-fixed border-collapse text-[11px]">
      <Cols cols={cols} />
      <tbody>
        <tr>
          <th className={th}><RowLabel en="PROJECT" ar="المشروع / العميل" /></th>
          <td className="border border-navy/40 p-1.5 text-center font-semibold" colSpan={span}>
            {ctx.projectName ?? ctx.clientName ?? "—"}
          </td>
          <td className="border border-navy/40 p-1.5 text-center text-[10px]">
            <span className="block font-bold" dir="ltr">DATE TESTED</span>
            <span dir="ltr">{ctx.performedDate ?? "—"}</span>
          </td>
        </tr>
        <tr>
          <th className={th}><RowLabel en="LOCATION" ar="الموقع" /></th>
          <td className="border border-navy/40 p-1.5 text-center" colSpan={span}>{ctx.location ?? "—"}</td>
          <td className="border border-navy/40 p-1.5 text-center text-[10px]">
            <span className="block font-bold" dir="ltr">SAMPLE</span>
            <span dir="ltr">{ctx.sampleCode ?? ctx.testNo ?? "—"}</span>
          </td>
        </tr>
        {ctx.description && (
          <tr>
            <th className={th}><RowLabel en="DESCRIPTION" ar="وصف العمل" /></th>
            <td className="border border-navy/40 p-1.5 text-center font-semibold" colSpan={cols}>{ctx.description}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

/**
 * جدول «عمود لكل نقطة». تُمرَّر الصفوف كوصف بيانات لا كـJSX حتى يبقى كل كشف قائمةَ صفوف
 * مقروءة تُقارَن سطرًا بسطر بورقة المختبر.
 */
export type SheetRow = {
  en: string;
  ar: string;
  /** القيمة لكل عمود، بترتيب الأعمدة. */
  values: (number | string | null | undefined)[];
  bold?: boolean;
  /** صفّ عنوان فاصل داخل الجدول (بلا قيم). */
  section?: boolean;
};

export function ColumnSheet({
  headEn, headAr, columns, rows,
}: {
  headEn: string;
  headAr: string;
  /** عناوين الأعمدة (رقم النقطة / المرحلة). */
  columns: string[];
  rows: SheetRow[];
}) {
  return (
    <table className="w-full table-fixed border-collapse text-[11px]">
      <Cols cols={columns.length} />
      <thead>
        <tr>
          <th className={th}><RowLabel en={headEn} ar={headAr} /></th>
          {columns.map((c, i) => (
            <th key={i} className={`${thc} font-bold`} dir="ltr">{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, ri) =>
          r.section ? (
            <tr key={ri}>
              {/*
                الفاصل بين العربية والإنجليزية مسافة صريحة داخل <bdi> لا هامش منطقي:
                `ms-*` يُحلّ باتجاه العنصر نفسه، وdir="ltr" هنا يجعل بدايته يساره — فيقع
                الهامش في الجهة الخطأ داخل فقرة عربية فيلتصق النصّان. نفس العلّة أُصلحت
                من قبل في سجلّ الجسّة (cf16756).
              */}
              <th colSpan={columns.length + 1} className="border border-navy/50 bg-navy/5 p-1 text-start text-[10px] font-bold text-navy">
                {r.ar}
                {" — "}
                <bdi className="font-normal text-muted-foreground">{r.en}</bdi>
              </th>
            </tr>
          ) : (
            <tr key={ri} className={trPrint}>
              <th scope="row" className={th}><RowLabel en={r.en} ar={r.ar} /></th>
              {columns.map((_, ci) => (
                <td key={ci} className={`${td} ${r.bold ? "font-bold text-navy" : ""}`} dir="ltr">
                  {fmtN(r.values[ci])}
                </td>
              ))}
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

/** جدول «مفتاح ← قيمة» للفحوص التي لا تُنظَّم بأعمدة (الكيميائي مثلًا). */
export function KeyValueSheet({ rows }: { rows: { en: string; ar: string; value: string | number | null | undefined; unit?: string; bold?: boolean }[] }) {
  return (
    <table className="w-full border-collapse text-[11px]">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={trPrint}>
            <th scope="row" className={`${th} w-[55%]`}><RowLabel en={r.en} ar={r.ar} /></th>
            <td className={`${td} ${r.bold ? "font-bold text-navy" : ""}`} dir="ltr">
              {fmtN(r.value)}{r.value != null && r.value !== "" && r.unit ? ` ${r.unit}` : ""}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** صندوق مرجعي (مثل كتلة بروكتور أسفل كشف الكثافة الحقلية). */
export function RefBlock({ title, items }: { title: string; items: { label: string; value: string | number | null | undefined; unit?: string }[] }) {
  return (
    <div className="border-t-2 border-navy p-2 text-[11px] break-inside-avoid">
      <p className="font-bold text-navy" dir="ltr">{title}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {items.map((it, i) => (
          <p key={i} dir="ltr">
            <span className="font-semibold">{it.label}</span> = {fmtN(it.value)}{it.value != null && it.unit ? ` ${it.unit}` : ""}
          </p>
        ))}
      </div>
    </div>
  );
}

/**
 * كتلة الملاحظات: حدود المواصفة أولًا ثم جملة المطابقة — بنفس ترتيب ورقة الكحيلي
 * («Specified Minimum Compaction % = 95.0» ثم «Test results comply the specifications»).
 * الحكم يُمرَّر محسوبًا؛ لا تُستنتج المطابقة هنا أبدًا.
 */
export function RemarksBlock({
  lines, passed, extra,
}: {
  lines: string[];
  passed?: boolean | null;
  extra?: ReactNode;
}) {
  if (!lines.length && passed == null && !extra) return null;
  return (
    <div className="border-t border-navy/50 p-2 text-[11px] leading-5 break-inside-avoid">
      <p className="font-bold text-navy">Remarks / الملاحظات:</p>
      {lines.map((l, i) => (
        <p key={i} dir="ltr">{l}</p>
      ))}
      {extra}
      {passed != null && (
        <p className={`font-bold ${passed ? "text-green-700" : "text-red-700"}`}>
          {passed
            ? "Test results comply with the specifications. — النتائج مطابقة للمواصفات."
            : "Test results DO NOT comply with the specifications. — النتائج غير مطابقة للمواصفات."}
        </p>
      )}
    </div>
  );
}

/** قراءة رقم من JSON خام بأمان — المدخلات مُتحقَّق منها عند الحفظ، لكن الشكل هنا فضفاض. */
export function n(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
export function s(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
export function arr(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [];
}

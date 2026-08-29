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

/*
 * ‏كثافةُ الصفّ — مقيسةٌ على ورقة المالك لا مُقدَّرة.
 * ‏`python scripts/compare-owner-paper.py` يقرأ الورقتين ويطبع الفرق. عند القياس كان
 * ‏صفُّنا **9.8مم** وصفُّه **5.5مم**: ١٫٨ ضعفًا، فثلاثُ ورقاتٍ حيث له ورقة.
 * ‏والسبب كان هنا حرفيًّا: `RowLabel` سطران بـ`leading-4` (32px) + `p-1.5` (12px) = 44px.
 * ‏فالحشو الرأسيّ 1px والسطران `leading-[1.05]` ⇒ ‎≈20.8px = 5.5مم، وهو صفُّه بعينه.
 * ‏والأفقيّ يبقى 1.5 لأن الالتصاق الجانبيّ هو ما يُتعب العين في جدولٍ بأربعة أعمدة.
 */
export const th = "border border-navy/50 bg-muted/60 px-1.5 py-px text-start align-middle";
export const thc = "border border-navy/50 bg-muted/60 px-1.5 py-px text-center align-middle";
/* ‏`leading-[1.15]`: خليّةُ القيمة سطرٌ واحد، و`leading-normal` (1.5) يضيف نصفَ سطرٍ
   ‏فارغٍ تحتها. عند القياس كان صفُّ قرص التحميل 5.0مم وصفُّه 3.4مم — والفرقُ هذا. */
export const td = "border border-navy/40 px-1.5 py-px text-center font-mono leading-[1.15]";
/**
 * ‏خاناتٌ عشرية مستنتَجة من **وحدة** التسمية حين لا تُصرَّح.
 * ‏البديل كان ضبط `dp` على نحو مئة صفٍّ في تسعة كشوف يدويًّا — وصفٌّ واحد يُنسى يعيد
 * ‏العطب. والوحدة مكتوبةٌ في التسمية أصلًا («(GM/CM3)»)، فهي المصدر الطبيعيّ للقرار.
 * ‏والتصريح يعلو على الاستنتاج: كشفُ الكثافة يطبع أوزانه صحيحةً كورقة المالك.
 */
export function dpFromLabel(en: string): number | undefined {
  if (/\(GM\/CM3\)/i.test(en)) return 3;   // ‏كثافات — ورقته: 1.739
  if (/\(CM3\)/i.test(en)) return 1;        // ‏حجوم — ورقته: 1210.8
  if (/\(%\)/.test(en)) return 1;           // ‏نسب — ورقته: 4.0 و96.6
  if (/\(GM\)/i.test(en)) return 1;         // ‏أوزان علب الرطوبة — ورقته: 129.6
  if (/\(MM\)/i.test(en)) return 2;         // ‏هبوط قرص التحميل
  // ‏«m²» بحرفٍ مرفوع: «KN/M2» لم يكن يطابق «kN/m²» أبدًا — قاعدةٌ لا تُطلق.
  if (/\(KN\)|\(KN\/M[2²]\)|\(KPA\)|\(MPA\)/i.test(en)) return 1;
  return undefined;
}

/** صفّ لا ينقسم عبر صفحتين عند الطباعة — رقمٌ منفصلٌ عن تسميته لا يُقرأ. */
export const trPrint = "break-inside-avoid";

/**
 * ‏تنسيق قيمة الخانة، و`dp` هي **دقّةُ التبليغ** لهذه الكمّية: تُكمِل الأصفار الناقصة
 * ‏وتُقرِّب ما زاد عليها.
 *
 * ‏ورقةُ المالك تطبع `4.0` و`1.80` و`97.0`، و`String(97.0)` يحذف الصفر — وحذفُ الصفر
 * ‏العشريّ في كشف مختبر **يمحو دقّة القياس**: `1.8` تعني «قيست لخانةٍ واحدة» و`1.80`
 * ‏تعني خانتين. والقيمة غير الرقمية (رقم العلبة «B-1») تمرّ كما هي.
 *
 * ‏**وجرّبتُ جعلها حدًّا أدنى لا سقفًا فكان خطأً — ورجعتُ عنه بالقياس.** الدافع كان
 * ‏صحيحًا: كشفُ الكيميائي طبع كلوريدًا `0.1` والقيمةُ المعتمدة تحته `0.15`. لكنّ
 * ‏العلاج كان عامًّا فأصاب غيرَ موضعه — عمودُ «CORRECTED STRESS (MPA)» في كشف CBR صار
 * ‏يطبع `3.3592` و`4.4444` بجانب `6.9` و`10.3`، لأن الوحدة تُبقي أربعَ خاناتٍ
 * ‏**للمنحنى** لا للورقة. رُئي بطباعة الكشوف التسعة كلِّها (`print-all-worksheets.mjs`).
 *
 * ‏فالقاعدة: **دقّةُ التبليغ خاصّةٌ بالكمّية لا بوحدتها.** و`dpFromLabel` تخمينٌ من
 * ‏الوحدة يصلح لكشوف التربة ولا يصلح للكيميائي (عتباتُ `ACI 318-19` بخانتين)، فالكشفُ
 * ‏الذي تختلف دقّتُه يُصرِّح بها في صفوفه — والتصريحُ يعلو على التخمين.
 */
export const fmtN = (v: number | string | null | undefined, dp?: number) => {
  if (v == null || v === "") return "—";
  if (dp != null && typeof v === "number" && Number.isFinite(v)) return v.toFixed(dp);
  return String(v);
};



/**
 * ‏خليّةُ رقمٍ في **جدولٍ مكتوبٍ بيده** — تشتقّ الخانات من تسمية عمودها كما تفعل
 * ‏`ColumnSheet` و`KeyValueSheet` و`RefBlock`.
 *
 * ‏ثلاثةُ كشوفٍ (المناخل · CBR · SPT) تكتب جداولها بأنفسها وكانت تنادي `fmtN` **بلا
 * ‏خانات**، فتطبع ما تعطيه الوحدةُ خامًا: عمودُ «CORRECTED STRESS (MPA)» في كشف CBR
 * ‏يطبع `3.3592` و`4.4444` بجانب `6.9` و`10.3` — لأنّ الوحدة تحتفظ بأربع خاناتٍ
 * ‏لرسم المنحنى. وهي رابعُ نسخةٍ من «كيف يُنسَّق رقمٌ على الكشف»، والنسخةُ التي لا
 * ‏تمرّر شيئًا هي التي شذّت.
 */
export function NumCell({
  en, value, dp, bold, className,
}: {
  en: string;
  value: number | string | null | undefined;
  dp?: number;
  bold?: boolean;
  className?: string;
}) {
  return (
    <td className={`${td} ${bold ? "font-bold text-navy" : ""} ${className ?? ""}`} dir="ltr">
      {fmtN(value, dp ?? dpFromLabel(en))}
    </td>
  );
}

/**
 * ‏كل صفٍّ يحمل اسمه بالإنجليزية (كما في ورقة المختبر) وبالعربية تحته.
 *
 * ‏السطران يبقيان: ورقةُ المالك إنجليزيّةُ التسميات وحدها، وإسقاطُ العربية يطابق ورقته
 * ‏ويخالف هويّة النظام — ولم يطلبه أحد. الذي تغيّر **الارتفاع** لا اللغة: من 16px+16px
 * ‏إلى 9px+8px بـ`leading-[1.05]`، وهو ما يردّ الصفَّ إلى 5.5مم.
 * ‏و`dir` مصرَّحٌ على كلٍّ: الإطار كلّه صار LTR كورقته، فسطرٌ عربيٌّ بلا تصريح يُحاذى
 * ‏يسارًا وتنقلب نقطتُه إلى أوّله.
 */
export function RowLabel({ en, ar }: { en: string; ar: string }) {
  return (
    <>
      <span className="block text-[9px] font-bold leading-[1.05] text-navy" dir="ltr">{en}</span>
      <span className="block text-[8px] leading-[1.05] text-muted-foreground" dir="rtl">{ar}</span>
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
    <div className="mt-3">
      {/*
        ‏`dir="ltr"` على الإطار كلّه — وهو أظهرُ فرقٍ بين ورقتنا وورقته ولم أكن أراه:
        ‏كشفُه يُقرأ يسارًا←يمينًا (التسميات يسارًا، النقاط 1·2·3)، وكشفُنا كان مرآتَه
        ‏(التسميات يمينًا، والنقاط تُطبع 3·2·1). نموذجٌ بتسمياتٍ إنجليزية وأرقامٍ ومواصفةٍ
        ‏ASTM معكوسٌ في المرآة هو ما يجعله «لا يشبه ورقة مختبر».
        ‏والانقلاب محصورٌ في الإطار وحده: بقيّة التقرير عربيّةٌ RTL كما هي.
      */}
      <div className="border-2 border-navy" dir="ltr">
        <p className="border-b-2 border-navy bg-navy py-1 text-center text-[13px] font-bold text-white" dir="ltr">
          {titleEn}
        </p>
        {standard && (
          <p className="border-b border-navy/50 py-0.5 text-center text-[10px] font-semibold text-navy" dir="ltr">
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
/* ‏عمودُ التسميات عنده: من 13مم إلى 86مم من أصل 184.7 = **40%**، والباقي ثلاثة أعمدة
   ‏متساوية. كان عندنا 32% فضاق عمود التسمية واتّسع الرقم — وهو عكسُ ما تحتاجه ورقة
   ‏فيها تسميةٌ من ثلاث كلمات ورقمٌ من أربع خانات. */
const LABEL_W = "40%";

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
    <table className="w-full table-fixed border-collapse text-[10px]">
      <Cols cols={cols} />
      <tbody>
        <tr>
          <th className={th}><RowLabel en="PROJECT" ar="المشروع / العميل" /></th>
          <td className="border border-navy/40 px-1.5 py-px text-center font-semibold" colSpan={span}>
            {ctx.projectName ?? ctx.clientName ?? "—"}
          </td>
          <td className="border border-navy/40 px-1.5 py-px text-center text-[10px]">
            <span className="block font-bold" dir="ltr">DATE TESTED</span>
            <span dir="ltr">{ctx.performedDate ?? "—"}</span>
          </td>
        </tr>
        <tr>
          <th className={th}><RowLabel en="LOCATION" ar="الموقع" /></th>
          <td className="border border-navy/40 px-1.5 py-px text-center" colSpan={span}>{ctx.location ?? "—"}</td>
          <td className="border border-navy/40 px-1.5 py-px text-center text-[10px]">
            <span className="block font-bold" dir="ltr">SAMPLE</span>
            <span dir="ltr">{ctx.sampleCode ?? ctx.testNo ?? "—"}</span>
          </td>
        </tr>
        {ctx.description && (
          <tr>
            <th className={th}><RowLabel en="DESCRIPTION" ar="وصف العمل" /></th>
            <td className="border border-navy/40 px-1.5 py-px text-center font-semibold" colSpan={cols}>{ctx.description}</td>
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
  /** خانات عشرية ثابتة للصفّ — انظر `fmtN`. */
  dp?: number;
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
    <table className="w-full table-fixed border-collapse text-[10px]">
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
              <th colSpan={columns.length + 1} className="border border-navy/50 bg-navy/5 px-1.5 py-px text-start text-[9px] font-bold text-navy">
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
                  {fmtN(r.values[ci], r.dp ?? dpFromLabel(r.en))}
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
export function KeyValueSheet({ rows }: { rows: { en: string; ar: string; value: string | number | null | undefined; unit?: string; bold?: boolean; dp?: number }[] }) {
  return (
    <table className="w-full border-collapse text-[10px]">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={trPrint}>
            <th scope="row" className={`${th} w-[55%]`}><RowLabel en={r.en} ar={r.ar} /></th>
            <td className={`${td} ${r.bold ? "font-bold text-navy" : ""}`} dir="ltr">
              {fmtN(r.value, r.dp ?? dpFromLabel(r.en))}{r.value != null && r.value !== "" && r.unit ? ` ${r.unit}` : ""}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** صندوق مرجعي (مثل كتلة بروكتور أسفل كشف الكثافة الحقلية). */
/*
 * ‏`dpFromLabel` هنا أيضًا — وكان الصندوق المرجعيّ **الوحيد** من الثلاثة الذي لا
 * ‏يمرّر خانات. فجدولُ الكشف يطبع `1.80` بينما صندوقُه أسفلَه يطبع `1.8` للقيمة
 * ‏نفسها؛ وورقةُ المالك تكتب `1.80`. وهو ثالثُ موضعٍ ينسخ «كيف يُنسَّق رقمٌ على
 * ‏الكشف» — والثالثةُ هي التي تتأخّر دائمًا.
 */
export function RefBlock({ title, items }: { title: string; items: { label: string; value: string | number | null | undefined; unit?: string; dp?: number }[] }) {
  return (
    <div className="border-t-2 border-navy px-2 py-1 text-[10px] break-inside-avoid">
      <p className="font-bold text-navy" dir="ltr">{title}</p>
      <div className="mt-1 grid grid-cols-2 gap-2">
        {items.map((it, i) => (
          <p key={i} dir="ltr">
            <span className="font-semibold">{it.label}</span> = {fmtN(it.value, it.dp ?? dpFromLabel(it.label))}{it.value != null && it.unit ? ` ${it.unit}` : ""}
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
    <div className="border-t border-navy/50 px-2 py-1 text-[10px] leading-[1.35] break-inside-avoid">
      <p className="font-bold text-navy">Remarks / الملاحظات:</p>
      {lines.map((l, i) => (
        <p key={i} dir="ltr">{l}</p>
      ))}
      {extra}
      {passed != null && (
        /*
         * ‏dir="ltr" كأخواتها في «Remarks»: السطرُ ثنائيّ اللغة يبدأ بالإنجليزية،
         * ‏وبلا اتّجاهٍ صريح يرثُ اتّجاه الوثيقة فتنزلق **النقطة الأخيرة** إلى أقصى
         * ‏اليسار قبل الجملة الإنجليزية. رُئي بالعين في مرفق الكثافة الحقلية المعدّ
         * ‏للإرسال. والعربيّةُ داخل bdi فلا تتفاعل حروفُها مع ما حولها.
         */
        <p dir="ltr" className={`font-bold ${passed ? "text-green-700" : "text-red-700"}`}>
          {passed ? "Test results comply with the specifications." : "Test results DO NOT comply with the specifications."}
          {" — "}
          <bdi>{passed ? "النتائج مطابقة للمواصفات." : "النتائج غير مطابقة للمواصفات."}</bdi>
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

/**
 * ‏قراءةُ سلسلةٍ من **كائنٍ متداخل** في الملخّص — و`s()` وحدَها تُرجع `null` لأيّ كائن.
 *
 * ‏وهذه ليست تحسينَ ذوق: كشفُ حدود أتربرغ كان يكتب `s(summary.uscs)`، و`summary.uscs`
 * ‏كائنٌ `{ symbol, nameAr }` لا سلسلة — فكان الشرطُ يسقط دائمًا و**صفَّا التصنيف لا
 * ‏يُطبعان قطّ**. وطلبُ المالك رقم ٢٠ هو التصنيف التلقائيّ نفسُه: المحرّك يحسبه،
 * ‏واختباراتُه المرجعية خضراء، والورقةُ التي يراها العميل خاليةٌ منه. لا يظهر عيبٌ
 * ‏كهذا في اختبارِ وحدةٍ للمحرّك؛ يظهر حين يُصيَّر الكشفُ ويُقرأ نصُّه.
 */
export function sIn(v: unknown, key: string): string | null {
  return v && typeof v === "object" ? s((v as Record<string, unknown>)[key]) : null;
}
export function arr(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Record<string, unknown>[]) : [];
}

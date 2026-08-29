import { FOOTING_TYPE_AR, FOOTING_TYPE_EN } from "@/lib/tests/plate_load";
import type { FieldDensityPointResult } from "@/lib/tests/field_density";

/**
 * تخطيطا كشفَي المختبر الحقيقيين (A4) — مطابقان لنماذج جهود برو الصادرة فعليًا:
 * «FIELD DENSITY BY SAND CONE METHOD» و«PLATE LOAD TEST (ASTM D-1196)».
 * تُعرضان بدل جدول النتائج العام في تقرير الاختبار وتطبعان بنفس بنية الورقة.
 */

/*
 * ‏`th`/`thc`/`td`/`fmtN`/`RowLabel` كانت **مكرَّرةً حرفيًّا** هنا وفي `worksheet-kit.tsx`.
 * ‏وهذا الصنف من التكرار كلّفنا من قبل: نسخةٌ من زرّ الطباعة بلا تسجيل تدقيق جعلت أكثر
 * ‏وثائقنا تسليمًا تُطبع بلا أثر. فلو شُدَّ الصفُّ في الطقم وحده لبقي كشفا الكثافة وقرص
 * ‏التحميل — وهما الوحيدان اللذان لهما ورقةٌ مرجعية أصلًا — على ارتفاعهما القديم.
 */
import { th, thc, td, fmtN, RowLabel } from "./worksheet-kit";

// ─────────────────────────── الكثافة الحقلية ───────────────────────────

type FieldDensitySummary = {
  method?: string;
  description?: string | null;
  location?: string | null;
  points?: FieldDensityPointResult[];
  mdd_ref?: number | null;
  omc_ref?: number | null;
  mdd_manual?: boolean;
  proctor_method?: string | null;
  required_rc?: number | null;
  layer_thickness_cm?: number | null;
  min_rc?: number | null;
  moisture_tolerance?: number | null;
  moisture_window?: number[] | null;
};

export function FieldDensityWorksheet({
  summary, clientName, projectName, sampleCode, performedDate, passed,
}: {
  summary: FieldDensitySummary;
  clientName?: string | null;
  projectName?: string | null;
  sampleCode?: string | null;
  performedDate?: string | null;
  passed?: boolean | null;
}) {
  const points = summary.points ?? [];
  if (!points.length) return null;
  const sandCone = (summary.method ?? "sand_cone") === "sand_cone";
  const anyCans = points.some((p) => p.w_source === "cans");
  // ‏صفوف الموضع تُطبع حين تُملأ فقط: ورقة فيلّا سكنية لا تحمل إحداثيّات،
  // ‏وصفٌّ فارغ على كل كشف ضجيج يُعلّم قارئَه تجاهل الجدول.
  const anyCoords = points.some((p) => p.easting != null || p.northing != null || p.elevation_m != null);
  const wWindow = summary.moisture_window ?? null;

  /*
   * ‏`dp` = الخانات العشرية المطبوعة، منقولةٌ صفًّا صفًّا عن ورقة الكحيلي الصادرة فعلًا:
   * ‏الأوزان بالجرام صحيحة، والرمل في الحفرة بخانة، وكثافة الرمل والكثافات بثلاث،
   * ‏وحجم الحفرة بخانة، والرطوبة ونسبة الدكّ بخانة، والكثافة القصوى بخانتين.
   * ‏(ورقتُه نفسها تتذبذب: «2022» ثم «1928.0» في الصفّ الواحد — وهو تذبذبُ Excel لا
   * ‏قاعدةَ مختبر. فالثبات هنا تحسينٌ عليها لا خروجٌ عنها.)
   */
  const row = (en: string, ar: string, pick: (p: FieldDensityPointResult) => number | string | null | undefined, opts?: { bold?: boolean; dp?: number }) => (
    <tr>
      <th scope="row" className={th}><RowLabel en={en} ar={ar} /></th>
      {points.map((p, i) => (
        <td key={i} className={`${td} ${opts?.bold ? "font-bold text-navy" : ""}`} dir="ltr">{fmtN(pick(p), opts?.dp)}</td>
      ))}
    </tr>
  );

  return (
    <div className="mt-3">
      <div className="border-2 border-navy" dir="ltr">
        <p className="border-b-2 border-navy bg-navy py-1 text-center text-[13px] font-bold text-white" dir="ltr">
          FIELD DENSITY BY SAND CONE METHOD
        </p>
        <p className="border-b border-navy/50 py-0.5 text-center text-[10px] font-semibold text-navy" dir="ltr">
          {sandCone ? "ASTM D 1556" : "ASTM D 6938 (Nuclear)"}
        </p>
        <table className="w-full border-collapse text-[10px]">
          <tbody>
            <tr>
              <th className={`${th} w-[22%]`}><RowLabel en="PROJECT" ar="المشروع / العميل" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center font-semibold" colSpan={Math.max(points.length - 1, 1)}>{projectName ?? clientName ?? "—"}</td>
              <td className="border border-navy/40 px-1.5 py-px text-center text-[10px]">
                <span className="block font-bold" dir="ltr">DATE TESTED</span>
                <span dir="ltr">{performedDate ?? "—"}</span>
              </td>
            </tr>
            <tr>
              <th className={th}><RowLabel en="LOCATION" ar="الموقع" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" colSpan={Math.max(points.length - 1, 1)}>{summary.location ?? "—"}</td>
              <td className="border border-navy/40 px-1.5 py-px text-center text-[10px]">
                <span className="block font-bold" dir="ltr">SAMPLE</span>
                <span dir="ltr">{sampleCode ?? points.map((p) => p.point_no).join(",")}</span>
              </td>
            </tr>
            <tr>
              <th className={th}><RowLabel en="DESCRIPTION" ar="وصف العمل" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center font-semibold" colSpan={points.length}>{summary.description ?? "—"}</td>
            </tr>
          </tbody>
        </table>
        <table className="w-full border-collapse text-[10px]">
          <thead>
            <tr>
              <th className={`${th} w-[28%]`}><RowLabel en="TEST NO." ar="رقم النقطة" /></th>
              {points.map((p, i) => <th key={i} className={`${thc} font-bold`} dir="ltr">{p.point_no}</th>)}
            </tr>
          </thead>
          <tbody>
            {row("LAYER NO.", "رقم الطبقة", (p) => p.layer_no)}
            {row("MATERIAL", "المادة", (p) => p.material)}
            {/* SAES-A-114 §5.2.1 — ‏«test logs indicating location by coordinates and elevation».
                ‏وهي ما يطلبه مفتّش أرامكو ولا تحمله الورقة الحالية (الموقع نصٌّ وحده). */}
            {anyCoords && (
              <>
                {row("EASTING (E)", "الإحداثي الشرقي", (p) => p.easting)}
                {row("NORTHING (N)", "الإحداثي الشمالي", (p) => p.northing)}
                {row("ELEVATION (M)", "المنسوب", (p) => p.elevation_m)}
              </>
            )}
            {sandCone ? (
              <>
                {row("WET SOIL WT. (GM)", "وزن التربة الرطبة", (p) => p.wet_soil_g, { dp: 0 })}
                {row("JAR + CONE BEFORE TEST (GM)", "الوعاء والمخروط قبل", (p) => p.jar_cone_before_g, { dp: 0 })}
                {row("JAR + CONE AFTER TEST (GM)", "الوعاء والمخروط بعد", (p) => p.jar_cone_after_g, { dp: 0 })}
                {row("SAND IN CONE + HOLE (GM)", "رمل المخروط والحفرة", (p) => p.sand_cone_hole_g, { dp: 0 })}
                {row("SAND IN CONE + PLATE (GM)", "رمل المخروط والقاعدة", (p) => p.cone_plate_sand_g, { dp: 0 })}
                {row("SAND IN HOLE (GM)", "الرمل في الحفرة", (p) => p.sand_in_hole_g, { dp: 1 })}
                {row("SAND BULK DENSITY (GM/CM3)", "كثافة الرمل المعايرة", (p) => p.sand_density_g_cm3, { dp: 3 })}
                {row("TEST HOLE VOLUME (CM3)", "حجم الحفرة", (p) => p.volume_cm3, { dp: 1 })}
                {row("FILL WET DENSITY (GM/CM3)", "الكثافة الرطبة", (p) => p.wet_density, { dp: 3 })}
              </>
            ) : (
              row("WET DENSITY (GM/CM3)", "الكثافة الرطبة المقيسة", (p) => p.wet_density, { dp: 3 })
            )}
            {anyCans && (
              <>
                {row("CAN NO.", "رقم العلبة", (p) => p.can_no)}
                {row("WET SOIL + CAN (GM)", "تربة رطبة + علبة", (p) => p.wet_soil_can_g, { dp: 1 })}
                {row("DRY SOIL + CAN (GM)", "تربة جافة + علبة", (p) => p.dry_soil_can_g, { dp: 1 })}
                {row("CAN WEIGHT (GM)", "وزن العلبة", (p) => p.can_g, { dp: 1 })}
              </>
            )}
            {row("WATER CONTENT (%)", "نسبة الرطوبة", (p) => p.w_percent, { dp: 1 })}
            {row("FILL DRY DENSITY (GM/CM3)", "الكثافة الجافة", (p) => p.dry_density, { bold: true, dp: 3 })}
            {row("MAX. DRY DENSITY (GM/CM3)", "الكثافة الجافة القصوى", () => summary.mdd_ref ?? null, { dp: 2 })}
            {wWindow && (
              <tr>
                <th scope="row" className={th}>
                  <RowLabel en={`MOISTURE vs OPTIMUM (±${summary.moisture_tolerance}%)`} ar="انحراف الرطوبة عن المثلى" />
                </th>
                {points.map((p, i) => (
                  <td key={i} className={`${td} font-semibold ${p.w_passed == null ? "text-navy" : p.w_passed ? "text-green-700" : "text-red-700"}`} dir="ltr">
                    {p.w_dev == null ? "—" : `${p.w_dev > 0 ? "+" : ""}${fmtN(p.w_dev, 1)}`}
                    {p.w_passed == null ? "" : p.w_passed ? " ✓" : " ✗"}
                  </td>
                ))}
              </tr>
            )}
            <tr>
              <th scope="row" className={th}><RowLabel en="PERCENT COMPACTION (%)" ar="نسبة الدك" /></th>
              {points.map((p, i) => (
                <td key={i} className={`${td} font-bold ${p.passed == null ? "text-navy" : p.passed ? "text-green-700" : "text-red-700"}`} dir="ltr">
                  {fmtN(p.rc, 1)}{p.passed == null ? "" : p.passed ? " ✓" : " ✗"}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
        {/*
          مرجع بروكتور. القيمة المطبوعة هنا و«MAX. DRY DENSITY» في الجدول أعلاه تقرآن
          `summary.mdd_ref` نفسه، فلا يمكن أن تختلفا — وهو ما اختلف فعلًا في ورقة المختبر
          المرجعية (أعلنت 2.2 وحسبت على 1.80). ويُذكر مصدر الرقم صراحةً لأن نسبة الدك كلها
          معلّقة عليه.
        */}
        <div className="border-t-2 border-navy px-2 py-1 text-[10px]">
          <p className="font-bold text-navy" dir="ltr">{summary.proctor_method ?? "PROCTOR REFERENCE"}</p>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <p dir="ltr"><span className="font-semibold">MAXIMUM DRY DENSITY (GM/CM3)</span> = {fmtN(summary.mdd_ref, 2)}</p>
            <p dir="ltr"><span className="font-semibold">MOISTURE CONTENT AT OPTIMUM (%)</span> = {fmtN(summary.omc_ref, 1)}</p>
          </div>
          {/* ‏المدى المسموح مطبوعًا لا مضمرًا: §7.8.6.2 يوجب ذكر المواصفة التي استُوفيت. */}
          {wWindow && (
            <div className="mt-1">
              <p dir="ltr" className="text-[10px] text-navy">
                <span className="font-semibold">SPECIFIED MOISTURE RANGE</span> = {fmtN(wWindow[0], 1)}–{fmtN(wWindow[1], 1)} % (OMC ±{summary.moisture_tolerance}%) — SAES-A-114 §6.3.2.7
              </p>
            </div>
          )}
          {summary.mdd_ref != null && (
            <p className={`mt-1 text-[10px] ${summary.mdd_manual ? "font-semibold text-orange-700" : "text-muted-foreground"}`}>
              {summary.mdd_manual
                ? "مصدر MDD: إدخال يدوي — غير مربوط باختبار بروكتور معتمد في النظام."
                : "مصدر MDD: اختبار بروكتور معتمد ومربوط — القيمة مُتحقَّق منها آليًا عند كل حفظ."}
            </p>
          )}
        </div>
        {/* الملاحظات وحكم المطابقة */}
        <div className="border-t border-navy/50 px-2 py-1 text-[10px] leading-[1.35]">
          <p className="font-bold text-navy">Remarks / الملاحظات:</p>
          {summary.required_rc != null && (
            <p dir="ltr">Specified Minimum Compaction % = {summary.required_rc} <span className="text-muted-foreground">(Project Specifications)</span></p>
          )}
          {summary.layer_thickness_cm != null && (
            <p dir="ltr">Specified Layer Thickness is {summary.layer_thickness_cm} cm <span className="text-muted-foreground">(Project Specifications)</span></p>
          )}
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
      </div>
    </div>
  );
}

// ─────────────────────────── قرص التحميل ───────────────────────────

type PltInterval = { t_label: string | null; t_min: number; gauges: (number | null)[]; avg: number | null };
type PltStageDetail = {
  pressure_mpa: number | null; load_kN: number; corrected_kN: number;
  q: number; s: number; gauges: (number | null)[] | null; intervals: PltInterval[] | null;
};
type PltFootingResult = {
  footing_type: string; bearing_kg_cm2: number; bearing_kpa: number; footing_dim_m: number;
  s1_mm: number | null; s1_source: "manual" | "curve"; settlement_mm: number | null;
  allowable_mm: number; safe: boolean | null;
};
type PlateLoadSummary = {
  plate_size_m?: number;
  jack_correction_kn?: number | null;
  jack_factor_kn_per_mpa?: number | null;
  gauge_count?: number | null;
  stage_detail?: PltStageDetail[];
  unload_detail?: PltStageDetail[];
  curve?: { q: number; s: number }[];
  unload_curve?: { q: number; s: number }[];
  ks_max?: number | null;
  max_stress_kpa?: number | null;
  max_load_kN?: number | null;
  max_settlement_mm?: number | null;
  point_no?: string | null;
  easting?: string | null;
  northing?: string | null;
  weather?: string | null;
  soil_desc?: string | null;
  location?: string | null;
  footing_results?: PltFootingResult[];
};

function gaugeCountOf(summary: PlateLoadSummary): number {
  const declared = summary.gauge_count ?? 0;
  if (declared > 1) return declared;
  const fromDetail = (summary.stage_detail ?? []).reduce((mx, st) => {
    const n = st.intervals?.length
      ? Math.max(...st.intervals.map((r) => r.gauges.filter((g) => g != null).length))
      : (st.gauges ?? []).filter((g) => g != null).length;
    return Math.max(mx, n);
  }, 0);
  return Math.max(declared, fromDetail, 1);
}

/*
 * ‏الخانات العشرية هنا **مصرَّحة** لا مستنتَجة: `dpFromLabel` يعمل داخل `ColumnSheet`
 * ‏و`KeyValueSheet` وحدهما، وهذا الجدول يبني خلاياه بيده — فبقي يطبع «3.8» و«8.5»
 * ‏بينما ورقة العمري تطبع «3.80» و«8.50». أُصلح العيبُ على ورقةٍ وبقي على أختها،
 * ‏وهي المرفق الرابع في رسالة م. حمزة.
 * ‏والقيم منقولة عنها: الضغط والحمل والإجهاد بخانة، والعدّادات والهبوط والقوّة
 * ‏المصحّحة بخانتين.
 */
function PltStageBlocks({ detail, gaugeN, title }: { detail: PltStageDetail[]; gaugeN: number; title: string }) {
  if (!detail.length) return null;
  const cols = 3 + gaugeN + 1; // interval + pressure/load/stress columns are merged in the header row per stage
  return (
    <table className="mt-3 w-full border-collapse text-[10.5px]">
      <thead>
        <tr>
          <th className={thc} colSpan={cols + 1}>
            <span className="text-xs font-bold text-navy" dir="ltr">{title}</span>
          </th>
        </tr>
        <tr>
          <th className={thc}><RowLabel en="Interval (min)" ar="الفترة" /></th>
          <th className={thc}><RowLabel en="Pressure (MPa)" ar="الضغط" /></th>
          <th className={thc}><RowLabel en="Load (kN)" ar="الحمل" /></th>
          <th className={thc}><RowLabel en="Stress (kN/m²)" ar="الإجهاد" /></th>
          {Array.from({ length: gaugeN }, (_, gi) => (
            <th key={gi} className={thc}><RowLabel en={`Gauge ${gi + 1} (mm)`} ar={`عداد ${gi + 1}`} /></th>
          ))}
          <th className={thc}><RowLabel en="Ave. Settlement (mm)" ar="متوسط الهبوط" /></th>
          <th className={thc}><RowLabel en="Corrected Force (kN)" ar="القوة المصحّحة" /></th>
        </tr>
      </thead>
      <tbody>
        {detail.map((st, si) => {
          const ivs = st.intervals?.length ? st.intervals : null;
          const rows = ivs ?? [null];
          return rows.map((iv, ri) => (
            <tr key={`${si}-${ri}`} className={ri === rows.length - 1 ? "border-b-2 border-navy/60" : undefined}>
              <td className={td} dir="ltr">{iv ? (iv.t_label ?? iv.t_min) : "—"}</td>
              {ri === 0 && (
                <>
                  <td className={td} dir="ltr" rowSpan={rows.length}>{fmtN(st.pressure_mpa, 1)}</td>
                  <td className={td} dir="ltr" rowSpan={rows.length}>{fmtN(st.load_kN, 1)}</td>
                  <td className={td} dir="ltr" rowSpan={rows.length}>{fmtN(st.q, 1)}</td>
                </>
              )}
              {Array.from({ length: gaugeN }, (_, gi) => (
                <td key={gi} className={td} dir="ltr">{fmtN(iv ? iv.gauges?.[gi] : st.gauges?.[gi] ?? (gaugeN === 1 ? st.s : null), 2)}</td>
              ))}
              {ri === 0 && (
                <>
                  <td className={`${td} font-bold text-navy`} dir="ltr" rowSpan={rows.length}>{fmtN(st.s, 2)}</td>
                  <td className={td} dir="ltr" rowSpan={rows.length}>{fmtN(st.corrected_kN, 2)}</td>
                </>
              )}
            </tr>
          ));
        })}
      </tbody>
    </table>
  );
}

export function PlateLoadWorksheet({
  summary, clientName, performedDate, testNo,
}: {
  summary: PlateLoadSummary;
  clientName?: string | null;
  performedDate?: string | null;
  testNo?: string | null;
}) {
  const detail = summary.stage_detail ?? [];
  if (!detail.length) return null;
  const unload = summary.unload_detail ?? [];
  const gaugeN = gaugeCountOf(summary);
  const plateCm = summary.plate_size_m != null ? Math.round(summary.plate_size_m * 100) : null;
  const footing = summary.footing_results ?? [];

  return (
    /*
      ‏`dir="ltr"` على **الغلاف** لا على الإطار: إطارُ هذا الكشف يُغلق بعد كتلة الترويسة،
      ‏وجداولُ المراحل وملخّصُ النتائج وكتلُ الملاحظات كلُّها بعده. فلمّا وُضع الاتّجاه على
      ‏الإطار وحده خرجت ورقةٌ نصفُها LTR ونصفُها RTL: الترويسة تُقرأ يسارًا←يمينًا وجدولُ
      ‏التحميل مرآةً — «Corrected Force» عند 16مم و«Interval» عند 178مم، أي ترتيبُ ورقته
      ‏معكوسًا حرفًا بحرف. قِيس بـ`compare-owner-paper.py` لا بالنظر.
    */
    <div className="mt-3" dir="ltr">
      <div className="border-2 border-navy">
        <p className="border-b-2 border-navy bg-navy py-1 text-center text-[13px] font-bold text-white" dir="ltr">
          PLATE LOAD TEST (ASTM D-1196, BS 1377 PART 9)
        </p>
        <table className="w-full border-collapse text-[10px]">
          <tbody>
            <tr>
              <th className={`${th} w-[18%]`}><RowLabel en="Client Name" ar="العميل" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center font-semibold">{clientName ?? "—"}</td>
              <th className={`${th} w-[18%]`}><RowLabel en="PLT No." ar="رقم الاختبار" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{testNo ?? "—"}</td>
            </tr>
            <tr>
              <th className={th}><RowLabel en="LOCATION" ar="الموقع" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center">{summary.location ?? "—"}</td>
              <th className={th}><RowLabel en="Testing Date" ar="تاريخ الاختبار" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{performedDate ?? "—"}</td>
            </tr>
            <tr>
              <th className={th}><RowLabel en="Point" ar="النقطة" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{summary.point_no ?? "—"}</td>
              <th className={th}><RowLabel en="Easting / Northing" ar="الإحداثيات" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{summary.easting || summary.northing ? `${summary.easting ?? "—"} / ${summary.northing ?? "—"}` : "—"}</td>
            </tr>
            <tr>
              <th className={th}><RowLabel en="Plate Diameter" ar="قطر اللوحة" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{plateCm != null ? `${plateCm} cm` : "—"}</td>
              <th className={th}><RowLabel en="Correction Factor for Jack Pressure" ar="معامل تصحيح الجاك" /></th>
              <td className="border border-navy/40 px-1.5 py-px text-center" dir="ltr">{fmtN(summary.jack_correction_kn, 2)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <PltStageBlocks detail={detail} gaugeN={gaugeN} title="Loading — التحميل" />
      {unload.length > 0 && <PltStageBlocks detail={unload} gaugeN={gaugeN} title="Unloading — رفع الحمل" />}

      {/* جدول الملخص Load/Stress/Settlement */}
      <table className="mt-3 w-full max-w-[420px] border-collapse text-[10.5px]">
        <thead>
          <tr>
            <th className={thc} colSpan={4}><span className="text-xs font-bold text-navy">ملخص النتائج — Summary</span></th>
          </tr>
          <tr>
            <th className={thc}></th>
            <th className={thc}><RowLabel en="Load (kN)" ar="الحمل" /></th>
            <th className={thc}><RowLabel en="Stress (kN/m²)" ar="الإجهاد" /></th>
            <th className={thc}><RowLabel en="Settlement (mm)" ar="الهبوط" /></th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th className={`${th} text-center`} rowSpan={detail.length + 1}><span className="text-[10px] font-bold text-navy" dir="ltr">Loading</span></th>
            <td className={td} dir="ltr">0.0</td>
            <td className={td} dir="ltr">0.0</td>
            <td className={td} dir="ltr">0.00</td>
          </tr>
          {detail.map((st, i) => (
            <tr key={`l${i}`}>
              <td className={td} dir="ltr">{fmtN(st.load_kN, 1)}</td>
              <td className={td} dir="ltr">{fmtN(st.q, 1)}</td>
              <td className={td} dir="ltr">{fmtN(st.s, 2)}</td>
            </tr>
          ))}
          {unload.map((st, i) => (
            <tr key={`u${i}`}>
              {i === 0 && <th className={`${th} text-center`} rowSpan={unload.length}><span className="text-[10px] font-bold text-red-700" dir="ltr">Unloading</span></th>}
              <td className={td} dir="ltr">{fmtN(st.load_kN, 1)}</td>
              <td className={td} dir="ltr">{fmtN(st.q, 1)}</td>
              <td className={td} dir="ltr">{fmtN(st.s, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* الاستنتاج — بصيغة كشف المختبر */}
      <div className="mt-3 border-2 border-navy p-2 text-[11px] leading-5">
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          <p><span className="font-bold text-navy" dir="ltr">Weather Condition:</span> {summary.weather ?? "—"}</p>
          <p><span className="font-bold text-navy" dir="ltr">Type of Soil:</span> {summary.soil_desc ?? "—"}</p>
        </div>
        <p className="mt-1 font-bold text-navy" dir="ltr">Conclusion:</p>
        {summary.max_settlement_mm != null && summary.max_load_kN != null && (
          <p dir="ltr">Settlement = {summary.max_settlement_mm} mm corresponding to Maximum load {summary.max_load_kN} kN</p>
        )}
        {summary.ks_max != null && (
          <p dir="ltr" className="font-bold">Sub Grade Modulus (K = P/S) = {summary.ks_max} kN/m³</p>
        )}
        <p className="text-[10px] text-muted-foreground" dir="ltr">
          K = Sub Grade Modulus (kN/m³) · P = Stress (kN/m²) · S = Settlement (m)
        </p>
      </div>

      {/* صفحة تقدير هبوط الأساس الفعلي */}
      {footing.length > 0 && (
        <div className="mt-4 border-2 border-navy p-2 text-[11px] leading-5">
          <p className="font-bold text-navy" dir="ltr">Estimation of settlement potential of a footing — تقدير هبوط الأساس الفعلي</p>
          <p className="mt-1" dir="ltr">
            S = 4·S₁ / (1 + D₁/D)² — S: settlement of the actual footing · S₁: plate settlement at the footing bearing stress ·
            D₁: plate dimension ({plateCm != null ? `${plateCm} cm` : "—"}) · D: smallest dimension of the actual footing.
          </p>
          <table className="mt-2 w-full border-collapse text-[10.5px]">
            <thead>
              <tr>
                <th className={thc}><RowLabel en="Bearing stress (kg/cm²)" ar="إجهاد التشغيل" /></th>
                <th className={thc}><RowLabel en="Type of Footing" ar="نوع القاعدة" /></th>
                <th className={thc}><RowLabel en="Plate Settlement S₁ (mm)" ar="هبوط اللوحة" /></th>
                <th className={thc}><RowLabel en="Footing Settlement S (mm)" ar="هبوط الأساس" /></th>
                <th className={thc}><RowLabel en="Allowable (mm)" ar="المسموح" /></th>
                <th className={thc}><RowLabel en="REMARKS" ar="الحكم" /></th>
              </tr>
            </thead>
            <tbody>
              {footing.map((f, i) => (
                <tr key={i}>
                  <td className={td} dir="ltr">{fmtN(f.bearing_kg_cm2, 2)}</td>
                  <td className={td} dir="ltr">{FOOTING_TYPE_EN[f.footing_type] ?? f.footing_type} — {FOOTING_TYPE_AR[f.footing_type] ?? ""}</td>
                  <td className={td} dir="ltr">{fmtN(f.s1_mm, 2)}{f.s1_source === "manual" ? " *" : ""}</td>
                  <td className={`${td} font-bold`} dir="ltr">{fmtN(f.settlement_mm, 2)}</td>
                  <td className={td} dir="ltr">{fmtN(f.allowable_mm, 2)}</td>
                  <td className={`${td} font-bold ${f.safe == null ? "" : f.safe ? "text-green-700" : "text-red-700"}`} dir="ltr">
                    {f.safe == null ? "—" : f.safe ? "Safe — آمن" : "Unsafe — غير آمن"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1 text-[10px] text-muted-foreground">
            * قيمة S₁ مُدخلة يدويًا. الهبوط المسموح الافتراضي: 25 مم للقواعد المنفردة والشريطية، 50 مم للّبشة.
          </p>
        </div>
      )}
    </div>
  );
}

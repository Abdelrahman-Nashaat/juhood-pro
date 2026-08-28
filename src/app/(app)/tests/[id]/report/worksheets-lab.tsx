import {
  WorksheetFrame, WorksheetHeader, ColumnSheet, KeyValueSheet, NumCell, RefBlock, RemarksBlock,
  thc, td, fmtN, RowLabel, trPrint, n, s, sIn, arr,
  type WorksheetProps, type SheetRow,
} from "./worksheet-kit";

/**
 * الكشوف السبعة الباقية، مبنيّة بنفس نحو ورقتَي المختبر الحقيقيتين (انظر worksheet-kit.tsx).
 *
 * قاعدة محاذاة متكرّرة هنا: بعض الوحدات تُسقط النقاط غير الصالحة من `summary` بينما تبقى
 * كلها في `raw`. حين تختلف الأطوال **تُحذف صفوف القراءات الخام** بدل طباعتها بمحاذاة
 * مغلوطة — رقم في العمود الخطأ على ورقة موقّعة أسوأ من غيابه.
 */

// ═══════════════════════ محتوى الرطوبة — ASTM D2216 ═══════════════════════

export function MoistureWorksheet({ summary, ctx }: WorksheetProps) {
  const dets = arr(summary.determinations);
  if (!dets.length) return null;
  const cols = dets.map((d, i) => s(d.container_id) ?? String(i + 1));

  const rows: SheetRow[] = [
    { en: "CONTAINER NO.", ar: "رقم الوعاء", values: dets.map((d) => s(d.container_id)) },
    { en: "CONTAINER + WET SOIL (GM)", ar: "الوعاء + تربة رطبة", values: dets.map((d) => n(d.m_cws)) },
    { en: "CONTAINER + DRY SOIL (GM)", ar: "الوعاء + تربة جافة", values: dets.map((d) => n(d.m_cs)) },
    { en: "CONTAINER WEIGHT (GM)", ar: "وزن الوعاء الفارغ", values: dets.map((d) => n(d.m_c)) },
    { en: "MASS OF WATER (GM)", ar: "كتلة الماء", values: dets.map((d) => n(d.m_w)) },
    { en: "MASS OF DRY SOIL (GM)", ar: "كتلة التربة الجافة", values: dets.map((d) => n(d.m_s)) },
    { en: "WATER CONTENT (%)", ar: "نسبة الرطوبة", values: dets.map((d) => n(d.w)), bold: true },
  ];

  const spread = n(summary.replicate_spread);
  return (
    <WorksheetFrame titleEn="MOISTURE CONTENT DETERMINATION" standard={ctx.standard ?? "ASTM D 2216"}>
      <WorksheetHeader ctx={ctx} cols={cols.length} />
      <ColumnSheet headEn="DETERMINATION NO." headAr="رقم القراءة" columns={cols} rows={rows} />
      <RefBlock
        title="RESULT / النتيجة"
        items={[
          { label: "AVERAGE WATER CONTENT (%)", value: n(summary.w) },
          { label: "NUMBER OF DETERMINATIONS", value: n(summary.n) },
        ]}
      />
      <RemarksBlock
        lines={[
          ...(spread != null ? [`Spread between replicates = ${spread} %`] : []),
        ]}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

// ═════════════════ علاقة الرطوبة بالكثافة (بروكتور) — D698 / D1557 ═════════════════

export function ProctorWorksheet({ summary, raw, ctx }: WorksheetProps) {
  const pts = arr(summary.points);
  if (!pts.length) return null;
  const rawPts = arr(raw?.points);
  // تُطبع القراءات الخام فقط حين تُطابق النقاط المحسوبة عددًا — وإلا فالمحاذاة غير مضمونة.
  const aligned = rawPts.length === pts.length;
  const moldMass = n(raw?.mold_mass_g);
  const moldVol = n(raw?.mold_volume_cm3);
  const cols = pts.map((_, i) => String(i + 1));

  const rows: SheetRow[] = [];
  if (aligned) {
    rows.push({ en: "COMPACTED SPECIMEN", ar: "قراءات الدك", values: [], section: true });
    rows.push({ en: "MOLD + WET SOIL (GM)", ar: "القالب + تربة رطبة", values: rawPts.map((p) => n(p.mold_soil_mass_g)) });
    rows.push({ en: "MOLD WEIGHT (GM)", ar: "وزن القالب", values: rawPts.map(() => moldMass) });
    rows.push({
      en: "WET SOIL WT. (GM)", ar: "وزن التربة الرطبة",
      values: rawPts.map((p) => {
        const a = n(p.mold_soil_mass_g);
        return a != null && moldMass != null ? Math.round((a - moldMass) * 10) / 10 : null;
      }),
    });
    rows.push({ en: "MOLD VOLUME (CM3)", ar: "حجم القالب المعاير", values: rawPts.map(() => moldVol) });
  }
  rows.push({ en: "WET DENSITY (GM/CM3)", ar: "الكثافة الرطبة", values: pts.map((p) => n(p.rt)) });
  if (aligned) {
    rows.push({ en: "MOISTURE CAN", ar: "علبة الرطوبة", values: [], section: true });
    rows.push({ en: "CAN + WET SOIL (GM)", ar: "العلبة + تربة رطبة", values: rawPts.map((p) => n(p.m_cws)) });
    rows.push({ en: "CAN + DRY SOIL (GM)", ar: "العلبة + تربة جافة", values: rawPts.map((p) => n(p.m_cs)) });
    rows.push({ en: "CAN WEIGHT (GM)", ar: "وزن العلبة", values: rawPts.map((p) => n(p.m_c)) });
  }
  rows.push({ en: "WATER CONTENT (%)", ar: "نسبة الرطوبة", values: pts.map((p) => n(p.w)) });
  rows.push({ en: "DRY DENSITY (GM/CM3)", ar: "الكثافة الجافة", values: pts.map((p) => n(p.rd)), bold: true });
  rows.push({ en: "ZERO AIR VOIDS (GM/CM3)", ar: "خط انعدام الهواء", values: pts.map((p) => n(p.zav)) });

  const mddC = n(summary.mdd_corrected);
  const rc = n(summary.rc);
  const blows = n(raw?.blows), layers = n(raw?.layers);

  return (
    <WorksheetFrame titleEn="MOISTURE - DENSITY RELATIONSHIP (PROCTOR)" standard={ctx.standard ?? s(summary.method) ?? "ASTM D 1557"}>
      <WorksheetHeader ctx={ctx} cols={cols.length} />
      <ColumnSheet headEn="POINT NO." headAr="رقم النقطة" columns={cols} rows={rows} />
      <RefBlock
        title={s(summary.method) ?? "PROCTOR"}
        items={[
          { label: "MAXIMUM DRY DENSITY (GM/CM3)", value: n(summary.mdd) },
          { label: "MOISTURE CONTENT AT OPTIMUM (%)", value: n(summary.omc) },
          { label: "SPECIFIC GRAVITY (Gs)", value: n(summary.gs) },
          { label: "COMPACTIVE EFFORT (kJ/m3)", value: n(summary.energy) },
          ...(layers != null && blows != null ? [{ label: "LAYERS x BLOWS", value: `${layers} x ${blows}` }] : []),
          ...(mddC != null ? [{ label: "MDD CORRECTED FOR OVERSIZE (D4718)", value: mddC }] : []),
        ]}
      />
      <RemarksBlock
        lines={[
          ...(rc != null ? [`Relative compaction of the referenced field density = ${rc} %`] : []),
          ...(summary.curveValid === false
            ? ["Curve has no geometric peak — MDD/OMC are not referenceable. / المنحنى بلا قمة هندسية: القيم غير صالحة كمرجع."]
            : []),
        ]}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

// ═══════════════════ التدرّج الحبيبي — ASTM D6913 / C136 ═══════════════════

export function SieveWorksheet({ summary, ctx }: WorksheetProps) {
  const table = arr(summary.table);
  if (!table.length) return null;
  /*
   * ‏عمودُ حدودٍ **لكلّ مغلَّف مواصفة**. طبعُ الأوّل وحده — وهو ما كان يحدث — يُسقِط من
   * ‏الوثيقة الرسمية المقارنةَ التي عليها القرار، بلا أيّ أثرٍ يدلّ على أنّ شيئًا سقط.
   */
  const sets = arr(summary.spec_sets);
  const specSets: { name: string | null; by: Map<string, Record<string, unknown>> }[] = sets.length
    ? sets.map((set) => ({
        name: s(set.name) ?? null,
        by: new Map(arr(set.points).map((r) => [String(n(r.opening_mm)), r])),
      }))
    : (() => {
        const legacy = arr(summary.spec_results);
        return legacy.length
          ? [{ name: s(summary.spec_name) ?? null, by: new Map(legacy.map((r) => [String(n(r.opening_mm)), r])) }]
          : [];
      })();
  const specHead = (i: number) =>
    specSets.length > 1 ? `SPEC ${i + 1} (%)` : "SPEC LIMITS (%)";
  const specHeadAr = (i: number) =>
    specSets[i].name ?? (specSets.length > 1 ? `حدود المواصفة ${i + 1}` : "حدود المواصفة");

  return (
    <WorksheetFrame titleEn="PARTICLE SIZE DISTRIBUTION (SIEVE ANALYSIS)" standard={ctx.standard ?? s(summary.standard) ?? "ASTM D 6913"}>
      <WorksheetHeader ctx={ctx} cols={3} />
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={thc}><RowLabel en="SIEVE" ar="المنخل" /></th>
            <th className={thc}><RowLabel en="OPENING (MM)" ar="الفتحة" /></th>
            <th className={thc}><RowLabel en="MASS RETAINED (GM)" ar="الوزن المحجوز" /></th>
            <th className={thc}><RowLabel en="RETAINED (%)" ar="نسبة المحجوز" /></th>
            <th className={thc}><RowLabel en="CUM. RETAINED (%)" ar="التراكمي المحجوز" /></th>
            <th className={thc}><RowLabel en="PASSING (%)" ar="النسبة المارّة" /></th>
            {specSets.map((_, i) => <th key={i} className={thc}><RowLabel en={specHead(i)} ar={specHeadAr(i)} /></th>)}
          </tr>
        </thead>
        <tbody>
          {table.map((r, i) => {
            const key = String(n(r.opening_mm));
            // أسماء الحقول كما تُصدرها sieve/calc.ts: min / max / ok — لا min_passing/passed.
            return (
              <tr key={i} className={trPrint}>
                <td className={`${td} font-semibold`} dir="ltr">{s(r.label) ?? "—"}</td>
                <NumCell en="OPENING (MM)" value={n(r.opening_mm)} dp={3} />
                <NumCell en="MASS RETAINED (GM)" value={n(r.retained_g)} />
                <NumCell en="RETAINED (%)" value={n(r.pct_retained)} />
                <NumCell en="CUM. RETAINED (%)" value={n(r.cum_retained)} />
                <NumCell en="PASSING (%)" value={n(r.pct_passing)} bold />
                {specSets.map((set, si) => {
                  const sp = set.by.get(key);
                  const lo = sp ? n(sp.min) : null;
                  const hi = sp ? n(sp.max) : null;
                  const ok = sp && typeof sp.ok === "boolean" ? sp.ok : null;
                  return (
                    <td key={si} className={`${td} ${ok === false ? "text-red-700" : ok === true ? "text-green-700" : ""}`} dir="ltr">
                      {lo == null && hi == null ? "—" : `${lo ?? ""}–${hi ?? ""}`}
                      {ok == null ? "" : ok ? " ✓" : " ✗"}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <RefBlock
        title="GRADATION PARAMETERS / معاملات التدرّج"
        items={[
          /*
           * ‏ثلاثُ خاناتٍ كما تُبلِّغ الوحدة: قاعدةُ `(MM)` تعطي خانتين — مضبوطةً على
           * ‏هبوط قرص التحميل — فتُطبع `D10 = 0.144مم` هكذا «0.14» بينما النتائج
           * ‏المعتمدة تحتها تقول 0.144. والفرقُ ليس تجميلًا: `Cu = D60/D10` مطبوعٌ على
           * ‏الورقة نفسها، فمن يعيد قسمتَه من الأرقام المطبوعة يخرج بـ3.0 بدل 2.94.
           * ‏وفتحاتُ المناخل نفسها ثلاثُ خانات (0.075).
           */
          { label: "D10 (MM)", value: n(summary.d10), dp: 3 },
          { label: "D30 (MM)", value: n(summary.d30), dp: 3 },
          { label: "D60 (MM)", value: n(summary.d60), dp: 3 },
          { label: "Cu", value: n(summary.cu) },
          { label: "Cc", value: n(summary.cc) },
          { label: "GRAVEL (%)", value: n(summary.gravel) },
          { label: "SAND (%)", value: n(summary.sand) },
          { label: "FINES (%)", value: n(summary.fines) },
          ...(n(summary.fineness_modulus) != null ? [{ label: "FINENESS MODULUS", value: n(summary.fineness_modulus) }] : []),
          { label: "TOTAL DRY MASS (GM)", value: n(summary.total_mass_g) },
        ]}
      />
      <RemarksBlock
        lines={specSets.flatMap((set, i) =>
          // ‏مغلَّفٌ بلا اسم لا يستحقّ سطرًا: «Project Specifications (Project Specifications)» ضجيج.
          set.name ? [`Specification envelope${specSets.length > 1 ? ` ${i + 1}` : ""}: ${set.name} (Project Specifications)`] : [],
        )}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

// ══════════════════════ حدود أتربرج — ASTM D4318 ══════════════════════

export function AtterbergWorksheet({ summary, raw, ctx }: WorksheetProps) {
  const llT = arr(summary.ll_trials);
  const plW = Array.isArray(summary.pl_trials) ? (summary.pl_trials as unknown[]) : [];
  if (!llT.length && !plW.length) return null;
  const rawLL = arr(raw?.ll_trials);
  const rawPL = arr(raw?.pl_trials);
  const llAligned = rawLL.length === llT.length;
  const plAligned = rawPL.length === plW.length;
  // ‏`summary.uscs` كائنٌ `{ symbol, nameAr }` لا سلسلة — انظر `sIn` في worksheet-kit.
  const uscsSym = sIn(summary.uscs, "symbol");
  const uscsName = sIn(summary.uscs, "nameAr");
  const aashtoGrp = sIn(summary.aashto, "group");
  const aashtoRating = sIn(summary.aashto, "ratingAr");

  const llRows: SheetRow[] = [
    { en: "NO. OF BLOWS", ar: "عدد الطرقات", values: llT.map((t) => n(t.blows)) },
    ...(llAligned
      ? [
          { en: "CAN + WET SOIL (GM)", ar: "العلبة + تربة رطبة", values: rawLL.map((t) => n(t.m_cws)) },
          { en: "CAN + DRY SOIL (GM)", ar: "العلبة + تربة جافة", values: rawLL.map((t) => n(t.m_cs)) },
          { en: "CAN WEIGHT (GM)", ar: "وزن العلبة", values: rawLL.map((t) => n(t.m_c)) },
        ]
      : []),
    { en: "WATER CONTENT (%)", ar: "نسبة الرطوبة", values: llT.map((t) => n(t.w)), bold: true },
  ];

  const plRows: SheetRow[] = [
    ...(plAligned
      ? [
          { en: "CAN + WET SOIL (GM)", ar: "العلبة + تربة رطبة", values: rawPL.map((t) => n(t.m_cws)) },
          { en: "CAN + DRY SOIL (GM)", ar: "العلبة + تربة جافة", values: rawPL.map((t) => n(t.m_cs)) },
          { en: "CAN WEIGHT (GM)", ar: "وزن العلبة", values: rawPL.map((t) => n(t.m_c)) },
        ]
      : []),
    { en: "WATER CONTENT (%)", ar: "نسبة الرطوبة", values: plW.map((w) => n(w)), bold: true },
  ];

  const pi = summary.pi;
  return (
    <WorksheetFrame titleEn="ATTERBERG LIMITS (LIQUID LIMIT · PLASTIC LIMIT)" standard={ctx.standard ?? "ASTM D 4318"}>
      <WorksheetHeader ctx={ctx} cols={Math.max(llT.length, 2)} />
      {llT.length > 0 && (
        <ColumnSheet
          headEn={`LIQUID LIMIT — TRIAL (METHOD ${s(summary.ll_method) ?? "A"})`}
          headAr="حد السيولة — التجربة"
          columns={llT.map((_, i) => String(i + 1))}
          rows={llRows}
        />
      )}
      {plW.length > 0 && (
        <ColumnSheet headEn="PLASTIC LIMIT — TRIAL" headAr="حد اللدونة — التجربة" columns={plW.map((_, i) => String(i + 1))} rows={plRows} />
      )}
      <RefBlock
        title="ATTERBERG RESULTS / النتائج"
        items={[
          { label: "LIQUID LIMIT, LL (%)", value: n(summary.ll) },
          { label: "PLASTIC LIMIT, PL (%)", value: n(summary.pl) },
          { label: "PLASTICITY INDEX, PI (%)", value: typeof pi === "string" ? pi : n(pi) },
          ...(n(summary.flow_index) != null ? [{ label: "FLOW INDEX", value: n(summary.flow_index) }] : []),
          ...(uscsSym ? [{ label: "USCS CLASSIFICATION", value: uscsSym }] : []),
          ...(aashtoGrp ? [{ label: "AASHTO CLASSIFICATION", value: aashtoGrp }] : []),
        ]}
      />
      <RemarksBlock
        lines={[
          ...(summary.on_above_aline == null
            ? []
            : [summary.on_above_aline ? "Plots on/above the A-line (Casagrande chart)." : "Plots below the A-line (Casagrande chart)."]),
          // ‏معادلتا الخطّين نصًّا: وسيلةُ الإيضاح تحمل الاسم القصير فقط لتسعَ عرضَ
          // ‏الورقة، والمعادلة تُقرأ هنا حيث تُقرأ بقيّةُ حدود المواصفة.
          "A-line: PI = 0.73 (LL − 20)   ·   U-line: PI = 0.9 (LL − 8)   —   ASTM D2487",
        ]}
        passed={ctx.passed}
        extra={
          uscsSym || aashtoGrp ? (
            /*
             * ‏الاسمُ العربيّ للتصنيف داخل `bdi`: الفقرةُ يساريةـية، وحقنُ نصٍّ عربيّ
             * ‏فيها بلا عزلٍ يُطيِّر الشرطةَ إلى الطرف الخطأ — وقع مثلُه في هاتف الترويسة.
             */
            <p className="mt-0.5">
              {uscsSym && (
                <span dir="ltr">
                  <span className="font-semibold">USCS</span> = {uscsSym}
                  {uscsName ? <> — <bdi>{uscsName}</bdi></> : null}
                </span>
              )}
              {uscsSym && aashtoGrp ? <span>{" · "}</span> : null}
              {aashtoGrp && (
                <span dir="ltr">
                  <span className="font-semibold">AASHTO</span> = {aashtoGrp}
                  {aashtoRating ? <> — <bdi>{aashtoRating}</bdi></> : null}
                </span>
              )}
            </p>
          ) : undefined
        }
      />
    </WorksheetFrame>
  );
}

// ══════════════════ نسبة تحمّل كاليفورنيا (CBR) — ASTM D1883 ══════════════════

/** إجهادا العيّنة القياسية عند 2.54 و5.08 مم (ASTM D1883) — أساس نسبة CBR. */
const CBR_STD_MPA: Record<string, number> = { "2.54": 6.9, "5.08": 10.3 };

export function CbrWorksheet({ summary, ctx }: WorksheetProps) {
  const curve = arr(summary.curve);
  if (!curve.length) return null;

  return (
    <WorksheetFrame titleEn="CALIFORNIA BEARING RATIO (CBR)" standard={ctx.standard ?? s(summary.standard) ?? "ASTM D 1883"}>
      <WorksheetHeader ctx={ctx} cols={3} />
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={thc}><RowLabel en="PENETRATION (MM)" ar="الاختراق" /></th>
            <th className={thc}><RowLabel en="CORRECTED STRESS (MPA)" ar="الإجهاد المصحّح" /></th>
            <th className={thc}><RowLabel en="STANDARD STRESS (MPA)" ar="الإجهاد القياسي" /></th>
            <th className={thc}><RowLabel en="CBR (%)" ar="نسبة التحمّل" /></th>
          </tr>
        </thead>
        <tbody>
          {curve.map((p, i) => {
            const pen = n(p.penetration_mm);
            const st = n(p.stress_mpa);
            const std = pen == null ? null : CBR_STD_MPA[String(pen)] ?? null;
            const ratio = st != null && std ? Math.round((st / std) * 1000) / 10 : null;
            return (
              <tr key={i} className={trPrint}>
                <NumCell en="PENETRATION (MM)" value={pen} />
                {/* ‏كان يُطبع خامًا فيخرج «3.3592» بجانب «6.9» — الوحدةُ تحتفظ بأربع
                    ‏خاناتٍ لرسم المنحنى لا للورقة. الآن خانةٌ واحدة كعمود الإجهاد القياسي. */}
                <NumCell en="CORRECTED STRESS (MPA)" value={st} />
                <NumCell en="STANDARD STRESS (MPA)" value={std} />
                <NumCell en="CBR (%)" value={ratio} bold={ratio != null} />
              </tr>
            );
          })}
        </tbody>
      </table>
      <RefBlock
        title="CBR RESULTS / النتائج"
        items={[
          { label: "CBR AT 2.54 MM (%)", value: n(summary.cbr_0_1) },
          { label: "CBR AT 5.08 MM (%)", value: n(summary.cbr_0_2) },
          { label: "GOVERNING CBR (%)", value: n(summary.cbr) },
          // ‏خانتان كما تُبلِّغ الوحدة (`roundTo(swell, 2)`): بخانةٍ واحدة يطبع الكشف «2.0»
          // ‏بينما النتائج المعتمدة تحته تقول «1.97» — رقمان للكمّية نفسها على الورقة.
          ...(n(summary.swell) != null ? [{ label: "SWELL AFTER SOAKING (%)", value: n(summary.swell), dp: 2 }] : []),
          { label: "PISTON AREA (MM2)", value: n(summary.piston_area_mm2) },
          // ‏ASTM D1883: حالة العيّنة من عناصر التقرير الواجبة — انظر تعليق `soaked` في `calc.ts`.
          { label: "SPECIMEN CONDITION", value: typeof summary.soaked === "boolean" ? (summary.soaked ? "SOAKED / مغمورة" : "UNSOAKED / غير مغمورة") : null },
        ]}
      />
      <RemarksBlock
        lines={[
          ...(s(summary.governing_at_in)
            ? [`Governing value taken at ${s(summary.governing_at_in)} penetration (ASTM D1883 §11).`]
            : []),
        ]}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

// ═════════════════ التحليل الكيميائي — C1580 / D4972 / D2974 ═════════════════

export function ChemicalWorksheet({ summary, ctx }: WorksheetProps) {
  /*
   * ‏**خانتان عشريتان للكبريتات والكلوريدات — تصريحًا لا تخمينًا.**
   *
   * ‏قاعدةُ الوحدة (`dpFromLabel`) تعطي `(%)` خانةً واحدة، وهي مضبوطةٌ على ورقة
   * ‏المالك (`4.0` رطوبة و`96.6` نسبة دكّ) — و**خاطئةٌ هنا**: عتباتُ فئة التعرّض
   * ‏الكبريتي في `ACI 318-19 Table 19.3.1.1` هي 0.10 / 0.20 / 2.00، بخانتين. فطبعُ
   * ‏خانةٍ واحدة يضع الرقم على الحدّ تمامًا، فيخرج مَن يعيد الاشتقاق من المطبوع بفئةٍ
   * ‏قد تخالف المطبوعة بجانبها — وعليها يُختار خلطُ الخرسانة. ورُئي على كشفٍ فعليّ:
   * ‏«WATER-SOLUBLE CHLORIDE = 0.1» والقيمةُ المعتمدة تحته «0.15». و`ASTM C1580`
   * ‏يُبلِّغ الكبريتات إلى 0.01٪.
   */
  const rows = [
    { en: "WATER-SOLUBLE SULFATE, SO4 (%)", ar: "الكبريتات الذائبة", value: n(summary.so4_pct), bold: true, dp: 2 },
    { en: "SULFATE EXPOSURE CLASS", ar: "فئة التعرّض الكبريتي", value: s(summary.exposure_class), bold: true },
    { en: "WATER-SOLUBLE CHLORIDE (%)", ar: "الكلوريدات الذائبة", value: n(summary.chloride_pct), dp: 2 },
    { en: "pH", ar: "الأس الهيدروجيني", value: n(summary.ph), dp: 1 },
    { en: "ORGANIC MATTER (%)", ar: "المادة العضوية", value: n(summary.organic_pct), dp: 1 },
  ].filter((r) => r.value != null);
  if (!rows.length) return null;

  return (
    <WorksheetFrame titleEn="CHEMICAL ANALYSIS OF SOIL" standard={ctx.standard ?? "ASTM C 1580 / D 4972 / D 2974"}>
      <WorksheetHeader ctx={ctx} cols={1} />
      <KeyValueSheet rows={rows} />
      <RemarksBlock
        lines={[
          "Sulfate exposure class per ACI 318-19 Table 19.3.1.1, thresholds identical in SBC 304 §19.3.",
          "فئة التعرّض الكبريتي وفق ACI 318-19 وSBC 304 §19.3 — العتبات متطابقة.",
        ]}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

// ══════════════ اختبار الاختراق القياسي (SPT) — ASTM D1586 ══════════════

export function SptWorksheet({ summary, ctx }: WorksheetProps) {
  const ivs = arr(summary.intervals);
  if (!ivs.length) return null;

  return (
    <WorksheetFrame titleEn="STANDARD PENETRATION TEST (SPT)" standard={ctx.standard ?? s(summary.standard) ?? "ASTM D 1586"}>
      <WorksheetHeader ctx={ctx} cols={4} />
      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr>
            <th className={thc}><RowLabel en="DEPTH (M)" ar="العمق" /></th>
            <th className={thc}><RowLabel en="TOTAL BLOWS" ar="مجموع الضربات" /></th>
            <th className={thc}><RowLabel en="N-VALUE" ar="قيمة N" /></th>
            <th className={thc}><RowLabel en="N60" ar="N60" /></th>
            <th className={thc}><RowLabel en="(N1)60" ar="(N1)60" /></th>
            <th className={thc}><RowLabel en="SOIL DESCRIPTION" ar="وصف التربة" /></th>
            <th className={thc}><RowLabel en="CONSISTENCY / DENSITY" ar="القوام / الكثافة" /></th>
          </tr>
        </thead>
        <tbody>
          {ivs.map((iv, i) => (
            <tr key={i} className={trPrint}>
              <td className={td} dir="ltr">{fmtN(n(iv.depth_from_m))}–{fmtN(n(iv.depth_to_m))}</td>
              <NumCell en="TOTAL BLOWS" value={n(iv.total_blows)} />
              <td className={`${td} font-bold ${iv.refusal ? "text-red-700" : "text-navy"}`} dir="ltr">{fmtN(s(iv.n_display))}</td>
              <NumCell en="N60" value={n(iv.n60)} />
              <NumCell en="(N1)60" value={n(iv.n1_60)} />
              <td className="border border-navy/40 p-1.5 text-start">
                {s(iv.uscs) && <bdi className="font-mono font-bold">{s(iv.uscs)}</bdi>}{" "}
                {s(iv.description_ar) ?? "—"}
              </td>
              <td className="border border-navy/40 p-1.5 text-center">{s(iv.consistency_ar) ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <RefBlock
        title="BOREHOLE SUMMARY / خلاصة الجسّة"
        items={[
          { label: "MAXIMUM DEPTH (M)", value: n(summary.max_depth_m) },
          ...(n(summary.refusal_depth_m) != null ? [{ label: "REFUSAL DEPTH (M)", value: n(summary.refusal_depth_m) }] : []),
          { label: "N MIN / N MAX", value: `${fmtN(n(summary.n_min))} / ${fmtN(n(summary.n_max))}` },
          ...(n(summary.water_table_m) != null ? [{ label: "GROUNDWATER DEPTH (M)", value: n(summary.water_table_m) }] : []),
          ...(n(summary.energy_ratio_pct) != null ? [{ label: "HAMMER ENERGY RATIO (%)", value: n(summary.energy_ratio_pct) }] : []),
          ...(s(summary.hammer_type) ? [{ label: "HAMMER TYPE", value: s(summary.hammer_type) }] : []),
          ...(s(summary.drilling_method) ? [{ label: "DRILLING METHOD", value: s(summary.drilling_method) }] : []),
        ]}
      />
      <RemarksBlock
        lines={[
          "N60 and (N1)60 are estimates (Skempton 1986; Liao & Whitman 1986) — reported, not certified.",
          "‏N60 و(N1)60 قيم تقديرية غير معتمَدة في الشهادة — تُبلَّغ للاسترشاد الهندسي فقط.",
        ]}
        passed={ctx.passed}
      />
    </WorksheetFrame>
  );
}

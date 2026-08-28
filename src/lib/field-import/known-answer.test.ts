import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildFieldTemplateWorkbook } from "./workbook";
import { readWorkbookGrids } from "./read-xlsx";
import { parseFieldWorkbook } from "./parse";
import { examplePayload, toRawInputs } from "./to-raw";
import { ATTERBERG_SHEET, CBR_SHEET, PLATE_LOAD_SHEET, SIEVE_SHEET, TEMPLATE_SHEETS, type TemplateSheet } from "./template";
import { runTestCalc } from "@/lib/tests/run";

/**
 * ‏**المثالُ المطبوع في القالب يجب أن يُنتج الجواب المكتوب تحته.**
 *
 * ‏كلّ ورقةٍ تقول لمن يفتحها: «مصدرُ صفوف المثال: مسألةٌ منشورة جوابها كذا». وهذا
 * ‏**ادّعاءٌ يصل المختبر** ويُحاسب عليه — فيُختبَر كما تُختبَر أيّ صيغة. من عبّأ القالب
 * ‏بأرقام المثال وحسبه يخرج بالرقم المنشور نفسه، أو يسقط هذا الاختبار.
 *
 * ‏والأوراقُ الثلاث المضافة (تدرّج · أتربرغ · CBR) أمثلتُها مسائلُ مرجعية بعينها هي التي
 * ‏تُثبِت بها اختباراتُ الوحدات نفسها صحّةَ حسابها — فصار المثالُ في يد الفنيّ **تجربةً
 * ‏يتحقّق بها منّا**، لا زينةً في خانةٍ صفراء.
 */

/** ‏من صفوف المثال المطبوعة في الورقة إلى ناتج المحرّك — نفس طريق الاستيراد بلا ملفّ. */
function computeExample(sheet: TemplateSheet) {
  const run = runTestCalc(sheet.testKey, toRawInputs(sheet, examplePayload(sheet)));
  expect(run.ok, run.ok ? "" : `${sheet.titleAr}: ${run.error}`).toBe(true);
  if (!run.ok) throw new Error(run.error);
  return run.result;
}

describe("‏أمثلةُ القالب — الجوابُ المنشور يخرج من الأرقام المطبوعة", () => {
  it("‏التدرّج: مسألة Memphis ⇐ Cu = 2.94 · Cc = 1.21 · المار من 200 = 3.9٪", () => {
    const s = computeExample(SIEVE_SHEET).summary as Record<string, unknown>;
    expect(s.cu).toBe(2.94);
    expect(s.cc).toBe(1.21);
    expect(s.fines).toBe(3.9);
  });

  it("‏أتربرغ: مسألة D4318 ⇐ LL = 35 · PL = 22 · PI = 13", () => {
    const s = computeExample(ATTERBERG_SHEET).summary as Record<string, unknown>;
    expect(s.ll).toBe(35);
    expect(s.pl).toBe(22);
    expect(s.pi).toBe(13);
  });

  it("‏CBR: مسألة D1883 ⇐ 45.0٪ عند 0.1 بوصة · 40.0٪ عند 0.2 · انتفاخ 2.0٪", () => {
    const s = computeExample(CBR_SHEET).summary as Record<string, unknown>;
    expect(s.cbr_0_1).toBeCloseTo(45.0, 1);
    expect(s.cbr_0_2).toBeCloseTo(40.0, 1);
    expect(s.swell).toBe(2.0);
    // ‏حالةُ العيّنة واقعةٌ تُطبع على الكشف — والمثالُ يقول «نعم» فتصل `true` لا افتراضًا.
    expect(s.soaked).toBe(true);
  });

  /*
   * ‏هذه الورقةُ وحدها مثالُها **من كشفٍ أصدره المختبر بنفسه**، وجوابُها المنشور مطبوعٌ
   * ‏على ورقته. فإن اختلف الحسابُ عن ورقتهم ظهر هنا قبل أن يظهر عندهم.
   */
  it("‏قرص التحميل: كشفُ JHDPRO-26-7-004 ⇐ هبوط 8.90 مم · K = 66318 ك.ن/م³", () => {
    const s = computeExample(PLATE_LOAD_SHEET).summary as Record<string, unknown>;
    const stages = s.stage_detail as { s: number }[];
    expect(stages).toHaveLength(5);
    expect(stages.at(-1)!.s).toBe(8.9);
    expect(Math.round(s.ks_max as number)).toBe(66318);
    // ‏وشوطُ الرفع وصل إلى `unload_stages` لا إلى `stages` — العمودُ «الشوط» يفرزهما.
    expect((s.unload_detail as unknown[]).length).toBe(4);
  });

  it("‏كلُّ ورقةٍ تحمل مصدرَ مثالها مكتوبًا — ولا ورقةَ تدّعي مرجعًا بلا اسمه", () => {
    for (const sheet of TEMPLATE_SHEETS) {
      expect(sheet.exampleSource.trim().length, sheet.titleAr).toBeGreaterThan(20);
    }
  });
});

// ─────────────────────────────────────────────────────────────────────────────

/** ‏يبني المصنَّف الحقيقيّ، يكتب صفوفًا في ورقةٍ بعينها، ثم يقرؤه كما يُقرأ المرفوع. */
async function uploadWith(
  titleAr: string,
  rows: (string | number | null)[][],
  mutate?: (ws: ExcelJS.Worksheet, wb: ExcelJS.Workbook) => void,
) {
  const wb = buildFieldTemplateWorkbook();
  const ws = wb.getWorksheet(titleAr)!;
  for (const r of rows) ws.addRow(r);
  mutate?.(ws, wb);
  return parseFieldWorkbook(await readWorkbookGrids(Buffer.from(await wb.xlsx.writeBuffer())));
}

describe("‏استيرادُ الأوراق الثلاث المضافة — من بايتات الملفّ المُنزَّل", () => {
  it("‏التدرّج: رصّةٌ كاملة تُقرأ وتُحسب، والمثالُ يبقى متروكًا", async () => {
    // ‏نفس أرقام Memphis بأسماء مناخل مكتوبةٍ بصيغةٍ أخرى — فليست صفَّ مثالٍ وتُستورد.
    const r = await uploadWith("التدرّج الحبيبي", [
      ["#4", 4.75, 28], ["#10", 2.0, 42], ["#20", 0.85, 48], ["#40", 0.425, 128],
      ["#60", 0.25, 221], ["#100", 0.15, 86], ["#200", 0.075, 40], ["القاع", 0, 24],
    ]);
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["sieve"]);
    const s = r.sheets[0];
    expect(s.payload.rows).toHaveLength(8);
    expect(s.skippedExamples).toBe(SIEVE_SHEET.exampleRows.length);
    const run = runTestCalc("sieve", toRawInputs(s.sheet, s.payload));
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).cu).toBe(2.94);
  });

  it("‏أتربرغ: جدولٌ واحد يفرزه عمودُ نوع التجربة إلى مصفوفتين — ويقبل «سيولة» و«لدونة»", async () => {
    const r = await uploadWith("حدود أتربرغ", [
      ["سيولة", 15, 20.0, 61.7, 50.0],
      ["سيولة", 25, 20.0, 60.61, 50.0],
      ["سيولة", 35, 20.0, 59.9, 50.0],
      ["لدونة", null, 18.5, 45.34, 40.5],
      ["لدونة", null, 19.2, 47.26, 42.2],
    ]);
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["atterberg"]);
    const raw = toRawInputs(r.sheets[0].sheet, r.sheets[0].payload) as Record<string, unknown[]>;
    expect(raw.ll_trials).toHaveLength(3);
    expect(raw.pl_trials).toHaveLength(2);
    // ‏العمودُ الفارز وسمٌ للصفّ لا قراءةٌ فيه — لا يدخل المدخلات الخام.
    expect(Object.keys(raw.ll_trials[0] as object)).not.toContain("trial");
    const run = runTestCalc("atterberg", raw);
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).pi).toBe(13);
  });

  it("‏أتربرغ: صفٌّ بنوع تجربةٍ مجهول لا يُلحق بتجربةٍ تخمينًا — يُعدّ ويُقال", async () => {
    const r = await uploadWith("حدود أتربرغ", [
      ["سيولة", 25, 20.0, 60.61, 50.0],
      ["؟؟", 25, 20.0, 60.61, 50.0],
    ]);
    expect(r.sheets[0].unroutedRows).toBe(1);
    expect(r.sheets[0].payload.rows).toHaveLength(1);
  });

  it("‏CBR: قراءةُ الحلقة تُحوَّل بمعاملها فيخرج نفس الجواب المنشور — 45.0٪", async () => {
    const r = await uploadWith(
      "نسبة تحمّل كاليفورنيا (CBR)",
      [[0, null, 0], [2.54, null, 120.0722], [5.08, null, 160.0964]],
      // ‏معاملُ الحلقة يُكتب في «بيانات الكشف»: 0.05 ك.ن لكل تدريجة.
      (ws) => { setHeaderValue(ws, "ring_factor_kN_per_div", 0.05); },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["cbr"]);
    const run = runTestCalc("cbr", toRawInputs(r.sheets[0].sheet, r.sheets[0].payload));
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) expect((run.result.summary as Record<string, unknown>).cbr_0_1).toBeCloseTo(45.0, 1);
  });

  /*
   * ‏«مغمورة؟» خانةٌ فراغُها **يُطبَع واقعةً**: `false` تخرج على الكشف «UNSOAKED / غير
   * ‏مغمورة». فخانةٌ نُسيت في ورقةِ عيّنةٍ مغمورةٍ تُصدِر وثيقةً تقول ما لم يقع.
   */
  it("‏CBR: «مغمورة؟» فارغةً ⇐ تُرفَض الورقة ويُسأل عنها بالاسم", async () => {
    const r = await uploadWith(
      "نسبة تحمّل كاليفورنيا (CBR)",
      // ‏قيمٌ غيرُ قيم المثال عمدًا: صفُّ المثال لا يُستورد، فلو كُتب لسقط الاختبار صامتًا.
      [[0, 0, null], [2.54, 6.5, null], [5.08, 8.5, null]],
      (ws) => { setHeaderValue(ws, "soaked", null); },
    );
    expect(r.sheets[0].unansweredHeaderFields).toEqual(["مغمورة؟"]);
  });

  /*
   * ‏أعمدةُ العلبة الثلاثة تتكرّر في الرطوبة وبروكتور وأتربرغ. وكان يُؤخذ **أوّل** قالبٍ
   * ‏يقرأ الورقة، فورقةُ أتربرغ أعاد الفنيّ تسميتها تُقرأ **رطوبةً** ويُنشأ لها فحصٌ من
   * ‏نوعٍ آخر بلا خطأ ولا إنذار. صار الترجيحُ بعدد الأعمدة المتطابقة.
   */
  it("‏ورقةُ أتربرغ أُعيدت تسميتها لا تُقرأ رطوبةً — الترجيحُ بعدد الأعمدة", async () => {
    const r = await uploadWith(
      "حدود أتربرغ",
      [["LL", 24, 20.0, 60.5, 50.0], ["PL", null, 18.0, 45.0, 40.0]],
      (ws) => { ws.name = "Atterberg (renamed by the lab)"; },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["atterberg"]);
  });

  /*
   * ‏الصفُّ هنا **فترةٌ زمنية لا مرحلة**: خمسةُ صفوفٍ برقم المرحلة نفسه تصير مرحلةً واحدة،
   * ‏وهبوطُها متوسّطُ عدّاداتها في **آخر** فترة — وهي القراءة المستقرّة. ولو سُطّحت الورقةُ
   * ‏صفًّا لكلّ مرحلة لضاع الزمنُ كلُّه، وعليه يقوم حكمُ الكشف.
   */
  it("‏قرص التحميل: خمسُ فتراتٍ تُجمَع مرحلةً — والمستقرّة (الأكبر زمنًا) هي المعتمدة", async () => {
    const times: [string, number][] = [["0:30", 0.5], ["1:00", 1], ["2:00", 2], ["3:00", 3], ["6:00", 6]];
    const rows: (string | number | null)[][] = [];
    // ‏قراءاتٌ تتزايد مع الزمن، وآخرُها 4.00 و5.00 ⇒ الهبوط المعتمد 4.50 مم.
    times.forEach(([lbl, t], i) => {
      rows.push(["تحميل", "S1", i === 0 ? 5.0 : null, null, null, lbl, t, 3.0 + i * 0.25, 4.0 + i * 0.25, null, null]);
    });
    times.forEach(([lbl, t], i) => {
      rows.push(["تحميل", "S2", i === 0 ? 10.0 : null, null, null, lbl, t, 6.0 + i * 0.25, 7.0 + i * 0.25, null, null]);
    });
    /*
     * ‏وشوطُ التفريغ يُرقَّم من جديد في كثيرٍ من الأوراق، فقد يحمل رقمَ مرحلةِ تحميل.
     * ‏فمفتاحُ التجميع يحمل شوطَه معه، وإلّا التقت مرحلتان مختلفتان في واحدة.
     */
    rows.push(["تفريغ", "S1", 5.0, null, null, "6:00", 6, 2.0, 3.0, null, null]);
    const r = await uploadWith("قرص التحميل", rows, (ws) => {
      setHeaderValue(ws, "jack_factor_kn_per_mpa", 1.6668);
    });
    expect(r.sheets.map((x) => x.sheet.testKey)).toEqual(["plate_load"]);
    const raw = toRawInputs(r.sheets[0].sheet, r.sheets[0].payload) as Record<string, unknown>;
    const stages = raw.stages as { pressure_mpa: number; intervals: unknown[] }[];
    expect(stages).toHaveLength(2);
    expect(stages[0].intervals).toHaveLength(5);
    // ‏«S1» في شوط التفريغ مرحلةٌ أخرى لا امتدادٌ لمرحلة التحميل «S1».
    expect(raw.unload_stages as unknown[]).toHaveLength(1);
    // ‏ضغطُ المرحلة كُتب في أوّل صفوفها وحده — ويصل إلى المرحلة كلّها.
    expect(stages[0].pressure_mpa).toBe(5);
    expect(stages[1].pressure_mpa).toBe(10);
    const run = runTestCalc("plate_load", raw);
    expect(run.ok, run.ok ? "" : run.error).toBe(true);
    if (run.ok) {
      const detail = (run.result.summary as Record<string, unknown>).stage_detail as { s: number }[];
      expect(detail.map((d) => d.s)).toEqual([4.5, 7.5]);
    }
  });

  /*
   * ‏من يكتب «6:00» في خانةٍ عامّة يُخزّنها إكسل **وقتًا** — تاريخًا على يومه الصفريّ.
   * ‏فكانت تعود «1899-12-30» وتُطبع كذلك في جدول الفترات على كشفٍ يُسلَّم.
   */
  it("‏زمنٌ خزّنه إكسل وقتًا يعود «6:00» لا «1899-12-30»", async () => {
    const r = await uploadWith(
      "قرص التحميل",
      [["تحميل", "S1", 5.0, null, null, null, 6, 3.0, 4.0, null, null]],
      (ws) => {
        /*
         * ‏عمودُ الزمن في قالبنا **منسَّقٌ نصًّا** فلا يحوّل إكسلُ ما يُكتب فيه. وهنا
         * ‏يُحاكى ما يقع حين يضيع ذلك التنسيق — بلصقٍ من ورقةٍ أخرى أو بعمودٍ أُعيد
         * ‏إنشاؤه: خليّةُ وقتٍ حقيقية على يوم إكسل الصفريّ.
         */
        const cell = ws.lastRow!.getCell(6);
        cell.numFmt = "h:mm";
        cell.value = new Date(Date.UTC(1899, 11, 30, 6, 0, 0));
      },
    );
    const raw = toRawInputs(r.sheets[0].sheet, r.sheets[0].payload) as Record<string, unknown>;
    const stage = (raw.stages as { intervals: { t_label: string }[] }[])[0];
    expect(stage.intervals[0].t_label).toBe("6:00");
  });

  /*
   * ‏**العيبُ الذي وجدتُه بالنظر إلى كشفٍ مطبوع.** صفُّ المثال لا يُستورد — وكانت القاعدة
   * ‏مطبَّقةً على صفوف الجدول وحدها. أمّا كتلةُ «بيانات الكشف» فتُقرأ كما هي، فمن كتب
   * ‏قراءاته ولم يلمس الكتلة استورد **الكثافة الجافة القصوى 1.80 ونسبة الدك المطلوبة 95٪**
   * ‏من مثالٍ لا من بروكتور — وعليهما وحدهما يقوم حكمُ «مطابق / غير مطابق».
   */
  it("‏كتلةُ بيانات الكشف لم تُمَسّ ⇐ الورقةُ تُعلَّم مرفوضةً، ولا تُستورد قيمُ المثال", async () => {
    const fd = TEMPLATE_SHEETS.find((x) => x.testKey === "field_density")!;
    const r = await uploadWith(fd.titleAr, [fd.exampleRows[0].map((v, i) => (i === 0 ? "P-1" : v))]);
    const s = r.sheets[0];
    expect(s.headerUntouched, "‏كتلةٌ لم تُمَسّ مرّت كأنها بيانات الفنيّ").toBe(true);
    // ‏وتُسمّى الخاناتُ بأعيانها لا «خطأٌ في الملفّ».
    expect(s.exampleHeaderFields).toContain("الكثافة الجافة القصوى");
    expect(s.exampleHeaderFields).toContain("أقل نسبة دك مطلوبة");
  });

  it("‏عُدِّلت الكتلةُ جزئيًّا ⇐ تمرّ، ويُقال ما بقي منها بقيمة المثال", async () => {
    const fd = TEMPLATE_SHEETS.find((x) => x.testKey === "field_density")!;
    const r = await uploadWith(
      fd.titleAr,
      [fd.exampleRows[0].map((v, i) => (i === 0 ? "P-2" : v))],
      (ws) => {
        setHeaderValue(ws, "description", "دمك دفان — مشروعٌ آخر");
        setHeaderValue(ws, "mdd_ref", 1.92);
      },
    );
    const s = r.sheets[0];
    expect(s.headerUntouched).toBe(false);
    expect(s.exampleHeaderFields).not.toContain("الكثافة الجافة القصوى");
    // ‏وما لم يُمَسّ يُذكر — «0.30 م» قد تكون قيمةً صحيحة، فلا تُحذف ولا يُسكَت عنها.
    expect(s.exampleHeaderFields).toContain("أقل نسبة دك مطلوبة");
  });

  /*
   * ‏تنبيهٌ يصرخ في كلّ استيرادٍ صحيح لا يُقرأ حين يجب. ولوحةُ قرص التحميل 0.30 م دائرية
   * ‏بعدّادَين في كلّ فحصٍ يجرونه — فمساواتُها للمثال لا تعني شيئًا، ويبقى المعنى في
   * ‏القراءات: الكثافةُ القصوى ونسبةُ الدك والانتفاخ ووصفُ العمل.
   */
  it("‏ضبطُ الأجهزة لا يُنبَّه عليه — والقراءاتُ تُنبَّه", async () => {
    const r = await uploadWith(
      "قرص التحميل",
      [["تحميل", "S1", 5.0, 10.0, null, "6:00", 6, 1.2, 1.4, null, null],
       ["تحميل", "S2", 10.0, 20.0, null, "6:00", 6, 2.5, 2.7, null, null]],
      (ws) => {
        // ‏الفنيّ كتب هويّة كشفه، وترك ضبطَ الجهاز على قيمه القياسية — وهي صحيحة.
        setHeaderValue(ws, "description", "قرص تحميل — مشروعٌ آخر");
        setHeaderValue(ws, "location", "موقعٌ آخر");
      },
    );
    const s = r.sheets[0];
    expect(s.headerUntouched).toBe(false);
    for (const settingLabel of ["مقاس اللوحة", "شكل اللوحة", "عدد عدّادات الهبوط", "إجراء التحميل"]) {
      expect(s.exampleHeaderFields, `‏نُبِّه على ضبطِ جهازٍ: ${settingLabel}`).not.toContain(settingLabel);
    }
    // ‏وما هو قراءةٌ يبقى منبَّهًا عليه.
    expect(s.exampleHeaderFields).toContain("وصف التربة");
  });

  it("‏ورقةُ رطوبةٍ أُعيدت تسميتها تبقى رطوبةً — الترجيحُ لا يقلب الأصل", async () => {
    const r = await uploadWith(
      "محتوى الرطوبة",
      [["C-9", 30.0, 130.0, 126.0]],
      (ws) => { ws.name = "Moisture (renamed)"; },
    );
    expect(r.sheets.map((s) => s.sheet.testKey)).toEqual(["moisture"]);
  });
});

/** ‏كتابةُ قيمةٍ في كتلة «بيانات الكشف»: المفتاحُ في العمود الثالث والقيمةُ في الثاني. */
function setHeaderValue(ws: ExcelJS.Worksheet, key: string, value: string | number | null) {
  let found = false;
  ws.eachRow((row) => {
    if (String(row.getCell(3).value ?? "").trim() === key) { row.getCell(2).value = value; found = true; }
  });
  expect(found, `‏لم يُعثر على مفتاح «${key}» في كتلة بيانات الكشف`).toBe(true);
}

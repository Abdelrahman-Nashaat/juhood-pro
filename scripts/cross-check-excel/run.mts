/**
 * ‏شاهدٌ ثانٍ على أرقامنا — **إكسل نفسه**.
 *
 * ‏الفكرة: ورقة «الحسابات» التي ينزّلها م. حمزة تحمل معادلاتٍ حيّة بلا أيّ قيمةٍ مخزَّنة.
 * ‏فإن فتحها محرّكُ جداولَ حقيقيّ (Microsoft Excel، ثم LibreOffice) أعاد حسابها بمحرّكه
 * ‏هو، فصارت أرقامُه **تنفيذًا مستقلًّا** نقارن به تنفيذَنا — على بياناتنا نحن.
 *
 * ‏وهو أقوى من حاسبةٍ على الويب: نفس البيانات، ونفس الملفّ الذي يستلمه العميل، ومحرّكٌ
 * ‏لم يكتبه أحدٌ منّا. وأضعف من مصدرٍ أوّليّ: **الاتّفاق شاهدٌ لا سلطة** — لا يرقّي حقلًا
 * ‏من Tier B إلى A. (`feedback-formula-trust-model`)
 *
 * ⚠️ ‏الفخّ الذي بُني هذا الملفّ ليتجنّبه: لو كتبنا القيمة المخزَّنة مع المعادلة، لقرأ
 * ‏الشاهدُ **رقمَنا نحن** ظانًّا أنه رقم إكسل، فوافق نفسَه وأبلغ اتّفاقًا كاذبًا. ولذلك:
 *   ① ‏لا تُكتب `result` مع أيّ معادلة (انظر `xlsx-formula-writer.ts`).
 *   ② ‏وحالةُ **الضبط السالب** أدناه تحقن عيبًا متعمَّدًا وتشترط أن يُكشف. إن «وافقت»
 *      ‏هذه الحالة، فإعادةُ الحساب لم تجرِ أصلًا وكلُّ خضرةٍ أخرى بلا معنى.
 *
 *   npx tsx scripts/cross-check-excel/run.mts
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve as pathResolve } from "node:path";
import ExcelJS from "exceljs";
import { runTestCalc } from "@/lib/tests/run";
import { buildFormulaSheet, type XlSheet } from "@/lib/tests/xlsx-formulas";
import { writeFormulaSheet, colLetter } from "@/lib/tests/xlsx-formula-writer";

const OUT = "node_modules/.cache/xlsx-witness";

/* ─────────────────────────── ‏الحالات ─────────────────────────── */

type Case = { label: string; testKey: string; raw: unknown; note?: string };

/** ‏ثلاث نقاط من كشف الكحيلي الحقيقي (13/7/2026) — بيانات صدرت فعلًا لعميل. */
const ALKUHAILI = {
  method: "sand_cone",
  standard: "ASTM D1556",
  mdd_ref: 1.8,
  required_rc_percent: 95,
  points: [
    { point_no: "1", wet_soil_g: 2105, jar_cone_before_g: 6519, jar_cone_after_g: 3040, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.67, can_no: "B-1", wet_soil_can_g: 129.6, dry_soil_can_g: 125.8, can_g: 30.2 },
    { point_no: "2", wet_soil_g: 2131, jar_cone_before_g: 6455, jar_cone_after_g: 3070, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, can_no: "B-2", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
    { point_no: "3", wet_soil_g: 2180, jar_cone_before_g: 6474, jar_cone_after_g: 3050, cone_plate_sand_g: 1457, sand_density_g_cm3: 1.64, can_no: "B-3", wet_soil_can_g: 114.7, dry_soil_can_g: 111.5, can_g: 32.5 },
  ],
};

const CASES: Case[] = [
  { label: "الكثافة الحقلية — كشف الكحيلي الحقيقي", testKey: "field_density", raw: ALKUHAILI },
  {
    label: "محتوى الرطوبة — ASTM D2216",
    testKey: "moisture",
    raw: { method: "B", oven_temp_c: 110, determinations: [
      { container_id: "C-1", m_c: 30.2, m_cws: 129.6, m_cs: 125.8 },
      { container_id: "C-2", m_c: 32.5, m_cws: 114.7, m_cs: 111.5 },
    ] },
  },
  {
    label: "بروكتور — أربع نقاط حول الأمثل",
    testKey: "proctor",
    raw: {
      method: "ASTM D1557 (D)", mold_volume_cm3: 2124, mold_mass_g: 4250, gs: 2.7,
      layers: 5, blows: 56, hammer_mass_kg: 4.536, drop_m: 0.4572,
      points: [
        { mold_soil_mass_g: 4250 + 2124 * 2.021, m_c: 30, m_cws: 130, m_cs: 122.0 },
        { mold_soil_mass_g: 4250 + 2124 * 2.115, m_c: 30, m_cws: 130, m_cs: 119.5 },
        { mold_soil_mass_g: 4250 + 2124 * 2.148, m_c: 30, m_cws: 130, m_cs: 117.2 },
        { mold_soil_mass_g: 4250 + 2124 * 2.101, m_c: 30, m_cws: 130, m_cs: 115.0 },
      ],
    },
  },
  {
    label: "حدود أتربرغ — متعدّد النقاط (D4318 §12)",
    testKey: "atterberg",
    raw: {
      ll_method: "A",
      ll_trials: [
        { blows: 33, m_c: 20.0, m_cws: 45.6, m_cs: 38.2 },
        { blows: 26, m_c: 20.1, m_cws: 44.9, m_cs: 37.3 },
        { blows: 18, m_c: 19.8, m_cws: 46.2, m_cs: 38.0 },
      ],
      pl_trials: [
        { m_c: 20.0, m_cws: 32.4, m_cs: 30.2 },
        { m_c: 20.2, m_cws: 33.1, m_cs: 30.8 },
      ],
      organic: false, classify: false,
    },
  },
  {
    label: "التحليل المنخلي — تدرّج كامل",
    testKey: "sieve",
    raw: {
      mode: "soil", standard: "ASTM D6913", total_mass_g: 1000,
      sieves: [
        { label: "3/4\"", opening_mm: 19.0, mass_retained_g: 0 },
        { label: "3/8\"", opening_mm: 9.5, mass_retained_g: 120 },
        { label: "No.4", opening_mm: 4.75, mass_retained_g: 180 },
        { label: "No.10", opening_mm: 2.0, mass_retained_g: 150 },
        { label: "No.40", opening_mm: 0.425, mass_retained_g: 260 },
        { label: "No.200", opening_mm: 0.075, mass_retained_g: 200 },
        { label: "Pan", opening_mm: 0, mass_retained_g: 90 },
      ],
    },
  },
];

/* ───────────────────── ‏الضبط السالب — عيبُ إكسل المختبر نفسه ───────────────────── */

/**
 * ‏تحقن العيب الحقيقيّ الذي وجدناه في إكسل المختبر: الكثافة الجافة كُتبت مساويةً
 * ‏للرطبة بلا القسمة على (1+w/100) — فقفزت نسبة الدك من ٩٢٫٩٪ راسبة إلى ٩٦٫٦٪ «مطابق».
 * ‏قيمُ `expect` تبقى قيمَنا الصحيحة، فيجب أن **يُبلَّغ اختلاف**. إن لم يُبلَّغ فإعادة
 * ‏الحساب لم تجرِ، والأداة تدّعي ما لا تقيس.
 */
function poison(sheet: XlSheet): XlSheet {
  const rows = sheet.rows.map((r) =>
    r.name === "rd" ? { ...r, cells: r.cells.map(() => ({ f: "{rt}" })) } : r,
  );
  return { ...sheet, rows };
}

/* ─────────────────────────── ‏محرّكات إعادة الحساب ─────────────────────────── */

type Engine = { name: string; recalc: (file: string) => void };

function excelEngine(): Engine | null {
  if (process.platform !== "win32") return null;
  try {
    execFileSync("powershell", ["-NoProfile", "-Command",
      "try{$x=New-Object -ComObject Excel.Application;$x.Quit();exit 0}catch{exit 1}"],
      { stdio: "pipe" });
  } catch { return null; }
  return {
    name: "Microsoft Excel",
    recalc(file) {
      const ps = `
$ErrorActionPreference='Stop'
$xl = New-Object -ComObject Excel.Application
$xl.Visible = $false; $xl.DisplayAlerts = $false
try {
  $wb = $xl.Workbooks.Open('${pathResolve(file).replace(/'/g, "''")}')
  $xl.CalculateFullRebuild()
  $wb.Save()
  $wb.Close($true)
} finally { $xl.Quit() }`;
      execFileSync("powershell", ["-NoProfile", "-Command", ps], { stdio: "pipe", timeout: 120_000 });
    },
  };
}

function libreEngine(): Engine | null {
  /*
   * ‏الكشفُ بوجود الملفّ لا بتشغيل `--version`: على ويندوز يتفرّع `soffice.exe` ويترك
   * ‏الأمرَ معلَّقًا بلا خرج، فيبدو «غير مثبَّت» وهو مثبَّت. قِيس: مهلة ٩٠ ثانية بلا ردّ.
   */
  const bin = ["C:/Program Files/LibreOffice/program/soffice.exe",
               "C:/Program Files (x86)/LibreOffice/program/soffice.exe",
               "/usr/bin/soffice", "/usr/local/bin/soffice"].find((p) => existsSync(p));
  if (!bin) return null;
  return {
    name: "LibreOffice Calc",
    recalc(file) {
      const dir = join(OUT, "lo");
      mkdirSync(dir, { recursive: true });
      /*
       * ‏`RecalcMode=force` ‏ضروريّ: LibreOffice افتراضُه لملفّات xlsx **ألّا يُعيد الحساب**
       * ‏عند الفتح. وبلا هذا العَلَم يخرج الملفّ بخلايا فارغة (لأننا لم نخزّن قيمًا) —
       * ‏وهو ما تكشفه حالةُ الضبط السالب على أيّ حال.
       */
      execFileSync(bin, [
        "--headless", "--norestore",
        "--convert-to", "xlsx:Calc MS Excel 2007 XML:{\"RecalcMode\":{\"type\":\"string\",\"value\":\"force\"}}",
        "--outdir", dir, pathResolve(file),
      ], { stdio: "pipe", timeout: 180_000 });
      const produced = join(dir, file.split(/[\\/]/).pop()!);
      execFileSync("powershell", ["-NoProfile", "-Command",
        `Copy-Item -LiteralPath '${pathResolve(produced).replace(/'/g, "''")}' -Destination '${pathResolve(file).replace(/'/g, "''")}' -Force`],
        { stdio: "pipe" });
    },
  };
}

/* ─────────────────────────── ‏المقارنة ─────────────────────────── */

type Row = { case: string; what: string; ours: number | null; theirs: number | null; tol: number; verdict: "agree" | "differ" | "uncomputed" };

async function readBack(file: string, sheet: XlSheet, placedRows: Map<string, { row: number; cols: number[] }>, label: string): Promise<Row[]> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.getWorksheet("الحسابات");
  const out: Row[] = [];
  if (!ws) return out;

  for (const r of sheet.rows) {
    if (!r.expect) continue;
    const p = placedRows.get(r.name);
    if (!p) continue;
    r.expect.forEach((ours, i) => {
      const colIdx = p.cols[i];
      if (colIdx == null) return;
      const cell = ws.getCell(`${colLetter(colIdx)}${p.row}`);
      const v = cell.value as unknown;
      let theirs: number | null = null;
      if (typeof v === "number") theirs = v;
      else if (v && typeof v === "object" && "result" in (v as object)) {
        const res = (v as { result: unknown }).result;
        if (typeof res === "number" && Number.isFinite(res)) theirs = res;
      }
      const tol = r.tol ?? 1e-9;
      const verdict: Row["verdict"] =
        theirs == null || ours == null ? "uncomputed"
          : Math.abs(theirs - ours) <= tol ? "agree" : "differ";
      const col = sheet.columns[i] ?? `#${i + 1}`;
      out.push({ case: label, what: `${r.labelAr} — ${col}`, ours, theirs, tol, verdict });
    });
  }
  return out;
}

async function buildFile(c: Case, transform?: (s: XlSheet) => XlSheet, suffix = "") {
  const run = runTestCalc(c.testKey, c.raw);
  if (!run.ok) throw new Error(`‏تعذّر حساب «${c.label}»: ${run.error}`);
  let sheet = buildFormulaSheet(c.testKey, c.raw, run.result);
  if (!sheet) throw new Error(`‏لا ورقة معادلات للوحدة ${c.testKey}`);
  if (transform) sheet = transform(sheet);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Juhood Pro — witness";
  const placed = writeFormulaSheet(wb, sheet);
  const file = join(OUT, `${c.testKey}${suffix}.xlsx`);
  await wb.xlsx.writeFile(file);
  return { sheet, placed, file };
}

const fmt = (v: number | null) => (v == null ? "—" : String(Math.round(v * 1e6) / 1e6));

async function main() {
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  const engines = [excelEngine(), libreEngine()].filter(Boolean) as Engine[];
  if (!engines.length) {
    console.error("⛔ ‏لا محرّك جداول متاح (لا Excel ولا LibreOffice) — لا يمكن إجراء التحقّق.");
    process.exit(2);
  }

  let hardFail = false;

  for (const engine of engines) {
    console.log(`\n${"═".repeat(78)}\n‏الشاهد: ${engine.name}\n${"═".repeat(78)}`);
    const rows: Row[] = [];

    for (const c of CASES) {
      const { sheet, placed, file } = await buildFile(c, undefined, `_${engine.name.split(" ")[0]}`);
      try { engine.recalc(file); }
      catch (e) {
        console.log(`  ⚠️ ‏تعذّر إعادة حساب «${c.label}»: ${(e as Error).message.split("\n")[0]}`);
        continue;
      }
      rows.push(...(await readBack(file, sheet, placed, c.label)));
    }

    const agree = rows.filter((r) => r.verdict === "agree").length;
    const differ = rows.filter((r) => r.verdict === "differ");
    const unc = rows.filter((r) => r.verdict === "uncomputed");

    for (const r of rows) {
      const mark = r.verdict === "agree" ? "‏✓" : r.verdict === "differ" ? "‏✗" : "‏∅";
      if (r.verdict !== "agree") {
        console.log(`  ${mark} ${r.case} · ${r.what}\n      ‏عندنا ${fmt(r.ours)} · عندهم ${fmt(r.theirs)} · السماح ${r.tol}`);
      }
    }
    console.log(`\n  ‏اتّفاق ${agree} · اختلاف ${differ.length} · لم يُحسب ${unc.length}`);

    /* ── ‏الضبط السالب ── */
    const nc = CASES[0];
    const { sheet, placed, file } = await buildFile(nc, poison, `_${engine.name.split(" ")[0]}_poisoned`);
    let caught = false;
    try {
      engine.recalc(file);
      const pr = await readBack(file, sheet, placed, nc.label);
      caught = pr.some((r) => r.what.includes("الكثافة الجافة") && r.verdict === "differ");
      const rdRow = pr.find((r) => r.what.includes("الكثافة الجافة"));
      console.log(
        `\n  ‏الضبط السالب (عيب إكسل المختبر: ρd = ρt بلا قسمة):\n` +
        `      ‏عندنا ${fmt(rdRow?.ours ?? null)} · ما أعاده ${engine.name} ${fmt(rdRow?.theirs ?? null)}`,
      );
    } catch (e) {
      console.log(`  ⚠️ ‏تعذّر تشغيل الضبط السالب: ${(e as Error).message.split("\n")[0]}`);
    }

    if (caught) {
      console.log(`  ‏✓ كُشف العيب المحقون — إعادةُ الحساب جرت فعلًا، فالاتّفاق أعلاه ذو معنى.`);
    } else {
      hardFail = true;
      console.log(
        `  ‏✗ **لم يُكشف العيب المحقون.** إمّا أن ${engine.name} لم يُعِد الحساب، أو أن\n` +
        `      ‏المقارنة معطوبة. وعليه: كلُّ «اتّفاق» أعلاه لهذا المحرّك **بلا قيمة**.`,
      );
    }
    if (differ.length) hardFail = true;
  }

  console.log(
    `\n‏حدودُ ما يُثبته هذا: الاتّفاق **شاهدٌ لا سلطة** — لا يرقّي حقلًا من Tier B إلى A؛\n` +
    `‏الترقية بمصدرٍ أوّليّ وحده. والاختلافُ لا يعني خطأنا، بل موضعًا يُرجَع فيه للمواصفة.`,
  );
  if (!existsSync(OUT)) return;
  process.exit(hardFail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });

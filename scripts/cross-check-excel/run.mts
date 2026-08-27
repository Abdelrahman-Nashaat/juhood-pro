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
import JSZip from "jszip";
import { readFileSync } from "node:fs";
import { runTestCalc } from "@/lib/tests/run";
import { buildFormulaSheet, type XlSheet } from "@/lib/tests/xlsx-formulas";
import { writeFormulaSheet, colLetter } from "@/lib/tests/xlsx-formula-writer";
import { FORMULA_CASES, type FormulaCase } from "@/lib/tests/xlsx-formulas.cases";
import { evaluateSheet } from "@/lib/sheet/evaluate";

const OUT = "node_modules/.cache/xlsx-witness";

/* ─────────────────────────── ‏الحالات ─────────────────────────── */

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

type Verdict = "agree" | "differ" | "blank";
type Row = { case: string; what: string; ours: number | null; theirs: number | null; tol: number; verdict: Verdict };

/**
 * ‏يقرأ القيم التي **كتبها المحرّك** من XML الورقة مباشرة.
 *
 * ‏ولماذا لا نقرأها بـExcelJS: محلّلها يُسقط `result` حين تكون القيمة **صفرًا**. فخليّةُ
 * «٪ المار = ٠» عند القاع — وقد حسبها إكسل فعلًا وكتب `<v>0</v>` — كانت تُقرأ «لم تُحسب».
 * ‏أي أن أداةَ التحقّق تعمى عن حالةٍ صحيحة تمامًا، وهو خطأٌ في المقياس لا في المُقاس.
 * ‏وقراءةُ الـXML تفرّق فرقًا حاسمًا: `<v>0</v>` قيمةٌ، وغيابُ `<v>` كليًّا عدمُ حساب.
 */
async function engineValues(file: string): Promise<Map<string, number | null>> {
  const zip = await JSZip.loadAsync(readFileSync(file));
  const sheets = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
  if (sheets.length !== 1) throw new Error(`‏توقّعتُ ورقةً واحدة في ملفّ الشاهد، وجدت ${sheets.length}`);
  const xml = await zip.file(sheets[0])!.async("string");
  const out = new Map<string, number | null>();
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"[^>]*>([\s\S]*?)<\/c>/g)) {
    const [, addr, body] = m;
    if (!/<f[\s>]/.test(body)) continue;          // ‏خلايا المعادلات وحدها
    const v = body.match(/<v>([^<]*)<\/v>/);
    const num = v ? Number(v[1]) : NaN;
    out.set(addr, Number.isFinite(num) ? num : null);
  }
  // ‏خلايا القيم المُدخَلة (بلا معادلة) — يحتاجها الشاهد حين يُقارن صفًّا مُدخَلًا.
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"(?![^>]*t="s")[^>]*\/?>(?:<v>([^<]*)<\/v>)?<\/c>/g)) {
    const [, addr, val] = m;
    if (out.has(addr) || val == null) continue;
    const num = Number(val);
    if (Number.isFinite(num)) out.set(addr, num);
  }
  return out;
}

async function readBack(file: string, sheet: XlSheet, placedRows: Map<string, { row: number; cols: number[] }>, label: string): Promise<Row[]> {
  const vals = await engineValues(file);
  const out: Row[] = [];

  for (const r of sheet.rows) {
    if (!r.expect) continue;                       // ‏صفٌّ لم يُعلَن له نظيرٌ عندنا: لا يُقارَن ولا يُعدّ
    const p = placedRows.get(r.name);
    if (!p) continue;
    r.expect.forEach((ours, i) => {
      if (ours == null) return;                    // ‏لا قيمةَ عندنا لهذا العمود — ليست فجوةً في المحرّك
      const colIdx = p.cols[i];
      if (colIdx == null) return;
      const theirs = vals.get(`${colLetter(colIdx)}${p.row}`) ?? null;
      /*
       * ‏سماحٌ **نسبيّ** حيث تكبر المقادير: K بحدود ٢×١٠⁵ kN/m³، وورقةُ إكسل تُغذَّى
       * ‏بالمنحنى المقرَّب (q إلى 0.1 وS إلى 0.01mm) بينما يحسب محرّكنا من غير المقرَّب.
       * ‏فسماحٌ مطلقٌ ضيّق يُدين اتّفاقًا صحيحًا — وقد أدانه فعلًا في أوّل تشغيل.
       */
      const tol = r.relTol != null ? Math.abs(ours) * r.relTol : (r.tol ?? 1e-9);
      const verdict: Verdict =
        theirs == null ? "blank" : Math.abs(theirs - ours) <= tol ? "agree" : "differ";
      const col = sheet.columns[i] ?? `#${i + 1}`;
      out.push({ case: label, what: `${r.labelAr} — ${col}`, ours, theirs, tol, verdict });
    });
  }
  return out;
}

async function buildFile(c: FormulaCase, transform?: (s: XlSheet) => XlSheet, suffix = "") {
  const run = runTestCalc(c.testKey, c.raw);
  if (!run.ok) throw new Error(`‏تعذّر حساب «${c.label}»: ${run.error}`);
  let sheet = buildFormulaSheet(c.testKey, c.raw, run.result);
  if (!sheet) throw new Error(`‏لا ورقة معادلات للوحدة ${c.testKey}`);
  if (transform) sheet = transform(sheet);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Juhood Pro — witness";
  const placed = await writeFormulaSheet(wb, sheet);
  const file = join(OUT, `${c.testKey}${suffix}.xlsx`);
  await wb.xlsx.writeFile(file);
  return { sheet, placed, file };
}

const fmt = (v: number | null) => (v == null ? "—" : String(Math.round(v * 1e6) / 1e6));

/**
 * ‏**الطرفُ الثالث: محرّكُ المعادلات داخل التطبيق.**
 *
 * ‏الجدول الحيّ الذي يحرّره م. حمزة في الشاشة لا يفتح إكسل — يحسب بمحرّكنا نحن
 * (`lib/sheet/engine.ts`). فلو حسب شيئًا وحسب إكسل شيئًا آخر، لرأى رقمين مختلفين
 * ‏لنفس الورقة: على الشاشة، وفي الملفّ الذي ينزّله. وهذا أسوأ من غياب الجدول أصلًا.
 *
 * ‏فيُقاس هنا على **نفس** الحالات المعلومة الجواب، وبنفس السماحات. وبما أنّ إكسل
 * ‏وLibreOffice يوافقان `expect` أعلاه، فموافقةُ محرّكِنا لـ`expect` تعني موافقته لهما.
 */
function appEngineRows(c: FormulaCase): Row[] {
  const run = runTestCalc(c.testKey, c.raw);
  if (!run.ok) throw new Error(`‏تعذّر حساب «${c.label}»: ${run.error}`);
  const sheet = buildFormulaSheet(c.testKey, c.raw, run.result);
  if (!sheet) throw new Error(`‏لا ورقة معادلات للوحدة ${c.testKey}`);
  const ev = evaluateSheet(sheet);

  const out: Row[] = [];
  for (const r of ev.rows) {
    if (r.kind !== "data") continue;
    const src = sheet.rows.find((x) => x.name === r.name);
    if (!src?.expect) continue;
    src.expect.forEach((ours, i) => {
      if (ours == null) return;
      const cell = r.cells[i];
      const theirs = cell && cell.kind === "formula" && !cell.error ? cell.value : null;
      const tol = src.relTol != null ? Math.abs(ours) * src.relTol : (src.tol ?? 1e-9);
      const verdict: Verdict =
        theirs == null ? "blank" : Math.abs(theirs - ours) <= tol ? "agree" : "differ";
      out.push({ case: c.label, what: `${src.labelAr} — ${sheet.columns[i] ?? `#${i + 1}`}`, ours, theirs, tol, verdict });
    });
  }
  return out;
}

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

    for (const c of FORMULA_CASES) {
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
    const unc = rows.filter((r) => r.verdict === "blank");

    for (const r of rows) {
      const mark = r.verdict === "agree" ? "‏✓" : r.verdict === "differ" ? "‏✗" : "‏∅";
      if (r.verdict !== "agree") {
        console.log(`  ${mark} ${r.case} · ${r.what}\n      ‏عندنا ${fmt(r.ours)} · عندهم ${fmt(r.theirs)} · السماح ${r.tol}`);
      }
    }
    console.log(`\n  ‏اتّفاق ${agree} · اختلاف ${differ.length} · لم يُحسب ${unc.length}`);

    /* ── ‏الضبط السالب ── */
    const nc = FORMULA_CASES[0];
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
    if (differ.length || unc.length) hardFail = true;
  }

  /* ── ‏الطرف الثالث: محرّك الجدول الحيّ داخل التطبيق ── */
  console.log(`
${"═".repeat(78)}
‏الشاهد على أنفسنا: محرّك الجدول الحيّ داخل التطبيق
${"═".repeat(78)}`);
  {
    const rows: Row[] = [];
    for (const c of FORMULA_CASES) rows.push(...appEngineRows(c));
    const agree = rows.filter((r) => r.verdict === "agree").length;
    const differ = rows.filter((r) => r.verdict === "differ");
    const unc = rows.filter((r) => r.verdict === "blank");
    for (const r of rows) {
      if (r.verdict === "agree") continue;
      const mark = r.verdict === "differ" ? "‏✗" : "‏∅";
      console.log(`  ${mark} ${r.case} · ${r.what}
      ‏محرّك الحساب ${fmt(r.ours)} · محرّك الجدول ${fmt(r.theirs)} · السماح ${r.tol}`);
    }
    console.log(`
  ‏اتّفاق ${agree} · اختلاف ${differ.length} · لم يُحسب ${unc.length}`);

    // ‏ضبطٌ سالب: نفس العيب المحقون يجب أن يكشفه محرّكُ الجدول أيضًا، وإلّا فهو لا يحسب.
    const nc = FORMULA_CASES[0];
    const run = runTestCalc(nc.testKey, nc.raw);
    if (run.ok) {
      const base = buildFormulaSheet(nc.testKey, nc.raw, run.result);
      if (base) {
        const ev = evaluateSheet(poison(base));
        const rd = ev.rows.find((r) => r.kind === "data" && r.name === "rd");
        const got = rd && rd.kind === "data" ? (rd.cells[0]?.value ?? null) : null;
        const expected = base.rows.find((r) => r.name === "rd")?.expect?.[0] ?? null;
        const caught = got != null && expected != null && Math.abs(got - expected) > 1e-6;
        console.log(`
  ‏الضبط السالب — عندنا ${fmt(expected)} · ما أعاده محرّك الجدول ${fmt(got)}`);
        if (caught) console.log(`  ‏✓ كُشف العيب المحقون — محرّك الجدول يحسب فعلًا.`);
        else { hardFail = true; console.log(`  ‏✗ **لم يُكشف** — محرّك الجدول لا يُعيد الحساب، فاتّفاقه بلا قيمة.`); }
      }
    }
    if (differ.length || unc.length) hardFail = true;
  }

  console.log(
    `\n‏حدودُ ما يُثبته هذا: الاتّفاق **شاهدٌ لا سلطة** — لا يرقّي حقلًا من Tier B إلى A؛\n` +
    `‏الترقية بمصدرٍ أوّليّ وحده. والاختلافُ لا يعني خطأنا، بل موضعًا يُرجَع فيه للمواصفة.`,
  );
  if (!existsSync(OUT)) return;
  process.exit(hardFail ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });

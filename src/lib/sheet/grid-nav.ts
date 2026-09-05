import { colLetter } from "./layout";
import type { EvaluatedSheet } from "./evaluate";
import { parseCellNumber, parseClipboardGrid } from "./cell-input";

/**
 * ‏**منطقُ الجدول — تحديدٌ وملاحةٌ ولصق، بلا DOM.**
 *
 * ‏وُضع هنا لا في المكوّن لسببٍ واحد: هذا هو الجزءُ الذي **يُزيح الأرقام إلى الحقول
 * ‏الخطأ** إن أخطأ، وهو أخطرُ ما في المرحلة. ومنطقٌ داخل مكوّنٍ يُقاس بلقطةِ شاشةٍ لا
 * ‏باختبار — وقد كلّفنا ذلك مرّةً ورقةً كاملة.
 *
 * ‏والعناوينُ هنا **عناوينُ إكسل الحقيقية** (`row` و`col` كما في `layout.ts`)، لا فهارسَ
 * ‏عرضٍ خاصّة بالشاشة. فما يراه م. حمزة في مربّع العنوان هو عنوانُ الخليّة نفسِه في
 * ‏الملفّ الذي ينزّله — لا عنوانٌ ثانٍ يُرجى ألّا ينحرف.
 */

export type CellAddr = { row: number; col: number };

export const addrOf = (a: CellAddr): string => `${colLetter(a.col)}${a.row}`;

export type Selection = { anchor: CellAddr; focus: CellAddr };

export type Box = { r0: number; r1: number; c0: number; c1: number };

/** ‏مستطيلُ التحديد مرتَّبًا — المرساةُ قد تكون أسفلَ البؤرة أو يمينَها. */
export function selectionBox(s: Selection): Box {
  return {
    r0: Math.min(s.anchor.row, s.focus.row),
    r1: Math.max(s.anchor.row, s.focus.row),
    c0: Math.min(s.anchor.col, s.focus.col),
    c1: Math.max(s.anchor.col, s.focus.col),
  };
}

export const inBox = (b: Box, a: CellAddr): boolean =>
  a.row >= b.r0 && a.row <= b.r1 && a.col >= b.c0 && a.col <= b.c1;

/**
 * ‏الخلايا المتاحة للتنقّل: كلُّ خليّةٍ موجودة في الورقة (بما فيها المحسوبة والنصّية —
 * ‏فالمستخدم يتنقّل ليقرأ المعادلة لا ليكتب فقط). أمّا الكتابةُ فلها `isWritable`.
 */
export function sheetBounds(sheet: EvaluatedSheet): Box {
  let r0 = Infinity, r1 = -Infinity, c0 = Infinity, c1 = -Infinity;
  for (const row of sheet.rows) {
    if (row.kind !== "data") continue;
    for (const c of row.cells) {
      if (!c) continue;
      r0 = Math.min(r0, row.row); r1 = Math.max(r1, row.row);
      c0 = Math.min(c0, c.col);   c1 = Math.max(c1, c.col);
    }
  }
  return Number.isFinite(r0) ? { r0, r1, c0, c1 } : { r0: 0, r1: 0, c0: 0, c1: 0 };
}

/**
 * ‏**الكتابةُ مسموحةٌ في خانةِ قياسٍ فقط.** الخليّةُ المحسوبة يملكها محرّكُ الحساب
 * (`lib/tests/**\/calc.ts`)، ‏والكتابةُ فوقها تُحوّل ناتجًا مشتقًّا إلى «قياسٍ» في سجلٍّ
 * ‏معتمَد — وهو ما تمنعه قاعدةُ «لا تُختلق واقعةُ قياس».
 */
export function isWritable(sheet: EvaluatedSheet, a: CellAddr): boolean {
  return sheet.byAddr.get(addrOf(a))?.kind === "input";
}

/**
 * ‏**وهذه أضيق: هل تُكتب في الفحص؟** التحريرُ مسوّدةٌ، والحفظُ واقعة.
 *
 * ‏خانةٌ تُحرَّر ولا تُحفَظ ليست عيبًا — هي ما يجعل «ماذا لو» ممكنًا على قيمةٍ مشتقّة
 * ‏بلا أن تُكتب مكانَ قياس. وخانتا قرص التحميل `p`/`s` مثالُها: مبنيّتان من
 * `result.summary.curve` ‏(مقرَّبة)، فحفظُهما يُحوّل ناتجًا محسوبًا إلى قياسٍ أصليّ في
 * ‏سجلٍّ معتمَد — وهو ما تمنعه قاعدة «لا تُختلق واقعةُ قياس».
 */
export function isSavable(sheet: EvaluatedSheet, a: CellAddr): boolean {
  return sheet.byAddr.get(addrOf(a))?.save != null;
}

/** ‏العناوينُ التي تُحرَّر ولا تُحفَظ — تُعرَض للمستخدم ولا تُخفى. */
export function editableNotSavable(sheet: EvaluatedSheet): string[] {
  const out: string[] = [];
  for (const [addr, c] of sheet.byAddr) if (c.kind === "input" && c.save == null) out.push(addr);
  return out.sort();
}

/** ‏الصفوفُ التي فيها خلايا، مرتَّبة — التنقّلُ الرأسيّ يتخطّى صفوفَ العناوين. */
export function dataRows(sheet: EvaluatedSheet): number[] {
  return sheet.rows.filter((r) => r.kind === "data").map((r) => r.row);
}

export type MoveKey =
  | "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight"
  | "Home" | "End" | "PageUp" | "PageDown";

/**
 * ‏**الحركةُ منطقية لا بصرية.** `ArrowRight` في ورقةٍ من اليمين يتحرّك إلى العمود
 * ‏**السابق** (‏`A` يمينًا كما في إكسل حين `rightToLeft`)، وإلّا اختلف ما يراه عمّا يفعله.
 * ‏وهذا بالضبط ما ينكسر حين يُكتب المنطقُ بمنطق LTR ثمّ يُقلَب بـCSS.
 */
export function moveFocus(
  sheet: EvaluatedSheet,
  from: CellAddr,
  key: MoveKey,
  opts: { rtl?: boolean; jump?: boolean } = {},
): CellAddr {
  const rtl = opts.rtl ?? true;
  const b = sheetBounds(sheet);
  const rows = dataRows(sheet);
  const iRow = rows.indexOf(from.row);

  const stepRow = (d: number): CellAddr => {
    if (iRow < 0) return from;
    const i = opts.jump ? (d < 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, iRow + d));
    return { row: rows[i], col: from.col };
  };
  const stepCol = (d: number): CellAddr => {
    const col = opts.jump ? (d < 0 ? b.c0 : b.c1) : Math.min(b.c1, Math.max(b.c0, from.col + d));
    return { row: from.row, col };
  };

  switch (key) {
    case "ArrowUp": return stepRow(-1);
    case "ArrowDown": return stepRow(+1);
    // ‏في RTL: يمينٌ = عمودٌ أصغر (نحو A).
    case "ArrowRight": return stepCol(rtl ? -1 : +1);
    case "ArrowLeft": return stepCol(rtl ? +1 : -1);
    case "Home": return { row: from.row, col: b.c0 };
    case "End": return { row: from.row, col: b.c1 };
    case "PageUp": return rows.length ? { row: rows[0], col: from.col } : from;
    case "PageDown": return rows.length ? { row: rows[rows.length - 1], col: from.col } : from;
  }
}

/** ‏الخليّةُ التالية في ترتيب `Tab` — تلفّ إلى أوّل الصفّ التالي كما في إكسل. */
export function nextInTabOrder(sheet: EvaluatedSheet, from: CellAddr, back = false): CellAddr {
  const b = sheetBounds(sheet);
  const rows = dataRows(sheet);
  const i = rows.indexOf(from.row);
  const d = back ? -1 : 1;
  // ‏RTL: «التالي» بصريًّا إلى اليسار = عمودٌ أكبر.
  const col = from.col + d;
  if (col >= b.c0 && col <= b.c1) return { row: from.row, col };
  if (i < 0) return from;
  const ni = i + d;
  if (ni < 0 || ni >= rows.length) return from;
  return { row: rows[ni], col: back ? b.c1 : b.c0 };
}

export type PasteWrite = { addr: string; value: number | null };

export type PastePlan = {
  writes: PasteWrite[];
  /** ‏عناوينُ خلايا رُفضت لأنّها محسوبة أو نصّية — تُقال بأسمائها ولا تُبتلع. */
  rejectedComputed: string[];
  /** ‏خلايا وقعت خارج الورقة — الكتلةُ أكبر من موضع اللصق. */
  rejectedOutside: number;
  /** ‏نصٌّ ليس رقمًا ولا فراغًا — لا يصير صفرًا ولا يُكتب. */
  rejectedNotNumber: string[];
};

/**
 * ‏**تخطيطُ لصقِ كتلةٍ من إكسل.**
 *
 * ‏والقاعدةُ الحاكمة: **ما يُرفض يُقال بعنوانه**. لصقةٌ من ثلاثة أعمدة على عمودٍ محسوب
 * ‏تُسقط ثلثَ الأرقام؛ ولو أُسقطت صامتةً لَظنّ الفنّيُّ أنّها دخلت — وهو أسوأ من رفضٍ
 * ‏صريح. ولذلك لا يُرجع هذا التخطيطُ «نجاحًا/فشلًا» بل **ما كُتب وما لم يُكتب ولماذا**.
 *
 * ‏والخليّةُ الفارغة في الكتلة **تمسح** القيمة (‏`null`) ولا تُتخطّى: من مسح خانةً في
 * ‏إكسل ولصق يقصد مسحَها. والمسحُ يحذف المفتاح لاحقًا عند الحفظ ولا يكتب صفرًا.
 */
export function planPaste(
  sheet: EvaluatedSheet,
  target: CellAddr,
  clipboard: string,
): PastePlan {
  const block = parseClipboardGrid(clipboard);
  const rows = dataRows(sheet);
  const iRow = rows.indexOf(target.row);
  const plan: PastePlan = { writes: [], rejectedComputed: [], rejectedOutside: 0, rejectedNotNumber: [] };
  if (iRow < 0) return plan;

  block.forEach((line, dr) => {
    const row = rows[iRow + dr];
    line.forEach((raw, dc) => {
      const col = target.col + dc;
      if (row == null) { plan.rejectedOutside++; return; }
      const addr = addrOf({ row, col });
      const cell = sheet.byAddr.get(addr);
      if (!cell) { plan.rejectedOutside++; return; }
      if (cell.kind !== "input") { plan.rejectedComputed.push(addr); return; }
      const text = raw.trim();
      if (text === "") { plan.writes.push({ addr, value: null }); return; }
      const n = parseCellNumber(text);
      if (n == null) { plan.rejectedNotNumber.push(addr); return; }
      plan.writes.push({ addr, value: n });
    });
  });

  return plan;
}

/** ‏رسالةٌ عربية تصف ما لم يُلصق — فارغةٌ حين لصق كلُّ شيء. */
export function describePaste(p: PastePlan): string | null {
  const parts: string[] = [];
  if (p.rejectedComputed.length) {
    const shown = p.rejectedComputed.slice(0, 6).join(" · ");
    const more = p.rejectedComputed.length - Math.min(6, p.rejectedComputed.length);
    parts.push(`${p.rejectedComputed.length} خليّة محسوبة لا تُكتب (${shown}${more ? ` وأخرى ${more}` : ""})`);
  }
  if (p.rejectedNotNumber.length) {
    parts.push(`${p.rejectedNotNumber.length} خليّة ليست رقمًا (${p.rejectedNotNumber.slice(0, 6).join(" · ")})`);
  }
  if (p.rejectedOutside) parts.push(`${p.rejectedOutside} خليّة خارج الورقة`);
  if (!parts.length) return null;
  return `لُصق ${p.writes.length} · ورُفض: ${parts.join(" · ")}`;
}

/** ‏نسخُ المدى المحدَّد نصًّا يفهمه إكسل — القيمُ المعروضة لا المعادلات. */
export function copyBox(sheet: EvaluatedSheet, box: Box): (string | number | null)[][] {
  const rows = dataRows(sheet).filter((r) => r >= box.r0 && r <= box.r1);
  return rows.map((row) => {
    const line: (string | number | null)[] = [];
    for (let col = box.c0; col <= box.c1; col++) {
      const c = sheet.byAddr.get(addrOf({ row, col }));
      line.push(c ? (c.error ?? c.text ?? c.value) : null);
    }
    return line;
  });
}

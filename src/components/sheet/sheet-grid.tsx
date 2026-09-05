"use client";

import * as React from "react";
import { Download, FunctionSquare, RotateCcw, TriangleAlert, Info } from "lucide-react";
import { evaluateGrid, type EvaluatedCell, type EvaluatedSheet } from "@/lib/sheet/evaluate";
import { colLetter, FIRST_DATA_COL, type SheetGrid as Grid } from "@/lib/sheet/layout";
import { parseCellNumber, toClipboardGrid } from "@/lib/sheet/cell-input";
import {
  addrOf, copyBox, describePaste, planPaste, selectionBox, sheetBounds,
  moveFocus, nextInTabOrder, dataRows,
  type CellAddr, type MoveKey,
} from "@/lib/sheet/grid-nav";

/**
 * ‏**الجدول — «وفية نظام اكسل اقدر اشتغل المعادلات» كما وافق عليه المالك.**
 *
 * ‏النموذجُ المعتمد (`_spec_source/prototypes/proto_43_2.html`، وردّ عليه م. حمزة: «نفذ»)
 * ‏يحمل بالحرف: عناوينَ أعمدةٍ `A·B·C` وأرقامَ صفوف · **شريطَ معادلة** (مربّعُ العنوان
 * ‏و`fx` وحقلُ إدخال) · خليّةً محدَّدةً بإطارٍ ذهبيّ · تمييزَ خلايا المعادلات بلون.
 * ‏وكان عندنا جدولُ HTML بلا شيءٍ من ذلك.
 *
 * ‏**والعناوينُ عناوينُ إكسل الحقيقية.** الورقةُ تُكتب في الملفّ `rightToLeft`، أي أنّ
 * `A` ‏يمينًا؛ والجدولُ هنا `dir="rtl"` فيضع أوّلَ عمودٍ يمينًا كذلك. فما يراه في مربّع
 * ‏العنوان **هو** عنوانُ الخليّة في الملفّ الذي ينزّله — لا عنوانٌ ثانٍ يُرجى ألّا ينحرف.
 *
 * ‏**والمنطقُ كلُّه خارج هذا الملفّ** (`lib/sheet/grid-nav.ts`): الحركة، والتحديد، ولصقُ
 * ‏الكتلة، وما يُقبل وما يُرفض. فهو الجزءُ الذي يُزيح الأرقام إلى الحقول الخطأ إن أخطأ،
 * ‏ومنطقٌ داخل مكوّنٍ يُقاس بلقطة شاشة لا باختبار.
 *
 * ‏**وحدُّ الثقة معروضٌ لا مضمَر:** خانةٌ زرقاء محسوبةٌ لا تُكتب · وخانةٌ صفراء تُحرَّر
 * ‏تجريبًا **ولا تُحفَظ** (مشتقّةٌ أو ثابتُ معيارٍ أو ذاتُ افتراض) · وخانةٌ بيضاء قياسٌ
 * ‏حقيقيّ. وقولُ ذلك على الشاشة أصدق من تركه يظنّ أنّ كلّ ما يكتبه يُحفظ.
 */

type Props = {
  grid: Grid;
  /** ‏رابط تنزيل نفس الورقة ملفَّ إكسل — نفس المعادلات. */
  exportHref?: string;
};

const dec = (v: number | null, dp?: number) =>
  v == null ? "" : dp == null ? String(Math.round(v * 1e6) / 1e6) : v.toFixed(dp);

/** ‏نصُّ الخليّة كما يظهر في شريط المعادلة: المعادلةُ بصيغتها، أو القيمة. */
function barText(c: EvaluatedCell | null): string {
  if (!c) return "";
  if (c.kind === "formula") return `=${c.formula ?? ""}`;
  if (c.kind === "text") return c.text ?? "";
  return c.value == null ? "" : String(c.value);
}

export function SheetGrid({ grid, exportHref }: Props) {
  const [edits, setEdits] = React.useState<Record<string, number | null>>({});
  const [draft, setDraft] = React.useState<Record<string, string>>({});
  const [showFormulas, setShowFormulas] = React.useState(false);
  const [note, setNote] = React.useState<string | null>(null);
  const [sel, setSel] = React.useState<{ anchor: CellAddr; focus: CellAddr } | null>(null);

  const sheet: EvaluatedSheet = React.useMemo(() => evaluateGrid(grid, edits), [grid, edits]);
  const bounds = React.useMemo(() => sheetBounds(sheet), [sheet]);
  const rows = React.useMemo(() => dataRows(sheet), [sheet]);
  const cellRefs = React.useRef(new Map<string, HTMLElement>());

  const dirty = Object.keys(edits).length > 0;
  const errors = React.useMemo(
    () => [...sheet.byAddr.values()].filter((c) => c.error).length,
    [sheet],
  );
  /** ‏خاناتٌ تُحرَّر ولا تُحفَظ — تُعدّ لتُقال، لا لتُخفى. */
  const draftOnly = React.useMemo(
    () => [...sheet.byAddr.values()].filter((c) => c.kind === "input" && c.save == null).length,
    [sheet],
  );

  /*
   * ‏البؤرةُ الابتدائية **مُشتقّةٌ لا محفوظة**: أوّلُ خليّةٍ في الورقة حتى يلمس المستخدم
   * ‏شيئًا. وضبطُها في `useEffect` كان يُطلق تصييرًا متتاليًا بلا داعٍ (‏وأمسكه eslint).
   */
  const first: CellAddr | null = rows.length ? { row: rows[0], col: bounds.c0 } : null;
  const focused = sel?.focus ?? first;
  const focusedCell = focused ? sheet.byAddr.get(addrOf(focused)) ?? null : null;
  const box = sel ? selectionBox(sel) : null;

  const focusCell = React.useCallback((a: CellAddr) => {
    const el = cellRefs.current.get(addrOf(a));
    el?.focus();
  }, []);

  const go = (to: CellAddr, extend: boolean) => {
    setSel((s) => (extend && s ? { anchor: s.anchor, focus: to } : { anchor: to, focus: to }));
    focusCell(to);
  };

  const setCell = (addr: string, text: string) => {
    setDraft((d) => ({ ...d, [addr]: text }));
    const t = text.trim();
    if (t === "") { setEdits((e) => ({ ...e, [addr]: null })); return; }
    const n = parseCellNumber(t);
    // ‏نصٌّ ليس رقمًا لا يُحوَّل صفرًا: الصفرُ الصامت هو عينُ العطب الذي رفع نسبة دكٍّ راسبة.
    if (n != null) setEdits((e) => ({ ...e, [addr]: n }));
  };

  const reset = () => { setEdits({}); setDraft({}); setNote(null); };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!focused) return;
    const k = e.key;
    const moveKeys: MoveKey[] = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"];
    if (moveKeys.includes(k as MoveKey)) {
      /*
       * ‏**الأسهمُ الأفقية داخل حقلِ إدخال: للمؤشّر النصّي حتى يبلغ الحافّة، ثمّ للخليّة.**
       *
       * ‏كان الشرطُ «داخل حقلٍ ⇒ لا تنقّل» — فقِسته على الإنتاج: الخليّةُ لا تتحرّك أفقيًّا
       * ‏أبدًا، لأنّ كلّ خانةِ قياسٍ حقلُ إدخال. أي أنّ الوصفَ المكتوب فوق الجدول
       * (‏«الأسهم تعمل كما في إكسل») كان **ادّعاءً غير صحيح**.
       * ‏والسلوكُ الصحيح هو سلوكُ إكسل نفسِه في وضع التحرير: المؤشّرُ يمشي في النصّ،
       * ‏فإذا بلغ طرفَه انتقل إلى الخليّة المجاورة.
       */
      const el = e.target as HTMLElement;
      const inInput = el.tagName === "INPUT";
      const horizontal = k === "ArrowLeft" || k === "ArrowRight";
      if (inInput && horizontal && !e.shiftKey && !e.ctrlKey) {
        const inp = el as HTMLInputElement;
        const start = inp.selectionStart ?? 0;
        const end = inp.selectionEnd ?? 0;
        const collapsed = start === end;
        // ‏الحقلُ `dir="ltr"`: السهمُ الأيسر نحو بداية النصّ، والأيمنُ نحو نهايته.
        const atEdge = k === "ArrowLeft" ? start === 0 : end === inp.value.length;
        if (!(collapsed && atEdge)) return;
      }
      e.preventDefault();
      go(moveFocus(sheet, focused, k as MoveKey, { rtl: true, jump: e.ctrlKey }), e.shiftKey);
      return;
    }
    if (k === "Tab") { e.preventDefault(); go(nextInTabOrder(sheet, focused, e.shiftKey), false); return; }
    if (k === "Enter") { e.preventDefault(); go(moveFocus(sheet, focused, e.shiftKey ? "ArrowUp" : "ArrowDown"), false); return; }
    if (k === "Escape") { (e.target as HTMLElement).blur(); return; }
  };

  const onCopy = (e: React.ClipboardEvent) => {
    if (!box) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", toClipboardGrid(copyBox(sheet, box)));
    setNote(`نُسخت ${box.r1 - box.r0 + 1}×${box.c1 - box.c0 + 1} خليّة — الصقها في إكسل`);
  };

  const onPaste = (e: React.ClipboardEvent) => {
    if (!focused) return;
    const text = e.clipboardData.getData("text/plain");
    if (!text) return;
    e.preventDefault();
    const plan = planPaste(sheet, focused, text);
    if (plan.writes.length) {
      setEdits((prev) => {
        const next = { ...prev };
        for (const w of plan.writes) next[w.addr] = w.value;
        return next;
      });
      setDraft((prev) => {
        const next = { ...prev };
        for (const w of plan.writes) next[w.addr] = w.value == null ? "" : String(w.value);
        return next;
      });
    }
    // ‏ما رُفض يُقال بعنوانه — لصقةٌ تُسقط ثلثَ الأرقام صامتةً أسوأ من رفضٍ صريح.
    setNote(describePaste(plan) ?? `لُصقت ${plan.writes.length} خليّة`);
  };

  const colCount = 3 + sheet.columns.length;

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-navy">{sheet.titleAr}</h3>
          <p className="text-xs text-muted-foreground">
            الخلايا الزرقاء معادلاتٌ حيّة. غيّر أيّ قياسٍ ويُعاد الحساب فورًا — والأسهمُ ولوحةُ المفاتيح تعملان كما في إكسل.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFormulas((v) => !v)}
            aria-pressed={showFormulas}
            className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-muted"
          >
            <FunctionSquare className="h-3.5 w-3.5" />
            {showFormulas ? "إظهار القيم" : "إظهار المعادلات"}
          </button>
          {dirty && (
            <button
              type="button"
              onClick={reset}
              className="inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-muted"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              إرجاع القياسات الأصلية
            </button>
          )}
          {exportHref && (
            <a
              href={exportHref}
              className="inline-flex items-center gap-1.5 rounded-md bg-navy px-2.5 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              تنزيل ملفّ إكسل
            </a>
          )}
        </div>
      </div>

      {/* ‏شريطُ المعادلة — بندٌ في النموذج المعتمد: مربّعُ العنوان ثمّ fx ثمّ المحتوى. */}
      <div className="flex items-stretch gap-2 rounded-lg border border-border bg-muted/40 p-1.5">
        <output
          className="w-24 shrink-0 rounded border border-border bg-white px-2 py-1 text-center font-mono text-xs text-navy"
          aria-label="عنوان الخليّة المحدَّدة"
          dir="ltr"
        >
          {focused ? addrOf(focused) : "—"}
        </output>
        <span className="self-center font-mono text-sm text-muted-foreground" aria-hidden>fx</span>
        <output
          className="min-w-0 flex-1 truncate rounded border border-border bg-white px-2 py-1 font-mono text-xs text-navy"
          aria-label="محتوى الخليّة المحدَّدة"
          dir="ltr"
          title={barText(focusedCell)}
        >
          {barText(focusedCell)}
        </output>
      </div>

      {dirty && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <TriangleAlert className="ms-1 inline h-3.5 w-3.5" aria-hidden />
          هذه <b>مسوّدة عمل</b>: القيم المعدَّلة هنا لا تُحفظ ولا تُغيّر نتيجة الاختبار المعتمدة.
          للحفظ استخدم حاسبة الاختبار.
        </p>
      )}

      {note && (
        <p className="rounded-md border border-navy/20 bg-navy/5 px-3 py-2 text-xs text-navy" role="status">
          <Info className="ms-1 inline h-3.5 w-3.5" aria-hidden /> {note}
        </p>
      )}

      {errors > 0 && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
          {errors} خليّة تعذّر حسابها — راجع القياسات الناقصة.
        </p>
      )}

      {/* ‏الجدول يمرّر أفقيًّا داخل حاويته: صفحةٌ تنزلق كلُّها على ٣٩٠ بكسل تعطبُ الملاحة. */}
      <div
        className="overflow-x-auto rounded-lg border border-border"
        onKeyDown={onKeyDown}
        onCopy={onCopy}
        onPaste={onPaste}
      >
        <table className="w-full min-w-[420px] border-collapse text-xs sm:min-w-[560px]">
          <caption className="sr-only">{sheet.titleAr} — جدول حسابات بمعادلات حيّة</caption>
          <thead>
            {/* ‏صفُّ عناوين إكسل: A · B · C … مطابقًا للملفّ المنزَّل. */}
            <tr className="bg-muted text-[10px] text-muted-foreground">
              <th scope="col" className="sticky start-0 z-20 w-8 bg-muted px-1 py-0.5 font-mono font-normal" aria-label="أرقام الصفوف" />
              {Array.from({ length: colCount }, (_, i) => (
                <th
                  key={i}
                  scope="col"
                  /*
                   * ‏العمودُ B (‏`Item` الإنجليزي) يُخفى على الضيّق — وقِيس السبب: على
                   * ‏٣٩٠px كانت العناوينُ تملأ الشاشة و**الأرقامُ كلُّها خارجها**، أي أنّ
                   * ‏الورقة تُعرض بلا ما فيها. ويُخفى **حرفُه معه**، فتبقى العناوينُ
                   * ‏صادقةً: A · C · D — وهو بعينه ما يعرضه إكسل حين يُخفى عمود.
                   */
                  className={`px-2 py-0.5 text-center font-mono font-normal ${i === 1 ? "hidden sm:table-cell" : ""}`}
                  dir="ltr"
                >
                  {colLetter(i + 1)}
                </th>
              ))}
            </tr>
            <tr className="bg-navy text-white">
              <th scope="col" className="sticky start-0 z-20 bg-navy px-1 py-2" aria-label="رقم الصفّ" />
              <th scope="col" className="px-2 py-2 text-start font-semibold">البيان</th>
              <th scope="col" className="hidden px-2 py-2 text-start font-semibold sm:table-cell">Item</th>
              <th scope="col" className="px-2 py-2 text-center font-semibold">الوحدة</th>
              {sheet.columns.map((c, i) => (
                <th key={i} scope="col" className="px-2 py-2 text-center font-semibold">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sheet.rows.map((r) =>
              r.kind === "heading" ? (
                <tr key={r.row} className="bg-muted">
                  <th scope="row" className="sticky start-0 z-10 bg-muted px-1 text-center font-mono text-[10px] font-normal text-muted-foreground">
                    {r.row}
                  </th>
                  <th scope="colgroup" colSpan={colCount} className="px-2 py-1.5 text-start text-[11px] font-bold text-gold">
                    {r.labelAr}
                  </th>
                </tr>
              ) : (
                <tr key={r.row} className="border-t border-border even:bg-muted/30">
                  <th scope="row" className="sticky start-0 z-10 bg-inherit px-1 text-center font-mono text-[10px] font-normal text-muted-foreground">
                    {r.row}
                  </th>
                  <td className="px-2 py-1.5 text-start font-medium text-navy">{r.labelAr}</td>
                  <td className="hidden px-2 py-1.5 text-start text-[10px] text-muted-foreground sm:table-cell" dir="ltr">{r.labelEn ?? ""}</td>
                  <td className="px-2 py-1.5 text-center text-muted-foreground" dir="ltr">{r.unit ?? ""}</td>
                  {sheet.columns.map((_, i) => {
                    const cell = r.cells[i] ?? null;
                    const addr = cell?.addr ?? null;
                    const here = addr && focused && addr === addrOf(focused);
                    const inSel = !!(box && cell && cell.col >= box.c0 && cell.col <= box.c1 && r.row >= box.r0 && r.row <= box.r1);
                    return (
                      <Cell
                        key={i}
                        cell={cell}
                        dp={r.dp}
                        showFormula={showFormulas}
                        draft={draft}
                        onEdit={setCell}
                        label={`${r.labelAr} — ${sheet.columns[i] ?? ""}`}
                        selected={!!here}
                        inSelection={inSel}
                        onSelect={() => cell && setSel({ anchor: { row: r.row, col: cell.col }, focus: { row: r.row, col: cell.col } })}
                        register={(el) => {
                          if (!addr) return;
                          if (el) cellRefs.current.set(addr, el);
                          else cellRefs.current.delete(addr);
                        }}
                      />
                    );
                  })}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      {/* ‏مفتاحُ الألوان — حدُّ الثقة يُقال لا يُضمَر. */}
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm border border-navy/40 bg-white" aria-hidden /> قياسٌ يُدخَل
        </li>
        <li className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-sm border border-blue-200 bg-blue-50" aria-hidden /> معادلةٌ محسوبة — لا تُكتب
        </li>
        {draftOnly > 0 && (
          <li className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm border border-amber-300 bg-amber-50" aria-hidden />
            تُجرَّب ولا تُحفَظ ({draftOnly}) — قيمةٌ مشتقّة أو ثابتُ معيار
          </li>
        )}
      </ul>

      {sheet.notes.length > 0 && (
        <ul className="space-y-1 text-[11px] text-muted-foreground">
          {sheet.notes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}
    </div>
  );
}

function Cell({
  cell, dp, showFormula, draft, onEdit, label, selected, inSelection, onSelect, register,
}: {
  cell: EvaluatedCell | null;
  dp?: number;
  showFormula: boolean;
  draft: Record<string, string>;
  onEdit: (addr: string, text: string) => void;
  label: string;
  selected: boolean;
  inSelection: boolean;
  onSelect: () => void;
  register: (el: HTMLElement | null) => void;
}) {
  // ‏الإطارُ الذهبيّ للخليّة المحدَّدة — كما في النموذج المعتمد.
  const ring = selected ? "outline outline-2 -outline-offset-2 outline-gold" : "";
  const band = inSelection && !selected ? "bg-gold/10" : "";

  if (!cell) return <td className={`px-2 py-1.5 text-center text-muted-foreground ${band}`}>—</td>;

  if (cell.kind === "text") {
    return (
      <td
        ref={register}
        tabIndex={-1}
        onFocus={onSelect}
        onClick={onSelect}
        className={`px-2 py-1.5 text-center ${ring} ${band}`}
      >
        {cell.text}
      </td>
    );
  }

  if (cell.kind === "input") {
    // ‏خانةٌ تُحرَّر ولا تُحفَظ: مشتقّةٌ أو ثابتُ معيارٍ أو ذاتُ افتراض. تُميَّز ولا تُقفل —
    // ‏التجريبُ عليها مفيد، والادّعاءُ بأنّها تُحفظ ضارّ.
    const draftOnly = cell.save == null;
    return (
      <td className={`px-1 py-1 ${ring} ${band} ${draftOnly ? "bg-amber-50" : ""}`}>
        <input
          ref={register as (el: HTMLInputElement | null) => void}
          type="text"
          inputMode="decimal"
          aria-label={draftOnly ? `${label} — تُجرَّب ولا تُحفَظ` : label}
          title={draftOnly ? "قيمةٌ مشتقّة أو ثابتُ معيار: تُجرَّب هنا ولا تُحفَظ في الاختبار" : undefined}
          value={draft[cell.addr] ?? (cell.value == null ? "" : String(cell.value))}
          onChange={(e) => onEdit(cell.addr, e.target.value)}
          onFocus={onSelect}
          className="w-full min-w-[64px] rounded border border-transparent bg-transparent px-1.5 py-1 text-center tabular-nums hover:border-border focus:border-navy focus:outline-none"
          dir="ltr"
        />
      </td>
    );
  }

  if (cell.error) {
    return (
      <td
        ref={register}
        tabIndex={-1}
        onFocus={onSelect}
        onClick={onSelect}
        className={`px-2 py-1.5 text-center font-mono text-[11px] text-red-600 ${ring} ${band}`}
        title={cell.formula ?? undefined}
      >
        {cell.error}
      </td>
    );
  }

  const shown = showFormula ? `=${cell.formula}` : cell.text ?? dec(cell.value, dp);

  return (
    <td
      ref={register}
      tabIndex={-1}
      onFocus={onSelect}
      onClick={onSelect}
      className={`bg-blue-50/60 px-2 py-1.5 text-center tabular-nums text-blue-700 ${showFormula ? "font-mono text-[10px]" : "font-medium"} ${ring} ${band}`}
      title={cell.formula ? `=${cell.formula}` : undefined}
      dir="ltr"
    >
      {shown}
    </td>
  );
}

export { FIRST_DATA_COL };

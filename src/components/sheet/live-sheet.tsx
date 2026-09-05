"use client";

import { useMemo, useState } from "react";
import { Download, FunctionSquare, RotateCcw, TriangleAlert } from "lucide-react";
import { evaluateGrid, type EvaluatedCell } from "@/lib/sheet/evaluate";
import { parseCellNumber } from "@/lib/sheet/cell-input";
import type { SheetGrid } from "@/lib/sheet/layout";

/**
 * ‏**الجدول الحيّ — «نظام اكسل اقدر اشتغل المعادلات» داخل التطبيق.**
 *
 * ‏طلبه م. حمزة نصًّا (رسالة ٢٢، وأعاده في ٤٨). وكان ما لديه ملفًّا **ينزّله** ليشتغل في
 * ‏إكسل خارج التطبيق. هنا يشتغل في مكانه: يغيّر وزنًا فتتحرّك الكثافةُ ونسبةُ الدك أمامه.
 *
 * ‏**الورقةُ نفسها في ثلاثة مواضع.** العناوين والمعادلات تأتي من `lib/sheet/layout.ts`،
 * ‏وهي نفسها التي تُكتب في ملفّ إكسل الذي ينزّله وتلك التي يتحقّق منها الشاهد الخارجي.
 * ‏فما يراه على الشاشة **هو** ما في الملفّ — لا نسخةٌ ثانيةٌ يُرجى ألّا تنحرف.
 *
 * ‏**وحدُّه صريحٌ للمستخدم:** هذا الجدول **مسوّدةُ عمل**. تعديلُ رقمٍ هنا لا يمسّ نتيجة
 * ‏الاختبار المحفوظة ولا يمرّ من بوابة الاعتماد — الحفظ يبقى من الحاسبة وحدها. وقولُ
 * ‏ذلك على الشاشة أصدق من تركه يظنّ أنه عدّل نتيجةً معتمدة.
 */

type Props = {
  grid: SheetGrid;
  /** ‏رابط تنزيل نفس الورقة ملفَّ إكسل — نفس المعادلات. */
  exportHref?: string;
};

const dec = (v: number | null, dp?: number) =>
  v == null ? "" : dp == null ? String(Math.round(v * 1e6) / 1e6) : v.toFixed(dp);

export function LiveSheet({ grid, exportHref }: Props) {
  const [edits, setEdits] = useState<Record<string, number | null>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [showFormulas, setShowFormulas] = useState(false);

  const sheet = useMemo(() => evaluateGrid(grid, edits), [grid, edits]);
  const dirty = Object.keys(edits).length > 0;
  const errors = useMemo(
    () => [...sheet.byAddr.values()].filter((c) => c.error).length,
    [sheet],
  );

  const setCell = (addr: string, text: string) => {
    setDraft((d) => ({ ...d, [addr]: text }));
    const t = text.trim();
    if (t === "") { setEdits((e) => ({ ...e, [addr]: null })); return; }
    /*
     * ‏**المطبِّعُ مشتركٌ مع المستورد** (`lib/sheet/cell-input`). كان هنا تنفيذٌ ثانٍ يقرأ
     * ‏الأرقام `٠-٩` **ولا يقرأ الفاصلة العشرية العربية `٫`** — فالفنّيُّ بلوحةٍ عربية يكتب
     * `1٫67` ‏فيقبلها الملفُّ المرفوع وترفضها الشاشةُ صامتةً. جوابان لمدخلٍ واحد.
     */
    const n = parseCellNumber(t);
    // ‏نصٌّ ليس رقمًا لا يُحوَّل صفرًا: الصفرُ الصامت هو عينُ العطب الذي رفع نسبة دكٍّ راسبة.
    if (n != null) setEdits((e) => ({ ...e, [addr]: n }));
  };

  const reset = () => { setEdits({}); setDraft({}); };

  return (
    <div className="space-y-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-navy">{sheet.titleAr}</h3>
          <p className="text-xs text-muted-foreground">
            الخلايا الزرقاء معادلاتٌ حيّة. غيّر أيّ قياسٍ ويُعاد الحساب فورًا.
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

      {dirty && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <TriangleAlert className="ms-1 inline h-3.5 w-3.5" aria-hidden />
          هذه <b>مسوّدة عمل</b>: القيم المعدَّلة هنا لا تُحفظ ولا تُغيّر نتيجة الاختبار المعتمدة.
          للحفظ استخدم حاسبة الاختبار.
        </p>
      )}

      {errors > 0 && (
        <p className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
          {errors} خليّة تعذّر حسابها — راجع القياسات الناقصة.
        </p>
      )}

      {/* ‏الجدول يمرّر أفقيًّا داخل حاويته: صفحةٌ تنزلق كلُّها على ٣٩٠ بكسل تعطبُ الملاحة. */}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full min-w-[560px] border-collapse text-xs">
          <thead>
            <tr className="bg-navy text-white">
              <th scope="col" className="sticky start-0 z-10 bg-navy px-2 py-2 text-start font-semibold">البيان</th>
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
                  <th scope="colgroup" colSpan={2 + sheet.columns.length} className="px-2 py-1.5 text-start text-[11px] font-bold text-gold">
                    {r.labelAr}
                  </th>
                </tr>
              ) : (
                <tr key={r.row} className="border-t border-border even:bg-muted/30">
                  <th scope="row" className="sticky start-0 z-10 bg-inherit px-2 py-1.5 text-start font-medium text-navy">
                    {r.labelAr}
                    {r.labelEn && <span className="block text-[10px] font-normal text-muted-foreground" dir="ltr">{r.labelEn}</span>}
                  </th>
                  <td className="px-2 py-1.5 text-center text-muted-foreground" dir="ltr">{r.unit ?? ""}</td>
                  {sheet.columns.map((_, i) => (
                    <Cell
                      key={i}
                      cell={r.cells[i] ?? null}
                      dp={r.dp}
                      showFormula={showFormulas}
                      draft={draft}
                      onEdit={setCell}
                      label={`${r.labelAr} — ${sheet.columns[i] ?? ""}`}
                    />
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      {sheet.notes.length > 0 && (
        <ul className="space-y-1 text-[11px] text-muted-foreground">
          {sheet.notes.map((n, i) => <li key={i}>{n}</li>)}
        </ul>
      )}
    </div>
  );
}

function Cell({
  cell, dp, showFormula, draft, onEdit, label,
}: {
  cell: EvaluatedCell | null;
  dp?: number;
  showFormula: boolean;
  draft: Record<string, string>;
  onEdit: (addr: string, text: string) => void;
  label: string;
}) {
  if (!cell) return <td className="px-2 py-1.5 text-center text-muted-foreground">—</td>;

  if (cell.kind === "text") {
    return <td className="px-2 py-1.5 text-center">{cell.text}</td>;
  }

  if (cell.kind === "input") {
    return (
      <td className="px-1 py-1">
        <input
          type="text"
          inputMode="decimal"
          aria-label={label}
          value={draft[cell.addr] ?? (cell.value == null ? "" : String(cell.value))}
          onChange={(e) => onEdit(cell.addr, e.target.value)}
          className="w-full min-w-[64px] rounded border border-transparent bg-white px-1.5 py-1 text-center tabular-nums hover:border-border focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy"
          dir="ltr"
        />
      </td>
    );
  }

  if (cell.error) {
    return (
      <td className="px-2 py-1.5 text-center font-mono text-[11px] text-red-600" title={cell.formula ?? undefined}>
        {cell.error}
      </td>
    );
  }

  const shown = showFormula
    ? `=${cell.formula}`
    : cell.text ?? dec(cell.value, dp);

  return (
    <td
      className={`px-2 py-1.5 text-center tabular-nums text-blue-700 ${showFormula ? "font-mono text-[10px]" : "font-medium"}`}
      title={cell.formula ? `=${cell.formula}` : undefined}
      dir="ltr"
    >
      {shown}
    </td>
  );
}

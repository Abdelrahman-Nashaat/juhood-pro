"use client";

import * as React from "react";
import Link from "next/link";
import { Printer, X } from "lucide-react";

/**
 * Batch selection for label printing.
 *
 * Labels are never printed one at a time — a technician comes back from a site with a
 * box of bags, so the unit of work is "this job's samples", not "this sample". Hence a
 * provider around the table rather than a print button per row (that one exists too, in
 * the row menu, for the odd re-print of a smudged label).
 *
 * The provider is a client component wrapping server-rendered rows: the checkboxes and
 * the action bar share context across the boundary, while the table itself stays a
 * server component and keeps its data fetching where it is.
 */

type Ctx = {
  selected: Set<string>;
  toggle: (id: string) => void;
  setMany: (ids: string[], on: boolean) => void;
  clear: () => void;
};

const SelectionContext = React.createContext<Ctx | null>(null);

function useSelection(): Ctx {
  const ctx = React.useContext(SelectionContext);
  if (!ctx) throw new Error("SelectionContext مفقود — لُفّ الجدول بـSelectionProvider.");
  return ctx;
}

export function SelectionProvider({ children }: { children: React.ReactNode }) {
  const [selected, setSelected] = React.useState<Set<string>>(new Set());

  const value = React.useMemo<Ctx>(
    () => ({
      selected,
      toggle: (id) =>
        setSelected((prev) => {
          const next = new Set(prev);
          if (next.has(id)) next.delete(id);
          else next.add(id);
          return next;
        }),
      setMany: (ids, on) =>
        setSelected((prev) => {
          const next = new Set(prev);
          for (const id of ids) {
            if (on) next.add(id);
            else next.delete(id);
          }
          return next;
        }),
      clear: () => setSelected(new Set()),
    }),
    [selected],
  );

  return <SelectionContext.Provider value={value}>{children}</SelectionContext.Provider>;
}

const BOX =
  "h-4 w-4 cursor-pointer rounded border-navy/30 accent-[#C9A24B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/40";

export function SelectAllCheckbox({ ids }: { ids: string[] }) {
  const { selected, setMany } = useSelection();
  const ref = React.useRef<HTMLInputElement>(null);
  const onPage = ids.filter((id) => selected.has(id)).length;
  const all = ids.length > 0 && onPage === ids.length;

  // ‏الحالة الثالثة (بعضٌ محدَّد) لا تُضبط إلا من JS — لا سمة HTML لها.
  React.useEffect(() => {
    if (ref.current) ref.current.indeterminate = onPage > 0 && !all;
  }, [onPage, all]);

  return (
    <input
      ref={ref}
      type="checkbox"
      className={BOX}
      checked={all}
      onChange={(e) => setMany(ids, e.target.checked)}
      aria-label="اختيار كل العينات في هذه الصفحة"
    />
  );
}

export function RowCheckbox({ id, code }: { id: string; code: string | null }) {
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      className={BOX}
      checked={selected.has(id)}
      onChange={() => toggle(id)}
      aria-label={`اختيار العيّنة ${code ?? id}`}
    />
  );
}

/**
 * Sticky bar; renders nothing until something is selected, so it costs no vertical space
 * in the common case of just reading the list.
 */
export function LabelPrintBar() {
  const { selected, clear } = useSelection();
  if (selected.size === 0) return null;

  const ids = [...selected].join(",");
  return (
    <div className="sticky bottom-4 z-20 mx-auto flex w-fit items-center gap-3 rounded-xl border border-gold/40 bg-navy px-4 py-2.5 text-white shadow-lg print:hidden">
      <span className="text-sm">{selected.size} عيّنة مختارة</span>
      <Link
        href={`/samples/labels?ids=${ids}`}
        className="inline-flex items-center gap-1.5 rounded-lg bg-gold px-3 py-1.5 text-sm font-semibold text-navy transition hover:bg-gold-300"
      >
        <Printer className="h-4 w-4" /> طباعة ملصقات
      </Link>
      <button
        type="button"
        onClick={clear}
        className="rounded-lg p-1.5 text-white/70 transition hover:bg-white/10 hover:text-white"
        aria-label="إلغاء الاختيار"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

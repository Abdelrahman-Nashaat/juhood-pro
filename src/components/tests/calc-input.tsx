"use client";

import * as React from "react";
import { CircleAlert } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Labeled numeric field: label linked via htmlFor, mobile decimal keyboard, no negative spinner. */
export function NumField({
  label, value, onChange, readOnly, min = 0, hint, placeholder,
}: {
  label: string; value: string; onChange: (v: string) => void; readOnly?: boolean; min?: number; hint?: string; placeholder?: string;
}) {
  const id = React.useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Input id={id} type="number" dir="ltr" min={min} step="any" inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} disabled={readOnly} placeholder={placeholder} />
      {hint && <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Table-cell numeric input; `label` + row number feed aria-label since table cells have no visible <Label>. */
export function CellNum({
  label, row, value, onChange, disabled, invalid, min = 0,
}: {
  label: string; row: number; value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean; min?: number;
}) {
  return (
    <Input
      type="number" dir="ltr" min={min} step="any" inputMode="decimal"
      aria-label={`${label} — صف ${row}`} aria-invalid={invalid || undefined}
      className={invalid ? "border-red-300 bg-red-50" : undefined}
      value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
    />
  );
}

/**
 * Results-card status when there is no computable result yet:
 * neutral hint while the form is untouched, the actual schema error once the user typed something —
 * never a silent placeholder over a real validation failure.
 */
export function CalcBlocked({ error, hasInput, hint }: { error?: string; hasInput: boolean; hint: string }) {
  if (!hasInput || !error) return <p className="text-sm text-muted-foreground">{hint}</p>;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-medium">لا يمكن الحساب بعد</p>
        <p className="mt-0.5">{error}</p>
      </div>
    </div>
  );
}

/** Inline warning listing partially-filled table rows; pair with blocking the save. */
export function PartialRowsNote({ rows, table }: { rows: number[]; table: string }) {
  if (!rows.length) return null;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
      <CircleAlert className="h-3.5 w-3.5 shrink-0" />
      {table}: {rows.length === 1 ? `الصف ${rows[0]} غير مكتمل` : `الصفوف ${rows.join("، ")} غير مكتملة`} — أكمل الخانات الناقصة أو احذف الصف، وإلا فلن تدخل في الحساب.
    </p>
  );
}

/** True when some (but not all) of the row's cells are filled — the silent-drop case. */
export function isPartialRow(cells: string[]): boolean {
  const filled = cells.filter((c) => c.trim() !== "").length;
  return filled > 0 && filled < cells.length;
}

/**
 * Unsaved-work guard for the calculators: baselines the first-render payload (defaults applied),
 * flags divergence, and arms beforeunload while dirty. Client-side <Link> navigation can't be
 * intercepted reliably in the App Router, so pair this with the visible UnsavedChip.
 */
export function useUnsavedGuard(raw: unknown): { dirty: boolean; markClean: () => void } {
  const serialized = JSON.stringify(raw);
  const [baseline, setBaseline] = React.useState<string | null>(null);
  if (baseline === null) setBaseline(serialized); // first render only
  const dirty = baseline !== null && baseline !== serialized;

  React.useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  return { dirty, markClean: () => setBaseline(serialized) };
}

/** Small amber chip beside the save buttons while there are unsaved changes. */
export function UnsavedChip({ dirty }: { dirty: boolean }) {
  if (!dirty) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-medium text-amber-800">
      <CircleAlert className="h-3 w-3" /> تغييرات غير محفوظة
    </span>
  );
}

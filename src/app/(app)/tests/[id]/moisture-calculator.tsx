"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { CellNum, CalcBlocked, PartialRowsNote, isPartialRow, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { runTestCalc } from "@/lib/tests/run";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

type Row = { container_id: string; m_c: string; m_cws: string; m_cs: string };
type Raw = {
  method?: "A" | "B";
  oven_temp_c?: number;
  max_particle_size_mm?: number | null;
  determinations?: { container_id?: string; m_c?: number; m_cws?: number; m_cs?: number }[];
};

const EMPTY: Row = { container_id: "", m_c: "", m_cws: "", m_cs: "" };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };

function buildRaw(method: "A" | "B", oven: string, maxSize: string, rows: Row[]): Raw {
  const determinations = rows
    .map((r) => ({ container_id: r.container_id, m_c: num(r.m_c), m_cws: num(r.m_cws), m_cs: num(r.m_cs) }))
    .filter((d) => d.m_c !== undefined && d.m_cws !== undefined && d.m_cs !== undefined);
  return {
    method,
    oven_temp_c: num(oven) ?? 110,
    max_particle_size_mm: maxSize.trim() === "" ? null : num(maxSize) ?? null,
    determinations,
  };
}

export function MoistureCalculator({
  testId, standard, standards, initialRaw, readOnly,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as Raw;
  const [std, setStd] = React.useState(standard);
  const [method, setMethod] = React.useState<"A" | "B">(init.method ?? "B");
  const [oven, setOven] = React.useState(numStr(init.oven_temp_c ?? 110));
  const [maxSize, setMaxSize] = React.useState(numStr(init.max_particle_size_mm));
  const [rows, setRows] = React.useState<Row[]>(
    init.determinations?.length
      ? init.determinations.map((d) => ({ container_id: d.container_id ?? "", m_c: numStr(d.m_c), m_cws: numStr(d.m_cws), m_cs: numStr(d.m_cs) }))
      : [{ ...EMPTY }, { ...EMPTY }],
  );
  const [pending, start] = React.useTransition();

  const raw = buildRaw(method, oven, maxSize, rows);
  const run = runTestCalc("moisture", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  // A determination someone started but didn't finish must block saving — buildRaw's filter
  // would otherwise drop it from the payload silently (data loss on reload).
  const partialRows = rows.flatMap((r, i) => (isPartialRow([r.m_c, r.m_cws, r.m_cs]) ? [i + 1] : []));
  const hasInput = rows.some((r) => [r.m_c, r.m_cws, r.m_cs].some((s) => s.trim() !== ""));

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { ...EMPTY }]);
  const removeRow = (i: number) => setRows((rs) => (rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs));

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (partialRows.length) {
      toast.error("توجد قراءات غير مكتملة — أكمل أوزانها الثلاثة أو احذفها قبل الحفظ.");
      return;
    }
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال البيانات — ASTM D2216</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة والطريقة</Label>
              <Select value={std} onValueChange={(v) => { setStd(v); setMethod(v.includes("(A)") ? "A" : "B"); }} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة والطريقة"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="oven">حرارة الفرن (°م)</Label>
              <Input id="oven" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={oven} onChange={(e) => setOven(e.target.value)} disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="maxsize">أقصى حجم حبيبات (mm)</Label>
              <Input id="maxsize" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={maxSize} onChange={(e) => setMaxSize(e.target.value)} placeholder="اختياري" disabled={readOnly} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">الوعاء</th>
                  <th className="p-2 text-start font-medium">وزن الوعاء M_c (g)</th>
                  <th className="p-2 text-start font-medium">وعاء+رطب M_cws (g)</th>
                  <th className="p-2 text-start font-medium">وعاء+جاف M_cs (g)</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const partial = partialRows.includes(i + 1);
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><Input aria-label={`رقم الوعاء — صف ${i + 1}`} value={r.container_id} onChange={(e) => setRow(i, { container_id: e.target.value })} placeholder={`#${i + 1}`} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="وزن الوعاء M_c (g)" row={i + 1} value={r.m_c} onChange={(v) => setRow(i, { m_c: v })} disabled={readOnly} invalid={partial && r.m_c.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="وعاء+رطب M_cws (g)" row={i + 1} value={r.m_cws} onChange={(v) => setRow(i, { m_cws: v })} disabled={readOnly} invalid={partial && r.m_cws.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="وعاء+جاف M_cs (g)" row={i + 1} value={r.m_cs} onChange={(v) => setRow(i, { m_cs: v })} disabled={readOnly} invalid={partial && r.m_cs.trim() === ""} /></td>
                      <td className="p-1.5 text-center">
                        {!readOnly && rows.length > 1 && (
                          <button type="button" onClick={() => removeRow(i)} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive" aria-label={`حذف قراءة الصف ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PartialRowsNote rows={partialRows} table="جدول القراءات" />

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-4 w-4" /> إضافة قراءة</Button>
              <div className="ms-auto flex items-center gap-2">
                <UnsavedChip dirty={dirty} />
                <Button type="button" variant="outline" onClick={() => save(false)} disabled={pending || !run.ok}>حفظ مسودة</Button>
                <Button type="button" onClick={() => save(true)} disabled={pending || !run.ok || hasErrors}>إكمال الإدخال</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>النتائج</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (
            <>
              <ResultsGrid fields={result.fields} />
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={hasInput} hint="أدخل قراءة واحدة صحيحة على الأقل (الأوزان الثلاثة) لعرض النتائج." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

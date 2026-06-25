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
import { EChart } from "@/components/charts/echart";
import { runTestCalc } from "@/lib/tests/run";
import { sieveChartOption } from "@/lib/tests/sieve/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

type Row = { label: string; opening_mm: string; mass_retained_g: string };
const DEFAULT_NEST: { label: string; opening_mm: number }[] = [
  { label: "3/8″", opening_mm: 9.5 }, { label: "No.4", opening_mm: 4.75 }, { label: "No.10", opening_mm: 2.0 },
  { label: "No.20", opening_mm: 0.85 }, { label: "No.40", opening_mm: 0.425 }, { label: "No.60", opening_mm: 0.25 },
  { label: "No.100", opening_mm: 0.15 }, { label: "No.200", opening_mm: 0.075 }, { label: "Pan", opening_mm: 0 },
];
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };

type RawShape = {
  mode?: "soil" | "aggregate"; standard?: string; total_mass_g?: number | null;
  sieves?: { label?: string; opening_mm?: number; mass_retained_g?: number }[];
};

export function SieveCalculator({
  testId, standard, standards, initialRaw, readOnly,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [mode, setMode] = React.useState<"soil" | "aggregate">(init.mode ?? "soil");
  const [totalMass, setTotalMass] = React.useState(numStr(init.total_mass_g));
  const [rows, setRows] = React.useState<Row[]>(
    init.sieves?.length
      ? init.sieves.map((s) => ({ label: s.label ?? "", opening_mm: numStr(s.opening_mm), mass_retained_g: numStr(s.mass_retained_g) }))
      : DEFAULT_NEST.map((s) => ({ label: s.label, opening_mm: String(s.opening_mm), mass_retained_g: "" })),
  );
  const [pending, start] = React.useTransition();

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { label: "", opening_mm: "", mass_retained_g: "" }]);
  const removeRow = (i: number) => setRows((rs) => (rs.length > 2 ? rs.filter((_, idx) => idx !== i) : rs));

  const raw: RawShape = {
    mode, standard: std,
    total_mass_g: num(totalMass) ?? null,
    sieves: rows
      .map((r) => ({ label: r.label, opening_mm: num(r.opening_mm), mass_retained_g: num(r.mass_retained_g) }))
      .filter((s) => s.opening_mm !== undefined && s.mass_retained_g !== undefined),
  };
  const run = runTestCalc("sieve", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const chartOption = result ? sieveChartOption(result.summary as Parameters<typeof sieveChartOption>[0]) : null;
  const sumRetained = rows.reduce((s, r) => s + (num(r.mass_retained_g) ?? 0), 0);

  function save(finalize: boolean) {
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال التدرّج — مناخل</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={setStd} disabled={readOnly}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الوضع</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as "soil" | "aggregate")} disabled={readOnly}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="soil">تربة (USCS)</SelectItem>
                  <SelectItem value="aggregate">ركام (معامل النعومة)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الكتلة الكلية الجافة (g)</Label>
              <Input type="number" dir="ltr" value={totalMass} onChange={(e) => setTotalMass(e.target.value)} placeholder={`المجموع ${sumRetained || ""}`} disabled={readOnly} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">المنخل</th>
                  <th className="p-2 text-start font-medium">الفتحة (mm)</th>
                  <th className="p-2 text-start font-medium">المحتجز (g)</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="p-1.5"><Input value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} disabled={readOnly} /></td>
                    <td className="p-1.5"><Input type="number" dir="ltr" value={r.opening_mm} onChange={(e) => setRow(i, { opening_mm: e.target.value })} disabled={readOnly} /></td>
                    <td className="p-1.5"><Input type="number" dir="ltr" value={r.mass_retained_g} onChange={(e) => setRow(i, { mass_retained_g: e.target.value })} disabled={readOnly} /></td>
                    <td className="p-1.5 text-center">
                      {!readOnly && rows.length > 2 && (
                        <button type="button" onClick={() => removeRow(i)} className="text-muted-foreground hover:text-destructive" aria-label="حذف"><Trash2 className="h-4 w-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-4 w-4" /> إضافة منخل</Button>
              <div className="ms-auto flex gap-2">
                <Button type="button" variant="outline" onClick={() => save(false)} disabled={pending || !run.ok}>حفظ مسودة</Button>
                <Button type="button" onClick={() => save(true)} disabled={pending || !run.ok || hasErrors}>إكمال الإدخال</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>النتائج ومنحنى التدرّج</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (
            <>
              <ResultsGrid fields={result.fields} />
              {chartOption && <EChart option={chartOption} />}
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">أدخل أوزان المحتجز لكل منخل لعرض المنحنى والنتائج.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

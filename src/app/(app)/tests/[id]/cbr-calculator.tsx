"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { NumField, CellNum, CalcBlocked, PartialRowsNote, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { EChart } from "@/components/charts/echart";
import { runTestCalc } from "@/lib/tests/run";
import { cbrChartOption } from "@/lib/tests/cbr/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
type Row = { penetration_mm: string; load: string };
const DEFAULT_PEN = [0, 0.64, 1.27, 1.91, 2.54, 3.18, 3.81, 5.08, 7.62, 10.16];

type RawShape = Record<string, unknown> & {
  points?: { penetration_mm?: number; load_kN?: number | null; ring_div?: number | null }[];
  soaked?: boolean;
  ring_factor_kN_per_div?: number | null;
};

export function CbrCalculator({ testId, standard, standards, initialRaw, readOnly }: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [area, setArea] = React.useState(numStr((init.piston_area_mm2 as number) ?? 1935));
  const [zero, setZero] = React.useState(numStr((init.zero_offset_mm as number) ?? 0));
  const [soaked, setSoaked] = React.useState(!!init.soaked);
  const [swell, setSwell] = React.useState(numStr(init.swell_change_mm as number));
  const [height, setHeight] = React.useState(numStr((init.specimen_height_mm as number) ?? 116.43));
  // Load entry mode: direct kN, or proving-ring divisions × calibrated factor (GeoSystem-parity).
  const [loadMode, setLoadMode] = React.useState<"load" | "ring">(init.ring_factor_kN_per_div != null ? "ring" : "load");
  const [ringFactor, setRingFactor] = React.useState(numStr(init.ring_factor_kN_per_div));
  const [rerun, setRerun] = React.useState(!!init.rerun_confirmed);
  const [rows, setRows] = React.useState<Row[]>(
    init.points?.length
      ? init.points.map((p) => ({ penetration_mm: numStr(p.penetration_mm), load: numStr(p.ring_div ?? p.load_kN) }))
      : DEFAULT_PEN.map((p) => ({ penetration_mm: String(p), load: "" })),
  );
  const [pending, start] = React.useTransition();

  const ringF = num(ringFactor);
  // A reading someone started but didn't finish must block saving — the .filter below would drop
  // it silently. Pristine rows have penetrations pre-filled, so empty loads count only once one was typed.
  const anyLoad = rows.some((r) => r.load.trim() !== "");
  const partialRows = rows.flatMap((r, i) => {
    const hasPen = r.penetration_mm.trim() !== "", hasLoad = r.load.trim() !== "";
    return (hasLoad && !hasPen) || (anyLoad && hasPen && !hasLoad) ? [i + 1] : [];
  });
  const raw: RawShape = {
    standard: std, piston_area_mm2: num(area) ?? 1935, zero_offset_mm: num(zero) ?? 0,
    soaked, swell_change_mm: num(swell) ?? null, specimen_height_mm: num(height) ?? 116.43,
    rerun_confirmed: rerun,
    ring_factor_kN_per_div: loadMode === "ring" ? ringF ?? null : null,
    points: rows.map((r) => {
      const v = num(r.load);
      return loadMode === "ring"
        ? { penetration_mm: num(r.penetration_mm), ring_div: v }
        : { penetration_mm: num(r.penetration_mm), load_kN: v };
    }).filter((p) => p.penetration_mm !== undefined && (("load_kN" in p ? p.load_kN : p.ring_div) !== undefined)),
  };
  const run = runTestCalc("cbr", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const chartOption = result ? cbrChartOption(result.summary as Parameters<typeof cbrChartOption>[0]) : null;

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (partialRows.length) {
      toast.error("توجد قراءات غير مكتملة — أكمل خاناتها أو احذفها قبل الحفظ.");
      return;
    }
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); } else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال CBR — ASTM D1883</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={setStd} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة"><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <NumField label="مساحة المكبس (mm²)" value={area} onChange={setArea} readOnly={readOnly} />
            <NumField label="تصحيح الصفر P₀ (مم)" value={zero} onChange={setZero} readOnly={readOnly} />
            <div className="flex items-end"><label className="flex items-center gap-2 text-sm text-navy"><input type="checkbox" checked={soaked} onChange={(e) => setSoaked(e.target.checked)} disabled={readOnly} /> مغمور (نقع)</label></div>
          </div>
          <label className="flex items-start gap-2 text-sm text-navy">
            <input type="checkbox" className="mt-0.5" checked={rerun} onChange={(e) => setRerun(e.target.checked)} disabled={readOnly} />
            <span>
              تأكيد إعادة الاختبار (D1883 §9)
              <span className="block text-xs text-muted-foreground">عندما تتجاوز قيمة CBR عند 0.2 بوصة قيمة 0.1 بوصة، تشترط المواصفة إعادة الاختبار؛ فعّل هذا الخيار إذا أُعيد وتكررت النتيجة لاعتماد قيمة 0.2 بوصة.</span>
            </span>
          </label>
          {soaked && (
            <div className="grid grid-cols-2 gap-3">
              <NumField label="تغيّر الارتفاع ΔL (مم)" value={swell} onChange={setSwell} readOnly={readOnly} />
              <NumField label="ارتفاع العينة H₀ (مم)" value={height} onChange={setHeight} readOnly={readOnly} />
            </div>
          )}

          {/* Load entry: direct kN, or proving-ring divisions × factor (field-sheet parity) */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">طريقة إدخال الحمل</Label>
              <Select value={loadMode} onValueChange={(v) => setLoadMode(v as "load" | "ring")} disabled={readOnly}>
                <SelectTrigger aria-label="طريقة إدخال الحمل"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="load">حمل مباشر (kN)</SelectItem>
                  <SelectItem value="ring">قراءة حلقة القياس (أقسام)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {loadMode === "ring" && (
              <NumField label="معامل الحلقة (kN/قسم) — من شهادة المعايرة" value={ringFactor} onChange={setRingFactor} readOnly={readOnly} />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">الاختراق (مم)</th>
                  <th className="p-2 text-start font-medium">{loadMode === "ring" ? "قراءة الحلقة (قسم)" : "الحمل (kN)"}</th>
                  {loadMode === "ring" && <th className="p-2 text-start font-medium">الحمل المحسوب (kN)</th>}
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const partial = partialRows.includes(i + 1);
                  const upd = (patch: Partial<Row>) => setRows((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><CellNum label="الاختراق (مم)" row={i + 1} value={r.penetration_mm} onChange={(v) => upd({ penetration_mm: v })} disabled={readOnly} invalid={partial && r.penetration_mm.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label={loadMode === "ring" ? "قراءة الحلقة" : "الحمل (kN)"} row={i + 1} value={r.load} onChange={(v) => upd({ load: v })} disabled={readOnly} invalid={partial && r.load.trim() === ""} /></td>
                      {loadMode === "ring" && (
                        <td className="p-1.5 font-mono text-xs text-muted-foreground" dir="ltr">
                          {ringF != null && num(r.load) != null ? (num(r.load)! * ringF).toFixed(3) : "—"}
                        </td>
                      )}
                      <td className="p-1.5 text-center">{!readOnly && rows.length > 2 && <button type="button" aria-label={`حذف قراءة الصف ${i + 1}`} onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PartialRowsNote rows={partialRows} table="جدول القراءات" />
          {!readOnly && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, { penetration_mm: "", load: "" }])}><Plus className="h-4 w-4" /> صف</Button>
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
        <CardHeader><CardTitle>النتائج ومنحنى الاختراق</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (<><ResultsGrid fields={result.fields} />{chartOption && <EChart option={chartOption} />}<ValidityGates gates={result.gates} /></>) : (
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={anyLoad || swell.trim() !== ""} hint="أدخل أحمال الاختراق لعرض المنحنى وقيمة CBR." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

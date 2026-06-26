"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { EChart } from "@/components/charts/echart";
import { runTestCalc } from "@/lib/tests/run";
import { plateLoadChartOption } from "@/lib/tests/plate_load/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
type Row = { load_kN: string; settlement_mm: string };
type RawShape = Record<string, unknown> & { plate_shape?: "circular" | "square"; soil_type?: "cohesionless" | "cohesive"; ultimate_method?: "settlement_criterion" | "manual"; stages?: { load_kN?: number; settlement_mm?: number }[] };

export function PlateLoadCalculator({ testId, standard, standards, initialRaw, readOnly }: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [shape, setShape] = React.useState<"circular" | "square">(init.plate_shape ?? "circular");
  const [soil, setSoil] = React.useState<"cohesionless" | "cohesive">(init.soil_type ?? "cohesionless");
  const [ultMethod, setUltMethod] = React.useState<"settlement_criterion" | "manual">(init.ultimate_method ?? "settlement_criterion");
  const [g, setG] = React.useState<Record<string, string>>({
    plate_size_m: numStr((init.plate_size_m as number) ?? 0.3), fs: numStr((init.fs as number) ?? 2.5),
    ref_settlement_mm: numStr((init.ref_settlement_mm as number) ?? 1.25), foundation_width_m: numStr(init.foundation_width_m as number),
    design_pressure_kpa: numStr(init.design_pressure_kpa as number), design_settlement_mm: numStr(init.design_settlement_mm as number),
    failure_settlement_fraction: numStr((init.failure_settlement_fraction as number) ?? 0.1), q_ult_manual_kpa: numStr(init.q_ult_manual_kpa as number),
  });
  const [rows, setRows] = React.useState<Row[]>(
    init.stages?.length ? init.stages.map((s) => ({ load_kN: numStr(s.load_kN), settlement_mm: numStr(s.settlement_mm) })) : [{ load_kN: "", settlement_mm: "" }, { load_kN: "", settlement_mm: "" }, { load_kN: "", settlement_mm: "" }],
  );
  const [pending, start] = React.useTransition();
  const set = (k: string, v: string) => setG((p) => ({ ...p, [k]: v }));

  const raw: RawShape = {
    standard: std, plate_shape: shape, plate_size_m: num(g.plate_size_m) ?? 0.3, fs: num(g.fs) ?? 2.5,
    ref_settlement_mm: num(g.ref_settlement_mm) ?? 1.25, soil_type: soil,
    foundation_width_m: num(g.foundation_width_m) ?? null, design_pressure_kpa: num(g.design_pressure_kpa) ?? null,
    design_settlement_mm: num(g.design_settlement_mm) ?? null, ultimate_method: ultMethod,
    failure_settlement_fraction: num(g.failure_settlement_fraction) ?? 0.1, q_ult_manual_kpa: num(g.q_ult_manual_kpa) ?? null,
    stages: rows.map((r) => ({ load_kN: num(r.load_kN), settlement_mm: num(r.settlement_mm) })).filter((s) => s.load_kN !== undefined && s.settlement_mm !== undefined),
  };
  const run = runTestCalc("plate_load", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((x) => x.severity === "error" && !x.passed) : true;
  const chartOption = result ? plateLoadChartOption(result.summary as Parameters<typeof plateLoadChartOption>[0]) : null;

  function save(finalize: boolean) {
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); } else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال تحميل الصفيحة</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={setStd} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>شكل الصفيحة</Label>
              <Select value={shape} onValueChange={(v) => setShape(v as "circular" | "square")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="circular">دائرية</SelectItem><SelectItem value="square">مربعة</SelectItem></SelectContent></Select>
            </div>
            <FieldN label="مقاس الصفيحة (m)" value={g.plate_size_m} onChange={(v) => set("plate_size_m", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>نوع التربة</Label>
              <Select value={soil} onValueChange={(v) => setSoil(v as "cohesionless" | "cohesive")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cohesionless">غير متماسكة (رمل)</SelectItem><SelectItem value="cohesive">متماسكة (طين)</SelectItem></SelectContent></Select>
            </div>
            <FieldN label="عامل الأمان FS" value={g.fs} onChange={(v) => set("fs", v)} readOnly={readOnly} />
            <FieldN label="الهبوط المرجعي Ks (مم)" value={g.ref_settlement_mm} onChange={(v) => set("ref_settlement_mm", v)} readOnly={readOnly} />
            <FieldN label="عرض الأساس Bf (m)" value={g.foundation_width_m} onChange={(v) => set("foundation_width_m", v)} readOnly={readOnly} />
            <FieldN label="ضغط التصميم (kN/m²)" value={g.design_pressure_kpa} onChange={(v) => set("design_pressure_kpa", v)} readOnly={readOnly} />
            <FieldN label="الهبوط المسموح (مم)" value={g.design_settlement_mm} onChange={(v) => set("design_settlement_mm", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>طريقة q_ult</Label>
              <Select value={ultMethod} onValueChange={(v) => setUltMethod(v as "settlement_criterion" | "manual")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="settlement_criterion">معيار الهبوط (0.1·المقاس)</SelectItem><SelectItem value="manual">يدوي (مماس مزدوج / log-log)</SelectItem></SelectContent></Select>
            </div>
            {ultMethod === "settlement_criterion" ? (
              <FieldN label="نسبة هبوط الانهيار" value={g.failure_settlement_fraction} onChange={(v) => set("failure_settlement_fraction", v)} readOnly={readOnly} />
            ) : (
              <FieldN label="q_ult (kN/m²) رسومي" value={g.q_ult_manual_kpa} onChange={(v) => set("q_ult_manual_kpa", v)} readOnly={readOnly} />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[320px] border-collapse text-sm">
              <thead><tr className="border-b border-border text-xs text-muted-foreground"><th className="p-2 text-start font-medium">الحمل (kN)</th><th className="p-2 text-start font-medium">الهبوط (مم)</th><th className="p-2"></th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-border/50">
                    <td className="p-1.5"><Input type="number" dir="ltr" value={r.load_kN} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, load_kN: e.target.value } : x))} disabled={readOnly} /></td>
                    <td className="p-1.5"><Input type="number" dir="ltr" value={r.settlement_mm} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, settlement_mm: e.target.value } : x))} disabled={readOnly} /></td>
                    <td className="p-1.5 text-center">{!readOnly && rows.length > 2 && <button type="button" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!readOnly && (
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setRows((rs) => [...rs, { load_kN: "", settlement_mm: "" }])}><Plus className="h-4 w-4" /> مرحلة</Button>
              <div className="ms-auto flex gap-2">
                <Button type="button" variant="outline" onClick={() => save(false)} disabled={pending || !run.ok}>حفظ مسودة</Button>
                <Button type="button" onClick={() => save(true)} disabled={pending || !run.ok || hasErrors}>إكمال الإدخال</Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>النتائج ومنحنى الحمل–الهبوط</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (<><ResultsGrid fields={result.fields} />{chartOption && <EChart option={chartOption} />}<ValidityGates gates={result.gates} /></>) : (
            <p className="text-sm text-muted-foreground">أدخل مراحل التحميل والهبوط لعرض المنحنى والنتائج.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function FieldN({ label, value, onChange, readOnly }: { label: string; value: string; onChange: (v: string) => void; readOnly?: boolean }) {
  return <div className="flex flex-col gap-1.5"><Label className="text-xs">{label}</Label><Input type="number" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} disabled={readOnly} /></div>;
}

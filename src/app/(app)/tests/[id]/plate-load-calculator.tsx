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
import { NumField, CellNum, CalcBlocked, PartialRowsNote, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { EChart } from "@/components/charts/echart";
import { runTestCalc } from "@/lib/tests/run";
import { plateLoadChartOption, plateLoadKsChartOption, plateLoadTimeChartOption } from "@/lib/tests/plate_load/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));

type StageRow = { load: string; g: string[]; settlement: string };
type TimeRow = { stage: string; t_min: string; s_mm: string };
type RawStage = { load_kN?: number | null; ring_div?: number | null; settlement_mm?: number | null; gauge_readings_mm?: (number | null)[] | null; time_settlement?: { t_min: number; s_mm: number }[] | null };
type RawShape = Record<string, unknown> & {
  plate_shape?: "circular" | "square"; soil_type?: "cohesionless" | "cohesive";
  ultimate_method?: "settlement_criterion" | "manual"; procedure?: "slow" | "quick";
  gauge_count?: number | null; ring_factor_kN_per_div?: number | null; ring_capacity_kN?: number | null;
  stages?: RawStage[]; unload_stages?: RawStage[] | null;
};

const emptyStage = (): StageRow => ({ load: "", g: ["", "", "", ""], settlement: "" });

function stageFromRaw(s: RawStage): StageRow {
  return {
    load: numStr(s.ring_div ?? s.load_kN),
    g: [0, 1, 2, 3].map((i) => numStr(s.gauge_readings_mm?.[i])),
    settlement: numStr(s.settlement_mm),
  };
}

export function PlateLoadCalculator({ testId, standard, standards, initialRaw, readOnly }: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [shape, setShape] = React.useState<"circular" | "square">(init.plate_shape ?? "circular");
  const [soil, setSoil] = React.useState<"cohesionless" | "cohesive">(init.soil_type ?? "cohesionless");
  const [ultMethod, setUltMethod] = React.useState<"settlement_criterion" | "manual">(init.ultimate_method ?? "settlement_criterion");
  const [procedure, setProcedure] = React.useState<"slow" | "quick">(init.procedure ?? "quick");
  const [gaugeCount, setGaugeCount] = React.useState<string>(String(init.gauge_count ?? (init.stages?.some((s) => s.gauge_readings_mm?.length) ? (init.stages.find((s) => s.gauge_readings_mm?.length)?.gauge_readings_mm?.length ?? 1) : 1)));
  const [loadMode, setLoadMode] = React.useState<"load" | "ring">(init.ring_factor_kN_per_div != null ? "ring" : "load");
  const [ringFactor, setRingFactor] = React.useState(numStr(init.ring_factor_kN_per_div));
  const [ringCapacity, setRingCapacity] = React.useState(numStr(init.ring_capacity_kN));
  const [g, setG] = React.useState<Record<string, string>>({
    plate_size_m: numStr((init.plate_size_m as number) ?? 0.3), fs: numStr((init.fs as number) ?? 2.5),
    ref_settlement_mm: numStr((init.ref_settlement_mm as number) ?? 1.25), foundation_width_m: numStr(init.foundation_width_m as number),
    design_pressure_kpa: numStr(init.design_pressure_kpa as number), design_settlement_mm: numStr(init.design_settlement_mm as number),
    failure_settlement_fraction: numStr((init.failure_settlement_fraction as number) ?? 0.1), q_ult_manual_kpa: numStr(init.q_ult_manual_kpa as number),
  });
  // Field-sheet metadata (proto_65_11 خانات) — archived with the raw inputs, outside every calc.
  const [m, setM] = React.useState<Record<string, string>>({
    seating_load_kpa: numStr(init.seating_load_kpa as number), load_increment_kpa: numStr(init.load_increment_kpa as number),
    hold_time_min: numStr(init.hold_time_min as number), jack_capacity_kn: numStr(init.jack_capacity_kn as number),
    gauge_precision_mm: numStr(init.gauge_precision_mm as number), test_depth_m: numStr(init.test_depth_m as number),
    foundation_depth_m: numStr(init.foundation_depth_m as number), soil_cohesion_kpa: numStr(init.soil_cohesion_kpa as number),
    soil_friction_deg: numStr(init.soil_friction_deg as number), soil_unit_weight_kn_m3: numStr(init.soil_unit_weight_kn_m3 as number),
  });
  const [loadingSystem, setLoadingSystem] = React.useState((init.loading_system as string) ?? "");
  const [metaOn, setMetaOn] = React.useState(Object.values(m).some((v) => v !== "") || !!loadingSystem);
  const setMeta = (k: string, v: string) => setM((p) => ({ ...p, [k]: v }));
  const [rows, setRows] = React.useState<StageRow[]>(
    init.stages?.length ? init.stages.map(stageFromRaw) : [emptyStage(), emptyStage(), emptyStage()],
  );
  const [unloadOn, setUnloadOn] = React.useState(!!init.unload_stages?.length);
  const [unloadRows, setUnloadRows] = React.useState<StageRow[]>(
    init.unload_stages?.length ? init.unload_stages.map(stageFromRaw) : [emptyStage(), emptyStage()],
  );
  const [timeRows, setTimeRows] = React.useState<TimeRow[]>(
    init.stages?.flatMap((s, i) => (s.time_settlement ?? []).map((t) => ({ stage: String(i + 1), t_min: numStr(t.t_min), s_mm: numStr(t.s_mm) }))) ?? [],
  );
  const [chartTab, setChartTab] = React.useState<"qs" | "ks" | "time">("qs");
  const [pending, start] = React.useTransition();
  const set = (k: string, v: string) => setG((p) => ({ ...p, [k]: v }));

  const gaugeN = Math.min(4, Math.max(1, Number(gaugeCount) || 1));
  const ringF = num(ringFactor);

  const buildStage = (r: StageRow, timeFor?: { t_min: number; s_mm: number }[]): RawStage | null => {
    const loadV = num(r.load);
    if (loadV === undefined) return null;
    const base: RawStage = loadMode === "ring" ? { ring_div: loadV } : { load_kN: loadV };
    if (gaugeN === 1) {
      const s = num(r.settlement);
      if (s === undefined) return null;
      base.settlement_mm = s;
    } else {
      const reads = r.g.slice(0, gaugeN).map((x) => num(x) ?? null);
      if (!reads.some((x) => x != null)) return null;
      base.gauge_readings_mm = reads;
    }
    if (timeFor?.length) base.time_settlement = timeFor;
    return base;
  };

  // Group time readings by their (1-based) stage index BEFORE filtering incomplete stages.
  const timeByStage = new Map<number, { t_min: number; s_mm: number }[]>();
  for (const t of timeRows) {
    const si = Number(t.stage), tm = num(t.t_min), sm = num(t.s_mm);
    if (!Number.isInteger(si) || si < 1 || tm === undefined || sm === undefined) continue;
    const arr = timeByStage.get(si) ?? [];
    arr.push({ t_min: tm, s_mm: sm });
    timeByStage.set(si, arr);
  }

  // A stage someone started but didn't finish must block saving — buildStage returns null for it
  // and the .filter below would drop it from the payload silently (data loss on reload).
  const stageStarted = (r: StageRow) => r.load.trim() !== "" || r.settlement.trim() !== "" || r.g.slice(0, gaugeN).some((x) => x.trim() !== "");
  const stageComplete = (r: StageRow) =>
    r.load.trim() !== "" && (gaugeN === 1 ? r.settlement.trim() !== "" : r.g.slice(0, gaugeN).some((x) => x.trim() !== ""));
  const partialOf = (list: StageRow[]) => list.flatMap((r, i) => (stageStarted(r) && !stageComplete(r) ? [i + 1] : []));
  const stagePartial = partialOf(rows);
  const unloadPartial = unloadOn ? partialOf(unloadRows) : [];
  const timePartial = procedure === "slow"
    ? timeRows.flatMap((r, i) => {
        const started = r.t_min.trim() !== "" || r.s_mm.trim() !== "";
        const si = Number(r.stage);
        const complete = Number.isInteger(si) && si >= 1 && si <= rows.length && r.t_min.trim() !== "" && r.s_mm.trim() !== "";
        return started && !complete ? [i + 1] : [];
      })
    : [];

  const raw: RawShape = {
    standard: std, plate_shape: shape, plate_size_m: num(g.plate_size_m) ?? 0.3, fs: num(g.fs) ?? 2.5,
    procedure, gauge_count: gaugeN,
    ring_factor_kN_per_div: loadMode === "ring" ? ringF ?? null : null,
    ring_capacity_kN: loadMode === "ring" ? num(ringCapacity) ?? null : null,
    ref_settlement_mm: num(g.ref_settlement_mm) ?? 1.25, soil_type: soil,
    foundation_width_m: num(g.foundation_width_m) ?? null, design_pressure_kpa: num(g.design_pressure_kpa) ?? null,
    design_settlement_mm: num(g.design_settlement_mm) ?? null, ultimate_method: ultMethod,
    failure_settlement_fraction: num(g.failure_settlement_fraction) ?? 0.1, q_ult_manual_kpa: num(g.q_ult_manual_kpa) ?? null,
    stages: rows.map((r, i) => buildStage(r, procedure === "slow" ? timeByStage.get(i + 1) : undefined)).filter((s): s is RawStage => s !== null),
    unload_stages: unloadOn ? unloadRows.map((r) => buildStage(r)).filter((s): s is RawStage => s !== null) : null,
    // field-sheet metadata (report/archive only)
    seating_load_kpa: num(m.seating_load_kpa) ?? null, load_increment_kpa: num(m.load_increment_kpa) ?? null,
    hold_time_min: num(m.hold_time_min) ?? null, jack_capacity_kn: num(m.jack_capacity_kn) ?? null,
    loading_system: loadingSystem.trim() || null, gauge_precision_mm: num(m.gauge_precision_mm) ?? null,
    test_depth_m: num(m.test_depth_m) ?? null, foundation_depth_m: num(m.foundation_depth_m) ?? null,
    soil_cohesion_kpa: num(m.soil_cohesion_kpa) ?? null, soil_friction_deg: num(m.soil_friction_deg) ?? null,
    soil_unit_weight_kn_m3: num(m.soil_unit_weight_kn_m3) ?? null,
  };
  const run = runTestCalc("plate_load", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((x) => x.severity === "error" && !x.passed) : true;
  const summary = result ? (result.summary as Parameters<typeof plateLoadChartOption>[0] & { time_series?: unknown[] }) : null;
  const hasTime = !!summary?.time_series?.length;

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (stagePartial.length || unloadPartial.length || timePartial.length) {
      toast.error("توجد مراحل أو قراءات غير مكتملة — أكمل خاناتها أو احذفها قبل الحفظ.");
      return;
    }
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); } else toast.error(res.error);
    });
  }

  const meanOf = (r: StageRow) => {
    const reads = r.g.slice(0, gaugeN).map((x) => num(x)).filter((x): x is number => x !== undefined);
    return reads.length ? (reads.reduce((a, b) => a + b, 0) / reads.length).toFixed(2) : "—";
  };

  const stageTable = (list: StageRow[], setList: React.Dispatch<React.SetStateAction<StageRow[]>>, minRows: number, partial: number[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[320px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th className="p-2 text-start font-medium">{loadMode === "ring" ? "قراءة الحلقة (قسم)" : "الحمل (kN)"}</th>
            {gaugeN === 1
              ? <th className="p-2 text-start font-medium">الهبوط (مم)</th>
              : Array.from({ length: gaugeN }, (_, gi) => <th key={gi} className="p-2 text-start font-medium">G{gi + 1} (مم)</th>)}
            {gaugeN > 1 && <th className="p-2 text-start font-medium">المتوسط (مم)</th>}
            <th className="p-2"></th>
          </tr>
        </thead>
        <tbody>
          {list.map((r, i) => {
            const isPartial = partial.includes(i + 1);
            const upd = (patch: Partial<StageRow>) => setList((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
            return (
              <tr key={i} className="border-b border-border/50">
                <td className="p-1.5"><CellNum label={loadMode === "ring" ? "قراءة الحلقة" : "الحمل (kN)"} row={i + 1} value={r.load} onChange={(v) => upd({ load: v })} disabled={readOnly} invalid={isPartial && r.load.trim() === ""} /></td>
                {gaugeN === 1 ? (
                  <td className="p-1.5"><CellNum label="الهبوط (مم)" row={i + 1} value={r.settlement} onChange={(v) => upd({ settlement: v })} disabled={readOnly} invalid={isPartial && r.settlement.trim() === ""} /></td>
                ) : (
                  Array.from({ length: gaugeN }, (_, gi) => (
                    <td key={gi} className="p-1.5">
                      <CellNum label={`المقياس G${gi + 1} (مم)`} row={i + 1} value={r.g[gi] ?? ""} onChange={(v) => setList((rs) => rs.map((x, idx) => idx === i ? { ...x, g: x.g.map((gv, gvi) => gvi === gi ? v : gv) } : x))} disabled={readOnly} invalid={isPartial && !r.g.slice(0, gaugeN).some((x) => x.trim() !== "")} />
                    </td>
                  ))
                )}
                {gaugeN > 1 && <td className="p-1.5 font-mono text-xs text-muted-foreground" dir="ltr">{meanOf(r)}</td>}
                <td className="p-1.5 text-center">{!readOnly && list.length > minRows && <button type="button" aria-label={`حذف مرحلة ${i + 1}`} onClick={() => setList((rs) => rs.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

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
            <NumField label="مقاس الصفيحة (m)" value={g.plate_size_m} onChange={(v) => set("plate_size_m", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>نوع التربة</Label>
              <Select value={soil} onValueChange={(v) => setSoil(v as "cohesionless" | "cohesive")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cohesionless">غير متماسكة (رمل)</SelectItem><SelectItem value="cohesive">متماسكة (طين)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الإجراء</Label>
              <Select value={procedure} onValueChange={(v) => setProcedure(v as "slow" | "quick")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="quick">سريع</SelectItem><SelectItem value="slow">بطيء (حمل مثبّت + قراءات زمن)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>عدد مقاييس الهبوط</Label>
              <Select value={gaugeCount} onValueChange={setGaugeCount} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{["1", "2", "3", "4"].map((n) => <SelectItem key={n} value={n}>{n === "1" ? "مقياس واحد (متوسط جاهز)" : `${n} مقاييس`}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>طريقة إدخال الحمل</Label>
              <Select value={loadMode} onValueChange={(v) => setLoadMode(v as "load" | "ring")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="load">حمل مباشر (kN)</SelectItem><SelectItem value="ring">قراءة حلقة / خلية تحميل</SelectItem></SelectContent></Select>
            </div>
            {loadMode === "ring" && (
              <>
                <NumField label="معامل الحلقة (kN/قسم)" value={ringFactor} onChange={setRingFactor} readOnly={readOnly} />
                <NumField label="سعة الحلقة/الخلية (kN)" value={ringCapacity} onChange={setRingCapacity} readOnly={readOnly} />
              </>
            )}
            <NumField label="عامل الأمان FS" value={g.fs} onChange={(v) => set("fs", v)} readOnly={readOnly} />
            <NumField label="الهبوط المرجعي Ks (مم)" value={g.ref_settlement_mm} onChange={(v) => set("ref_settlement_mm", v)} readOnly={readOnly} />
            <NumField label="عرض الأساس Bf (m)" value={g.foundation_width_m} onChange={(v) => set("foundation_width_m", v)} readOnly={readOnly} />
            <NumField label="ضغط التصميم (kN/m²)" value={g.design_pressure_kpa} onChange={(v) => set("design_pressure_kpa", v)} readOnly={readOnly} />
            <NumField label="الهبوط المسموح (مم)" value={g.design_settlement_mm} onChange={(v) => set("design_settlement_mm", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>طريقة q_ult</Label>
              <Select value={ultMethod} onValueChange={(v) => setUltMethod(v as "settlement_criterion" | "manual")} disabled={readOnly}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="settlement_criterion">معيار الهبوط (0.1·المقاس)</SelectItem><SelectItem value="manual">يدوي (مماس مزدوج / log-log)</SelectItem></SelectContent></Select>
            </div>
            {ultMethod === "settlement_criterion" ? (
              <NumField label="نسبة هبوط الانهيار" value={g.failure_settlement_fraction} onChange={(v) => set("failure_settlement_fraction", v)} readOnly={readOnly} />
            ) : (
              <NumField label="q_ult (kN/m²) رسومي" value={g.q_ult_manual_kpa} onChange={(v) => set("q_ult_manual_kpa", v)} readOnly={readOnly} />
            )}
          </div>

          {/* Field-sheet metadata (proto_65_11 خانات) — optional; printed/archived, never computed */}
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={metaOn} onChange={(e) => setMetaOn(e.target.checked)} disabled={readOnly} />
            بيانات الكشف الحقلي (اختيارية — تُؤرشف مع الاختبار ولا تدخل في الحساب)
          </label>
          {metaOn && (
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-4">
              <NumField label="حمل التثبيت الأولي (kPa)" value={m.seating_load_kpa} onChange={(v) => setMeta("seating_load_kpa", v)} readOnly={readOnly} />
              <NumField label="خطوة التحميل (kPa)" value={m.load_increment_kpa} onChange={(v) => setMeta("load_increment_kpa", v)} readOnly={readOnly} />
              <NumField label="زمن التثبيت (دقيقة)" value={m.hold_time_min} onChange={(v) => setMeta("hold_time_min", v)} readOnly={readOnly} />
              <NumField label="سعة الرافعة Jack (kN)" value={m.jack_capacity_kn} onChange={(v) => setMeta("jack_capacity_kn", v)} readOnly={readOnly} />
              <NumField label="دقة المقياس (مم)" value={m.gauge_precision_mm} onChange={(v) => setMeta("gauge_precision_mm", v)} readOnly={readOnly} />
              <NumField label="عمق الاختبار (م)" value={m.test_depth_m} onChange={(v) => setMeta("test_depth_m", v)} readOnly={readOnly} />
              <NumField label="عمق الأساس Df (م)" value={m.foundation_depth_m} onChange={(v) => setMeta("foundation_depth_m", v)} readOnly={readOnly} />
              <NumField label="تماسك التربة c (kPa)" value={m.soil_cohesion_kpa} onChange={(v) => setMeta("soil_cohesion_kpa", v)} readOnly={readOnly} />
              <NumField label="زاوية الاحتكاك φ (°)" value={m.soil_friction_deg} onChange={(v) => setMeta("soil_friction_deg", v)} readOnly={readOnly} />
              <NumField label="الوزن الحجمي γ (kN/m³)" value={m.soil_unit_weight_kn_m3} onChange={(v) => setMeta("soil_unit_weight_kn_m3", v)} readOnly={readOnly} />
              <div className="col-span-2 flex flex-col gap-1.5">
                <Label className="text-xs">نظام التحميل (وصف)</Label>
                <Input value={loadingSystem} onChange={(e) => setLoadingSystem(e.target.value)} placeholder="مثال: شاحنة محمّلة + رافعة هيدروليكية 50 طن" disabled={readOnly} />
              </div>
            </div>
          )}

          <p className="text-xs font-semibold text-navy">مراحل التحميل</p>
          {stageTable(rows, setRows, 2, stagePartial)}
          <PartialRowsNote rows={stagePartial} table="جدول مراحل التحميل" />
          {!readOnly && (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRows((rs) => [...rs, emptyStage()])}><Plus className="h-4 w-4" /> مرحلة تحميل</Button>
          )}

          {/* Unloading cycle (elastic/permanent settlement) */}
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={unloadOn} onChange={(e) => setUnloadOn(e.target.checked)} disabled={readOnly} />
            تسجيل دورة رفع الحمل (الهبوط المرن/الدائم)
          </label>
          {unloadOn && (
            <>
              <p className="text-xs text-muted-foreground">أدخل مراحل الرفع تنازليًا حتى الحمل صفر — القراءة الأخيرة تحدد الهبوط الدائم.</p>
              {stageTable(unloadRows, setUnloadRows, 1, unloadPartial)}
              <PartialRowsNote rows={unloadPartial} table="جدول مراحل الرفع" />
              {!readOnly && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setUnloadRows((rs) => [...rs, emptyStage()])}><Plus className="h-4 w-4" /> مرحلة رفع</Button>
              )}
            </>
          )}

          {/* Settlement–time readings (slow procedure) */}
          {procedure === "slow" && (
            <>
              <p className="text-xs font-semibold text-navy">قراءات الهبوط–الزمن (لكل مرحلة)</p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[320px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="p-2 text-start font-medium">رقم المرحلة</th>
                      <th className="p-2 text-start font-medium">الزمن (دقيقة)</th>
                      <th className="p-2 text-start font-medium">الهبوط (مم)</th>
                      <th className="p-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {timeRows.map((r, i) => {
                      const isPartial = timePartial.includes(i + 1);
                      const upd = (patch: Partial<TimeRow>) => setTimeRows((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
                      return (
                        <tr key={i} className="border-b border-border/50">
                          <td className="p-1.5"><CellNum label="رقم المرحلة" row={i + 1} min={1} value={r.stage} onChange={(v) => upd({ stage: v })} disabled={readOnly} invalid={isPartial && !(Number.isInteger(Number(r.stage)) && Number(r.stage) >= 1 && Number(r.stage) <= rows.length)} /></td>
                          <td className="p-1.5"><CellNum label="الزمن (دقيقة)" row={i + 1} value={r.t_min} onChange={(v) => upd({ t_min: v })} disabled={readOnly} invalid={isPartial && r.t_min.trim() === ""} /></td>
                          <td className="p-1.5"><CellNum label="الهبوط (مم)" row={i + 1} value={r.s_mm} onChange={(v) => upd({ s_mm: v })} disabled={readOnly} invalid={isPartial && r.s_mm.trim() === ""} /></td>
                          <td className="p-1.5 text-center">{!readOnly && <button type="button" aria-label={`حذف قراءة الزمن ${i + 1}`} onClick={() => setTimeRows((rs) => rs.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                        </tr>
                      );
                    })}
                    {timeRows.length === 0 && <tr><td colSpan={4} className="p-3 text-center text-xs text-muted-foreground">لا قراءات زمن بعد.</td></tr>}
                  </tbody>
                </table>
              </div>
              <PartialRowsNote rows={timePartial} table="جدول الهبوط–الزمن" />
              {!readOnly && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setTimeRows((rs) => [...rs, { stage: "1", t_min: "", s_mm: "" }])}><Plus className="h-4 w-4" /> قراءة زمن</Button>
              )}
            </>
          )}

          {!readOnly && (
            <div className="flex items-center justify-end gap-2">
              <UnsavedChip dirty={dirty} />
              <Button type="button" variant="outline" onClick={() => save(false)} disabled={pending || !run.ok}>حفظ مسودة</Button>
              <Button type="button" onClick={() => save(true)} disabled={pending || !run.ok || hasErrors}>إكمال الإدخال</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>النتائج والمنحنيات</CardTitle>
          {result && (
            <div className="flex gap-1.5">
              {([["qs", "الحمل–الهبوط"], ["ks", "توزيع Ks"], ...(hasTime ? [["time", "هبوط–زمن"] as const] : [])] as [string, string][]).map(([k, label]) => (
                <button
                  key={k} type="button" onClick={() => setChartTab(k as typeof chartTab)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${chartTab === k ? "bg-navy text-gold" : "border border-border text-navy hover:bg-muted"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result && summary ? (
            <>
              <ResultsGrid fields={result.fields} />
              {chartTab === "qs" && <EChart option={plateLoadChartOption(summary)} />}
              {chartTab === "ks" && <EChart option={plateLoadKsChartOption(summary)} />}
              {chartTab === "time" && hasTime && <EChart option={plateLoadTimeChartOption(summary)} />}
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <CalcBlocked
              error={run.ok ? undefined : run.error}
              hasInput={rows.some(stageStarted) || (unloadOn && unloadRows.some(stageStarted)) || timeRows.length > 0 || [g.foundation_width_m, g.design_pressure_kpa, g.design_settlement_mm, g.q_ult_manual_kpa].some((s) => s.trim() !== "")}
              hint="أدخل مراحل التحميل والهبوط لعرض المنحنى والنتائج."
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}

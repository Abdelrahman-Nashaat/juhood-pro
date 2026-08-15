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
import { roundTo } from "@/lib/tests/num";
import { plateLoadChartOption, plateLoadKsChartOption, plateLoadTimeChartOption } from "@/lib/tests/plate_load/chart";
import { FOOTING_TYPE_AR } from "@/lib/tests/plate_load";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
const txtStr = (v: unknown) => (typeof v === "string" ? v : "");

/** «0:30» → 0.5 دقيقة، «6:00» → 6، وقيمة عددية تُقرأ دقائق مباشرة. */
const parseT = (s: string): number | undefined => {
  const t = s.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = /^(\d+):([0-5]?\d)$/.exec(t);
  if (m) return Number(m[1]) + Number(m[2]) / 60;
  return undefined;
};
const STD_INTERVALS = ["0:30", "1:00", "2:00", "3:00", "6:00"];

type StageRow = { pressure: string; load: string; g: string[]; settlement: string };
type IntervalRow = { stage: string; t: string; g: string[] };
type FootingRow = { type: "isolated" | "strip" | "raft"; bearing: string; dim: string; allowable: string; s1: string };
type RawInterval = { t_label?: string | null; t_min: number; gauges: (number | null)[] };
type RawStage = {
  pressure_mpa?: number | null; load_kN?: number | null; ring_div?: number | null;
  settlement_mm?: number | null; gauge_readings_mm?: (number | null)[] | null;
  intervals?: RawInterval[] | null; time_settlement?: { t_min: number; s_mm: number }[] | null;
};
type RawFooting = { footing_type: "isolated" | "strip" | "raft"; bearing_kg_cm2: number; footing_dim_m: number; allowable_mm?: number | null; s1_manual_mm?: number | null };
type RawShape = Record<string, unknown> & {
  plate_shape?: "circular" | "square"; soil_type?: "cohesionless" | "cohesive";
  ultimate_method?: "settlement_criterion" | "manual"; procedure?: "slow" | "quick";
  gauge_count?: number | null; ring_factor_kN_per_div?: number | null; ring_capacity_kN?: number | null;
  jack_factor_kn_per_mpa?: number | null; jack_correction_kn?: number | null;
  stages?: RawStage[]; unload_stages?: RawStage[] | null; footing_checks?: RawFooting[] | null;
};

const emptyStage = (): StageRow => ({ pressure: "", load: "", g: ["", "", "", ""], settlement: "" });
const emptyFooting = (): FootingRow => ({ type: "isolated", bearing: "", dim: "", allowable: "", s1: "" });

function stageFromRaw(s: RawStage): StageRow {
  return {
    pressure: numStr(s.pressure_mpa),
    load: numStr(s.ring_div ?? s.load_kN),
    g: [0, 1, 2, 3].map((i) => numStr(s.gauge_readings_mm?.[i])),
    settlement: numStr(s.settlement_mm),
  };
}

function intervalsFromRaw(stages: RawStage[] | null | undefined): IntervalRow[] {
  return (stages ?? []).flatMap((s, i) =>
    (s.intervals ?? []).map((r) => ({
      stage: String(i + 1),
      t: r.t_label?.trim() || String(r.t_min),
      g: [0, 1, 2, 3].map((gi) => numStr(r.gauges?.[gi])),
    })),
  );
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
  const [gaugeCount, setGaugeCount] = React.useState<string>(() => {
    if (init.gauge_count) return String(init.gauge_count);
    const fromIv = init.stages?.flatMap((s) => s.intervals ?? []).find((r) => r.gauges?.some((g) => g != null));
    if (fromIv) return String(Math.max(1, fromIv.gauges.filter((g) => g != null).length));
    const fromG = init.stages?.find((s) => s.gauge_readings_mm?.length);
    return String(fromG?.gauge_readings_mm?.filter((g) => g != null).length || 2);
  });
  const [loadMode, setLoadMode] = React.useState<"pressure" | "load" | "ring">(
    init.jack_factor_kn_per_mpa != null || init.stages?.some((s) => s.pressure_mpa != null)
      ? "pressure"
      : init.ring_factor_kN_per_div != null ? "ring" : "load",
  );
  const [ringFactor, setRingFactor] = React.useState(numStr(init.ring_factor_kN_per_div));
  const [ringCapacity, setRingCapacity] = React.useState(numStr(init.ring_capacity_kN));
  const [jackFactor, setJackFactor] = React.useState(numStr(init.jack_factor_kn_per_mpa));
  const [jackCorr, setJackCorr] = React.useState(numStr(init.jack_correction_kn) || "0.05");
  const [g, setG] = React.useState<Record<string, string>>({
    plate_size_m: numStr((init.plate_size_m as number) ?? 0.3), fs: numStr((init.fs as number) ?? 2.5),
    ref_settlement_mm: numStr((init.ref_settlement_mm as number) ?? 1.25), foundation_width_m: numStr(init.foundation_width_m as number),
    design_pressure_kpa: numStr(init.design_pressure_kpa as number), design_settlement_mm: numStr(init.design_settlement_mm as number),
    failure_settlement_fraction: numStr((init.failure_settlement_fraction as number) ?? 0.1), q_ult_manual_kpa: numStr(init.q_ult_manual_kpa as number),
  });
  // رأس الكشف الحقلي (يُطبع على التقرير — خارج كل حساب)
  const [hdr, setHdr] = React.useState<Record<string, string>>({
    point_no: txtStr(init.point_no), easting: txtStr(init.easting), northing: txtStr(init.northing),
    weather: txtStr(init.weather), soil_desc: txtStr(init.soil_desc), location: txtStr(init.location),
  });
  const setH = (k: string, v: string) => setHdr((p) => ({ ...p, [k]: v }));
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
  const [ivRows, setIvRows] = React.useState<IntervalRow[]>(() => intervalsFromRaw(init.stages));
  const [uIvRows, setUIvRows] = React.useState<IntervalRow[]>(() => intervalsFromRaw(init.unload_stages));
  const [footOn, setFootOn] = React.useState(!!init.footing_checks?.length);
  const [footRows, setFootRows] = React.useState<FootingRow[]>(
    init.footing_checks?.length
      ? init.footing_checks.map((f) => ({ type: f.footing_type, bearing: numStr(f.bearing_kg_cm2), dim: numStr(f.footing_dim_m), allowable: numStr(f.allowable_mm), s1: numStr(f.s1_manual_mm) }))
      : [emptyFooting()],
  );
  const [chartTab, setChartTab] = React.useState<"qs" | "ks" | "time">("qs");
  const [pending, start] = React.useTransition();
  const set = (k: string, v: string) => setG((p) => ({ ...p, [k]: v }));

  const gaugeN = Math.min(4, Math.max(1, Number(gaugeCount) || 1));
  const ringF = num(ringFactor);
  const jackF = num(jackFactor);

  /** فترات مرحلةٍ ما (مكتملة فقط) من جدول الفترات. */
  const intervalsFor = (list: IntervalRow[], stageIdx: number): RawInterval[] =>
    list
      .filter((r) => Number(r.stage) === stageIdx + 1)
      .map((r): RawInterval | null => {
        const t = parseT(r.t);
        const gauges = r.g.slice(0, gaugeN).map((x) => num(x) ?? null);
        if (t === undefined || !gauges.some((x) => x != null)) return null;
        return { t_label: r.t.trim() || null, t_min: t, gauges };
      })
      .filter((x): x is RawInterval => x !== null);

  const buildStage = (r: StageRow, ivFor: RawInterval[]): RawStage | null => {
    const loadV = num(r.load);
    const pressureV = num(r.pressure);
    let base: RawStage;
    if (loadMode === "ring") {
      if (loadV === undefined) return null;
      base = { ring_div: loadV };
    } else if (loadMode === "pressure") {
      if (pressureV === undefined && loadV === undefined) return null;
      base = { pressure_mpa: pressureV ?? null, load_kN: loadV ?? null };
    } else {
      if (loadV === undefined) return null;
      base = { load_kN: loadV };
    }
    if (ivFor.length) {
      base.intervals = ivFor;
      return base;
    }
    if (gaugeN === 1) {
      const s = num(r.settlement);
      if (s === undefined) return null;
      base.settlement_mm = s;
    } else {
      const reads = r.g.slice(0, gaugeN).map((x) => num(x) ?? null);
      if (!reads.some((x) => x != null)) return null;
      base.gauge_readings_mm = reads;
    }
    return base;
  };

  // A stage someone started but didn't finish must block saving — buildStage returns null for it
  // and the .filter below would drop it from the payload silently (data loss on reload).
  const loadFilled = (r: StageRow) => (loadMode === "pressure" ? r.pressure.trim() !== "" || r.load.trim() !== "" : r.load.trim() !== "");
  const settleFilled = (r: StageRow, ivFor: RawInterval[]) =>
    ivFor.length > 0 || (gaugeN === 1 ? r.settlement.trim() !== "" : r.g.slice(0, gaugeN).some((x) => x.trim() !== ""));
  const stageStarted = (r: StageRow) =>
    r.pressure.trim() !== "" || r.load.trim() !== "" || r.settlement.trim() !== "" || r.g.slice(0, gaugeN).some((x) => x.trim() !== "");
  const partialOf = (list: StageRow[], ivList: IntervalRow[]) =>
    list.flatMap((r, i) => {
      const iv = intervalsFor(ivList, i);
      const started = stageStarted(r) || ivList.some((x) => Number(x.stage) === i + 1);
      const complete = loadFilled(r) && settleFilled(r, iv);
      return started && !complete ? [i + 1] : [];
    });
  const stagePartial = partialOf(rows, ivRows);
  const unloadPartial = unloadOn ? partialOf(unloadRows, uIvRows) : [];
  const ivPartialOf = (list: IntervalRow[], stageCount: number) =>
    list.flatMap((r, i) => {
      const started = r.t.trim() !== "" || r.g.slice(0, gaugeN).some((x) => x.trim() !== "");
      const si = Number(r.stage);
      const ok = Number.isInteger(si) && si >= 1 && si <= stageCount && parseT(r.t) !== undefined && r.g.slice(0, gaugeN).some((x) => x.trim() !== "");
      return started && !ok ? [i + 1] : [];
    });
  const ivPartial = ivPartialOf(ivRows, rows.length);
  const uIvPartial = unloadOn ? ivPartialOf(uIvRows, unloadRows.length) : [];
  const footPartial = footOn
    ? footRows.flatMap((r, i) => {
        const started = r.bearing.trim() !== "" || r.dim.trim() !== "" || r.allowable.trim() !== "" || r.s1.trim() !== "";
        const complete = r.bearing.trim() !== "" && r.dim.trim() !== "";
        return started && !complete ? [i + 1] : [];
      })
    : [];

  const raw: RawShape = {
    standard: std, plate_shape: shape, plate_size_m: num(g.plate_size_m) ?? 0.3, fs: num(g.fs) ?? 2.5,
    procedure, gauge_count: gaugeN,
    ring_factor_kN_per_div: loadMode === "ring" ? ringF ?? null : null,
    ring_capacity_kN: loadMode === "ring" ? num(ringCapacity) ?? null : null,
    jack_factor_kn_per_mpa: loadMode === "pressure" ? jackF ?? null : null,
    jack_correction_kn: loadMode === "pressure" ? num(jackCorr) ?? null : null,
    ref_settlement_mm: num(g.ref_settlement_mm) ?? 1.25, soil_type: soil,
    foundation_width_m: num(g.foundation_width_m) ?? null, design_pressure_kpa: num(g.design_pressure_kpa) ?? null,
    design_settlement_mm: num(g.design_settlement_mm) ?? null, ultimate_method: ultMethod,
    failure_settlement_fraction: num(g.failure_settlement_fraction) ?? 0.1, q_ult_manual_kpa: num(g.q_ult_manual_kpa) ?? null,
    stages: rows.map((r, i) => buildStage(r, intervalsFor(ivRows, i))).filter((s): s is RawStage => s !== null),
    unload_stages: unloadOn ? unloadRows.map((r, i) => buildStage(r, intervalsFor(uIvRows, i))).filter((s): s is RawStage => s !== null) : null,
    footing_checks: footOn
      ? footRows
          .map((r): RawFooting | null => {
            const bearing = num(r.bearing), dim = num(r.dim);
            if (bearing === undefined || dim === undefined) return null;
            return {
              footing_type: r.type, bearing_kg_cm2: bearing, footing_dim_m: dim,
              allowable_mm: num(r.allowable) ?? null, s1_manual_mm: num(r.s1) ?? null,
            };
          })
          .filter((x): x is RawFooting => x !== null)
      : null,
    // رأس الكشف
    point_no: hdr.point_no.trim() || null, easting: hdr.easting.trim() || null, northing: hdr.northing.trim() || null,
    weather: hdr.weather.trim() || null, soil_desc: hdr.soil_desc.trim() || null, location: hdr.location.trim() || null,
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
  const summary = result ? (result.summary as Parameters<typeof plateLoadChartOption>[0] & { time_series?: unknown[]; footing_results?: { settlement_mm: number | null; allowable_mm: number; safe: boolean | null; s1_mm: number | null; s1_source: string }[] }) : null;
  const hasTime = !!summary?.time_series?.length;
  const footResults = summary?.footing_results ?? [];

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (stagePartial.length || unloadPartial.length || ivPartial.length || uIvPartial.length || footPartial.length) {
      toast.error("توجد مراحل أو قراءات غير مكتملة — أكمل خاناتها أو احذفها قبل الحفظ.");
      return;
    }
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); } else toast.error(res.error);
    });
  }

  // نفس تقريب محرك الحساب (Decimal half-up) — كي تطابق المعاينة الكشف المطبوع (2.885 → 2.89).
  const dispMean = (reads: number[]) => (reads.length ? roundTo(reads.reduce((a, b) => a + b, 0) / reads.length, 2).toFixed(2) : "—");
  const meanOf = (r: StageRow, iv: RawInterval[]) => {
    if (iv.length) {
      const last = iv.reduce((a, b) => (b.t_min >= a.t_min ? b : a));
      return dispMean(last.gauges.filter((x): x is number => x != null));
    }
    return dispMean(r.g.slice(0, gaugeN).map((x) => num(x)).filter((x): x is number => x !== undefined));
  };
  const jackLoadHint = (r: StageRow) => {
    if (loadMode !== "pressure" || r.load.trim() !== "") return undefined;
    const p = num(r.pressure);
    return p !== undefined && jackF !== undefined ? (p * jackF).toFixed(2) : undefined;
  };

  const stageTable = (list: StageRow[], setList: React.Dispatch<React.SetStateAction<StageRow[]>>, minRows: number, partial: number[], ivList: IntervalRow[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[360px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border text-xs text-muted-foreground">
            {loadMode === "pressure" && <th className="p-2 text-start font-medium">الضغط (MPa)</th>}
            <th className="p-2 text-start font-medium">{loadMode === "ring" ? "قراءة الحلقة (قسم)" : loadMode === "pressure" ? "الحمل (kN) — من جدول معايرة الجاك" : "الحمل (kN)"}</th>
            {gaugeN === 1
              ? <th className="p-2 text-start font-medium">الهبوط (مم)</th>
              : Array.from({ length: gaugeN }, (_, gi) => <th key={gi} className="p-2 text-start font-medium">G{gi + 1} (مم)</th>)}
            <th className="p-2 text-start font-medium">الهبوط المعتمد (مم)</th>
            <th className="p-2"></th>
          </tr>
        </thead>
        <tbody>
          {list.map((r, i) => {
            const isPartial = partial.includes(i + 1);
            const iv = intervalsFor(ivList, i);
            const hasIv = iv.length > 0;
            const upd = (patch: Partial<StageRow>) => setList((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
            return (
              <tr key={i} className="border-b border-border/50">
                {loadMode === "pressure" && (
                  <td className="p-1.5"><CellNum label="الضغط (MPa)" row={i + 1} value={r.pressure} onChange={(v) => upd({ pressure: v })} disabled={readOnly} invalid={isPartial && !loadFilled(r)} /></td>
                )}
                <td className="p-1.5">
                  <Input
                    type="number" dir="ltr" min={0} step="any" inputMode="decimal"
                    aria-label={`${loadMode === "ring" ? "قراءة الحلقة" : "الحمل (kN)"} — صف ${i + 1}`}
                    aria-invalid={(isPartial && !loadFilled(r)) || undefined}
                    className={isPartial && !loadFilled(r) ? "border-red-300 bg-red-50" : undefined}
                    placeholder={jackLoadHint(r)}
                    value={r.load} onChange={(e) => upd({ load: e.target.value })} disabled={readOnly}
                  />
                </td>
                {gaugeN === 1 ? (
                  <td className="p-1.5">
                    {hasIv
                      ? <span className="text-xs text-muted-foreground">من الفترات</span>
                      : <CellNum label="الهبوط (مم)" row={i + 1} value={r.settlement} onChange={(v) => upd({ settlement: v })} disabled={readOnly} invalid={isPartial && r.settlement.trim() === ""} />}
                  </td>
                ) : (
                  Array.from({ length: gaugeN }, (_, gi) => (
                    <td key={gi} className="p-1.5">
                      {hasIv
                        ? (gi === 0 ? <span className="text-xs text-muted-foreground">من الفترات الزمنية ↓</span> : null)
                        : <CellNum label={`المقياس G${gi + 1} (مم)`} row={i + 1} value={r.g[gi] ?? ""} onChange={(v) => setList((rs) => rs.map((x, idx) => idx === i ? { ...x, g: x.g.map((gv, gvi) => gvi === gi ? v : gv) } : x))} disabled={readOnly} invalid={isPartial && !settleFilled(r, iv)} />}
                    </td>
                  ))
                )}
                <td className="p-1.5 font-mono text-xs font-semibold text-navy" dir="ltr">{meanOf(r, iv)}</td>
                <td className="p-1.5 text-center">{!readOnly && list.length > minRows && <button type="button" aria-label={`حذف مرحلة ${i + 1}`} onClick={() => setList((rs) => rs.filter((_, idx) => idx !== i))} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  const intervalTable = (
    list: IntervalRow[], setList: React.Dispatch<React.SetStateAction<IntervalRow[]>>,
    stageCount: number, partial: number[], titleAr: string, stageLabel: string,
  ) => (
    <details className="rounded-lg border border-border" open={list.length > 0}>
      <summary className="cursor-pointer select-none p-3 text-sm font-medium text-navy">
        {titleAr} <span className="text-xs text-muted-foreground">(نموذج الكشف: قراءتا العدادين عند 0:30 / 1:00 / 2:00 / 3:00 / 6:00 لكل مرحلة — هبوط المرحلة = متوسط آخر فترة)</span>
      </summary>
      <div className="flex flex-col gap-2 p-3 pt-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[380px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="p-2 text-start font-medium">{stageLabel}</th>
                <th className="p-2 text-start font-medium">الزمن (دقيقة أو m:ss)</th>
                {Array.from({ length: gaugeN }, (_, gi) => <th key={gi} className="p-2 text-start font-medium">G{gi + 1} (مم)</th>)}
                <th className="p-2 text-start font-medium">المتوسط</th>
                <th className="p-2"></th>
              </tr>
            </thead>
            <tbody>
              {list.map((r, i) => {
                const isPartial = partial.includes(i + 1);
                const upd = (patch: Partial<IntervalRow>) => setList((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
                const avg = dispMean(r.g.slice(0, gaugeN).map((x) => num(x)).filter((x): x is number => x !== undefined));
                const si = Number(r.stage);
                const stageBad = !(Number.isInteger(si) && si >= 1 && si <= stageCount);
                return (
                  <tr key={i} className="border-b border-border/50">
                    <td className="p-1.5"><CellNum label={stageLabel} row={i + 1} min={1} value={r.stage} onChange={(v) => upd({ stage: v })} disabled={readOnly} invalid={isPartial && stageBad} /></td>
                    <td className="p-1.5">
                      <Input dir="ltr" aria-label={`الزمن — صف ${i + 1}`} placeholder="0:30" value={r.t}
                        aria-invalid={(isPartial && parseT(r.t) === undefined) || undefined}
                        className={isPartial && parseT(r.t) === undefined ? "border-red-300 bg-red-50" : undefined}
                        onChange={(e) => upd({ t: e.target.value })} disabled={readOnly} />
                    </td>
                    {Array.from({ length: gaugeN }, (_, gi) => (
                      <td key={gi} className="p-1.5">
                        <CellNum label={`المقياس G${gi + 1} (مم)`} row={i + 1} value={r.g[gi] ?? ""} onChange={(v) => setList((rs) => rs.map((x, idx) => idx === i ? { ...x, g: x.g.map((gv, gvi) => gvi === gi ? v : gv) } : x))} disabled={readOnly} invalid={isPartial && !r.g.slice(0, gaugeN).some((x) => x.trim() !== "")} />
                      </td>
                    ))}
                    <td className="p-1.5 font-mono text-xs text-muted-foreground" dir="ltr">{avg}</td>
                    <td className="p-1.5 text-center">{!readOnly && <button type="button" aria-label={`حذف قراءة ${i + 1}`} onClick={() => setList((rs) => rs.filter((_, idx) => idx !== i))} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                  </tr>
                );
              })}
              {list.length === 0 && <tr><td colSpan={gaugeN + 4} className="p-3 text-center text-xs text-muted-foreground">لا قراءات فترات بعد — استخدم «إضافة الفترات القياسية» لمرحلةٍ ما.</td></tr>}
            </tbody>
          </table>
        </div>
        <PartialRowsNote rows={partial} table={titleAr} />
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setList((rs) => [...rs, { stage: "1", t: "", g: ["", "", "", ""] }])}><Plus className="h-4 w-4" /> قراءة</Button>
            {Array.from({ length: stageCount }, (_, si) => (
              <Button key={si} type="button" variant="outline" size="sm"
                onClick={() => setList((rs) => [...rs, ...STD_INTERVALS.map((t) => ({ stage: String(si + 1), t, g: ["", "", "", ""] as string[] }))])}>
                الفترات القياسية م{si + 1}
              </Button>
            ))}
          </div>
        )}
      </div>
    </details>
  );

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال قرص التحميل (تحميل الصفيحة)</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* رأس الكشف الحقلي */}
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">النقطة</Label>
              <Input value={hdr.point_no} onChange={(e) => setH("point_no", e.target.value)} placeholder="مثال: 1" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Easting</Label>
              <Input dir="ltr" value={hdr.easting} onChange={(e) => setH("easting", e.target.value)} disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">Northing</Label>
              <Input dir="ltr" value={hdr.northing} onChange={(e) => setH("northing", e.target.value)} disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">حالة الطقس</Label>
              <Input value={hdr.weather} onChange={(e) => setH("weather", e.target.value)} disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label className="text-xs">نوع التربة (وصف يُطبع على الكشف)</Label>
              <Input value={hdr.soil_desc} onChange={(e) => setH("soil_desc", e.target.value)} placeholder="مثال: soil / رمل طمي" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-3">
              <Label className="text-xs">الموقع (رقم القطعة / المخطط / الحي)</Label>
              <Input value={hdr.location} onChange={(e) => setH("location", e.target.value)} placeholder="مثال: رقم القطعة (1577) رقم المخطط (ش د 1406) حي اجيال 2 - الظهران" disabled={readOnly} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={setStd} disabled={readOnly}><SelectTrigger aria-label="المواصفة"><SelectValue /></SelectTrigger><SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>شكل الصفيحة</Label>
              <Select value={shape} onValueChange={(v) => setShape(v as "circular" | "square")} disabled={readOnly}><SelectTrigger aria-label="شكل الصفيحة"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="circular">دائرية</SelectItem><SelectItem value="square">مربعة</SelectItem></SelectContent></Select>
            </div>
            <NumField label="مقاس الصفيحة (m)" value={g.plate_size_m} onChange={(v) => set("plate_size_m", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>نوع التربة (للتصحيح)</Label>
              <Select value={soil} onValueChange={(v) => setSoil(v as "cohesionless" | "cohesive")} disabled={readOnly}><SelectTrigger aria-label="نوع التربة (للتصحيح)"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cohesionless">غير متماسكة (رمل)</SelectItem><SelectItem value="cohesive">متماسكة (طين)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الإجراء</Label>
              <Select value={procedure} onValueChange={(v) => setProcedure(v as "slow" | "quick")} disabled={readOnly}><SelectTrigger aria-label="الإجراء"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="quick">سريع</SelectItem><SelectItem value="slow">بطيء (حمل مثبّت)</SelectItem></SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>عدد مقاييس الهبوط</Label>
              <Select value={gaugeCount} onValueChange={setGaugeCount} disabled={readOnly}><SelectTrigger aria-label="عدد مقاييس الهبوط"><SelectValue /></SelectTrigger><SelectContent>{["1", "2", "3", "4"].map((n) => <SelectItem key={n} value={n}>{n === "1" ? "مقياس واحد (متوسط جاهز)" : `${n} مقاييس`}</SelectItem>)}</SelectContent></Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>طريقة إدخال الحمل</Label>
              <Select value={loadMode} onValueChange={(v) => setLoadMode(v as "pressure" | "load" | "ring")} disabled={readOnly}><SelectTrigger aria-label="طريقة إدخال الحمل"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="pressure">ضغط الجاك (MPa) + معايرة</SelectItem><SelectItem value="load">حمل مباشر (kN)</SelectItem><SelectItem value="ring">قراءة حلقة / خلية تحميل</SelectItem></SelectContent></Select>
            </div>
            {loadMode === "ring" && (
              <>
                <NumField label="معامل الحلقة (kN/قسم)" value={ringFactor} onChange={setRingFactor} readOnly={readOnly} />
                <NumField label="سعة الحلقة/الخلية (kN)" value={ringCapacity} onChange={setRingCapacity} readOnly={readOnly} />
              </>
            )}
            {loadMode === "pressure" && (
              <>
                <NumField label="معامل الجاك (kN/MPa)" value={jackFactor} onChange={setJackFactor} readOnly={readOnly} hint="من شهادة معايرة الجاك — يملأ الحمل تلقائيًا ويمكن تجاوزه يدويًا لكل مرحلة" />
                <NumField label="تصحيح ضغط الجاك (kN)" value={jackCorr} onChange={setJackCorr} readOnly={readOnly} hint="Correction Factor for Jack Pressure — يُطرح لعرض القوة المصحّحة" />
              </>
            )}
            <NumField label="عامل الأمان FS" value={g.fs} onChange={(v) => set("fs", v)} readOnly={readOnly} />
            <NumField label="الهبوط المرجعي Ks (مم)" value={g.ref_settlement_mm} onChange={(v) => set("ref_settlement_mm", v)} readOnly={readOnly} />
            <NumField label="عرض الأساس Bf (m)" value={g.foundation_width_m} onChange={(v) => set("foundation_width_m", v)} readOnly={readOnly} />
            <NumField label="ضغط التصميم (kN/m²)" value={g.design_pressure_kpa} onChange={(v) => set("design_pressure_kpa", v)} readOnly={readOnly} />
            <NumField label="الهبوط المسموح (مم)" value={g.design_settlement_mm} onChange={(v) => set("design_settlement_mm", v)} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <Label>طريقة q_ult</Label>
              <Select value={ultMethod} onValueChange={(v) => setUltMethod(v as "settlement_criterion" | "manual")} disabled={readOnly}><SelectTrigger aria-label="طريقة q_ult"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="settlement_criterion">معيار الهبوط (0.1·المقاس)</SelectItem><SelectItem value="manual">يدوي (مماس مزدوج / log-log)</SelectItem></SelectContent></Select>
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
            بيانات الكشف الحقلي الإضافية (اختيارية — تُؤرشف مع الاختبار ولا تدخل في الحساب)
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

          <p className="text-xs font-semibold text-navy">مراحل التحميل (Loading)</p>
          {stageTable(rows, setRows, 2, stagePartial, ivRows)}
          <PartialRowsNote rows={stagePartial} table="جدول مراحل التحميل" />
          {!readOnly && (
            <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setRows((rs) => [...rs, emptyStage()])}><Plus className="h-4 w-4" /> مرحلة تحميل</Button>
          )}
          {intervalTable(ivRows, setIvRows, rows.length, ivPartial, "قراءات الفترات الزمنية — التحميل", "المرحلة")}

          {/* Unloading cycle (elastic/permanent settlement) */}
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={unloadOn} onChange={(e) => setUnloadOn(e.target.checked)} disabled={readOnly} />
            تسجيل دورة رفع الحمل — Unloading (الهبوط المرن/الدائم)
          </label>
          {unloadOn && (
            <>
              <p className="text-xs text-muted-foreground">أدخل مراحل الرفع تنازليًا حتى الحمل صفر — القراءة الأخيرة تحدد الهبوط الدائم.</p>
              {stageTable(unloadRows, setUnloadRows, 1, unloadPartial, uIvRows)}
              <PartialRowsNote rows={unloadPartial} table="جدول مراحل الرفع" />
              {!readOnly && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setUnloadRows((rs) => [...rs, emptyStage()])}><Plus className="h-4 w-4" /> مرحلة رفع</Button>
              )}
              {intervalTable(uIvRows, setUIvRows, unloadRows.length, uIvPartial, "قراءات الفترات الزمنية — الرفع", "مرحلة الرفع")}
            </>
          )}

          {/* جدول تقدير هبوط الأساس الفعلي (صفحة 3 من نموذج المختبر) */}
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={footOn} onChange={(e) => setFootOn(e.target.checked)} disabled={readOnly} />
            جدول تقدير هبوط الأساس الفعلي — S = 4S₁/(1+D₁/D)²
          </label>
          {footOn && (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="p-2 text-start font-medium">نوع القاعدة</th>
                      <th className="p-2 text-start font-medium">إجهاد التشغيل (kg/cm²)</th>
                      <th className="p-2 text-start font-medium">أصغر بُعد D (م)</th>
                      <th className="p-2 text-start font-medium">المسموح (مم)</th>
                      <th className="p-2 text-start font-medium">S₁ يدوي (مم)</th>
                      <th className="p-2 text-start font-medium">S₁ المعتمد</th>
                      <th className="p-2 text-start font-medium">هبوط الأساس S</th>
                      <th className="p-2 text-start font-medium">الحكم</th>
                      <th className="p-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {footRows.map((r, i) => {
                      const isPartial = footPartial.includes(i + 1);
                      const upd = (patch: Partial<FootingRow>) => setFootRows((rs) => rs.map((x, idx) => (idx === i ? { ...x, ...patch } : x)));
                      const res = footResults[i];
                      return (
                        <tr key={i} className="border-b border-border/50">
                          <td className="p-1.5">
                            <Select value={r.type} onValueChange={(v) => upd({ type: v as FootingRow["type"] })} disabled={readOnly}>
                              <SelectTrigger aria-label="نوع الأساس" className="min-w-[120px]"><SelectValue /></SelectTrigger>
                              <SelectContent>
                                {(["isolated", "strip", "raft"] as const).map((t) => <SelectItem key={t} value={t}>{FOOTING_TYPE_AR[t]}</SelectItem>)}
                              </SelectContent>
                            </Select>
                          </td>
                          <td className="p-1.5"><CellNum label="إجهاد التشغيل (kg/cm²)" row={i + 1} value={r.bearing} onChange={(v) => upd({ bearing: v })} disabled={readOnly} invalid={isPartial && r.bearing.trim() === ""} /></td>
                          <td className="p-1.5"><CellNum label="أصغر بُعد للأساس (م)" row={i + 1} value={r.dim} onChange={(v) => upd({ dim: v })} disabled={readOnly} invalid={isPartial && r.dim.trim() === ""} /></td>
                          <td className="p-1.5">
                            <Input type="number" dir="ltr" min={0} step="any" inputMode="decimal"
                              aria-label={`الهبوط المسموح (مم) — صف ${i + 1}`}
                              placeholder={r.type === "raft" ? "50" : "25"}
                              value={r.allowable} onChange={(e) => upd({ allowable: e.target.value })} disabled={readOnly} />
                          </td>
                          <td className="p-1.5"><CellNum label="هبوط اللوحة S1 يدويًا (مم)" row={i + 1} value={r.s1} onChange={(v) => upd({ s1: v })} disabled={readOnly} /></td>
                          <td className="p-1.5 font-mono text-xs text-muted-foreground" dir="ltr">{res?.s1_mm ?? "—"}{res?.s1_source === "curve" ? " (منحنى)" : res?.s1_source === "manual" ? " (يدوي)" : ""}</td>
                          <td className="p-1.5 font-mono text-xs font-semibold text-navy" dir="ltr">{res?.settlement_mm ?? "—"}</td>
                          <td className="p-1.5 text-xs font-semibold">
                            {res?.safe == null ? "—" : res.safe ? <span className="text-green-700">آمن ✓</span> : <span className="text-red-700">غير آمن ✗</span>}
                          </td>
                          <td className="p-1.5 text-center">{!readOnly && footRows.length > 1 && <button type="button" aria-label={`حذف صف القاعدة ${i + 1}`} onClick={() => setFootRows((rs) => rs.filter((_, idx) => idx !== i))} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <PartialRowsNote rows={footPartial} table="جدول تقدير هبوط الأساس" />
              {!readOnly && footRows.length < 6 && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setFootRows((rs) => [...rs, emptyFooting()])}><Plus className="h-4 w-4" /> صف قاعدة</Button>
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
              hasInput={rows.some(stageStarted) || ivRows.length > 0 || (unloadOn && unloadRows.some(stageStarted)) || [g.foundation_width_m, g.design_pressure_kpa, g.design_settlement_mm, g.q_ult_manual_kpa].some((s) => s.trim() !== "")}
              hint="أدخل مراحل التحميل وقراءات العدادات لعرض المنحنى والنتائج."
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}

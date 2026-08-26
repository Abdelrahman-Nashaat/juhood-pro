"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { NumField, CellNum, CalcBlocked, PartialRowsNote, isPartialRow, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { EChart } from "@/components/charts/echart";
import { runTestCalc } from "@/lib/tests/run";
import { proctorChartOption } from "@/lib/tests/proctor/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

type Preset = { layers: number; blows: number; hammer: number; drop: number; mold: number };
const PRESETS: Record<string, Preset> = {
  "ASTM D698 (A)": { layers: 3, blows: 25, hammer: 2.495, drop: 0.3048, mold: 944 },
  "ASTM D698 (C)": { layers: 3, blows: 56, hammer: 2.495, drop: 0.3048, mold: 2124 },
  "ASTM D1557 (A)": { layers: 5, blows: 25, hammer: 4.536, drop: 0.4572, mold: 944 },
  "ASTM D1557 (C)": { layers: 5, blows: 56, hammer: 4.536, drop: 0.4572, mold: 2124 },
  "AASHTO T99": { layers: 3, blows: 25, hammer: 2.495, drop: 0.3048, mold: 944 },
  "AASHTO T180": { layers: 5, blows: 25, hammer: 4.536, drop: 0.4572, mold: 944 },
};

type Row = { mold_soil_mass_g: string; m_c: string; m_cws: string; m_cs: string };
const EMPTY: Row = { mold_soil_mass_g: "", m_c: "", m_cws: "", m_cs: "" };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };

type RawShape = {
  method?: string; gs?: number; mold_volume_cm3?: number; mold_mass_g?: number;
  layers?: number; blows?: number; hammer_mass_kg?: number; drop_m?: number;
  points?: { mold_soil_mass_g?: number; m_c?: number; m_cws?: number; m_cs?: number }[];
  oversize?: { pc_percent?: number; gsb_coarse?: number; wc_percent?: number } | null;
  field_dry_density?: number | null; required_rc_percent?: number | null;
};

export function ProctorCalculator({
  testId, standard, standards, initialRaw, readOnly,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const preset0 = PRESETS[standard] ?? PRESETS["ASTM D698 (A)"];

  const [std, setStd] = React.useState(standard);
  const [gs, setGs] = React.useState(numStr(init.gs ?? 2.7));
  const [moldVol, setMoldVol] = React.useState(numStr(init.mold_volume_cm3 ?? preset0.mold));
  const [moldMass, setMoldMass] = React.useState(numStr(init.mold_mass_g));
  const [layers, setLayers] = React.useState(numStr(init.layers ?? preset0.layers));
  const [blows, setBlows] = React.useState(numStr(init.blows ?? preset0.blows));
  const [hammer, setHammer] = React.useState(numStr(init.hammer_mass_kg ?? preset0.hammer));
  const [drop, setDrop] = React.useState(numStr(init.drop_m ?? preset0.drop));
  const [rows, setRows] = React.useState<Row[]>(
    init.points?.length
      ? init.points.map((p) => ({ mold_soil_mass_g: numStr(p.mold_soil_mass_g), m_c: numStr(p.m_c), m_cws: numStr(p.m_cws), m_cs: numStr(p.m_cs) }))
      : [{ ...EMPTY }, { ...EMPTY }, { ...EMPTY }, { ...EMPTY }],
  );
  const [oversizeOn, setOversizeOn] = React.useState(!!init.oversize);
  const [pc, setPc] = React.useState(numStr(init.oversize?.pc_percent));
  const [gsb, setGsb] = React.useState(numStr(init.oversize?.gsb_coarse ?? 2.7));
  const [wc, setWc] = React.useState(numStr(init.oversize?.wc_percent ?? 0));
  const [fieldDensity, setFieldDensity] = React.useState(numStr(init.field_dry_density));
  const [reqRc, setReqRc] = React.useState(numStr(init.required_rc_percent ?? 95));
  const [pending, start] = React.useTransition();

  function applyStandard(id: string) {
    setStd(id);
    const p = PRESETS[id];
    if (p) { setLayers(String(p.layers)); setBlows(String(p.blows)); setHammer(String(p.hammer)); setDrop(String(p.drop)); setMoldVol(String(p.mold)); }
  }
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { ...EMPTY }]);
  const removeRow = (i: number) => setRows((rs) => (rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs));

  // A compaction point someone started but didn't finish must block saving — the .filter below
  // would otherwise drop it from the payload silently (data loss on reload).
  const partialRows = rows.flatMap((r, i) => (isPartialRow([r.mold_soil_mass_g, r.m_c, r.m_cws, r.m_cs]) ? [i + 1] : []));

  const raw: RawShape = {
    method: std,
    gs: num(gs) ?? 2.7,
    mold_volume_cm3: num(moldVol) ?? preset0.mold,
    // ‏بلا `?? 0`: كان الفراغ يصير صفرًا هنا فيمرّ المخطَّط ويخرج رقمٌ خاطئ واثق.
    // ‏الآن يمرّ `undefined` فيردّه المخطَّط برسالةٍ تُقرأ. انظر تعليق `mold_mass_g` هناك.
    mold_mass_g: num(moldMass) as number,
    layers: num(layers) ?? preset0.layers,
    blows: num(blows) ?? preset0.blows,
    hammer_mass_kg: num(hammer) ?? preset0.hammer,
    drop_m: num(drop) ?? preset0.drop,
    points: rows
      .map((r) => ({ mold_soil_mass_g: num(r.mold_soil_mass_g), m_c: num(r.m_c), m_cws: num(r.m_cws), m_cs: num(r.m_cs) }))
      .filter((p) => p.mold_soil_mass_g !== undefined && p.m_c !== undefined && p.m_cws !== undefined && p.m_cs !== undefined),
    oversize: oversizeOn && num(pc) !== undefined ? { pc_percent: num(pc), gsb_coarse: num(gsb) ?? 2.7, wc_percent: num(wc) ?? 0 } : null,
    field_dry_density: num(fieldDensity) ?? null,
    required_rc_percent: num(reqRc) ?? null,
  };

  const run = runTestCalc("proctor", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const chartOption = result ? proctorChartOption(result.summary as Parameters<typeof proctorChartOption>[0]) : null;

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (partialRows.length) {
      toast.error("توجد نقاط دك غير مكتملة — أكمل خاناتها أو احذفها قبل الحفظ.");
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
        <CardHeader><CardTitle>إعداد الاختبار — بروكتور</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="flex flex-col gap-1.5 sm:col-span-2 lg:col-span-3">
              <Label>المواصفة والطريقة</Label>
              <Select value={std} onValueChange={applyStandard} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة والطريقة"><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <NumField label="حجم القالب V (cm³)" value={moldVol} onChange={setMoldVol} readOnly={readOnly} />
            <NumField label="وزن القالب فارغًا (g)" value={moldMass} onChange={setMoldMass} readOnly={readOnly} />
            <NumField label="الكثافة النوعية Gs" value={gs} onChange={setGs} readOnly={readOnly} />
            <NumField label="عدد الطبقات" value={layers} onChange={setLayers} readOnly={readOnly} />
            <NumField label="ضربات/طبقة" value={blows} onChange={setBlows} readOnly={readOnly} />
            <NumField label="وزن المطرقة (kg)" value={hammer} onChange={setHammer} readOnly={readOnly} />
            <NumField label="ارتفاع السقوط (m)" value={drop} onChange={setDrop} readOnly={readOnly} />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">#</th>
                  <th className="p-2 text-start font-medium">قالب+تربة (g)</th>
                  <th className="p-2 text-start font-medium">وعاء M_c (g)</th>
                  <th className="p-2 text-start font-medium">وعاء+رطب (g)</th>
                  <th className="p-2 text-start font-medium">وعاء+جاف (g)</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const partial = partialRows.includes(i + 1);
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5 text-xs text-muted-foreground">{i + 1}</td>
                      <td className="p-1.5"><CellNum label="قالب+تربة (g)" row={i + 1} value={r.mold_soil_mass_g} onChange={(v) => setRow(i, { mold_soil_mass_g: v })} disabled={readOnly} invalid={partial && r.mold_soil_mass_g.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="وعاء M_c (g)" row={i + 1} value={r.m_c} onChange={(v) => setRow(i, { m_c: v })} disabled={readOnly} invalid={partial && r.m_c.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="وعاء+رطب (g)" row={i + 1} value={r.m_cws} onChange={(v) => setRow(i, { m_cws: v })} disabled={readOnly} invalid={partial && r.m_cws.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="وعاء+جاف (g)" row={i + 1} value={r.m_cs} onChange={(v) => setRow(i, { m_cs: v })} disabled={readOnly} invalid={partial && r.m_cs.trim() === ""} /></td>
                      <td className="p-1.5 text-center">
                        {!readOnly && rows.length > 1 && (
                          <button type="button" onClick={() => removeRow(i)} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive" aria-label={`حذف نقطة الدك ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PartialRowsNote rows={partialRows} table="جدول نقاط الدك" />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium text-navy">
                <input type="checkbox" checked={oversizeOn} onChange={(e) => setOversizeOn(e.target.checked)} disabled={readOnly} />
                تصحيح الحبيبات الخشنة (ASTM D4718)
              </label>
              {oversizeOn && (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <NumField label="% خشنة" value={pc} onChange={setPc} readOnly={readOnly} />
                  <NumField label="Gsb خشنة" value={gsb} onChange={setGsb} readOnly={readOnly} />
                  <NumField label="رطوبة % خشنة" value={wc} onChange={setWc} readOnly={readOnly} />
                </div>
              )}
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-sm font-medium text-navy">التحقق الميداني (نسبة الدك)</p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <NumField label="كثافة جافة ميدانية (g/cm³)" value={fieldDensity} onChange={setFieldDensity} readOnly={readOnly} />
                <NumField label="نسبة الدك المطلوبة %" value={reqRc} onChange={setReqRc} readOnly={readOnly} />
              </div>
            </div>
          </div>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-4 w-4" /> إضافة نقطة</Button>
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
        <CardHeader><CardTitle>النتائج والمنحنى</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (
            <>
              <ResultsGrid fields={result.fields} />
              {chartOption && <EChart option={chartOption} />}
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <CalcBlocked
              error={run.ok ? undefined : run.error}
              hasInput={rows.some((r) => [r.mold_soil_mass_g, r.m_c, r.m_cws, r.m_cs].some((s) => s.trim() !== ""))}
              hint="أدخل نقاط الدك (يُنصح بـ 4 نقاط على الأقل تحيط بالأمثل) لعرض المنحنى والنتائج."
            />
          )}
        </CardContent>
      </Card>
    </>
  );
}

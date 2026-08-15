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
import { CellNum, CalcBlocked, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { runTestCalc } from "@/lib/tests/run";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";
import type { SptIntervalResult } from "@/lib/tests/spt";

type Row = {
  depth_from: string;
  b1: string; p1: string;
  b2: string; p2: string;
  b3: string; p3: string;
  recovery: string;
  description: string;
  uscs: string;
  behavior: "" | "granular" | "cohesive";
};

const EMPTY: Row = { depth_from: "", b1: "", p1: "", b2: "", p2: "", b3: "", p3: "", recovery: "", description: "", uscs: "", behavior: "" };

const numStr = (v: number | null | undefined) => (v == null || Number.isNaN(v) ? "" : String(v));
const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };

type RawIn = {
  standard?: string;
  hammer_type?: "donut" | "safety" | "automatic" | null;
  energy_ratio_pct?: number | null;
  borehole_diameter_mm?: number | null;
  sampler_liner?: "with_liner" | "without_liner" | null;
  water_table_m?: number | null;
  unit_weight_kn_m3?: number | null;
  sat_unit_weight_kn_m3?: number | null;
  drilling_method?: string | null;
  intervals?: {
    depth_from_m?: number;
    inc1?: { blows?: number | null; pen_mm?: number | null };
    inc2?: { blows?: number | null; pen_mm?: number | null };
    inc3?: { blows?: number | null; pen_mm?: number | null };
    recovery_mm?: number | null;
    description_ar?: string | null;
    uscs?: string | null;
    soil_behavior?: "granular" | "cohesive" | null;
  }[];
};

export function SptCalculator({
  testId, standard, standards, initialRaw, readOnly,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawIn;
  const [std, setStd] = React.useState(standard);
  const [hammer, setHammer] = React.useState<string>(init.hammer_type ?? "");
  const [er, setEr] = React.useState(numStr(init.energy_ratio_pct));
  const [dia, setDia] = React.useState(numStr(init.borehole_diameter_mm));
  const [liner, setLiner] = React.useState<string>(init.sampler_liner ?? "");
  const [wt, setWt] = React.useState(numStr(init.water_table_m));
  const [gamma, setGamma] = React.useState(numStr(init.unit_weight_kn_m3));
  const [gammaSat, setGammaSat] = React.useState(numStr(init.sat_unit_weight_kn_m3));
  const [method, setMethod] = React.useState(init.drilling_method ?? "");
  const [rows, setRows] = React.useState<Row[]>(
    init.intervals?.length
      ? init.intervals.map((iv) => ({
          depth_from: numStr(iv.depth_from_m),
          b1: numStr(iv.inc1?.blows), p1: numStr(iv.inc1?.pen_mm),
          b2: numStr(iv.inc2?.blows), p2: numStr(iv.inc2?.pen_mm),
          b3: numStr(iv.inc3?.blows), p3: numStr(iv.inc3?.pen_mm),
          recovery: numStr(iv.recovery_mm),
          description: iv.description_ar ?? "",
          uscs: iv.uscs ?? "",
          behavior: iv.soil_behavior ?? "",
        }))
      : [{ ...EMPTY, depth_from: "1.5" }],
  );
  const [pending, start] = React.useTransition();

  const raw = React.useMemo(() => ({
    standard: std,
    hammer_type: hammer || null,
    energy_ratio_pct: num(er) ?? null,
    borehole_diameter_mm: num(dia) ?? null,
    sampler_liner: liner || null,
    water_table_m: num(wt) ?? null,
    unit_weight_kn_m3: num(gamma) ?? null,
    sat_unit_weight_kn_m3: num(gammaSat) ?? null,
    drilling_method: method || null,
    intervals: rows
      .filter((r) => num(r.depth_from) !== undefined)
      .map((r) => ({
        depth_from_m: num(r.depth_from) as number,
        inc1: { blows: num(r.b1) ?? null, pen_mm: num(r.p1) ?? null },
        inc2: { blows: num(r.b2) ?? null, pen_mm: num(r.p2) ?? null },
        inc3: { blows: num(r.b3) ?? null, pen_mm: num(r.p3) ?? null },
        recovery_mm: num(r.recovery) ?? null,
        description_ar: r.description || null,
        uscs: r.uscs || null,
        soil_behavior: r.behavior || null,
      })),
  }), [std, hammer, er, dia, liner, wt, gamma, gammaSat, method, rows]);

  const run = runTestCalc("spt", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const computed = (result?.summary.intervals ?? []) as SptIntervalResult[];
  const hasInput = rows.some((r) => [r.depth_from, r.b1, r.b2, r.b3].some((s) => s.trim() !== ""));

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const removeRow = (i: number) => setRows((rs) => (rs.length > 1 ? rs.filter((_, idx) => idx !== i) : rs));
  /** الفترة التالية تبدأ حيث انتهت السابقة + ٤٥٠ مم، وهي الوتيرة المعتادة في الحقل. */
  const addRow = () =>
    setRows((rs) => {
      const last = rs[rs.length - 1];
      const lastFrom = num(last?.depth_from);
      const next = lastFrom != null ? Math.round((lastFrom + 1.5) * 100) / 100 : 1.5;
      return [...rs, { ...EMPTY, depth_from: String(next), behavior: last?.behavior ?? "" }];
    });

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>كشف الجسّة — ASTM D1586</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              {/* aria-label على المُشغِّل: <Label> بلا htmlFor لا يُسمّي منتقي Radix،
                  فيُنطق للقارئ الشاشي بقيمته وحدها بلا ما هي. */}
              <Select value={std} onValueChange={setStd} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة"><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>نوع المطرقة</Label>
              <Select value={hammer} onValueChange={setHammer} disabled={readOnly}>
                <SelectTrigger aria-label="نوع المطرقة"><SelectValue placeholder="اختياري" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="donut">دونات (Donut)</SelectItem>
                  <SelectItem value="safety">أمان (Safety)</SelectItem>
                  <SelectItem value="automatic">أوتوماتيكية (Automatic)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="er">نسبة طاقة المطرقة ER (%)</Label>
              <Input id="er" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={er}
                onChange={(e) => setEr(e.target.value)} placeholder="من قياس/معايرة المطرقة" disabled={readOnly} />
              <p className="text-[11px] text-muted-foreground">
                بلا إعلانها لا يُحسب N₆₀ — ولا تُفترض ٦٠ ضمنيًّا، لأن ذلك يحوّل تخمينًا إلى رقم يبدو موثّقًا.
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dia">قطر الجسّة (مم)</Label>
              <Input id="dia" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={dia} onChange={(e) => setDia(e.target.value)} placeholder="اختياري" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الآخذة</Label>
              <Select value={liner} onValueChange={setLiner} disabled={readOnly}>
                <SelectTrigger aria-label="الآخذة"><SelectValue placeholder="اختياري" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="with_liner">ببطانة (قياسية)</SelectItem>
                  <SelectItem value="without_liner">بلا بطانة</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="method">طريقة الحفر</Label>
              <Input id="method" value={method} onChange={(e) => setMethod(e.target.value)} placeholder="اختياري" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="wt">منسوب المياه (م)</Label>
              <Input id="wt" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={wt} onChange={(e) => setWt(e.target.value)} placeholder="اختياري" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gamma">الوزن الوحدي γ (kN/m³)</Label>
              <Input id="gamma" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={gamma} onChange={(e) => setGamma(e.target.value)} placeholder="لحساب (N₁)₆₀" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="gsat">الوزن المشبع γ_sat (kN/m³)</Label>
              <Input id="gsat" type="number" dir="ltr" min={0} step="any" inputMode="decimal" value={gammaSat} onChange={(e) => setGammaSat(e.target.value)} placeholder="اختياري" disabled={readOnly} />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">العمق من (م)</th>
                  <th className="p-2 text-center font-medium" colSpan={2}>الزيادة ١ (استقرار)</th>
                  <th className="p-2 text-center font-medium" colSpan={2}>الزيادة ٢</th>
                  <th className="p-2 text-center font-medium" colSpan={2}>الزيادة ٣</th>
                  <th className="p-2 text-start font-medium">N</th>
                  <th className="p-2 text-start font-medium">الوصف</th>
                  <th className="p-2 text-start font-medium">السلوك</th>
                  <th className="p-2"></th>
                </tr>
                <tr className="border-b border-border text-[10px] text-muted-foreground">
                  <th></th>
                  <th className="p-1 font-normal">ضربات</th><th className="p-1 font-normal">اختراق مم</th>
                  <th className="p-1 font-normal">ضربات</th><th className="p-1 font-normal">اختراق مم</th>
                  <th className="p-1 font-normal">ضربات</th><th className="p-1 font-normal">اختراق مم</th>
                  <th colSpan={4}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const c = computed[i];
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><CellNum label="العمق من (م)" row={i + 1} value={r.depth_from} onChange={(v) => setRow(i, { depth_from: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="ضربات الزيادة ١" row={i + 1} value={r.b1} onChange={(v) => setRow(i, { b1: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="اختراق الزيادة ١" row={i + 1} value={r.p1} onChange={(v) => setRow(i, { p1: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="ضربات الزيادة ٢" row={i + 1} value={r.b2} onChange={(v) => setRow(i, { b2: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="اختراق الزيادة ٢" row={i + 1} value={r.p2} onChange={(v) => setRow(i, { p2: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="ضربات الزيادة ٣" row={i + 1} value={r.b3} onChange={(v) => setRow(i, { b3: v })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="اختراق الزيادة ٣" row={i + 1} value={r.p3} onChange={(v) => setRow(i, { p3: v })} disabled={readOnly} /></td>
                      <td className="p-1.5 text-center font-semibold" dir="ltr">
                        {c ? (
                          <span className={c.refusal ? "text-destructive" : "text-navy"}>{c.n_display}</span>
                        ) : "—"}
                        {c?.n60 != null && <span className="block text-[10px] font-normal text-muted-foreground">N₆₀ {c.n60}</span>}
                      </td>
                      <td className="p-1.5"><Input aria-label={`وصف التربة — صف ${i + 1}`} value={r.description} onChange={(e) => setRow(i, { description: e.target.value })} disabled={readOnly} /></td>
                      <td className="p-1.5">
                        <Select value={r.behavior} onValueChange={(v) => setRow(i, { behavior: v as Row["behavior"] })} disabled={readOnly}>
                          <SelectTrigger className="min-w-[100px]" aria-label={`سلوك التربة — صف ${i + 1}`}><SelectValue placeholder="—" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="granular">حبيبية</SelectItem>
                            <SelectItem value="cohesive">متماسكة</SelectItem>
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-1.5 text-center">
                        {!readOnly && rows.length > 1 && (
                          <button type="button" onClick={() => removeRow(i)} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive" aria-label={`حذف الفترة ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-[11px] text-muted-foreground">
            اترك «اختراق مم» فارغًا للاختراق الكامل (١٥٠ مم). عند الرفض سجّل الضربات والاختراق الفعلي
            (مثال: ٥٠ ضربة / ٧٥ مم) — تُبلَّغ الفترة عندها «50/75mm» ولا تُعرَّف لها N.
          </p>

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-4 w-4" /> إضافة فترة</Button>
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
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={hasInput} hint="أدخل فترة واحدة على الأقل بعمقها وضربات الزيادتين الثانية والثالثة." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

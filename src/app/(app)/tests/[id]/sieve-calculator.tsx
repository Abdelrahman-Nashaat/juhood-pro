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
import { NumField, CellNum, CalcBlocked, PartialRowsNote, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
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

type SpecRow = { opening_mm: string; min_passing: string; max_passing: string };
type SpecSet = { name: string; rows: SpecRow[] };
type SpecPointShape = { opening_mm?: number; min_passing?: number | null; max_passing?: number | null };
type RawShape = {
  mode?: "soil" | "aggregate"; standard?: string; total_mass_g?: number | null;
  sieves?: { label?: string; opening_mm?: number; mass_retained_g?: number }[];
  spec_name?: string | null;
  spec_envelope?: SpecPointShape[] | null;
  /** ‏المغلَّفات الإضافية. الأوّل يبقى في `spec_envelope` فتقرؤه الفحوص المحفوظة كما كانت. */
  specs?: { name?: string | null; envelope: SpecPointShape[] }[] | null;
};

/*
 * ‏الحدُّ **مقيسٌ على الورق لا مُختار**: عرضُ A4 المطبوع 186مم (210 ناقص هامشَي 12مم).
 * ‏كشفُ التدرّج ٦ أعمدة + عمودُ حدودٍ لكلّ مغلَّف. القياس (`npm run check:sieve-print`):
 * ‏مغلَّف واحد 155مم · اثنان 176 · ثلاثة 197 · أربعة 218 · خمسة 240 · ستّة 261.
 * ‏الجدول يُضغط ولا يخرج عن الورقة في كلّ الحالات، لكن **الخلايا تلفّ**: عند أربعةٍ يبقى
 * ‏كلُّ رقمٍ في سطرٍ واحد ورأسُ العمود سطرين؛ عند خمسةٍ يصير الرأسُ أربعة أسطر، وعند ستّةٍ
 * ‏تلفّ الأرقامُ نفسها إلى سطرين. فالحدُّ أربعة.
 */
const MAX_SPECS = 4;
const EMPTY_POINT: SpecRow = { opening_mm: "", min_passing: "", max_passing: "" };
const toSpecRows = (env: SpecPointShape[]): SpecRow[] =>
  env.map((p) => ({ opening_mm: numStr(p.opening_mm), min_passing: numStr(p.min_passing), max_passing: numStr(p.max_passing) }));

/**
 * ‏يحوّل مغلَّفات الشاشة إلى شكل المدخلات الخام: الأوّل في الحقول القديمة والبقيّة في `specs`.
 * ‏والمغلَّفُ الفارغ يُسقَط كليًّا — لا يُرسَل `[]` يُشبه مواصفةً بلا نقاط.
 */
function specEnvelopes(on: boolean, sets: SpecSet[]): Pick<RawShape, "spec_name" | "spec_envelope" | "specs"> {
  if (!on) return { spec_name: null, spec_envelope: null, specs: null };
  const built = sets
    .map((set) => ({
      name: set.name.trim() ? set.name.trim() : null,
      envelope: set.rows
        .map((r) => ({ opening_mm: num(r.opening_mm), min_passing: num(r.min_passing) ?? null, max_passing: num(r.max_passing) ?? null }))
        .filter((p) => p.opening_mm !== undefined && (p.min_passing != null || p.max_passing != null)),
    }))
    .filter((set) => set.envelope.length > 0);
  const [first, ...rest] = built;
  return {
    spec_name: first?.name ?? null,
    spec_envelope: first?.envelope ?? null,
    specs: rest.length ? rest : null,
  };
}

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
  const [specOn, setSpecOn] = React.useState(!!init.spec_envelope?.length);
  /*
   * ‏**أكثر من مغلَّف مواصفة.** عقدةٌ واحدة تُقارَن كثيرًا بمواصفتين (طبقة أساس مقابل
   * ‏تحت أساس) — وGeoSystem يسمح بذلك. المغلَّف الأوّل يبقى في `spec_name`/`spec_envelope`
   * ‏بالشكل القديم، والبقيّة في `specs`، فلا يتغيّر شيءٌ في فحصٍ محفوظ بمغلَّفٍ واحد.
   */
  const [specSets, setSpecSets] = React.useState<SpecSet[]>(() => {
    const sets: SpecSet[] = [];
    if (init.spec_envelope?.length) sets.push({ name: init.spec_name ?? "", rows: toSpecRows(init.spec_envelope) });
    for (const s of init.specs ?? []) if (s.envelope?.length) sets.push({ name: s.name ?? "", rows: toSpecRows(s.envelope) });
    return sets.length ? sets : [{ name: "", rows: [EMPTY_POINT] }];
  });
  const [pending, start] = React.useTransition();

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRow = () => setRows((rs) => [...rs, { label: "", opening_mm: "", mass_retained_g: "" }]);
  const removeRow = (i: number) => setRows((rs) => (rs.length > 2 ? rs.filter((_, idx) => idx !== i) : rs));

  // Rows the .filter below would silently drop (started but incomplete). The pristine nest has
  // openings pre-filled with empty masses, so an empty mass only counts once ANY mass was typed.
  const anyMass = rows.some((r) => r.mass_retained_g.trim() !== "");
  const partialRows = rows.flatMap((r, i) => {
    const hasOpen = r.opening_mm.trim() !== "", hasMass = r.mass_retained_g.trim() !== "";
    return (hasMass && !hasOpen) || (anyMass && hasOpen && !hasMass) ? [i + 1] : [];
  });
  // ‏صفوفٌ ناقصة **لكلّ مغلَّف على حدة** — رقمُ صفٍّ بلا رقم مغلَّفه لا يدلّ على مكانٍ يُصحَّح.
  const specPartialBySet: number[][] = specSets.map((set) =>
    specOn
      ? set.rows.flatMap((r, i) => {
          const hasOpen = r.opening_mm.trim() !== "", hasLimit = r.min_passing.trim() !== "" || r.max_passing.trim() !== "";
          const started = hasOpen || hasLimit;
          return started && !(hasOpen && hasLimit) ? [i + 1] : [];
        })
      : [],
  );
  const specPartial = specPartialBySet.flat();

  const raw: RawShape = {
    mode, standard: std,
    total_mass_g: num(totalMass) ?? null,
    sieves: rows
      .map((r) => ({ label: r.label, opening_mm: num(r.opening_mm), mass_retained_g: num(r.mass_retained_g) }))
      .filter((s) => s.opening_mm !== undefined && s.mass_retained_g !== undefined),
    ...specEnvelopes(specOn, specSets),
  };
  const run = runTestCalc("sieve", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const chartOption = result ? sieveChartOption(result.summary as Parameters<typeof sieveChartOption>[0]) : null;
  const sumRetained = rows.reduce((s, r) => s + (num(r.mass_retained_g) ?? 0), 0);

  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    if (partialRows.length || specPartial.length) {
      toast.error("توجد صفوف غير مكتملة — أكمل خاناتها (أو اكتب 0 للمنخل الفارغ) أو احذفها قبل الحفظ.");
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
        <CardHeader><CardTitle>إدخال التدرّج — مناخل</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={setStd} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة"><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>الوضع</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as "soil" | "aggregate")} disabled={readOnly}>
                <SelectTrigger aria-label="الوضع"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="soil">تربة (USCS)</SelectItem>
                  <SelectItem value="aggregate">ركام (معامل النعومة)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <NumField label="الكتلة الكلية الجافة (g)" value={totalMass} onChange={setTotalMass} readOnly={readOnly} placeholder={`المجموع ${sumRetained || ""}`} />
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
                {rows.map((r, i) => {
                  const partial = partialRows.includes(i + 1);
                  return (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><Input aria-label={`اسم المنخل — صف ${i + 1}`} value={r.label} onChange={(e) => setRow(i, { label: e.target.value })} disabled={readOnly} /></td>
                      <td className="p-1.5"><CellNum label="فتحة المنخل (mm)" row={i + 1} value={r.opening_mm} onChange={(v) => setRow(i, { opening_mm: v })} disabled={readOnly} invalid={partial && r.opening_mm.trim() === ""} /></td>
                      <td className="p-1.5"><CellNum label="الوزن المحتجز (g)" row={i + 1} value={r.mass_retained_g} onChange={(v) => setRow(i, { mass_retained_g: v })} disabled={readOnly} invalid={partial && r.mass_retained_g.trim() === ""} /></td>
                      <td className="p-1.5 text-center">
                        {!readOnly && rows.length > 2 && (
                          <button type="button" onClick={() => removeRow(i)} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive" aria-label={`حذف منخل الصف ${i + 1}`}><Trash2 className="h-4 w-4" /></button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <PartialRowsNote rows={partialRows} table="جدول المناخل" />

          {/* Optional project gradation-spec envelope (GEOSYSTEM parity: overlay + pass/fail) */}
          <label className="flex items-center gap-2 text-sm text-navy">
            <input type="checkbox" checked={specOn} onChange={(e) => setSpecOn(e.target.checked)} disabled={readOnly} />
            مقارنة بمواصفة تدرّج (حدود min/max % المار)
          </label>
          {specOn && (
            <div className="flex flex-col gap-3">
              {specSets.map((set, si) => {
                const partials = specPartialBySet[si] ?? [];
                const updSet = (patch: Partial<SpecSet>) => setSpecSets((xs) => xs.map((x, idx) => (idx === si ? { ...x, ...patch } : x)));
                const updRow = (i: number, patch: Partial<SpecRow>) =>
                  updSet({ rows: set.rows.map((x, idx) => (idx === i ? { ...x, ...patch } : x)) });
                return (
                  <div key={si} className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3">
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:max-w-sm">
                        <Label className="text-xs">
                          {specSets.length > 1 ? `اسم المواصفة ${si + 1} (يظهر في التقرير)` : "اسم المواصفة (يظهر في التقرير)"}
                        </Label>
                        <Input
                          value={set.name}
                          onChange={(e) => updSet({ name: e.target.value })}
                          placeholder="مثال: MOT Base Course Class A"
                          disabled={readOnly}
                        />
                      </div>
                      {!readOnly && specSets.length > 1 && (
                        <Button
                          type="button" variant="outline" size="sm"
                          onClick={() => setSpecSets((xs) => xs.filter((_, idx) => idx !== si))}
                        >
                          <Trash2 className="h-4 w-4" /> حذف المواصفة {si + 1}
                        </Button>
                      )}
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[380px] border-collapse text-sm">
                        <thead>
                          <tr className="border-b border-border text-xs text-muted-foreground">
                            <th className="p-2 text-start font-medium">الفتحة (mm)</th>
                            <th className="p-2 text-start font-medium">أدنى % مار</th>
                            <th className="p-2 text-start font-medium">أقصى % مار</th>
                            <th className="p-2"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {set.rows.map((r, i) => {
                            const partial = partials.includes(i + 1);
                            const suffix = specSets.length > 1 ? ` — مواصفة ${si + 1}` : "";
                            return (
                              <tr key={i} className="border-b border-border/50">
                                <td className="p-1.5"><CellNum label={`فتحة المواصفة (mm)${suffix}`} row={i + 1} value={r.opening_mm} onChange={(v) => updRow(i, { opening_mm: v })} disabled={readOnly} invalid={partial && r.opening_mm.trim() === ""} /></td>
                                <td className="p-1.5"><CellNum label={`أدنى % مار${suffix}`} row={i + 1} value={r.min_passing} onChange={(v) => updRow(i, { min_passing: v })} disabled={readOnly} invalid={partial && r.min_passing.trim() === "" && r.max_passing.trim() === ""} /></td>
                                <td className="p-1.5"><CellNum label={`أقصى % مار${suffix}`} row={i + 1} value={r.max_passing} onChange={(v) => updRow(i, { max_passing: v })} disabled={readOnly} invalid={partial && r.max_passing.trim() === "" && r.min_passing.trim() === ""} /></td>
                                <td className="p-1.5 text-center">{!readOnly && set.rows.length > 1 && <button type="button" onClick={() => updSet({ rows: set.rows.filter((_, idx) => idx !== i) })} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive" aria-label={`حذف نقطة المواصفة ${i + 1}${suffix}`}><Trash2 className="h-4 w-4" /></button>}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <PartialRowsNote rows={partials} table={specSets.length > 1 ? `جدول المواصفة ${si + 1}` : "جدول المواصفة"} />
                    {!readOnly && (
                      <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => updSet({ rows: [...set.rows, EMPTY_POINT] })}><Plus className="h-4 w-4" /> نقطة مواصفة</Button>
                    )}
                  </div>
                );
              })}
              {!readOnly && specSets.length < MAX_SPECS && (
                <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setSpecSets((xs) => [...xs, { name: "", rows: [EMPTY_POINT] }])}>
                  <Plus className="h-4 w-4" /> مواصفة أخرى للمقارنة
                </Button>
              )}
              {specSets.length > 1 && (
                <p className="text-xs text-muted-foreground">
                  العيّنة لا تُعدّ مطابقة إلّا إذا طابقت كلّ المواصفات المعلنة أعلاه.
                </p>
              )}
            </div>
          )}

          {!readOnly && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={addRow}><Plus className="h-4 w-4" /> إضافة منخل</Button>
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
        <CardHeader><CardTitle>النتائج ومنحنى التدرّج</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (
            <>
              <ResultsGrid fields={result.fields} />
              {chartOption && <EChart option={chartOption} />}
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={anyMass || totalMass.trim() !== ""} hint="أدخل أوزان المحتجز لكل منخل لعرض المنحنى والنتائج." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

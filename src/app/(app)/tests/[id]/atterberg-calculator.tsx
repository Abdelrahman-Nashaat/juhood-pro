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
import { plasticityChartOption, flowChartOption } from "@/lib/tests/atterberg/chart";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));

type LLRow = { blows: string; m_c: string; m_cws: string; m_cs: string };
type PLRow = { m_c: string; m_cws: string; m_cs: string };
const LL_EMPTY: LLRow = { blows: "", m_c: "", m_cws: "", m_cs: "" };
const PL_EMPTY: PLRow = { m_c: "", m_cws: "", m_cs: "" };

type RawShape = {
  ll_method?: "A" | "B";
  ll_trials?: { blows?: number; m_c?: number; m_cws?: number; m_cs?: number }[];
  pl_trials?: { m_c?: number; m_cws?: number; m_cs?: number }[];
  classify?: boolean;
  gradation?: { fines?: number; gravel?: number; sand?: number; cu?: number | null; cc?: number | null } | null;
};

export function AtterbergCalculator({
  testId, standard, standards, initialRaw, readOnly,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const method: "A" | "B" = std.includes("(B)") ? "B" : "A";
  const [llRows, setLlRows] = React.useState<LLRow[]>(
    init.ll_trials?.length
      ? init.ll_trials.map((t) => ({ blows: numStr(t.blows), m_c: numStr(t.m_c), m_cws: numStr(t.m_cws), m_cs: numStr(t.m_cs) }))
      : [{ ...LL_EMPTY }, { ...LL_EMPTY }, { ...LL_EMPTY }],
  );
  const [plRows, setPlRows] = React.useState<PLRow[]>(
    init.pl_trials?.length
      ? init.pl_trials.map((t) => ({ m_c: numStr(t.m_c), m_cws: numStr(t.m_cws), m_cs: numStr(t.m_cs) }))
      : [{ ...PL_EMPTY }, { ...PL_EMPTY }],
  );
  const [classify, setClassify] = React.useState(!!init.classify);
  const [fines, setFines] = React.useState(numStr(init.gradation?.fines));
  const [gravel, setGravel] = React.useState(numStr(init.gradation?.gravel));
  const [sand, setSand] = React.useState(numStr(init.gradation?.sand));
  const [cu, setCu] = React.useState(numStr(init.gradation?.cu));
  const [cc, setCc] = React.useState(numStr(init.gradation?.cc));
  const [pending, start] = React.useTransition();

  const raw: RawShape = {
    ll_method: method,
    ll_trials: llRows.map((r) => ({ blows: num(r.blows), m_c: num(r.m_c), m_cws: num(r.m_cws), m_cs: num(r.m_cs) }))
      .filter((t) => t.blows !== undefined && t.m_c !== undefined && t.m_cws !== undefined && t.m_cs !== undefined),
    pl_trials: plRows.map((r) => ({ m_c: num(r.m_c), m_cws: num(r.m_cws), m_cs: num(r.m_cs) }))
      .filter((t) => t.m_c !== undefined && t.m_cws !== undefined && t.m_cs !== undefined),
    classify,
    gradation: classify && num(fines) !== undefined
      ? { fines: num(fines), gravel: num(gravel) ?? 0, sand: num(sand) ?? 0, cu: num(cu) ?? null, cc: num(cc) ?? null }
      : null,
  };

  const run = runTestCalc("atterberg", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const plasticity = result ? plasticityChartOption(result.summary as Parameters<typeof plasticityChartOption>[0]) : null;
  const flow = result ? flowChartOption(result.summary as Parameters<typeof flowChartOption>[0]) : null;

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
        <CardHeader><CardTitle>إدخال حدود أتربرغ — ASTM D4318</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 sm:max-w-md">
            <Label>المواصفة والطريقة</Label>
            <Select value={std} onValueChange={setStd} disabled={readOnly}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-navy">حد السيولة (LL){method === "A" ? " — متعددة النقاط (≥3)" : " — نقطة واحدة"}</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-collapse text-sm">
                <thead><tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">الضربات N</th>
                  <th className="p-2 text-start font-medium">وعاء M_c</th>
                  <th className="p-2 text-start font-medium">وعاء+رطب</th>
                  <th className="p-2 text-start font-medium">وعاء+جاف</th>
                  <th className="p-2"></th>
                </tr></thead>
                <tbody>
                  {llRows.map((r, i) => (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.blows} onChange={(e) => setLlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, blows: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_c} onChange={(e) => setLlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_c: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_cws} onChange={(e) => setLlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_cws: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_cs} onChange={(e) => setLlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_cs: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5 text-center">{!readOnly && llRows.length > 1 && <button type="button" onClick={() => setLlRows((rs) => rs.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!readOnly && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setLlRows((rs) => [...rs, { ...LL_EMPTY }])}><Plus className="h-4 w-4" /> تجربة LL</Button>}
          </div>

          <div>
            <p className="mb-2 text-sm font-semibold text-navy">حد اللدونة (PL) — خيط 3.2مم (≥2)</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[380px] border-collapse text-sm">
                <thead><tr className="border-b border-border text-xs text-muted-foreground">
                  <th className="p-2 text-start font-medium">وعاء M_c</th>
                  <th className="p-2 text-start font-medium">وعاء+رطب</th>
                  <th className="p-2 text-start font-medium">وعاء+جاف</th>
                  <th className="p-2"></th>
                </tr></thead>
                <tbody>
                  {plRows.map((r, i) => (
                    <tr key={i} className="border-b border-border/50">
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_c} onChange={(e) => setPlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_c: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_cws} onChange={(e) => setPlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_cws: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5"><Input type="number" dir="ltr" value={r.m_cs} onChange={(e) => setPlRows((rs) => rs.map((x, idx) => idx === i ? { ...x, m_cs: e.target.value } : x))} disabled={readOnly} /></td>
                      <td className="p-1.5 text-center">{!readOnly && plRows.length > 1 && <button type="button" onClick={() => setPlRows((rs) => rs.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></button>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!readOnly && <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setPlRows((rs) => [...rs, { ...PL_EMPTY }])}><Plus className="h-4 w-4" /> تجربة PL</Button>}
          </div>

          <div className="rounded-lg border border-border p-3">
            <label className="flex items-center gap-2 text-sm font-medium text-navy">
              <input type="checkbox" checked={classify} onChange={(e) => setClassify(e.target.checked)} disabled={readOnly} />
              تصنيف التربة (USCS / AASHTO) — أدخل التدرّج
            </label>
            {classify && (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <F label="% ناعم <0.075" value={fines} onChange={setFines} readOnly={readOnly} />
                <F label="% حصى" value={gravel} onChange={setGravel} readOnly={readOnly} />
                <F label="% رمل" value={sand} onChange={setSand} readOnly={readOnly} />
                <F label="Cu" value={cu} onChange={setCu} readOnly={readOnly} />
                <F label="Cc" value={cc} onChange={setCc} readOnly={readOnly} />
              </div>
            )}
          </div>

          {!readOnly && (
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => save(false)} disabled={pending || !run.ok}>حفظ مسودة</Button>
              <Button type="button" onClick={() => save(true)} disabled={pending || !run.ok || hasErrors}>إكمال الإدخال</Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>النتائج والمخططات</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (
            <>
              <ResultsGrid fields={result.fields} />
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {plasticity && <div><p className="mb-1 text-xs text-muted-foreground">مخطط اللدونة (Casagrande)</p><EChart option={plasticity} height={300} /></div>}
                {flow && <div><p className="mb-1 text-xs text-muted-foreground">خط السيولة</p><EChart option={flow} height={300} /></div>}
              </div>
              <ValidityGates gates={result.gates} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">أدخل تجارب LL وPL لعرض النتائج والمخططات.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function F({ label, value, onChange, readOnly }: { label: string; value: string; onChange: (v: string) => void; readOnly?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      <Input type="number" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} disabled={readOnly} />
    </div>
  );
}

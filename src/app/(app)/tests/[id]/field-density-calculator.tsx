"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { NumField, CalcBlocked, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { runTestCalc } from "@/lib/tests/run";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));

type ProctorRef = { id: string; label: string; mdd: number };
type RawShape = Record<string, unknown> & { method?: "sand_cone" | "nuclear"; mdd_source_test_id?: string | null };

export function FieldDensityCalculator({
  testId, standard, standards, initialRaw, readOnly, proctorRefs,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean; proctorRefs: ProctorRef[];
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [method, setMethod] = React.useState<"sand_cone" | "nuclear">(init.method ?? "sand_cone");
  const [f, setF] = React.useState<Record<string, string>>({
    sand_density_g_cm3: numStr(init.sand_density_g_cm3 as number),
    cone_sand_mass_g: numStr(init.cone_sand_mass_g as number),
    sand_before_g: numStr(init.sand_before_g as number),
    sand_after_g: numStr(init.sand_after_g as number),
    wet_soil_mass_g: numStr(init.wet_soil_mass_g as number),
    wet_density_g_cm3: numStr(init.wet_density_g_cm3 as number),
    w_percent: numStr(init.w_percent as number),
    mdd_manual: numStr(init.mdd_ref as number),
    required_rc_percent: numStr((init.required_rc_percent as number) ?? 95),
  });
  const [proctorId, setProctorId] = React.useState<string>((init.mdd_source_test_id as string) ?? "");
  const [pending, start] = React.useTransition();
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  const chosenRef = proctorRefs.find((p) => p.id === proctorId) ?? null;
  const mddRef = chosenRef ? chosenRef.mdd : num(f.mdd_manual) ?? null;

  const raw: RawShape = {
    method, standard: std,
    sand_density_g_cm3: num(f.sand_density_g_cm3) ?? null,
    cone_sand_mass_g: num(f.cone_sand_mass_g) ?? null,
    sand_before_g: num(f.sand_before_g) ?? null,
    sand_after_g: num(f.sand_after_g) ?? null,
    wet_soil_mass_g: num(f.wet_soil_mass_g) ?? null,
    wet_density_g_cm3: num(f.wet_density_g_cm3) ?? null,
    // blank stays undefined so the schema's Arabic "required" message fires — a silent 0 would
    // make dry density = wet density and could certify a false RC pass.
    w_percent: num(f.w_percent),
    mdd_ref: mddRef,
    mdd_source_test_id: chosenRef?.id ?? null,
    required_rc_percent: num(f.required_rc_percent) ?? null,
  };

  const run = runTestCalc("field_density", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const hasInput = [
    f.sand_density_g_cm3, f.cone_sand_mass_g, f.sand_before_g, f.sand_after_g,
    f.wet_soil_mass_g, f.wet_density_g_cm3, f.w_percent, f.mdd_manual,
  ].some((s) => s.trim() !== "") || !!chosenRef;
  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    start(async () => {
      const links = chosenRef ? [{ source_test_id: chosenRef.id, relation: "proctor_ref" }] : [];
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize, links });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>إدخال الكثافة الحقلية</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={(v) => { setStd(v); setMethod(v.includes("D6938") ? "nuclear" : "sand_cone"); }} disabled={readOnly}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <NumField label="نسبة الرطوبة w (%)" value={f.w_percent} onChange={(v) => set("w_percent", v)} readOnly={readOnly} />
          </div>

          {method === "sand_cone" ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <NumField label="كثافة الرمل المعايرة (g/cm³)" value={f.sand_density_g_cm3} onChange={(v) => set("sand_density_g_cm3", v)} readOnly={readOnly} />
              <NumField label="رمل المخروط+القاعدة (g)" value={f.cone_sand_mass_g} onChange={(v) => set("cone_sand_mass_g", v)} readOnly={readOnly} />
              <NumField label="الوعاء قبل (g)" value={f.sand_before_g} onChange={(v) => set("sand_before_g", v)} readOnly={readOnly} />
              <NumField label="الوعاء بعد (g)" value={f.sand_after_g} onChange={(v) => set("sand_after_g", v)} readOnly={readOnly} />
              <NumField label="التربة الرطبة المستخرجة (g)" value={f.wet_soil_mass_g} onChange={(v) => set("wet_soil_mass_g", v)} readOnly={readOnly} />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <NumField label="الكثافة الرطبة (جهاز نووي) g/cm³" value={f.wet_density_g_cm3} onChange={(v) => set("wet_density_g_cm3", v)} readOnly={readOnly} />
            </div>
          )}

          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium text-navy">المرجع (كثافة بروكتور القصوى MDD)</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label className="text-xs">اربط باختبار بروكتور معتمد (تُجمَّد القيمة)</Label>
                <Select value={proctorId || "manual"} onValueChange={(v) => setProctorId(v === "manual" ? "" : v)} disabled={readOnly}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">إدخال يدوي</SelectItem>
                    {proctorRefs.map((p) => <SelectItem key={p.id} value={p.id}>{p.label} — MDD {p.mdd}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <NumField label="MDD (g/cm³)" value={chosenRef ? String(chosenRef.mdd) : f.mdd_manual} onChange={(v) => set("mdd_manual", v)} readOnly={readOnly || !!chosenRef} />
              <NumField label="نسبة الدك المطلوبة %" value={f.required_rc_percent} onChange={(v) => set("required_rc_percent", v)} readOnly={readOnly} />
            </div>
          </div>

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
        <CardHeader><CardTitle>النتائج</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (<><ResultsGrid fields={result.fields} /><ValidityGates gates={result.gates} /></>) : (
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={hasInput} hint="أدخل قراءات المخروط الرملي ونسبة الرطوبة لعرض النتائج." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

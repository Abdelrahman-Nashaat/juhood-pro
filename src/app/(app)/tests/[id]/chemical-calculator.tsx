"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResultsGrid } from "@/components/tests/results-grid";
import { ValidityGates } from "@/components/tests/validity-gates";
import { runTestCalc } from "@/lib/tests/run";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: number | undefined | null) => (v == null || Number.isNaN(v) ? "" : String(v));
type RawShape = Record<string, unknown> & { sulfate_mode?: "direct" | "c1580"; ph_medium?: "water" | "cacl2" };

export function ChemicalCalculator({ testId, standard, standards, initialRaw, readOnly }: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean;
}) {
  const router = useRouter();
  const init = initialRaw as RawShape;
  const [std, setStd] = React.useState(standard);
  const [sulMode, setSulMode] = React.useState<"direct" | "c1580">(init.sulfate_mode ?? "direct");
  const [phMedium, setPhMedium] = React.useState<"water" | "cacl2">(init.ph_medium ?? "water");
  const [f, setF] = React.useState<Record<string, string>>({
    sulfate_pct: numStr(init.sulfate_pct as number), c1580_M: numStr(init.c1580_M as number),
    c1580_A: numStr(init.c1580_A as number), c1580_W: numStr(init.c1580_W as number),
    chloride_pct: numStr(init.chloride_pct as number), ph: numStr(init.ph as number),
    organic_oven_dry_g: numStr(init.organic_oven_dry_g as number), organic_ash_g: numStr(init.organic_ash_g as number),
  });
  const [pending, start] = React.useTransition();
  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }));

  const raw: RawShape = {
    standard: std, sulfate_mode: sulMode,
    sulfate_pct: num(f.sulfate_pct) ?? null, c1580_M: num(f.c1580_M) ?? null, c1580_A: num(f.c1580_A) ?? null, c1580_W: num(f.c1580_W) ?? null,
    chloride_pct: num(f.chloride_pct) ?? null, ph: num(f.ph) ?? null, ph_medium: phMedium,
    organic_oven_dry_g: num(f.organic_oven_dry_g) ?? null, organic_ash_g: num(f.organic_ash_g) ?? null,
  };
  const run = runTestCalc("chemical", raw);
  const result = run.ok ? run.result : null;
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;

  function save(finalize: boolean) {
    start(async () => {
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize });
      if (res.ok) { toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); } else toast.error(res.error);
    });
  }

  return (
    <>
      <Card>
        <CardHeader><CardTitle>التحليل الكيميائي</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5 sm:max-w-md">
            <Label>المواصفة</Label>
            <Select value={std} onValueChange={setStd} disabled={readOnly}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          <div className="rounded-lg border border-border p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-navy">الكبريتات الذائبة (SO₄)</p>
              <Select value={sulMode} onValueChange={(v) => setSulMode(v as "direct" | "c1580")} disabled={readOnly}>
                <SelectTrigger className="h-8 w-40"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="direct">إدخال % مباشر</SelectItem><SelectItem value="c1580">حساب C1580</SelectItem></SelectContent>
              </Select>
            </div>
            {sulMode === "direct" ? (
              <FieldN label="SO₄ (% بالكتلة)" value={f.sulfate_pct} onChange={(v) => set("sulfate_pct", v)} readOnly={readOnly} />
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <FieldN label="التركيز M (mg/L)" value={f.c1580_M} onChange={(v) => set("c1580_M", v)} readOnly={readOnly} />
                <FieldN label="العيّنة A (mL)" value={f.c1580_A} onChange={(v) => set("c1580_A", v)} readOnly={readOnly} />
                <FieldN label="التربة W (g)" value={f.c1580_W} onChange={(v) => set("c1580_W", v)} readOnly={readOnly} />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-border p-3">
              <FieldN label="الكلوريد Cl⁻ (% بالكتلة)" value={f.chloride_pct} onChange={(v) => set("chloride_pct", v)} readOnly={readOnly} />
            </div>
            <div className="rounded-lg border border-border p-3 flex gap-2">
              <FieldN label="الأس الهيدروجيني pH" value={f.ph} onChange={(v) => set("ph", v)} readOnly={readOnly} />
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">الوسط</Label>
                <Select value={phMedium} onValueChange={(v) => setPhMedium(v as "water" | "cacl2")} disabled={readOnly}>
                  <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="water">ماء</SelectItem><SelectItem value="cacl2">CaCl₂</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium text-navy">المادة العضوية (الفقد بالحرق D2974)</p>
            <div className="grid grid-cols-2 gap-2">
              <FieldN label="الكتلة الجافة B (g)" value={f.organic_oven_dry_g} onChange={(v) => set("organic_oven_dry_g", v)} readOnly={readOnly} />
              <FieldN label="كتلة الرماد C (g)" value={f.organic_ash_g} onChange={(v) => set("organic_ash_g", v)} readOnly={readOnly} />
            </div>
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
        <CardHeader><CardTitle>النتائج والتصنيف</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          {result ? (<><ResultsGrid fields={result.fields} /><ValidityGates gates={result.gates} /></>) : (
            <p className="text-sm text-muted-foreground">أدخل قيمة كيميائية واحدة على الأقل لعرض النتائج وفئة التعرّض.</p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function FieldN({ label, value, onChange, readOnly }: { label: string; value: string; onChange: (v: string) => void; readOnly?: boolean }) {
  return <div className="flex flex-col gap-1.5"><Label className="text-xs">{label}</Label><Input type="number" dir="ltr" value={value} onChange={(e) => onChange(e.target.value)} disabled={readOnly} /></div>;
}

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
import { NumField, CalcBlocked, useUnsavedGuard, UnsavedChip } from "@/components/tests/calc-input";
import { runTestCalc } from "@/lib/tests/run";
import { saveTestResultAction } from "@/lib/actions/tests";
import type { StandardOption } from "@/lib/tests/types";
import type { FieldDensityPointResult } from "@/lib/tests/field_density";

const num = (s: string) => { if (s.trim() === "") return undefined; const n = Number(s); return Number.isFinite(n) ? n : undefined; };
const numStr = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const txtStr = (v: unknown) => (typeof v === "string" ? v : "");

type ProctorRef = { id: string; label: string; mdd: number; omc: number | null };

/** خانات نقطة واحدة (عمود على الكشف) — كلها نصوص إدخال حرة تتحول أرقامًا عند البناء. */
type PointForm = {
  point_no: string; layer_no: string; material: string;
  wet_soil_g: string; jar_cone_before_g: string; jar_cone_after_g: string;
  cone_plate_sand_g: string; sand_density_g_cm3: string;
  wet_density_g_cm3: string;
  can_no: string; wet_soil_can_g: string; dry_soil_can_g: string; can_g: string;
  w_percent: string;
  /** ‏موضع نقطة الفحص — `SAES-A-114 §5.2.1` يوجبه على سجلّات الكثافة في مشاريع أرامكو. */
  easting: string; northing: string; elevation_m: string;
};

const emptyPoint = (n: number): PointForm => ({
  point_no: String(n), layer_no: "", material: "",
  wet_soil_g: "", jar_cone_before_g: "", jar_cone_after_g: "",
  cone_plate_sand_g: "", sand_density_g_cm3: "",
  wet_density_g_cm3: "",
  can_no: "", wet_soil_can_g: "", dry_soil_can_g: "", can_g: "",
  w_percent: "",
  easting: "", northing: "", elevation_m: "",
});

/** يقرأ الشكل الجديد (points[]) أو القديم (حقول مسطّحة) من raw_inputs المحفوظة. */
function initPoints(init: Record<string, unknown>): PointForm[] {
  const points = init.points as Record<string, unknown>[] | undefined;
  if (Array.isArray(points) && points.length) {
    return points.map((p, i) => ({
      point_no: txtStr(p.point_no) || String(i + 1),
      layer_no: txtStr(p.layer_no), material: txtStr(p.material),
      wet_soil_g: numStr(p.wet_soil_g), jar_cone_before_g: numStr(p.jar_cone_before_g),
      jar_cone_after_g: numStr(p.jar_cone_after_g), cone_plate_sand_g: numStr(p.cone_plate_sand_g),
      sand_density_g_cm3: numStr(p.sand_density_g_cm3), wet_density_g_cm3: numStr(p.wet_density_g_cm3),
      can_no: txtStr(p.can_no), wet_soil_can_g: numStr(p.wet_soil_can_g),
      dry_soil_can_g: numStr(p.dry_soil_can_g), can_g: numStr(p.can_g),
      w_percent: numStr(p.w_percent),
      easting: numStr(p.easting), northing: numStr(p.northing), elevation_m: numStr(p.elevation_m),
    }));
  }
  // الشكل القديم — نقطة مفردة بأسماء الحقول السابقة
  const legacy = emptyPoint(1);
  legacy.wet_soil_g = numStr(init.wet_soil_mass_g);
  legacy.jar_cone_before_g = numStr(init.sand_before_g);
  legacy.jar_cone_after_g = numStr(init.sand_after_g);
  legacy.cone_plate_sand_g = numStr(init.cone_sand_mass_g);
  legacy.sand_density_g_cm3 = numStr(init.sand_density_g_cm3);
  legacy.wet_density_g_cm3 = numStr(init.wet_density_g_cm3);
  legacy.w_percent = numStr(init.w_percent);
  return [legacy];
}

export function FieldDensityCalculator({
  testId, standard, standards, initialRaw, readOnly, proctorRefs,
}: {
  testId: string; standard: string; standards: StandardOption[]; initialRaw: Record<string, unknown>; readOnly: boolean; proctorRefs: ProctorRef[];
}) {
  const router = useRouter();
  const init = initialRaw;
  const [std, setStd] = React.useState(standard);
  const [method, setMethod] = React.useState<"sand_cone" | "nuclear">((init.method as "sand_cone" | "nuclear") ?? "sand_cone");
  const [points, setPoints] = React.useState<PointForm[]>(() => initPoints(init));
  const [shared, setShared] = React.useState<Record<string, string>>({
    description: txtStr(init.description),
    location: txtStr(init.location),
    mdd_manual: numStr(init.mdd_ref),
    omc_manual: numStr(init.omc_ref),
    proctor_method: txtStr(init.proctor_method) || "MODIFIED PROCTOR (ASTM D1557, METHOD D)",
    required_rc_percent: numStr(init.required_rc_percent) || "95",
    layer_thickness_cm: numStr(init.layer_thickness_cm),
    moisture_tolerance_percent: numStr(init.moisture_tolerance_percent),
  });
  // ‏صفوف الموضع مطويّة افتراضًا ما لم تكن مملوءة: أكثر الأعمال لا تحتاجها، وإظهارها
  // ‏دائمًا يطيل شاشة إدخالٍ يستعملها الفنّي على جهازٍ محمول في الموقع.
  const [showCoords, setShowCoords] = React.useState(
    () => (init.points as Record<string, unknown>[] | undefined)?.some((p) => p.easting != null || p.northing != null || p.elevation_m != null) ?? false,
  );
  const [proctorId, setProctorId] = React.useState<string>((init.mdd_source_test_id as string) ?? "");
  const [pending, start] = React.useTransition();
  const setS = (k: string, v: string) => setShared((p) => ({ ...p, [k]: v }));
  const setP = (i: number, k: keyof PointForm, v: string) =>
    setPoints((ps) => ps.map((p, idx) => (idx === i ? { ...p, [k]: v } : p)));

  const chosenRef = proctorRefs.find((p) => p.id === proctorId) ?? null;
  const mddRef = chosenRef ? chosenRef.mdd : num(shared.mdd_manual) ?? null;
  const omcRef = chosenRef ? chosenRef.omc : num(shared.omc_manual) ?? null;

  const raw: Record<string, unknown> = {
    method, standard: std,
    description: shared.description.trim() || null,
    location: shared.location.trim() || null,
    points: points.map((p) => ({
      point_no: p.point_no.trim() || null,
      layer_no: p.layer_no.trim() || null,
      material: p.material.trim() || null,
      wet_soil_g: num(p.wet_soil_g) ?? null,
      jar_cone_before_g: num(p.jar_cone_before_g) ?? null,
      jar_cone_after_g: num(p.jar_cone_after_g) ?? null,
      cone_plate_sand_g: num(p.cone_plate_sand_g) ?? null,
      sand_density_g_cm3: num(p.sand_density_g_cm3) ?? null,
      wet_density_g_cm3: num(p.wet_density_g_cm3) ?? null,
      can_no: p.can_no.trim() || null,
      wet_soil_can_g: num(p.wet_soil_can_g) ?? null,
      dry_soil_can_g: num(p.dry_soil_can_g) ?? null,
      can_g: num(p.can_g) ?? null,
      // فارغة تبقى undefined كي تُطلق رسالة المخطط العربية — الصفر الصامت يجعل ρd = ρt
      w_percent: num(p.w_percent),
      easting: num(p.easting) ?? null,
      northing: num(p.northing) ?? null,
      elevation_m: num(p.elevation_m) ?? null,
    })),
    mdd_ref: mddRef,
    omc_ref: omcRef,
    proctor_method: shared.proctor_method.trim() || null,
    mdd_source_test_id: chosenRef?.id ?? null,
    required_rc_percent: num(shared.required_rc_percent) ?? null,
    layer_thickness_cm: num(shared.layer_thickness_cm) ?? null,
    moisture_tolerance_percent: num(shared.moisture_tolerance_percent) ?? null,
  };

  const run = runTestCalc("field_density", raw);
  const result = run.ok ? run.result : null;
  const computed = (result?.summary.points ?? []) as FieldDensityPointResult[];
  const hasErrors = result ? result.gates.some((g) => g.severity === "error" && !g.passed) : true;
  const hasInput =
    points.some((p) => Object.entries(p).some(([k, v]) => k !== "point_no" && v.trim() !== "")) ||
    shared.mdd_manual.trim() !== "" || !!chosenRef;
  const { dirty, markClean } = useUnsavedGuard(raw);

  function save(finalize: boolean) {
    start(async () => {
      const links = chosenRef ? [{ source_test_id: chosenRef.id, relation: "proctor_ref" }] : [];
      const res = await saveTestResultAction({ testId, standard: std, raw_inputs: raw, finalize, links });
      if (res.ok) { markClean(); toast.success(finalize ? "تم إكمال الإدخال" : "تم الحفظ"); router.refresh(); }
      else toast.error(res.error);
    });
  }

  const fmt = (v: number | null | undefined, dp = 3) => (v == null ? "—" : v.toFixed(dp).replace(/\.?0+$/, (m) => (m.startsWith(".") ? "" : m)));

  /** صف إدخال رقمي في جدول الكشف: خلية لكل نقطة. */
  const numRow = (labelAr: string, labelEn: string, key: keyof PointForm, signed = false) => (
    <tr className="border-b border-border/60">
      <th scope="row" className="bg-muted/40 p-2 text-start align-middle">
        <span className="block text-xs font-semibold text-navy">{labelAr}</span>
        <span className="block text-[10px] text-muted-foreground" dir="ltr">{labelEn}</span>
      </th>
      {points.map((p, i) => (
        <td key={i} className="p-1.5">
          <Input
            type="number" dir="ltr" min={signed ? undefined : 0} step="any" inputMode="decimal"
            aria-label={`${labelAr} — نقطة ${p.point_no || i + 1}`}
            value={p[key]} onChange={(e) => setP(i, key, e.target.value)} disabled={readOnly}
          />
        </td>
      ))}
    </tr>
  );

  const textRow = (labelAr: string, labelEn: string, key: keyof PointForm, placeholder?: string) => (
    <tr className="border-b border-border/60">
      <th scope="row" className="bg-muted/40 p-2 text-start align-middle">
        <span className="block text-xs font-semibold text-navy">{labelAr}</span>
        <span className="block text-[10px] text-muted-foreground" dir="ltr">{labelEn}</span>
      </th>
      {points.map((p, i) => (
        <td key={i} className="p-1.5">
          <Input
            aria-label={`${labelAr} — نقطة ${p.point_no || i + 1}`} placeholder={placeholder}
            value={p[key]} onChange={(e) => setP(i, key, e.target.value)} disabled={readOnly}
          />
        </td>
      ))}
    </tr>
  );

  const calcRow = (labelAr: string, labelEn: string, pick: (r: FieldDensityPointResult | undefined) => string, highlight = false) => (
    <tr className={`border-b border-border/60 ${highlight ? "bg-gold/10" : "bg-muted/20"}`}>
      <th scope="row" className="p-2 text-start align-middle">
        <span className="block text-xs font-semibold text-navy">{labelAr}</span>
        <span className="block text-[10px] text-muted-foreground" dir="ltr">{labelEn}</span>
      </th>
      {points.map((_, i) => (
        <td key={i} className={`p-2 text-center font-mono text-sm ${highlight ? "font-bold text-navy" : "text-navy"}`} dir="ltr">
          {pick(computed[i])}
        </td>
      ))}
    </tr>
  );

  return (
    <>
      <Card>
        <CardHeader><CardTitle>كشف الكثافة الحقلية — {method === "sand_cone" ? "المخروط الرملي" : "الجهاز النووي"}</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label>المواصفة</Label>
              <Select value={std} onValueChange={(v) => { setStd(v); setMethod(v.includes("D6938") ? "nuclear" : "sand_cone"); }} disabled={readOnly}>
                <SelectTrigger aria-label="المواصفة"><SelectValue /></SelectTrigger>
                <SelectContent>{standards.map((s) => <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label className="text-xs">وصف العمل (يُطبع على الكشف)</Label>
              <Input value={shared.description} onChange={(e) => setS("description", e.target.value)} placeholder="مثال: دمك دفان القواعد - طبقة ثالثة" disabled={readOnly} />
            </div>
            <div className="flex flex-col gap-1.5 sm:col-span-3">
              <Label className="text-xs">الموقع (رقم القطعة / المخطط / الحي)</Label>
              <Input value={shared.location} onChange={(e) => setS("location", e.target.value)} placeholder="مثال: رقم القطعة (184) رقم المخطط (4A) حي اجيال - الظهران" disabled={readOnly} />
            </div>
          </div>

          {/* جدول الكشف: صفوف الورقة × أعمدة النقاط */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-sm">
              <thead>
                <tr className="border-b-2 border-navy">
                  <th className="p-2 text-start text-xs font-bold text-navy">البيان</th>
                  {points.map((p, i) => (
                    <th key={i} className="min-w-[110px] p-2 text-center text-xs font-bold text-navy">
                      <div className="flex items-center justify-center gap-1.5">
                        نقطة {p.point_no || i + 1}
                        {!readOnly && points.length > 1 && (
                          <button type="button" aria-label={`حذف النقطة ${p.point_no || i + 1}`} onClick={() => setPoints((ps) => ps.filter((_, idx) => idx !== i))} className="inline-flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:text-destructive">
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {textRow("رقم النقطة", "TEST NO.", "point_no")}
                {textRow("رقم الطبقة", "LAYER NO.", "layer_no", "مثال: 3rd")}
                {textRow("المادة", "MATERIAL", "material", "مثال: BASECOURSE")}
                {method === "sand_cone" ? (
                  <>
                    {numRow("وزن التربة الرطبة (جم)", "WET SOIL WT. (GM)", "wet_soil_g")}
                    {numRow("الوعاء + المخروط قبل (جم)", "JAR + CONE BEFORE (GM)", "jar_cone_before_g")}
                    {numRow("الوعاء + المخروط بعد (جم)", "JAR + CONE AFTER (GM)", "jar_cone_after_g")}
                    {calcRow("رمل المخروط + الحفرة (جم)", "SAND IN CONE + HOLE", (r) => fmt(r?.sand_cone_hole_g, 1))}
                    {numRow("رمل المخروط + القاعدة (جم)", "SAND IN CONE + PLATE (GM)", "cone_plate_sand_g")}
                    {calcRow("الرمل في الحفرة (جم)", "SAND IN HOLE", (r) => fmt(r?.sand_in_hole_g, 1))}
                    {numRow("كثافة الرمل المعايرة (جم/سم³)", "SAND BULK DENSITY", "sand_density_g_cm3")}
                    {calcRow("حجم الحفرة (سم³)", "TEST HOLE VOLUME", (r) => fmt(r?.volume_cm3, 1))}
                    {calcRow("الكثافة الرطبة (جم/سم³)", "FILL WET DENSITY", (r) => fmt(r?.wet_density, 3))}
                  </>
                ) : (
                  numRow("الكثافة الرطبة المقيسة (جم/سم³)", "WET DENSITY (NUCLEAR)", "wet_density_g_cm3")
                )}
                {textRow("رقم العلبة", "CAN NO.", "can_no", "مثال: B-1")}
                {numRow("تربة رطبة + علبة (جم)", "WET SOIL + CAN (GM)", "wet_soil_can_g")}
                {numRow("تربة جافة + علبة (جم)", "DRY SOIL + CAN (GM)", "dry_soil_can_g")}
                {numRow("وزن العلبة (جم)", "CAN WEIGHT (GM)", "can_g")}
                {calcRow("نسبة الرطوبة (%)", "WATER CONTENT (%)", (r) => (r?.w_source === "cans" ? fmt(r?.w_percent, 1) : "—"))}
                {numRow("أو: نسبة الرطوبة مباشرة (%)", "MOISTURE (DIRECT ENTRY)", "w_percent")}
                {showCoords && (
                  <>
                    {numRow("الإحداثي الشرقي", "EASTING (E)", "easting", true)}
                    {numRow("الإحداثي الشمالي", "NORTHING (N)", "northing", true)}
                    {numRow("المنسوب (م)", "ELEVATION (M)", "elevation_m", true)}
                  </>
                )}
                {calcRow("الكثافة الجافة (جم/سم³)", "FILL DRY DENSITY", (r) => fmt(r?.dry_density, 3), true)}
                {/* ‏الانحراف يظهر فقط حين تشترطه المواصفة — وحكمُه بجانب رقمه لا في مكانٍ آخر. */}
                {shared.moisture_tolerance_percent.trim() !== "" &&
                  calcRow("انحراف الرطوبة عن المثلى (%)", "MOISTURE vs OPTIMUM", (r) =>
                    r?.w_dev == null ? "—" : `${r.w_dev > 0 ? "+" : ""}${fmt(r.w_dev, 1)}${r.w_passed == null ? "" : r.w_passed ? " ✓" : " ✗"}`)}
                {calcRow("نسبة الدك (%)", "PERCENT COMPACTION", (r) => (r?.rc == null ? "—" : `${fmt(r.rc, 1)}${r.passed == null ? "" : r.passed ? " ✓" : " ✗"}`), true)}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && points.length < 12 && (
              <Button type="button" variant="outline" size="sm" onClick={() => setPoints((ps) => [...ps, emptyPoint(ps.length + 1)])}>
                <Plus className="h-4 w-4" /> إضافة نقطة اختبار
              </Button>
            )}
            {!readOnly && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowCoords((v) => !v)}>
                {showCoords ? "إخفاء" : "إظهار"} إحداثيّات النقاط والمنسوب
              </Button>
            )}
            {!showCoords && (
              <span className="text-[11px] text-muted-foreground">
                مشاريع أرامكو تشترطها على كل سجلّ كثافة — SAES-A-114 §5.2.1
              </span>
            )}
          </div>

          {/* مرجع بروكتور + متطلبات المواصفة */}
          <div className="rounded-lg border border-border p-3">
            <p className="mb-2 text-sm font-medium text-navy">مرجع بروكتور المعدل والمتطلبات (تُطبع على الكشف)</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label className="text-xs">اربط باختبار بروكتور معتمد (تُجمَّد القيم)</Label>
                <Select value={proctorId || "manual"} onValueChange={(v) => setProctorId(v === "manual" ? "" : v)} disabled={readOnly}>
                  <SelectTrigger aria-label="اربط باختبار بروكتور معتمد (تُجمَّد القيم)"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">إدخال يدوي</SelectItem>
                    {proctorRefs.map((p) => <SelectItem key={p.id} value={p.id}>{p.label} — MDD {p.mdd}{p.omc != null ? ` / OMC ${p.omc}%` : ""}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">طريقة بروكتور (تُطبع كما هي)</Label>
                <Input value={shared.proctor_method} onChange={(e) => setS("proctor_method", e.target.value)} disabled={readOnly} dir="ltr" />
              </div>
              <NumField label="MDD القصوى (جم/سم³)" value={chosenRef ? String(chosenRef.mdd) : shared.mdd_manual} onChange={(v) => setS("mdd_manual", v)} readOnly={readOnly || !!chosenRef} />
              <NumField label="OMC المثلى (%)" value={chosenRef && chosenRef.omc != null ? String(chosenRef.omc) : shared.omc_manual} onChange={(v) => setS("omc_manual", v)} readOnly={readOnly || (!!chosenRef && chosenRef.omc != null)} />
              <NumField label="نسبة الدك المطلوبة (%)" value={shared.required_rc_percent} onChange={(v) => setS("required_rc_percent", v)} readOnly={readOnly} />
              <NumField label="سماكة الطبقة المحددة (سم)" value={shared.layer_thickness_cm} onChange={(v) => setS("layer_thickness_cm", v)} readOnly={readOnly} />
              {/* ‏المعيار الثاني الذي كان غائبًا: `omc_ref` كان يُطبع ولا يُقاس. فارغٌ =
                  ‏لم تشترطه المواصفة، لا «مرّ» — ولذلك لا قيمة افتراضية له. */}
              <NumField
                label="سماح الرطوبة حول المثلى (±%)"
                value={shared.moisture_tolerance_percent}
                onChange={(v) => setS("moisture_tolerance_percent", v)}
                readOnly={readOnly}
              />
            </div>

            {/* ‏سوابقُ القبول من مصدرَيها — بدل أن يُكتب الحدّ من الذاكرة في كل كشف.
                ‏والكود السعودي أوّلًا لأنه يحكم أكثر عملهم، وأرامكو بعده لأنها أخصّ. */}
            {!readOnly && (
              <>
              <div className="mt-3 rounded-md border border-border/70 bg-muted/30 p-2.5">
                {/* ‏الكود السعودي أوّلًا: هو ما يحكم أكثر عمل المختبر (رخص البناء عبر «بلدي»)،
                    ‏ونصُّه من الإصدار **الساري 2024** لا من إصدارٍ عمره اثنتان وعشرون سنة. */}
                <p className="text-[11px] font-semibold text-navy">الكود السعودي — SBC 303 (إصدار 2024)</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setS("required_rc_percent", "90"); setS("proctor_method", "MODIFIED PROCTOR (ASTM D1557, METHOD D)"); }}>
                    ٩٠٪ — ردمٌ مدموك بعمق ٣٠٠مم أو أقل (D1557)
                  </Button>
                </div>
                <p className="mt-1.5 text-[10px] leading-5 text-muted-foreground">
                  نصّ الكود: «ألّا تقلّ الكثافة الجافة في الموقع عن <span className="font-semibold">٩٠٪</span> من
                  الحدّ الأقصى للكثافة الجافة عند المحتوى الرطوبي المثالي المحدَّد طبقًا للمواصفة
                  <bdi dir="ltr"> ASTM D1557</bdi>» — ويُتحقَّق منه بتفتيشٍ خاصّ وفق SBC 201 §1705.6.
                  {/* ‏ولا يُضبط سماح الرطوبة هنا: الكود يذكر «المحتوى الرطوبي المثالي» ولا ينصّ
                      ‏على مدى تسامحٍ حوله. إضافةُ ±٣ هنا نسبةُ شرطٍ إلى الكود لم يقُله. */}
                  <span className="mt-0.5 block">
                    ولم يُضبط سماح الرطوبة مع هذه السابقة: الكود لا ينصّ على مدًى حول المثلى، ونسبةُ
                    رقمٍ إليه لم يقُله اختلاق.
                  </span>
                </p>
              </div>

              <div className="mt-3 rounded-md border border-border/70 bg-muted/30 p-2.5">
                <p className="text-[11px] font-semibold text-navy">سوابق أرامكو — SAES-A-114 (إصدار 28/4/2004)</p>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => { setS("required_rc_percent", "90"); setS("moisture_tolerance_percent", "3"); }}>
                    ٩٠٪ — تحت القواعد والمباني ومناطق العمليات
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => { setS("required_rc_percent", "95"); setS("moisture_tolerance_percent", "3"); }}>
                    ٩٥٪ — أحمال &gt;320 kPa · معدّات اهتزازية · طبقات أساس الرصف
                  </Button>
                </div>
                {/* ‏وحدُّ التربة غير المتماسكة ليس زرًّا هنا **عمدًا**: §6.3.2.5 يشترط لها
                    ‏كثافةً نسبية (70٪/85٪) تُحسب بـD4253/D4254 — وهي وحدةٌ غير مبنيّة عندنا.
                    ‏زرٌّ يضع «70» في خانة نسبة الدك يُنتج رقمًا صحيح الشكل خاطئ المعنى. */}
                <p className="mt-1.5 text-[10px] leading-5 text-muted-foreground">
                  للتربة غير المتماسكة سريعة التصريف يشترط §6.3.2.5 <span className="font-semibold">كثافة نسبية</span> ٧٠٪
                  (أو ٨٥٪ للحالة الثانية) بـASTM D4253/D4254 — وهي طريقةٌ مختلفة لا تُحسب في هذه الوحدة،
                  فلا تضع رقمها في خانة نسبة الدك.
                </p>
              </div>
              </>
            )}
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
            <CalcBlocked error={run.ok ? undefined : run.error} hasInput={hasInput} hint="أدخل قراءات المخروط الرملي وأوزان علب الرطوبة لعرض النتائج." />
          )}
        </CardContent>
      </Card>
    </>
  );
}

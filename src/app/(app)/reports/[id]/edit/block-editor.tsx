"use client";

import { useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import type { Block } from "@/lib/reports/blocks";
import { uploadReportImageAction } from "@/lib/actions/reports";
import { pullBoreholeLogAction } from "@/lib/actions/boreholes";
import { RichTextEditor } from "./rich-text-editor";

export type AvailableTest = { id: string; label: string };
export type AvailableBorehole = { id: string; label: string };

const inp = "w-full rounded border border-border bg-white px-2 py-1.5 text-sm text-navy focus:border-navy focus:outline-none";
const lbl = "mb-1 block text-xs font-medium text-muted-foreground";

export function BlockEditor({
  block, onChange, tests, boreholes = [], reportId,
}: {
  block: Block;
  onChange: (b: Block) => void;
  tests: AvailableTest[];
  boreholes?: AvailableBorehole[];
  reportId: string;
}) {
  const set = (patch: Partial<Block>) => onChange({ ...block, ...patch } as Block);

  switch (block.type) {
    case "heading":
      return (
        <div className="grid gap-2 sm:grid-cols-[100px_1fr]">
          <div>
            <label className={lbl}>المستوى</label>
            <select className={inp} value={block.level} onChange={(e) => set({ level: Number(e.target.value) as 1 | 2 | 3 })}>
              <option value={1}>رئيسي</option><option value={2}>فرعي</option><option value={3}>صغير</option>
            </select>
          </div>
          <div>
            <label className={lbl}>العنوان (عربي)</label>
            <input className={inp} value={block.textAr} onChange={(e) => set({ textAr: e.target.value })} />
            <input className={`${inp} mt-1`} dir="ltr" placeholder="English (optional)" value={block.textEn ?? ""} onChange={(e) => set({ textEn: e.target.value })} />
          </div>
        </div>
      );

    case "cover":
      return (
        <div className="space-y-2">
          <div><label className={lbl}>عنوان الغلاف</label><input className={inp} value={block.titleAr} onChange={(e) => set({ titleAr: e.target.value })} /></div>
          <div><label className={lbl}>عنوان فرعي</label><input className={inp} value={block.subtitleAr ?? ""} onChange={(e) => set({ subtitleAr: e.target.value })} /></div>
        </div>
      );

    case "richtext":
      return <RichTextEditor value={block.doc} onChange={(doc) => set({ doc })} />;

    case "conclusion":
      return (
        <div className="space-y-2">
          <RichTextEditor value={block.doc} onChange={(doc) => set({ doc })} />
          <div>
            <label className={lbl}>المطابقة (اللون)</label>
            <select
              className={inp}
              value={block.passed == null ? "" : block.passed ? "true" : "false"}
              onChange={(e) => set({ passed: e.target.value === "" ? null : e.target.value === "true" })}
            >
              <option value="">بدون تلوين</option><option value="true">مطابق ✓</option><option value="false">غير مطابق ✗</option>
            </select>
          </div>
        </div>
      );

    case "bearing_foundation":
      return (
        <div className="space-y-2">
          <RichTextEditor value={block.doc} onChange={(doc) => set({ doc })} />
          <div className="grid grid-cols-2 gap-2 rounded border border-amber-200 bg-amber-50 p-2">
            <div><label className={lbl}>قدرة تحمّل استرشادية (kPa)</label><input type="number" className={inp} value={block.presumptive?.bearingKpa ?? ""} onChange={(e) => set({ presumptive: { ...block.presumptive, bearingKpa: e.target.value === "" ? null : Number(e.target.value) } })} /></div>
            <div><label className={lbl}>هبوط مسموح (mm)</label><input type="number" className={inp} value={block.presumptive?.settlementMm ?? ""} onChange={(e) => set({ presumptive: { ...block.presumptive, settlementMm: e.target.value === "" ? null : Number(e.target.value) } })} /></div>
            <div className="col-span-2"><label className={lbl}>ملاحظة (Tier-B)</label><input className={inp} value={block.presumptive?.note ?? ""} onChange={(e) => set({ presumptive: { ...block.presumptive, note: e.target.value } })} /></div>
          </div>
        </div>
      );

    case "test_results":
      return (
        <div className="grid gap-2 sm:grid-cols-3">
          <TestPicker label="الاختبار" value={block.test_id} tests={tests} onChange={(v) => set({ test_id: v })} />
          <div><label className={lbl}>العرض</label>
            <select className={inp} value={block.layout} onChange={(e) => set({ layout: e.target.value as "table" | "cards" })}>
              <option value="table">جدول</option><option value="cards">بطاقات</option>
            </select>
          </div>
          <label className="flex items-end gap-2 text-sm text-navy"><input type="checkbox" checked={block.showPassFail} onChange={(e) => set({ showPassFail: e.target.checked })} /> إظهار المطابقة</label>
          <p className="col-span-full text-[11px] text-muted-foreground">القيم محسوبة تلقائيًا من بيانات الاختبار — غير قابلة للتحرير اليدوي.</p>
        </div>
      );

    case "test_chart":
    case "classification":
    case "method_equation":
      return (
        <div>
          <TestPicker label="الاختبار" value={block.test_id} tests={tests} onChange={(v) => set({ test_id: v })} />
          <p className="mt-1 text-[11px] text-muted-foreground">محسوب تلقائيًا من الاختبار المحدد.</p>
        </div>
      );

    case "summary_table":
    case "equipment_used":
    case "special_soils":
      return (
        <div>
          <MultiTestPicker value={block.test_ids} tests={tests} onChange={(ids) => set({ test_ids: ids })} />
          {block.type === "special_soils" && <input className={`${inp} mt-2`} placeholder="ملاحظة إضافية (اختياري)" value={block.notesAr ?? ""} onChange={(e) => set({ notesAr: e.target.value })} />}
          <p className="mt-1 text-[11px] text-muted-foreground">محسوب تلقائيًا من الاختبارات المحددة.</p>
        </div>
      );

    case "manual_data_table":
      return <ManualTableEditor block={block} onChange={onChange} />;

    case "references":
      return <ReferencesEditor block={block} onChange={onChange} />;

    case "custom_chart":
      return <CustomChartEditor block={block} onChange={onChange} />;

    case "borehole_log":
      return <BoreholeEditor block={block} onChange={onChange} boreholes={boreholes} />;

    case "image":
      return <ImageEditor block={block} onChange={onChange} reportId={reportId} />;

    case "qr_serial":
      return (
        <label className="flex items-center gap-2 text-sm text-navy">
          <input type="checkbox" checked={block.showBarcode} onChange={(e) => set({ showBarcode: e.target.checked })} /> إظهار الباركود (Code128) بجانب الـ QR
          <span className="text-[11px] text-muted-foreground">— يظهر بعد إصدار الشهادة.</span>
        </label>
      );

    case "signatures":
      return <p className="text-[11px] text-muted-foreground">تُملأ تلقائيًا من منفّذ/مراجع/معتمد التقرير.</p>;
    case "page_break":
      return <p className="text-[11px] text-muted-foreground">فاصل صفحة عند الطباعة/التصدير.</p>;
    default:
      return null;
  }
}

function TestPicker({ label, value, tests, onChange }: { label: string; value: string; tests: AvailableTest[]; onChange: (v: string) => void }) {
  return (
    <div>
      <label className={lbl}>{label}</label>
      <select className={inp} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— اختر —</option>
        {tests.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
    </div>
  );
}

function MultiTestPicker({ value, tests, onChange }: { value: string[]; tests: AvailableTest[]; onChange: (ids: string[]) => void }) {
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="flex flex-wrap gap-1.5">
      {tests.length === 0 && <span className="text-xs text-muted-foreground">لا توجد اختبارات مرتبطة.</span>}
      {tests.map((t) => (
        <button key={t.id} type="button" onClick={() => toggle(t.id)}
          className={`rounded border px-2 py-1 text-xs ${value.includes(t.id) ? "border-navy bg-navy text-white" : "border-border bg-white text-navy hover:bg-muted"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

function ManualTableEditor({ block, onChange }: { block: Extract<Block, { type: "manual_data_table" }>; onChange: (b: Block) => void }) {
  const cols = Math.max(1, block.headers.length);
  const setHeader = (i: number, v: string) => { const h = [...block.headers]; h[i] = v; onChange({ ...block, headers: h }); };
  const setCell = (r: number, c: number, v: string) => { const rows = block.rows.map((row) => [...row]); rows[r][c] = v; onChange({ ...block, rows }); };
  const addCol = () => onChange({ ...block, headers: [...block.headers, ""], rows: block.rows.map((r) => [...r, ""]) });
  const addRow = () => onChange({ ...block, rows: [...block.rows, Array(cols).fill("")] });
  const delRow = (r: number) => onChange({ ...block, rows: block.rows.filter((_, i) => i !== r) });
  return (
    <div className="space-y-2">
      <input className={inp} placeholder="عنوان الجدول (اختياري)" value={block.titleAr ?? ""} onChange={(e) => onChange({ ...block, titleAr: e.target.value })} />
      <table className="w-full border-collapse text-xs">
        <thead><tr>{block.headers.map((h, i) => <th key={i} className="border border-border p-0.5"><input className="w-full bg-muted px-1 py-1 text-center font-semibold" value={h} onChange={(e) => setHeader(i, e.target.value)} /></th>)}<th className="w-8" /></tr></thead>
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, ci) => <td key={ci} className="border border-border p-0.5"><input className="w-full px-1 py-1" value={c} onChange={(e) => setCell(r, ci, e.target.value)} /></td>)}
              <td className="text-center"><button type="button" onClick={() => delRow(r)} className="text-red-600">×</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2 text-xs">
        <button type="button" onClick={addRow} className="rounded border border-border px-2 py-1 hover:bg-muted">+ صف</button>
        <button type="button" onClick={addCol} className="rounded border border-border px-2 py-1 hover:bg-muted">+ عمود</button>
      </div>
    </div>
  );
}

function ReferencesEditor({ block, onChange }: { block: Extract<Block, { type: "references" }>; onChange: (b: Block) => void }) {
  const setItem = (i: number, patch: Partial<{ code: string; descAr: string }>) => {
    const items = block.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it));
    onChange({ ...block, items });
  };
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] text-muted-foreground">اتركه فارغًا للوضع التلقائي (يُشتق من مواصفات الاختبارات).</p>
      {block.items.map((it, i) => (
        <div key={i} className="flex gap-1.5">
          <input className={`${inp} w-40`} dir="ltr" placeholder="ASTM D..." value={it.code} onChange={(e) => setItem(i, { code: e.target.value })} />
          <input className={inp} placeholder="الوصف" value={it.descAr ?? ""} onChange={(e) => setItem(i, { descAr: e.target.value })} />
          <button type="button" onClick={() => onChange({ ...block, items: block.items.filter((_, idx) => idx !== i) })} className="text-red-600">×</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ ...block, items: [...block.items, { code: "" }] })} className="rounded border border-border px-2 py-1 text-xs hover:bg-muted">+ كود مرجعي</button>
    </div>
  );
}

function CustomChartEditor({ block, onChange }: { block: Extract<Block, { type: "custom_chart" }>; onChange: (b: Block) => void }) {
  const setSeries = (i: number, patch: Partial<{ name: string; color: string; data: number[] }>) =>
    onChange({ ...block, series: block.series.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });
  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className={lbl}>النوع</label>
          <select className={inp} value={block.chartType} onChange={(e) => onChange({ ...block, chartType: e.target.value as "line" | "bar" })}>
            <option value="bar">أعمدة</option><option value="line">خطي</option>
          </select>
        </div>
        <div><label className={lbl}>العنوان</label><input className={inp} value={block.titleAr ?? ""} onChange={(e) => onChange({ ...block, titleAr: e.target.value })} /></div>
      </div>
      <div><label className={lbl}>الفئات (مفصولة بفواصل)</label>
        <input className={inp} dir="ltr" value={block.categories.join(",")} onChange={(e) => onChange({ ...block, categories: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} />
      </div>
      {block.series.map((s, i) => (
        <div key={i} className="grid grid-cols-[1fr_80px_2fr_auto] gap-1.5">
          <input className={inp} placeholder="اسم السلسلة" value={s.name} onChange={(e) => setSeries(i, { name: e.target.value })} />
          <input className={inp} type="color" value={s.color ?? "#01122C"} onChange={(e) => setSeries(i, { color: e.target.value })} />
          <input className={inp} dir="ltr" placeholder="1,2,3" value={s.data.join(",")} onChange={(e) => setSeries(i, { data: e.target.value.split(",").map(Number).filter((n) => !Number.isNaN(n)) })} />
          <button type="button" onClick={() => onChange({ ...block, series: block.series.filter((_, idx) => idx !== i) })} className="text-red-600">×</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ ...block, series: [...block.series, { name: "", data: [] }] })} className="rounded border border-border px-2 py-1 text-xs hover:bg-muted">+ سلسلة</button>
    </div>
  );
}

function BoreholeEditor({
  block, onChange, boreholes,
}: {
  block: Extract<Block, { type: "borehole_log" }>;
  onChange: (b: Block) => void;
  boreholes: AvailableBorehole[];
}) {
  const [pulling, setPulling] = useState(false);
  const setStratum = (i: number, patch: Partial<{ fromM: number; toM: number; descriptionAr: string; uscs: string }>) =>
    onChange({ ...block, strata: block.strata.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) });

  async function pull(boreholeId: string) {
    setPulling(true);
    try {
      const res = await pullBoreholeLogAction(boreholeId);
      if (!res.ok) { toast.error(res.error); return; }
      onChange({
        ...block,
        borehole_id: boreholeId,
        titleAr: block.titleAr || `سجلّ الجسّة ${res.data.code}`,
        waterTableM: res.data.waterTableM,
        strata: res.data.strata,
      });
      toast.success(`تم سحب ${res.data.strata.length} طبقة من الجسّة ${res.data.code}`);
    } finally {
      setPulling(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="rounded border border-gold/40 bg-gold/5 p-2">
        <label className={lbl}>سحب المقطع الطبقي من جسّة مسجّلة</label>
        <div className="flex gap-2">
          <select
            className={inp}
            value={block.borehole_id ?? ""}
            disabled={pulling || boreholes.length === 0}
            onChange={(e) => e.target.value && pull(e.target.value)}
          >
            <option value="">{boreholes.length ? "اختر الجسّة…" : "لا توجد جسّات لهذا المشروع"}</option>
            {boreholes.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}
          </select>
        </div>
        <p className="mt-1 text-[10px] text-muted-foreground">
          تُنسخ الطبقات هنا ثم تُجمَّد مع التقرير عند الاعتماد — تعديل الجسّة لاحقًا لا يغيّر تقريرًا معتمدًا.
          الغرض من السحب إلغاء إعادة الكتابة، حتى لا يختلف تقريران على الأرض نفسها.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className={lbl}>عنوان الجسّة</label><input className={inp} value={block.titleAr ?? ""} onChange={(e) => onChange({ ...block, titleAr: e.target.value })} /></div>
        <div><label className={lbl}>منسوب المياه (م)</label><input type="number" className={inp} value={block.waterTableM ?? ""} onChange={(e) => onChange({ ...block, waterTableM: e.target.value === "" ? null : Number(e.target.value) })} /></div>
      </div>
      {block.strata.map((s, i) => (
        <div key={i} className="grid grid-cols-[70px_70px_1fr_80px_auto] gap-1.5">
          <input type="number" className={inp} placeholder="من" value={s.fromM} onChange={(e) => setStratum(i, { fromM: Number(e.target.value) })} />
          <input type="number" className={inp} placeholder="إلى" value={s.toM} onChange={(e) => setStratum(i, { toM: Number(e.target.value) })} />
          <input className={inp} placeholder="وصف الطبقة" value={s.descriptionAr} onChange={(e) => setStratum(i, { descriptionAr: e.target.value })} />
          <input className={inp} dir="ltr" placeholder="USCS" value={s.uscs ?? ""} onChange={(e) => setStratum(i, { uscs: e.target.value })} />
          <button type="button" onClick={() => onChange({ ...block, strata: block.strata.filter((_, idx) => idx !== i) })} className="text-red-600">×</button>
        </div>
      ))}
      <button type="button" onClick={() => onChange({ ...block, strata: [...block.strata, { fromM: 0, toM: 0, descriptionAr: "" }] })} className="rounded border border-border px-2 py-1 text-xs hover:bg-muted">+ طبقة</button>
    </div>
  );
}

function ImageEditor({ block, onChange, reportId }: { block: Extract<Block, { type: "image" }>; onChange: (b: Block) => void; reportId: string }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file: File) => {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await uploadReportImageAction(reportId, fd);
      if (res.ok) { onChange({ ...block, path: res.path }); toast.success("تم رفع الصورة"); }
      else toast.error(res.error);
    } catch {
      toast.error("تعذّر رفع الصورة — تحقّق من الاتصال وأعد المحاولة.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-border px-2.5 py-1.5 text-sm text-navy hover:bg-muted">
        <Upload className="h-4 w-4" /> {busy ? "جارٍ الرفع…" : block.path ? "استبدال الصورة" : "رفع صورة"}
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" disabled={busy}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
      </label>
      {block.path && <p className="text-[11px] text-green-700">تم الرفع ✓</p>}
      <div className="grid gap-2 sm:grid-cols-2">
        <div><label className={lbl}>التعليق</label><input className={inp} value={block.captionAr ?? ""} onChange={(e) => onChange({ ...block, captionAr: e.target.value })} /></div>
        <div><label className={lbl}>العرض ({block.widthPct}%)</label><input type="range" min={20} max={100} value={block.widthPct} onChange={(e) => onChange({ ...block, widthPct: Number(e.target.value) })} className="w-full" /></div>
      </div>
    </div>
  );
}

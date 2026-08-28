import "@/lib/zod-ar";
import { z } from "zod";

/**
 * Report content = an ordered list of typed blocks (data-model decision A).
 *
 * Two classes:
 *  - COMPUTED (locked): numbers are ALWAYS recomputed from the linked test's `raw_inputs`
 *    via `runTestCalc` at render/export/certify time — the editor can choose which test /
 *    fields / order / labels to show, but never the values. (see `resolve.ts`)
 *  - NARRATIVE (free): TipTap-edited prose / images / manual tables — carries no certified
 *    data. Rendered HTML is XSS-sanitized (decision K); the schema here only validates shape.
 *
 * This module is pure (no server-only imports) so the editor (client) and the renderer +
 * server actions all share one source of truth for block shapes + defaults.
 */

// Arbitrary TipTap/ProseMirror JSON document. Structural-only; XSS defense is the
// sanitize-html pass at render time (decision K), NOT this schema.
export const TiptapDocSchema = z.record(z.string(), z.unknown());
export type TiptapDoc = z.infer<typeof TiptapDocSchema>;

/** An empty editable TipTap document (one empty paragraph). */
export const EMPTY_DOC: TiptapDoc = { type: "doc", content: [{ type: "paragraph" }] };

const id = z.string().min(1);
const testId = z.string().uuid();

// ── Computed (locked) blocks ─────────────────────────────────────────────────
export const TestResultsBlock = z.object({
  id, type: z.literal("test_results"),
  test_id: testId,
  fields: z.union([z.literal("all"), z.array(z.string())]).default("all"),
  layout: z.enum(["table", "cards"]).default("table"),
  showPassFail: z.boolean().default(true),
  titleAr: z.string().optional(),
});
export const TestChartBlock = z.object({
  id, type: z.literal("test_chart"),
  test_id: testId,
  chartId: z.string().optional(),       // which chart, when a test emits several
  titleAr: z.string().optional(),
});
export const ClassificationBlock = z.object({
  id, type: z.literal("classification"), test_id: testId,
});
export const MethodEquationBlock = z.object({
  id, type: z.literal("method_equation"), test_id: testId,
});
export const SummaryTableBlock = z.object({
  id, type: z.literal("summary_table"),
  test_ids: z.array(testId).default([]),
  titleAr: z.string().optional(),
});
export const EquipmentUsedBlock = z.object({
  id, type: z.literal("equipment_used"),
  test_ids: z.array(testId).default([]),
});
export const SignaturesBlock = z.object({ id, type: z.literal("signatures") });
export const QrSerialBlock = z.object({
  id, type: z.literal("qr_serial"), showBarcode: z.boolean().default(true),
});

// ── Narrative (free) blocks ──────────────────────────────────────────────────
export const HeadingBlock = z.object({
  id, type: z.literal("heading"),
  level: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(2),
  textAr: z.string().default(""), textEn: z.string().optional(),
});
export const RichTextBlock = z.object({ id, type: z.literal("richtext"), doc: TiptapDocSchema });
export const ImageBlock = z.object({
  id, type: z.literal("image"),
  /*
   * ‏مسارُ الملفّ في مخزن `report-assets` — **ويبدأ فارغًا بقصد**.
   *
   * ‏كان `min(1)`، وقيمتُه الافتراضية في `DEFAULTS` سلسلةٌ فارغة. فكلُّ ضغطةٍ على
   * ‏«صورة» في لوحة الكتل ترمي من `newBlock` — والرمي يقع **داخل مُحدِّث الحالة**
   * ‏(‏`setBlocks(bs => …)`) أي بعد خروج `try/catch`، فيهرب إلى حدّ الخطأ ويُسقط
   * ‏صفحة التحرير كلَّها: «تعذّر عرض الصفحة»، ومعها كلُّ تحريرٍ لم يُحفظ.
   *
   * ‏قِيس بالنقر لا بالقراءة. ومعناه أنّ «اقدر اضيف صور» — وهو طلبٌ حرفيّ للمالك —
   * ‏لم يكن يعمل قطّ رغم أنّ محرّر الصورة ورفعَها مبنيّان بالكامل.
   *
   * ‏والكتلةُ الفارغة الآن مشروعةٌ في المسودّة (موضعٌ ينتظر الرفع)، ويمنعها
   * ‏`silent-blocks.ts` من العبور إلى الاعتماد بلا ملفّ.
   */
  path: z.string().default(""),
  captionAr: z.string().optional(),
  widthPct: z.number().min(10).max(100).default(100),
});
export const PageBreakBlock = z.object({ id, type: z.literal("page_break") });
export const CoverBlock = z.object({
  id, type: z.literal("cover"),
  titleAr: z.string().default("دراسة جيوتقنية للتربة"),
  subtitleAr: z.string().optional(),
});
export const ManualDataTableBlock = z.object({
  id, type: z.literal("manual_data_table"),
  titleAr: z.string().optional(),
  headers: z.array(z.string()).default([]),
  rows: z.array(z.array(z.string())).default([]),
});
export const ReferencesBlock = z.object({
  id, type: z.literal("references"),
  items: z.array(z.object({ code: z.string(), descAr: z.string().optional() })).default([]),
});
export const ConclusionBlock = z.object({
  id, type: z.literal("conclusion"),
  doc: TiptapDocSchema,
  passed: z.boolean().nullable().optional(),  // for pass/fail colour
});
export const CustomChartBlock = z.object({
  id, type: z.literal("custom_chart"),
  titleAr: z.string().optional(),
  chartType: z.enum(["line", "bar"]).default("bar"),
  categories: z.array(z.string()).default([]),
  series: z.array(z.object({
    name: z.string().default(""),
    color: z.string().optional(),
    data: z.array(z.number()).default([]),
  })).default([]),
});
export const BoreholeLogBlock = z.object({
  id, type: z.literal("borehole_log"),
  borehole_id: z.string().uuid().nullable().optional(),
  titleAr: z.string().optional(),
  waterTableM: z.number().nullable().optional(),
  strata: z.array(z.object({
    fromM: z.number(), toM: z.number(),
    descriptionAr: z.string().default(""),
    uscs: z.string().optional(),
  })).default([]),
});
export const SpecialSoilsBlock = z.object({
  id, type: z.literal("special_soils"),
  test_ids: z.array(testId).default([]),
  notesAr: z.string().optional(),
});
export const BearingFoundationBlock = z.object({
  id, type: z.literal("bearing_foundation"),
  doc: TiptapDocSchema,
  presumptive: z.object({
    bearingKpa: z.number().nullable().optional(),
    settlementMm: z.number().nullable().optional(),
    note: z.string().optional(),
  }).optional(),
});

export const BlockSchema = z.discriminatedUnion("type", [
  TestResultsBlock, TestChartBlock, ClassificationBlock, MethodEquationBlock,
  SummaryTableBlock, EquipmentUsedBlock, SignaturesBlock, QrSerialBlock,
  HeadingBlock, RichTextBlock, ImageBlock, PageBreakBlock, CoverBlock,
  ManualDataTableBlock, ReferencesBlock, ConclusionBlock, CustomChartBlock,
  BoreholeLogBlock, SpecialSoilsBlock, BearingFoundationBlock,
]);
export type Block = z.infer<typeof BlockSchema>;
export type BlockType = Block["type"];

export const ReportContentSchema = z.object({ blocks: z.array(BlockSchema).default([]) });
export type ReportContent = z.infer<typeof ReportContentSchema>;

// ── Classification helpers ───────────────────────────────────────────────────
export type BlockClass = "computed" | "narrative";

/** Locked blocks whose numbers are recomputed from `raw_inputs` — never editor-authored. */
export const COMPUTED_BLOCK_TYPES = [
  "test_results", "test_chart", "classification", "method_equation",
  "summary_table", "equipment_used", "signatures", "qr_serial",
] as const;

export function blockClass(t: BlockType): BlockClass {
  return (COMPUTED_BLOCK_TYPES as readonly string[]).includes(t) ? "computed" : "narrative";
}

/** Blocks that bind to one specific test (drive the `report_tests` join + recompute). */
export function blockTestIds(b: Block): string[] {
  if ("test_id" in b && b.test_id) return [b.test_id];
  if ("test_ids" in b && Array.isArray(b.test_ids)) return b.test_ids;
  return [];
}

// ── Palette metadata (drives the editor's "add block" menu) ──────────────────
export type BlockDef = {
  type: BlockType;
  labelAr: string;
  icon: string;        // lucide icon name, resolved in the UI layer
  klass: BlockClass;
  studyOnly?: boolean; // only offered in soil_study reports
};

export const BLOCK_DEFS: BlockDef[] = [
  { type: "cover", labelAr: "غلاف الدراسة", icon: "BookOpen", klass: "narrative", studyOnly: true },
  { type: "heading", labelAr: "عنوان", icon: "Heading", klass: "narrative" },
  { type: "richtext", labelAr: "نص حر", icon: "Type", klass: "narrative" },
  { type: "test_results", labelAr: "جدول نتائج اختبار", icon: "Table2", klass: "computed" },
  { type: "test_chart", labelAr: "رسم بياني للاختبار", icon: "LineChart", klass: "computed" },
  { type: "classification", labelAr: "تصنيف التربة (USCS/AASHTO)", icon: "Layers", klass: "computed" },
  { type: "method_equation", labelAr: "الشروحات والمعادلات", icon: "Sigma", klass: "computed" },
  { type: "summary_table", labelAr: "جدول ملخّص الاختبارات", icon: "TableProperties", klass: "computed", studyOnly: true },
  { type: "equipment_used", labelAr: "الأجهزة المستخدمة", icon: "Wrench", klass: "computed" },
  { type: "borehole_log", labelAr: "سجلّ الجسّة / المقطع الطبقي", icon: "Drill", klass: "narrative", studyOnly: true },
  { type: "special_soils", labelAr: "تنبيهات التربة الخاصة", icon: "TriangleAlert", klass: "narrative", studyOnly: true },
  { type: "bearing_foundation", labelAr: "قدرة التحمّل والتوصيات", icon: "Building2", klass: "narrative", studyOnly: true },
  { type: "manual_data_table", labelAr: "جدول بيانات يدوي", icon: "Grid3x3", klass: "narrative" },
  { type: "custom_chart", labelAr: "رسم بياني مخصّص", icon: "ChartColumn", klass: "narrative" },
  { type: "image", labelAr: "صورة", icon: "Image", klass: "narrative" },
  { type: "references", labelAr: "الأكواد المرجعية", icon: "BookMarked", klass: "narrative" },
  { type: "conclusion", labelAr: "الاستنتاج والتوصية", icon: "ClipboardCheck", klass: "narrative" },
  { type: "signatures", labelAr: "التواقيع", icon: "PenLine", klass: "computed" },
  { type: "qr_serial", labelAr: "ختم QR + الرقم التسلسلي", icon: "QrCode", klass: "computed" },
  { type: "page_break", labelAr: "فاصل صفحة", icon: "SeparatorHorizontal", klass: "narrative" },
];

/** Default props per block type (sans `id`/`type`) — used by the editor + study seeder. */
const DEFAULTS: Record<BlockType, Record<string, unknown>> = {
  test_results: { fields: "all", layout: "table", showPassFail: true },
  test_chart: {},
  classification: {},
  method_equation: {},
  summary_table: { test_ids: [] },
  equipment_used: { test_ids: [] },
  signatures: {},
  qr_serial: { showBarcode: true },
  heading: { level: 2, textAr: "" },
  richtext: { doc: EMPTY_DOC },
  image: { path: "", widthPct: 100 },
  page_break: {},
  cover: { titleAr: "دراسة جيوتقنية للتربة" },
  manual_data_table: { headers: ["", ""], rows: [["", ""]] },
  references: { items: [] },
  conclusion: { doc: EMPTY_DOC, passed: null },
  custom_chart: { chartType: "bar", categories: [], series: [] },
  borehole_log: { strata: [], waterTableM: null },
  special_soils: { test_ids: [] },
  bearing_foundation: { doc: EMPTY_DOC },
};

let _seq = 0;
/** Stable-ish id without Math.random (also works server-side in the study seeder). */
function newId(): string {
  try { return crypto.randomUUID(); } catch { return `b_${Date.now().toString(36)}_${_seq++}`; }
}

/**
 * Build a new, schema-valid block of `type`, merging `init` over the defaults.
 * Throws if the result is invalid (e.g. a computed block created without `test_id`).
 */
export function newBlock(type: BlockType, init: Record<string, unknown> = {}): Block {
  return BlockSchema.parse({ id: newId(), type, ...DEFAULTS[type], ...init });
}

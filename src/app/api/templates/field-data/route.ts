import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { exportErrorResponse } from "@/lib/export-error";
import { MACHINE_KEY_ROW_LABEL, TEMPLATE_SHEETS, type TemplateSheet } from "@/lib/field-import/template";

export const runtime = "nodejs";

const NAVY = "FF01122C";
const GOLD = "FFC9A24B";
const MUTED = "FFF3F4F6";
const HINT = "FF6B7280";

/**
 * قالب بيانات الحقل — ملفٌ واحد يُنزَّل، يُعبَّأ في الموقع، ويُرفَع لاحقًا فيُنشئ الفحوص.
 *
 * كل عمود هنا مشتقّ من مخطط الوحدة نفسه لا من تصوّر لشكل الورقة، والمثال المعبّأ هو قراءات
 * كشف حقيقي أصدره المختبر — فالمقارنة بورقتهم مباشرة لا تحتاج شرحًا.
 */
export async function GET() {
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const wb = new ExcelJS.Workbook();
  wb.creator = "Juhood Pro";
  wb.created = new Date();

  addGuideSheet(wb);
  for (const sheet of TEMPLATE_SHEETS) addDataSheet(wb, sheet);

  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="JuhoodPro_Field_Data_Template.xlsx"',
      // القالب يتغيّر مع المخططات؛ نسخة مخبّأة قديمة تُنتج استيرادًا فاشلًا يصعب تفسيره.
      "Cache-Control": "no-store",
    },
  });
}

function addGuideSheet(wb: ExcelJS.Workbook) {
  const ws = wb.addWorksheet("كيف يُعبَّأ", { views: [{ rightToLeft: true, showGridLines: false }] });
  ws.columns = [{ width: 4 }, { width: 100 }];

  const title = ws.addRow(["", "قالب بيانات الحقل — جهود برو"]);
  title.getCell(2).font = { bold: true, size: 16, color: { argb: NAVY } };
  ws.addRow(["", "جودة نختبرها.. وثقة نبني عليها"]).getCell(2).font = { italic: true, color: { argb: GOLD } };
  ws.addRow([]);

  const lines: [string, string][] = [
    ["الغرض", "يعبّئه الفنّي في الموقع، ثم يُرفَع مرّة واحدة فيُنشئ العيّنات والفحوص ويحسبها — بدل إعادة إدخال كل رقم يدويًا."],
    ["ورقة لكل فحص", "افتح الورقة التي تحمل اسم الفحص، وعبّئ ما يخصّك فقط. الأوراق غير المستعملة تُترك فارغة ولا تُسبّب خطأ."],
    ["الصفّ الأصفر", "مثالٌ معبّأ بقراءات كشف حقيقي أصدرتموه — احذفه أو اكتب فوقه."],
    ["الصفّ الرمادي", `صفّ «${MACHINE_KEY_ROW_LABEL}». لا تحذفه ولا تُعدّله — هو ما يقرأ به النظام الأعمدة. العنوان العربي فوقه يمكن تغييره بحرّية.`],
    ["كتلة «بيانات الكشف»", "أعلى كل ورقة: قيم تخصّ الكشف كلّه (الموقع، الكثافة القصوى المرجعية، أقل نسبة دك مطلوبة). تُكتب مرّة واحدة."],
    ["جدول القراءات", "أسفلها: صفّ لكل نقطة/قراءة. أضف صفوفًا بحرّية."],
    ["الوحدات", "مكتوبة تحت كل عنوان. الجرامات جرامات والكثافة جم/سم³ — لا تُحوَّل."],
    ["الرطوبة", "إمّا أوزان العلبة الثلاثة وإمّا نسبة الرطوبة مباشرة. تركها فارغة يجعل الكثافة الجافة مساويةً للرطبة، وهذا بالضبط الخطأ الذي وُجد في الكشف المُصدَر."],
    ["الأعمدة المطلوبة", "معلّمة بنجمة ★ في العنوان. ما عداها اختياري."],
  ];
  for (const [k, v] of lines) {
    const r = ws.addRow(["", k]);
    r.getCell(2).font = { bold: true, color: { argb: NAVY }, size: 12 };
    const d = ws.addRow(["", v]);
    d.getCell(2).alignment = { wrapText: true, vertical: "top" };
    d.height = 30;
    ws.addRow([]);
  }

  const foot = ws.addRow(["", "هذا القالب مبنيّ من حقول النظام نفسها. إن كان ملفكم الحالي مختلفًا، أرسلوه كما هو — نطابق عليه بدل أن تغيّروا طريقتكم."]);
  foot.getCell(2).font = { italic: true, color: { argb: HINT } };
  foot.getCell(2).alignment = { wrapText: true };
}

function addDataSheet(wb: ExcelJS.Workbook, sheet: TemplateSheet) {
  const ws = wb.addWorksheet(sheet.titleAr, { views: [{ rightToLeft: true }] });

  const title = ws.addRow([sheet.titleAr]);
  title.font = { bold: true, size: 14, color: { argb: NAVY } };
  ws.addRow([sheet.standard]).font = { italic: true, color: { argb: HINT } };
  ws.addRow([sheet.rowMeaningAr]).font = { color: { argb: HINT } };
  ws.addRow([]);

  // ── كتلة بيانات الكشف: مفتاح/قيمة رأسيًّا، لأنها تُكتب مرّة واحدة لا صفًّا لكل قراءة. ──
  const hHead = ws.addRow(["بيانات الكشف — تُكتب مرّة واحدة"]);
  hHead.font = { bold: true, color: { argb: GOLD } };
  sheet.header.forEach((col, i) => {
    const label = `${col.required ? "★ " : ""}${col.labelAr}${col.unit ? ` (${col.unit})` : ""}`;
    const r = ws.addRow([label, sheet.headerExample[i] ?? null, col.key]);
    r.getCell(1).font = { bold: true, color: { argb: NAVY } };
    r.getCell(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: MUTED } };
    r.getCell(2).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF7E0" } };
    r.getCell(3).font = { size: 9, color: { argb: HINT } };
    if (col.hint) r.getCell(1).note = col.hint;
  });
  ws.addRow([]);

  // ── جدول القراءات: عنوان عربي، ثم صفّ المفاتيح الآلية، ثم أمثلة. ──
  const tHead = ws.addRow(["جدول القراءات — صفّ لكل قراءة"]);
  tHead.font = { bold: true, color: { argb: GOLD } };

  const labels = sheet.columns.map((c) => `${c.required ? "★ " : ""}${c.labelAr}${c.unit ? `\n(${c.unit})` : ""}`);
  const headRow = ws.addRow(labels);
  headRow.height = 34;
  headRow.eachCell((cell, i) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
    cell.alignment = { wrapText: true, vertical: "middle", horizontal: "center" };
    const hint = sheet.columns[i - 1]?.hint;
    if (hint) cell.note = hint;
  });

  const keyRow = ws.addRow(sheet.columns.map((c) => c.key));
  keyRow.eachCell((cell) => {
    cell.font = { size: 9, color: { argb: HINT } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: MUTED } };
    cell.alignment = { horizontal: "center" };
  });
  // ملاحظة على أوّل خلية لا على الصفّ كلّه — التعليق على كل خلية يُثقل الملف بلا فائدة.
  keyRow.getCell(1).note = `${MACHINE_KEY_ROW_LABEL} — لا تحذف هذا الصفّ.`;

  for (const ex of sheet.exampleRows) {
    const r = ws.addRow(ex);
    r.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF7E0" } };
      cell.alignment = { horizontal: "center" };
    });
  }

  // صفوف فارغة جاهزة للكتابة — ورقة بلا مساحة بيضاء تبدو «مقروءة فقط».
  for (let i = 0; i < 12; i++) ws.addRow([]);

  ws.columns.forEach((col, i) => {
    const label = sheet.columns[i]?.labelAr ?? "";
    col.width = Math.min(Math.max(label.length + 6, 14), 30);
  });
  // العمودان الأوّلان يحملان تسميات كتلة الكشف الطويلة أيضًا.
  if (ws.columns[0]) ws.columns[0].width = 30;
  if (ws.columns[1]) ws.columns[1].width = Math.max(ws.columns[1].width ?? 14, 22);
}

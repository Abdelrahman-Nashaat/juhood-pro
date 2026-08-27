import { NextResponse } from "next/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { exportErrorResponse } from "@/lib/export-error";
import { buildFieldTemplateWorkbook } from "@/lib/field-import/workbook";

export const runtime = "nodejs";

/**
 * ‏قالب بيانات الحقل — ملفٌّ واحد يُنزَّل، يُعبَّأ في الموقع، ويُرفَع فيُنشئ الفحوص.
 * ‏بناءُ المصنَّف في `lib/field-import/workbook.ts` ليقرأه الاختبارُ كما يقرأه الفنيّ.
 */
export async function GET() {
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const wb = buildFieldTemplateWorkbook();
  wb.created = new Date();
  const buf = await wb.xlsx.writeBuffer();

  return new NextResponse(Buffer.from(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="JuhoodPro_Field_Data_Template.xlsx"',
      // ‏القالب يتغيّر مع المخططات؛ نسخةٌ مخبّأة قديمة تُنتج استيرادًا فاشلًا يصعب تفسيره.
      "Cache-Control": "no-store",
    },
  });
}

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { isLabTooling } from "@/lib/cert/scan-agents.mts";
import { renderPdf } from "@/lib/reports/pdf-browser";
import { pdfTargetUrl } from "@/lib/reports/pdf-origin";
import { exportErrorResponse } from "@/lib/export-error";
import { logError } from "@/lib/observability/log";

/**
 * ‏**تصدير PDF — الوثيقة نفسُها، ملفًّا يُنزَّل.**
 *
 * ‏الثالثة من قائمة م. حمزة («PDF حقيقي + Word + Excel»)، وكانت الوحيدة بلا نقطة تصدير:
 * ‏زرُّ «طباعة / PDF» يفتح نافذة المتصفّح، وهي تُخرج A4 مضبوطًا على سطح المكتب لكنها
 * ‏ليست ملفًّا يُرسَل في واتساب ولا يُحفَظ في الأرشيف، ولا سبيل إليها من الهاتف.
 *
 * ‏والمصدرُ **صفحة التقرير نفسُها** لا تخطيطٌ ثانٍ — انظر `lib/reports/pdf-browser`.
 */

export const runtime = "nodejs";
/* ‏تشغيلُ متصفّحٍ وطباعةُ تقريرٍ فيه منحنيات أطولُ من الحدّ الافتراضي على تقريرٍ كبير. */
export const maxDuration = 120;

  /*
   * ‏**وسمُ أدوات المراجعة الآلية.** سبعةُ صفوف «تصدير PDF» ظهرت في «آخر الأنشطة» على
   * ‏لوحة المالك خلال ساعتين — كلُّها من سكربتات مراجعتي أنا. وهذا بعينه ما وقع في
   * ‏سجلّ المسح (`scan-agents`): أداتي تلوّث العدّاد الذي بنيتُه.
   *
   * ‏والصفُّ **يُكتب كاملًا** — التدقيق لا يُنقَص — لكنّه يُوسَم في `after` فيُستثنى من
   * ‏موجز اللوحة وحدَه. وصفحةُ التدقيق تعرضه كما هو.
   */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getEmployeeContext();
  if (!ctx) return exportErrorResponse(401, "انتهت الجلسة — سجّل الدخول ثم أعد المحاولة.");

  const supabase = await createClient();
  const { data: report } = await supabase
    .from("reports").select("id, serial, title").eq("id", id).is("deleted_at", null).maybeSingle();
  if (!report) return exportErrorResponse(404, "التقرير غير موجود أو حُذف.");

  /*
   * ‏**الأصلُ من بيئة الخادم، لا من ترويسة `Host`.** كتبتُها أوّل مرّة
   * `new URL(req.url).origin` ‏— وهي مشتقّةٌ ممّا يرسله الطالب. والمسارُ يُمرّر مع
   * ‏العنوان **كعكةَ جلسة الموظّف** كي تُفتح الصفحة بصلاحياته، فمضيفٌ مزوَّر يعني
   * ‏إرسال الجلسة إلى خادمٍ غريب. الاحتمالُ ضيّق (تلزم جلسةٌ صالحة، وVercel يردّ
   * ‏المضيفات غير المعروفة) والخسارةُ لو وقع اعتمادُ دخول — فلا يُترك للاحتمال.
   *
   * ‏و`resolvePdfOrigin` تحفظ ما أردتُه من الاشتقاق: **المعاينة تطبع نفسَها**
   * (`VERCEL_URL`) ‏والإنتاج نطاقَه الثابت — فلا تخرج من فرعٍ تجريبيّ وثيقةُ إنتاج.
   */
  const cookie = req.headers.get("cookie") ?? "";

  let pdf: Uint8Array;
  try {
    pdf = await renderPdf({ url: pdfTargetUrl(process.env, `/reports/${id}`), cookie });
  } catch (error) {
    // ‏لا ملفَّ فارغًا بـ200: وثيقةٌ رسمية ناقصةٌ أسوأ من تصديرٍ يعترف بفشله.
    logError("report.pdf_failed", { reportId: id, error });
    return exportErrorResponse(500, "تعذّر توليد ملفّ PDF — جرّب «طباعة / PDF» من المتصفّح، وقد سُجّل العطب.");
  }

  // ‏أثرُ التوزيع (المواصفة §4): من صدّر أيَّ تقرير. ولا تُمنع الوثيقة إن تعثّر السطر.
  try {
    await createAdminClient().from("audit_log").insert({
      actor_id: ctx.employee.id, action: "report_export_pdf", entity_type: "reports", entity_id: id,
      summary: `تصدير PDF — ${report.serial ?? report.title}`,
      after: isLabTooling(req.headers.get("user-agent")) ? { tooling: true } : null,
    });
  } catch { /* ignore */ }

  const fileName = `JuhoodPro_${report.serial ?? id.slice(0, 8)}.pdf`;
  return new NextResponse(pdf as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Content-Length": String(pdf.byteLength),
    },
  });
}

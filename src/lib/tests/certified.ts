import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { arDbError } from "@/lib/db-error";

/**
 * ‏هل على هذا الاختبار شهادة **سارية** — مباشرةً، أو داخل تقرير مُشهَّد يضمّه؟
 *
 * هذا هو حدّ تجميد أثر القياس (`lib/tests/traceability-edit.ts`). الحالتان تُجمِّدان: لقطة
 * الشهادة موقَّعة بـ`content_hash`، فتغيير تاريخ التنفيذ أو الأجهزة تحتها يجعل السجلّ الحيّ
 * يخالف الوثيقة الصادرة بلا أثر. والشهادة عبر التقرير تُنسى بسهولة لأن `subject_id` فيها
 * معرّف التقرير لا الاختبار.
 *
 * ⚠️ يفشل **مغلقًا**: خطأ في القراءة يُعاد كخطأ لا كـ«لا توجد شهادة» — الصمت هنا يعني السماح.
 * وهو موضعٌ واحد يستدعيه الإجراء (لِيمنع) والصفحة (لِتعرض)، فلا يفترقان.
 *
 * ⚠️ ويقرأ بعميل **الخدمة** لا بعميل المستخدم، للسبب المكتوب في نظيره SQL: **غياب الرؤية
 * ليس غيابًا للشهادة**. لو قرأ تحت RLS لَعادَ «لا شهادة» لمن لا يرى الصفّ، فتفتح الصفحة
 * الحقل ويرفضه حارس القاعدة برسالة Postgres إنجليزية — أي البوابة تخالف نفسها. سياستا
 * `certificates_select` و`report_tests_select` اليوم `is_active_employee()` فالطبقتان
 * متفقتان، لكن دور `client` المخطَّط له عزلٌ صارم سيكسر ذلك؛ والاتّفاق هنا بنيويّ لا موقوت.
 * ولا معلومة تتسرّب: المخرَج قيمة منطقية واحدة داخل حارسٍ يمنع الكتابة.
 */
export type CertifiedCheck = { ok: true; value: boolean } | { ok: false; error: string };

export async function hasValidCertificateForTest(testId: string): Promise<CertifiedCheck> {
  const supabase = createAdminClient();
  const fail = (e: { message: string }) => ({
    ok: false as const,
    error: `تعذّر التحقّق من وجود شهادة سارية لهذا الاختبار (${arDbError(e)}) — أعد المحاولة.`,
  });

  const direct = await supabase
    .from("certificates").select("id")
    .eq("subject_type", "test").eq("subject_id", testId).eq("status", "valid").is("deleted_at", null).limit(1);
  if (direct.error) return fail(direct.error);
  if (direct.data?.length) return { ok: true, value: true };

  const links = await supabase.from("report_tests").select("report_id").eq("test_id", testId);
  if (links.error) return fail(links.error);
  const reportIds = [...new Set((links.data ?? []).map((l: { report_id: string }) => l.report_id))];
  if (!reportIds.length) return { ok: true, value: false };

  const viaReport = await supabase
    .from("certificates").select("id")
    .eq("subject_type", "report").in("subject_id", reportIds).eq("status", "valid").is("deleted_at", null).limit(1);
  if (viaReport.error) return fail(viaReport.error);
  return { ok: true, value: (viaReport.data?.length ?? 0) > 0 };
}

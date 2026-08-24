import type { SupabaseClient } from "@supabase/supabase-js";
import { accreditationClaim, type ClaimSubject } from "./accreditation";
import { DECISION_RULE_AR, DECISION_RULE_EN, DECISION_RULE_ID, DECISION_RULE_CITATION } from "@/lib/reports/decision-rule";

/**
 * ‏قرارُ الاعتماد وقاعدةُ القرار، **مُجمَّدَين في لقطة الشهادة**.
 *
 * ‏**لماذا يُجمَّد القرار لا مُدخلاته وحدها:** الهجرة 0030 تُجمِّد بيانات شهادة الاعتماد
 * ‏(الجهة والرقم والمدّة) في اللقطة، لكنها لا تعرف **نطاقَ** الطرق — ذاك جدولٌ يتغيّر.
 * ‏فلو حُسب القرار عند كل مسح، لَانقلبت شهادةٌ صدرت صحيحةً إلى «خارج النطاق» يوم يُعدَّل
 * ‏الجدول، أو العكس. واللقطة عقدٌ مع من يمسك الورقة: تقول ماذا كان الحال **يوم الإصدار**،
 * ‏وبصمة SHA-256 تحرسها.
 *
 * ‏وقاعدةُ القرار تُجمَّد معها للسبب نفسه: لو تغيّرت لاحقًا (بإضافة نطاق حراسة مثلًا)
 * ‏لَقرأ ماسحُ ورقةٍ قديمة قاعدةً لم تُطبَّق على نتيجته.
 */

export type FrozenAccreditation = {
  body: string;
  body_label_ar: string;
  cert_no: string;
  name: string | null;
  location: string | null;
  statement_ar: string | null;
  statement_en: string | null;
  communique_url: string | null;
  in_scope: string[];
  out_of_scope: string[];
};

export type FrozenDecisionRule = {
  id: string;
  ar: string;
  en: string;
  citation: string;
};

/**
 * ‏يبني كتلة الإسنادات لتُدمَج في `p_snapshot` قبل استدعاء `issue_certificate`.
 *
 * ‏ولا يُفشل الإصدار بحال: مختبرٌ غير معتمد يصدر شهاداته كما كان، والكتلة تغيب.
 * ‏فشلُ إصدارٍ بسبب حقلٍ تسويقيّ خطأٌ في الاتجاه الآخر.
 */
export async function endorsementSnapshot(
  supabase: SupabaseClient,
  subjects: ClaimSubject[],
  atDate: string | null,
  opts?: { hasVerdict?: boolean },
): Promise<{ accreditation?: FrozenAccreditation; decision_rule?: FrozenDecisionRule }> {
  const out: { accreditation?: FrozenAccreditation; decision_rule?: FrozenDecisionRule } = {};

  // §7.8.6.2 — ‏القاعدة تُذكر حيث يوجد حكم مطابقة. وشهادةٌ بلا حكم لا تحملها.
  if (opts?.hasVerdict) {
    out.decision_rule = { id: DECISION_RULE_ID, ar: DECISION_RULE_AR, en: DECISION_RULE_EN, citation: DECISION_RULE_CITATION };
  }

  const [{ data: co }, { data: scope }] = await Promise.all([
    supabase.from("company_settings").select("*").eq("id", true).maybeSingle(),
    supabase.from("accredited_scope").select("test_key, standard, valid_from, valid_to"),
  ]);

  const claim = accreditationClaim(co ?? null, scope ?? [], subjects, atDate);
  if (claim.ok) {
    // ‏الرمز لا يُجمَّد في اللقطة: صورةٌ بـdata URI تضخّم الحمولة التي تُعاد لكل مسح،
    // ‏والصورة زينةُ الادّعاء لا الادّعاء نفسه — الرقم والجهة هما ما يُتحقَّق منه.
    out.accreditation = {
      body: claim.body,
      body_label_ar: claim.bodyLabelAr,
      cert_no: claim.certNo,
      name: claim.name,
      location: claim.location,
      statement_ar: claim.statementAr,
      statement_en: claim.statementEn,
      communique_url: claim.communiqueUrl,
      in_scope: claim.inScope,
      out_of_scope: claim.outOfScope,
    };
  }
  return out;
}

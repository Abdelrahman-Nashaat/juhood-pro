import { TEST_KEY_AR, type TestKey } from "@/lib/types";
import {
  DECISION_RULE_AR,
  DECISION_RULE_CITATION,
  DECISION_RULE_EN,
} from "@/lib/reports/decision-rule";
import type { AccreditationClaim } from "@/lib/company/accreditation";
import {
  ITEMS_ONLY_AR, ITEMS_ONLY_EN, NO_PARTIAL_COPY_AR, NO_PARTIAL_COPY_EN, ISO_CONTENTS_CITATION,
} from "@/lib/reports/iso-report-contents";

/**
 * ‏كتلةُ الإسنادات في ذيل كل وثيقة تخرج للعميل: قاعدةُ القرار، وادّعاءُ الاعتماد.
 *
 * ‏**سطحٌ واحد لثلاث وثائق** (كشف الاختبار · التقرير المُجمَّع · الشهادة) لأن هذين
 * ‏السطرين تحديدًا هما ما يقرؤه المدقّق ومراجعُ الجهة، ونسخُهما ثلاث مرّات يعني أن
 * ‏تصحيحًا في واحدة يترك اثنتين تكذبان بصمت.
 *
 * ‏**الترتيب مقصود:** قاعدة القرار أوّلًا لأنها تخصّ الحكم المطبوع أعلاه مباشرةً، ثم
 * ‏الاعتماد لأنه صفةٌ للمختبر لا للنتيجة.
 */

/** ‏سطر قاعدة القرار — يُطبع فقط حيث يوجد حكم مطابقة. `ISO/IEC 17025 §7.8.6.2`. */
export function DecisionRuleNote() {
  return (
    <p className="mt-4 rounded border border-border/60 bg-muted/40 px-2 py-1.5 text-[9.5px] leading-[1.6] text-muted-foreground">
      <span className="font-semibold text-navy">{DECISION_RULE_AR}</span>
      {/* ‏الإنجليزية بجانبها لا بدلًا منها: مراجعُ أرامكو والاستشاريّ الأجنبيّ يقرؤها،
          ‏وصاحبُ الورقة عربيّ. وثيقةٌ بلغةٍ واحدة تُقصي أحدهما. */}
      <span dir="ltr" className="mt-0.5 block text-[9px]">{DECISION_RULE_EN}</span>
      <span dir="ltr" className="block text-[8.5px] opacity-70">{DECISION_RULE_CITATION}</span>
    </p>
  );
}

/**
 * ‏كتلةُ الاعتماد — لا تُصيَّر إلا إذا أذِن بها القرار المركزيّ في
 * `@/lib/company/accreditation`. ‏وهذا المكوّن **لا يقرّر شيئًا**: يعرض ما أُذن به فقط،
 * ‏فلا يوجد مسارٌ ثانٍ يلتفّ على البوّابة.
 */
export function AccreditationBlock({ claim }: { claim: AccreditationClaim }) {
  if (!claim.ok) return null;

  const label = (k: string) => TEST_KEY_AR[k as TestKey] ?? k;

  return (
    <div className="mt-4 rounded border border-navy/15 bg-navy/[0.03] px-2.5 py-2">
      <div className="flex items-start gap-3">
        {/* ‏الرمز كما زوّدت به الجهة — لا يُرسَم عندنا ولا يُولَّد (GAC TN 6.0 §4.2).
            ‏ومقاسه صغير عن قصد: §4.2 يشترط ألّا يكون أبرز من شعار المختبر نفسه،
            ‏وشعارُنا في شريط الترويسة أعلى الصفحة. */}
        {claim.symbolUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={claim.symbolUrl}
            alt={`رمز اعتماد ${claim.bodyLabelAr} — شهادة ${claim.certNo}`}
            className="h-10 w-auto shrink-0 object-contain"
          />
        )}
        <div className="min-w-0 flex-1 text-[9.5px] leading-[1.6] text-muted-foreground">
          <p className="font-semibold text-navy">
            معتمد من {claim.bodyLabelAr} — شهادة رقم{" "}
            {/* ‏الرقم لاتينيّ داخل فقرة عربية: بلا عزلٍ صريح يتشظّى ترتيبه عند الطباعة.
                ‏وهذا العطب بعينه شُحن أسابيع على صفحة التحقّق العامّة. */}
            <bdi dir="ltr" className="font-mono">{claim.certNo}</bdi>
          </p>
          {/* ‏§4.2: الادّعاء يكون بالاسم **كما في وثيقة النطاق** — وقد يخالف الاسم
              ‏التجاري المطبوع في الترويسة، فيُذكر حين يختلف. */}
          {claim.name && <p>الاسم في وثيقة النطاق: {claim.name}</p>}
          {claim.location && <p>الموقع المعتمَد: {claim.location}</p>}

          {claim.statementAr && (
            <p className="mt-1 text-[9px] italic">{claim.statementAr}</p>
          )}
          {claim.statementEn && (
            <p dir="ltr" className="text-[8.5px] italic opacity-80">{claim.statementEn}</p>
          )}
          {/* ‏§4.2: من استعمل النصّ لزمه توفير البيان المشترك أو منفذٍ إليه ضمن ما
              ‏يُسلَّم للعميل. والورقة لا تحمل ملفًّا، فالمنفذ عنوانٌ يُكتب. */}
          {claim.communiqueUrl && (
            <p dir="ltr" className="text-[8.5px] opacity-70">
              Joint ISO-ILAC-IAF Communiqué: <bdi dir="ltr">{claim.communiqueUrl.replace(/^https?:\/\//, "")}</bdi>
            </p>
          )}

          {/* ‏§4.2: «If both accredited and non-accredited work is presented, then accreditation
              ‏claims may be included **as long as the non-accredited work is clearly
              ‏distinguished**». هذا السطر هو ذلك التمييز — وبدونه تصير الكتلة كلّها مخالفة. */}
          {claim.outOfScope.length > 0 && (
            <p className="mt-1 rounded bg-orange-50 px-1.5 py-1 text-[9px] font-semibold text-orange-800">
              خارج نطاق الاعتماد في هذه الوثيقة: {claim.outOfScope.map(label).join(" · ")} — النتائج
              المذكورة لهذه الفحوص غير مشمولة بالاعتماد أعلاه.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * ‏عبارتا `§7.8.2.1(l)` وملاحظتِه الختامية — على كل وثيقةٍ تُسلَّم.
 *
 * ‏سطران لا يكلّفان شيئًا، وغيابُهما يُقرأ فورًا لأنهما على كل تقريرٍ معتمد. والأولى
 * ‏تمنع أن تُقرأ نتيجةُ ثلاث نقاطٍ حكمًا على الموقع كلّه، والثانية تمنع اقتطاع صفٍّ
 * ‏ناجح من جدولٍ فيه صفٌّ راسب — وهو ما يقع في مشاريع الدكّ تحديدًا.
 */
export function ReportScopeNotes() {
  return (
    /* ‏كل لغةٍ في سطرها: أوّل صياغةٍ وضعت العربية والإنجليزية في فقرةٍ واحدة، فانكسر
       ‏السطر في منتصف الجملة الإنجليزية وبقيت كلمة `report.` وحدها في سطر. مزجُ اتجاهين
       ‏في فقرةٍ واحدة يُنتج التفافًا لا يُقرأ — وهو نفس صنف عطب ثنائيّة الاتجاه المسجَّل. */
    <div className="mt-3 border-t border-border/60 pt-2 text-[9px] leading-[1.5] text-muted-foreground">
      <p>{ITEMS_ONLY_AR}</p>
      <p dir="ltr" className="text-[8.5px] opacity-80">{ITEMS_ONLY_EN}</p>
      <p className="mt-1">{NO_PARTIAL_COPY_AR}</p>
      <p dir="ltr" className="text-[8.5px] opacity-80">{NO_PARTIAL_COPY_EN}</p>
      <p dir="ltr" className="text-[8.5px] opacity-60">{ISO_CONTENTS_CITATION}</p>
    </div>
  );
}

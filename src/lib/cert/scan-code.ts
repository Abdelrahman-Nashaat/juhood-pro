/**
 * ‏يصنّف رمزًا مقروءًا من ملصق أو باركود إلى نوع السجلّ الذي يخصّه.
 *
 * ‏**لماذا مُصنِّفٌ واحد لا مسارُ مسحٍ لكل نوع:** م. حمزة طلب حرفيًّا «باركود لكل معاملة
 * ‏ورقم تسلسلي»، والجدول الذي وافق عليه في المحادثة يذكر **طلبات الاختبار** بندًا مستقلًّا
 * ‏(«تتبّع حالة الطلب من الاستلام للتسليم»). والفنّي الواقف بماسحٍ في يده لا يعرف — ولا
 * ‏يجب أن يعرف — أيّ نوعٍ من الأوراق يمسك: يمسح فيصل. فمسارٌ واحد يقرأ البادئة ويوجّه.
 *
 * ‏والبادئات مميَّزة أصلًا في المخطَّط، فلا حاجة إلى بحثٍ في ستّة جداول لكل مسحة:
 *   `JPR-2026-00001`      ← طلب خدمة   (`gen_serial_year('JPR','request')`)
 *   `JPR-S-2026-00001`    ← عيّنة
 *   `JPR-RPT-2026-00001`  ← تقرير
 *   `JPR-CERT-2026-00001` ← شهادة
 *   `JPR-P-2026-00001`    ← مشروع
 *   `JPR-C-00001`         ← عميل      (مسطّح بلا سنة)
 *
 * ⚠️ **الفخّ الذي تُبنى عليه اختبارات هذا الملفّ:** نمط الطلب `JPR-<سنة>-<رقم>` يبتلع
 * ‏البقيّةَ كلَّها إن كُتب `JPR-.*-\d+`. والفرق حرفٌ واحد: بعد `JPR-` **رقمٌ** لا حرف.
 * ‏وابتلاعٌ كهذا لا ينكسر ظاهرًا — يفتح الصفحة الخطأ بثقة.
 *
 * ‏ولا يُصنَّف `verify_token` (أربعون خانة سداسية) شيئًا: ليس رقمًا تسلسليًّا، ومكانه
 * ‏صفحة التحقّق العامّة وحدها.
 */

export type ScanKind = "request" | "sample" | "report" | "certificate" | "project" | "client" | "unknown";

/** ‏الترتيب مقصود: الأخصّ أولًا، والطلبُ آخرَ ما يُجرَّب لأن نمطه الأوسع. */
const PATTERNS: [RegExp, ScanKind][] = [
  [/^JPR-CERT-\d{4}-\d+$/, "certificate"],
  [/^JPR-RPT-\d{4}-\d+$/, "report"],
  [/^JPR-S-\d{4}-\d+$/, "sample"],
  [/^JPR-P-\d{4}-\d+$/, "project"],
  [/^JPR-C-\d+$/, "client"],
  [/^JPR-\d{4}-\d+$/, "request"],
];

export type ScanCode = { kind: ScanKind; code: string };

export function classifyScanCode(raw: string | null | undefined): ScanCode {
  const code = decodeURIComponent((raw ?? "").trim()).trim().toUpperCase();
  if (!code) return { kind: "unknown", code: "" };
  for (const [re, kind] of PATTERNS) if (re.test(code)) return { kind, code };
  return { kind: "unknown", code };
}

/** ‏اسم النوع بالعربية — للرسالة التي تُقال للماسح حين لا يوجد السجلّ. */
export const SCAN_KIND_AR: Record<ScanKind, string> = {
  request: "طلب خدمة",
  sample: "عيّنة",
  report: "تقرير",
  certificate: "شهادة اعتماد",
  project: "مشروع",
  client: "عميل",
  unknown: "غير معروف",
};

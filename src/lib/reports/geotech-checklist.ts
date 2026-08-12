import type { Block } from "./blocks";

/**
 * اكتمال التقرير الجيوتقني وفق قائمة محتويات التقرير في **SBC 303-AR-2024، الباب ٢ «التحريات
 * الجيوتقنية» — بند التقرير** (نصّ الكود الرسمي، صفحة ٢٩ من المستخرج الكامل:
 * `_spec_source/saudi_codes/SBC303-AR-2024_full-text-extract.txt`).
 *
 * نصّ البند: «يجب أن يشمل التقرير الجيوتقني على المعلومات التفصيلية الخاصة بخريطة الموقع،
 * والظروف المناخية، والتضاريس، والجيولوجيا، وسجل العينات، وخريطة بأماكن الجسات، وسجلات
 * الاختبارات، ومنسوب المياه الجوفية، ووصف موجز للاختبارات المعملية والحقلية، والهبوط المتوقع
 * الكلي والمتفاوت، ومعلومات عن القواعد والحصائر، وتوصيات لنوع الأساس ومعايير التصميم، ومعلومات
 * عن الأساسات العميقة، وأحكام التصميم على التربة ذات المشكلات، وخصائص مواد الحفر وملائمتها في
 * الردم، والمواقع الموصى بها لرمي النفايات … وبحيث لا يقتصر التقرير على ذلك.»
 *
 * ⚠️ حدود هذه الأداة — مقصودة:
 *  - هذه **قائمة اكتمال تحريرية**، وليست ادّعاء امتثال ولا اعتمادًا. الحكم على مطابقة التقرير
 *    للكود يخصّ المهندس المسؤول ومسؤول البناء، لا برنامجًا يفتّش عن كلمات.
 *  - العناصر المرصودة تُستنتج من بنية الكتل ومن ألفاظ واردة في النصّ الحر؛ ورود اللفظ لا يعني
 *    أن المحتوى كافٍ. لذلك «مرصود» تعني «يوجد ما يقابله في التقرير»، لا «صحيح ومكتمل».
 *  - لُقطت العناصر من نصّ نثري في المستخرج (لا أرقام)، فقاعدة انعكاس الأرقام في
 *    `SBC-2024-EXTRACTS-README.md` لا تمسّها.
 */

export type ChecklistItem = {
  id: string;
  labelAr: string;
  /** كيف يُرصد العنصر — يُعرض للمحرّر حين لا يكون مرصودًا. */
  hintAr: string;
};

export type ChecklistResult = ChecklistItem & {
  present: boolean;
  /** ما الذي أثبت وجوده (نوع الكتلة أو «نصّ حر»). */
  evidenceAr: string | null;
};

/**
 * ألفاظ دالّة لكل عنصر يُرصد من النصّ الحر.
 * تُكتب **بجذورها بلا «ال» التعريف** حيثما تصرّفت الصيغة: «سبخ» يلتقط «سبخة» و«السبخة»
 * و«التربة السبخية»، بينما «السبخ» يفوّت «سبخة». هذا فرق حقيقي في الالتقاط لا تفصيل تجميلي.
 */
const KEYWORDS: Record<string, string[]> = {
  site_map: ["خريطة الموقع", "الخريطة الموقعية", "مخطط الموقع"],
  climate: ["مناخ", "درجات الحرارة", "الأمطار", "الرطوبة الجوية"],
  topography: ["تضاريس", "طبوغراف", "منسوب سطح الأرض"],
  geology: ["جيولوج", "الرواسب", "التكوين الصخري"],
  sample_log: ["سجل العينات", "سجلّ العينات", "العينات المستخرجة"],
  borehole_map: ["أماكن الجسات", "مواقع الجسات", "خريطة الجسات", "أماكن الجسّات", "مواقع الجسّات", "خريطة الجسّات", "توزيع الجسّات", "توزيع الجسات"],
  test_records: ["سجلات الاختبارات", "نتائج الاختبارات"],
  water_table: ["منسوب المياه", "المياه الجوفية"],
  test_summary: ["الاختبارات المعملية", "الاختبارات الحقلية", "وصف الاختبارات"],
  settlement: ["هبوط"],
  footings: ["القواعد", "الحصائر", "اللبشة", "الحصيرة"],
  foundation_reco: ["نوع الأساس", "توصيات الأساس", "معايير التصميم"],
  deep_foundations: ["الأساسات العميقة", "خوازيق", "ركائز", "أوتاد"],
  problem_soils: ["التربة ذات المشكلات", "انتفاخ", "انهيار", "سبخ", "تميّع", "تميع"],
  excavation_fill: ["مواد الحفر", "الردم", "صلاحية الردم", "ملائمة الردم", "ملاءمة الردم"],
  disposal: ["رمي النفايات", "التخلص من النفايات", "مواقع الطمر", "مخلفات الحفر"],
};

export const GEOTECH_CHECKLIST: ChecklistItem[] = [
  { id: "site_map", labelAr: "خريطة الموقع", hintAr: "أضف كتلة صورة للخريطة، أو صفها في نصّ حر." },
  { id: "climate", labelAr: "الظروف المناخية", hintAr: "فقرة في نصّ حر تصف مناخ الموقع." },
  { id: "topography", labelAr: "التضاريس", hintAr: "فقرة تصف طبوغرافيا الموقع ومناسيبه." },
  { id: "geology", labelAr: "الجيولوجيا", hintAr: "فقرة عن التكوين الجيولوجي للمنطقة." },
  { id: "sample_log", labelAr: "سجل العينات", hintAr: "سجلّ الجسّة بطبقاته، أو جدول يدوي بالعينات وأعماقها." },
  { id: "borehole_map", labelAr: "خريطة بأماكن الجسّات", hintAr: "كتلة صورة لمخطط توزيع الجسّات." },
  { id: "test_records", labelAr: "سجلات الاختبارات", hintAr: "أضف كتل «نتائج الاختبار» أو «جدول ملخّص الاختبارات»." },
  { id: "water_table", labelAr: "منسوب المياه الجوفية", hintAr: "يُرصد من سجلّ الجسّة عند تعبئة منسوب المياه." },
  { id: "test_summary", labelAr: "وصف موجز للاختبارات المعملية والحقلية", hintAr: "كتلة «الشروحات والمعادلات» أو فقرة وصفية." },
  { id: "settlement", labelAr: "الهبوط المتوقع الكلي والمتفاوت", hintAr: "يُرصد من كتلة قدرة التحمّل عند إدخال الهبوط، أو من نصّ." },
  { id: "footings", labelAr: "معلومات عن القواعد والحصائر", hintAr: "فقرة ضمن كتلة قدرة التحمّل والتوصيات." },
  { id: "foundation_reco", labelAr: "توصيات نوع الأساس ومعايير التصميم", hintAr: "املأ كتلة «قدرة التحمّل والتوصيات»." },
  { id: "deep_foundations", labelAr: "معلومات عن الأساسات العميقة", hintAr: "فقرة عن الخوازيق/الركائز أو نفي الحاجة إليها." },
  { id: "problem_soils", labelAr: "أحكام التصميم على التربة ذات المشكلات", hintAr: "كتلة «تنبيهات التربة الخاصة» أو فقرة عن الانتفاخية/الانهيارية/السبخة." },
  { id: "excavation_fill", labelAr: "خصائص مواد الحفر وملاءمتها في الردم", hintAr: "فقرة عن صلاحية المواد المستخرجة لإعادة الردم." },
  { id: "disposal", labelAr: "المواقع الموصى بها لرمي النفايات", hintAr: "فقرة بتوصية مواقع التخلّص من مخلفات الحفر." },
];

/** نصّ مسطّح من مستند Tiptap (عقد متداخلة). */
function tiptapText(doc: unknown): string {
  const out: string[] = [];
  const walk = (n: unknown) => {
    if (!n || typeof n !== "object") return;
    const node = n as { text?: unknown; content?: unknown[] };
    if (typeof node.text === "string") out.push(node.text);
    if (Array.isArray(node.content)) for (const c of node.content) walk(c);
  };
  walk(doc);
  return out.join(" ");
}

/** كل النصّ الحرّ في التقرير (عناوين، فقرات، استنتاج، توصيات، جداول يدوية، تعليقات الصور). */
function freeText(blocks: Block[]): string {
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading": parts.push(b.textAr); break;
      case "richtext": parts.push(tiptapText(b.doc)); break;
      case "conclusion": parts.push(tiptapText(b.doc)); break;
      case "bearing_foundation": parts.push(tiptapText(b.doc), b.presumptive?.note ?? ""); break;
      case "cover": parts.push(b.titleAr ?? ""); break;
      case "image": parts.push(b.captionAr ?? ""); break;
      case "manual_data_table": parts.push(b.headers.join(" "), b.rows.flat().join(" ")); break;
      case "special_soils": parts.push(b.notesAr ?? ""); break;
      case "borehole_log":
        parts.push(b.titleAr ?? "", b.strata.map((s) => s.descriptionAr).join(" "));
        break;
      default: break;
    }
  }
  return parts.join(" ");
}

/**
 * قيّم اكتمال تقرير دراسة تربة مقابل قائمة §٢٫٦. نقيّة — لا شبكة ولا قاعدة بيانات.
 * العنصر «مرصود» إمّا ببنية كتلة تقابله، أو بورود لفظ دالّ عليه في النصّ الحر.
 */
export function evaluateGeotechChecklist(blocks: Block[]): ChecklistResult[] {
  const types = new Set(blocks.map((b) => b.type));
  const text = freeText(blocks);
  const mentions = (id: string) => (KEYWORDS[id] ?? []).some((k) => text.includes(k));

  const hasStrata = blocks.some((b) => b.type === "borehole_log" && b.strata.length > 0);
  const hasWaterTable = blocks.some((b) => b.type === "borehole_log" && b.waterTableM != null);
  const hasSettlement = blocks.some((b) => b.type === "bearing_foundation" && b.presumptive?.settlementMm != null);
  const hasBearingDoc = blocks.some(
    (b) => b.type === "bearing_foundation" && (tiptapText(b.doc).trim().length > 0 || b.presumptive?.bearingKpa != null),
  );

  const structural: Record<string, { ok: boolean; evidenceAr: string }> = {
    site_map: { ok: types.has("image"), evidenceAr: "كتلة صورة" },
    borehole_map: { ok: types.has("image"), evidenceAr: "كتلة صورة" },
    sample_log: { ok: hasStrata || types.has("manual_data_table"), evidenceAr: hasStrata ? "سجلّ الجسّة" : "جدول يدوي" },
    test_records: { ok: types.has("test_results") || types.has("summary_table"), evidenceAr: "كتل نتائج الاختبارات" },
    water_table: { ok: hasWaterTable, evidenceAr: "منسوب المياه في سجلّ الجسّة" },
    test_summary: { ok: types.has("method_equation"), evidenceAr: "كتلة الشروحات والمعادلات" },
    settlement: { ok: hasSettlement, evidenceAr: "الهبوط في كتلة قدرة التحمّل" },
    foundation_reco: { ok: hasBearingDoc, evidenceAr: "كتلة قدرة التحمّل والتوصيات" },
    problem_soils: { ok: types.has("special_soils"), evidenceAr: "كتلة تنبيهات التربة الخاصة" },
  };

  return GEOTECH_CHECKLIST.map((item) => {
    const s = structural[item.id];
    if (s?.ok) return { ...item, present: true, evidenceAr: s.evidenceAr };
    if (mentions(item.id)) return { ...item, present: true, evidenceAr: "نصّ التقرير" };
    return { ...item, present: false, evidenceAr: null };
  });
}

/** ملخّص رقمي للعرض. */
export function checklistScore(results: ChecklistResult[]): { present: number; total: number } {
  return { present: results.filter((r) => r.present).length, total: results.length };
}

import { BLOCK_DEFS, blockTestIds, type Block, type BlockType, type ReportContent } from "./blocks";
import { tiptapHasContent } from "./sanitize-core";

/**
 * ‏**كتلةٌ تُطبَع فراغًا** — ولا تقول شيئًا.
 *
 * ‏قِيس على وثيقةٍ حقيقية لا افتُرض: تقرير `JPR-RPT-2026-00019` على بيئة الاختبار فُتح
 * ‏وقِيست ارتفاعاتُ كتلِه، فإذا **ستٌّ من إحدى عشرة كتلة ارتفاعُها صفر** — لا نصّ ولا
 * ‏رسالة ولا أثر. وثلاثةٌ من العناوين الباقية تَعِد بقسمٍ لا يأتي: «نتائج الاختبارات
 * ‏المخبرية والحقلية» يليه فراغ، ثم «قدرة التحمّل والتوصيات الإنشائية» يليه فراغ.
 * ‏وعلى الإنتاج تقريرٌ فيه كتلة «سجلّ الجسّة» بلا طبقةٍ واحدة.
 *
 * ‏والمصدرُ بنيويّ: القالبُ المبذور يضع كتلًا **فارغةً بقصد** لتُملأ (سجلّ الجسّة ·
 * ‏قدرة التحمّل · الاستنتاج · النصّ الحر)، والعارضُ يعيد `null` للفارغة منها — وهو
 * ‏صحيحٌ للمسودّة. لكن لا شيء بين المسودّة والاعتماد يقول: «هذه لن تُطبع». فتُعتمد
 * ‏الوثيقة وتُشهَّد وتُسلَّم وفيها عنوانُ قسمٍ خالٍ.
 *
 * ‏وهو صنفُ العطب نفسه الذي أسقط أربعةَ مخطّطات: `[]` ⇐ `""` ⇐ لا شيء، بلا رسالة.
 * ‏والقاعدةُ المكتوبة عندنا «لا تُفرَّغ وثيقةٌ رسمية بصمت» كانت مكتوبةً ولا حارس لها.
 *
 * ‏**ما لا يُدَّعى هنا:** هذا فحصٌ **على المحتوى وحده**. كتلةٌ مرتبطةٌ بفحصٍ تعذّر حسابه
 * ‏تطبع رسالةَ خطأٍ ظاهرة (لا فراغًا) فلا تُعدّ صامتة؛ وصورةٌ مسارُها مكتوبٌ وملفُّها
 * ‏محذوفٌ من التخزين لا يكشفها هذا الفحص — يكشفها العرضُ نفسه.
 */

export type SilentBlock = {
  id: string;
  type: BlockType;
  labelAr: string;
  /** ‏لماذا لن تُطبع — بعبارةٍ تقول للمهندس ما يفعله. */
  whyAr: string;
};

const LABEL = new Map(BLOCK_DEFS.map((d) => [d.type, d.labelAr] as const));

/** ‏هل في المحتوى كتلةٌ مرتبطةٌ بفحص؟ عليها يتوقّف ظهورُ «الأكواد المرجعية» تلقائيًّا. */
function hasAnyTest(content: ReportContent): boolean {
  return content.blocks.some((b) => blockTestIds(b).length > 0);
}

/** ‏سببُ الصمت، أو `null` إن كانت الكتلة ستُطبع. */
function whySilent(b: Block, content: ReportContent): string | null {
  switch (b.type) {
    case "heading":
      return !b.textAr.trim() && !b.textEn?.trim() ? "عنوانٌ بلا نصّ" : null;
    case "richtext":
      return tiptapHasContent(b.doc) ? null : "نصٌّ حرٌّ فارغ — اكتب فيه أو احذفه";
    case "conclusion":
      return tiptapHasContent(b.doc) || b.passed != null
        ? null
        : "الاستنتاج فارغ ولا حكمَ مطابقةٍ فيه — اكتب التوصية أو احذف الكتلة";
    case "bearing_foundation": {
      const p = b.presumptive;
      const hasP = !!p && (p.bearingKpa != null || p.settlementMm != null || !!p.note?.trim());
      return tiptapHasContent(b.doc) || hasP ? null : "قدرة التحمّل بلا نصٍّ ولا قيم";
    }
    case "borehole_log":
      return b.strata.length || b.waterTableM != null
        ? null
        : "سجلّ الجسّة بلا طبقاتٍ ولا منسوب مياه";
    case "manual_data_table":
      return b.rows.length && b.rows.some((r) => r.some((c) => c.trim()))
        ? null
        : "جدولٌ يدويّ بلا خليّةٍ مملوءة";
    case "custom_chart":
      return b.categories.length && b.series.length
        ? null
        : "رسمٌ مخصّص بلا فئاتٍ أو بلا سلسلة بيانات";
    case "image":
      return b.path.trim() ? null : "صورةٌ بلا ملفّ مرفوع";
    case "summary_table":
      return b.test_ids.length ? null : "جدول الملخّص بلا اختبارٍ مرتبط";
    case "equipment_used":
      return b.test_ids.length ? null : "الأجهزة المستخدمة بلا اختبارٍ مرتبط";
    case "special_soils":
      // ‏تطبع «لا توجد تنبيهات» متى ارتبطت بفحص — فالصمتُ حين لا ارتباط أصلًا.
      return b.test_ids.length ? null : "تنبيهات التربة بلا اختبارٍ مرتبط";
    case "references":
      return b.items.length || hasAnyTest(content)
        ? null
        : "الأكواد المرجعية بلا مصدر — لا كتلةَ اختبارٍ في التقرير ولا مراجعَ مكتوبة";
    default:
      // cover · page_break · signatures · qr_serial · test_results · test_chart ·
      // classification · method_equation — تطبع دائمًا، أو تطبع رسالةَ خطأٍ ظاهرة.
      return null;
  }
}

export function silentBlocks(content: ReportContent): SilentBlock[] {
  const out: SilentBlock[] = [];
  for (const b of content.blocks) {
    const why = whySilent(b, content);
    if (why) out.push({ id: b.id, type: b.type, labelAr: LABEL.get(b.type) ?? b.type, whyAr: why });
  }
  return out;
}

/**
 * ‏**عنوانٌ يَعِد بقسمٍ لا يأتي.** أشدُّ من الكتلة الصامتة أثرًا: القارئ يرى الوعدَ
 * ‏والفراغ تحته. يُعدُّ العنوانُ يتيمًا حين لا تُطبع بينه وبين العنوان التالي كتلةٌ
 * ‏واحدة (وفاصلُ الصفحة لا يُعدّ محتوًى).
 */
export function orphanHeadings(content: ReportContent): { id: string; textAr: string }[] {
  const out: { id: string; textAr: string }[] = [];
  const silent = new Set(silentBlocks(content).map((s) => s.id));
  const blocks = content.blocks;
  for (let i = 0; i < blocks.length; i++) {
    const h = blocks[i];
    if (h.type !== "heading" || silent.has(h.id)) continue;
    let printed = false;
    for (let j = i + 1; j < blocks.length; j++) {
      const n = blocks[j];
      /*
       * ‏**العنوانُ الأعمق محتوى، لا نهايةُ القسم.** كان أيُّ عنوانٍ يقطع المسح، فعنوانٌ
       * ‏من المستوى الثاني تحته عناوينُ فرعية مملوءة يُعدّ يتيمًا — ثمّ **يُحذف** عند
       * ‏الاعتماد. القالبُ المبذور لا يضع عنوانين متجاورين، فالحالة لا تظهر إلّا في
       * ‏دراسةٍ يبنيها المهندس بيده — وهي أوّلُ ما يصطدم بها.
       */
      if (n.type === "heading" && n.level <= h.level) break;
      if (n.type === "heading") continue;
      if (n.type === "page_break") continue;
      if (!silent.has(n.id)) { printed = true; break; }
    }
    if (!printed) out.push({ id: h.id, textAr: h.textAr.trim() || h.textEn?.trim() || "عنوان" });
  }
  return out;
}

/**
 * ‏**تشذيبُ ما لا يُطبع، عند الاعتماد — لا منعُ الاعتماد.**
 *
 * ‏كان هذا الملفّ يمنع، فوقعتُ في العطب نفسه الذي وثّقتُه في
 * ‏`project-calibration-at-test-date`: **البوابةُ تطلب ما زرعَه النظامُ بنفسه.** قالبُ
 * ‏«تقرير اختبار» يزرع `conclusion` فارغةً، وقالبُ الدراسة يزرع معها `richtext`
 * ‏و`borehole_log` و`bearing_foundation` — كلُّها فارغةٌ بقصد لتُملأ. فأوّلُ اعتمادٍ
 * ‏يجرّبه م. حمزة كان سيُقابَل برفضٍ يعدّد ستّ كتل. وأمرُه القائم: «خلي التجربة سهلة…
 * ‏flexable ومريحة وغير معقدة».
 *
 * ‏فالقاعدة: ما لا يُطبع **يُحذف** من الوثيقة عند الاعتماد، ويُقيَّد بالاسم في سجلّ
 * ‏التدقيق. الوثيقةُ المطبوعة لا تتغيّر حرفًا — المحذوفُ كان يخرج فراغًا أصلًا —
 * ‏والعنوانُ الذي يبقى بلا قسمٍ بعد الحذف يُحذف معه، فلا تُسلَّم ورقةٌ تَعِد بقسمٍ لا
 * ‏يأتي. والتنبيه قبل ذلك في صفحة التقرير، فلا يقع الحذف مفاجأةً.
 */
export type PruneResult = { blocks: Block[]; removedAr: string[] };

export function pruneSilent(content: ReportContent): PruneResult {
  const removedAr: string[] = [];
  const silent = silentBlocks(content);
  const drop = new Set(silent.map((s) => s.id));
  for (const s of silent) removedAr.push(`«${s.labelAr}» — ${s.whyAr}`);

  // ‏العناوين تُحسب **بعد** الحذف: قسمٌ كلُّ ما تحته صامتٌ يصير عنوانًا وحيدًا.
  const afterBlocks = content.blocks.filter((b) => !drop.has(b.id));
  for (const o of orphanHeadings({ blocks: afterBlocks })) {
    drop.add(o.id);
    removedAr.push(`عنوان «${o.textAr}» — لا محتوى تحته`);
  }

  return { blocks: content.blocks.filter((b) => !drop.has(b.id)), removedAr };
}

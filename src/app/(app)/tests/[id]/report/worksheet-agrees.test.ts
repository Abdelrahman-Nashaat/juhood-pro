import { describe, it, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TestWorksheet } from "./worksheet-registry";
import { runTestCalc } from "@/lib/tests/run";
import type { WorksheetCtx } from "./worksheet-kit";
import { KNOWN_FIXTURES } from "@/lib/tests/known-fixtures";

/**
 * ‏**الكشفُ لا يناقض جدولَ النتائج المعتمدة تحته.**
 *
 * ‏الوثيقة الواحدة تحمل الرقم مرّتين: مرّةً في إطار الكشف (بدقّة تبليغٍ تُشبه ورقة
 * ‏المالك) ومرّةً في «النتائج المعتمدة» كما أخرجَتها وحدةُ الحساب. فإن كانت دقّةُ
 * ‏الكشف أخشنَ من أن تحمل الرقم، خرج على الورقة **رقمان مختلفان للكمّية نفسها**.
 *
 * ‏وقع فعلًا: «WATER-SOLUBLE CHLORIDE (%) = 0.1» فوق «الكلوريدات الذائبة 0.15٪».
 * ‏والأخطر أنّ عتبات فئة التعرّض الكبريتي في `ACI 318-19 Table 19.3.1.1` بخانتين،
 * ‏فرقمٌ بخانةٍ واحدة يقع على الحدّ.
 *
 * ‏والفحصُ هنا يُصيِّر الكشف فعلًا ويقرأ أرقامه، ثم يشترط لكلّ حقلٍ **معتمَد** أن يكون
 * ‏المطبوعُ في الكشف **مساويًا له أو تقريبًا صحيحًا له** — لا اقتطاعًا يُغيّر القيمة.
 */

const CTX: WorksheetCtx = {
  clientName: "عميل الاختبار", projectName: "مشروع الاختبار", location: "موقع", description: "وصف",
  sampleCode: "JPR-S-TEST", performedDate: "2026-08-28", testNo: "1", standard: null, passed: null,
};

/** ‏كلُّ عددٍ عشريّ في نصّ الكشف. */
function numbersIn(html: string): number[] {
  const text = html.replace(/<[^>]+>/g, " ");
  return [...new Set((text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number))].filter(Number.isFinite);
}

describe("الكشف المطبوع لا يناقض النتائج المعتمدة", () => {
  for (const [key, fx] of Object.entries(KNOWN_FIXTURES)) {
    const raw = fx.raw;
    it(`${key}: كلُّ حقلٍ معتمَد يظهر على الكشف بقيمته أو بتقريبٍ صحيحٍ لها`, () => {
      const run = runTestCalc(key, raw);
      expect(run.ok, `${key}: تعذّر الحساب`).toBe(true);
      if (!run.ok) return;

      const html = renderToStaticMarkup(
        createElement(TestWorksheet, {
          testKey: key,
          summary: run.result.summary as Record<string, unknown>,
          raw: raw as Record<string, unknown>,
          ctx: CTX,
        }),
      );
      expect(html.length, `${key}: الكشف لم يُصيَّر`).toBeGreaterThan(200);

      /*
       * ‏**والحقلُ النصّيُّ المعتمَد يجب أن يظهر بنصّه.** الأرقامُ وحدَها لا تكفي مقياسًا:
       * ‏كشفُ أتربرغ كان يقرأ `s(summary.uscs)`، و`summary.uscs` كائنٌ لا سلسلة، فكان
       * ‏صفَّا «USCS CLASSIFICATION» و«AASHTO CLASSIFICATION» **يسقطان دائمًا بصمت** —
       * ‏وهو نفسُه طلبُ المالك رقم ٢٠. اختباراتُ محرّك التصنيف المرجعية كانت خضراء طوال
       * ‏ذلك، لأنّها تسأل المحرّك ولا تنظر في الورقة.
       *
       * ‏والحقولُ النصّيةُ المعتمَدة قليلةٌ ومقصودةُ الظهور (رمزُ USCS، مجموعةُ AASHTO،
       * ‏فئةُ التعرّض الكبريتيّ) — فالشرطُ هنا مطلقٌ بلا استثناء، بخلاف الأرقام.
       */
      const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
      for (const f of run.result.fields) {
        if (!f.certified || typeof f.value !== "string") continue;
        expect(
          text.includes(f.value),
          `${key}/${f.key}: القيمة المعتمدة «${f.value}» لا تظهر على الكشف المطبوع`,
        ).toBe(true);
      }

      const printed = numbersIn(html);
      for (const f of run.result.fields) {
        if (!f.certified || typeof f.value !== "number") continue;
        const want: number = f.value;
        /*
         * ‏الكشفُ لا يُلزَم بإظهار كلّ حقل. والقاعدة المقيسة هنا **ليست قربًا**:
         * ‏إن لم تكن القيمة المعتمدة نفسُها مطبوعةً، **وكان مطبوعًا تقريبٌ أقصرُ
         * ‏منها**، فذلك هو العيب بعينه — الكمّية نفسها بدقّتين على ورقةٍ واحدة.
         *
         * ‏وجرّبتُ قبلها «أقربُ رقمٍ في نطاق عُشر القيمة» فأعطى **إنذارًا كاذبًا**:
         * ‏الهبوطُ المرن 8.13 قُورن بالحمل المصحَّح 8.28 وهما كمّيتان مختلفتان.
         * ‏مقياسٌ مبنيٌّ على الجوار يخطئ في الاتجاهين — والاشتقاقُ من القيمة نفسها
         * ‏لا يخطئ.
         */
        if (printed.some((p) => Math.abs(p - want) < 1e-9)) continue;
        // ‏من خانةٍ واحدة فصاعدًا، ولا يُعتدّ بصفر: `(0.144).toFixed(0) === "0"`
        // ‏والصفرُ مطبوعٌ على كشف المناخل (فتحةُ الوعاء) — مصادفةٌ لا اشتقاق.
        for (let k = 1; k <= 4; k++) {
          const shorter = Number(want.toFixed(k));
          if (shorter === 0 && want !== 0) continue;
          if (Math.abs(shorter - want) < 1e-9) break; // ‏وصلنا دقّتها الكاملة
          const hit = printed.find((p) => Math.abs(p - shorter) < 1e-9);
          expect(
            hit == null,
            `${key}/${f.key}: المعتمد ${want} ولا يظهر على الكشف — والمطبوع ${hit} تقريبٌ أخشنُ له`,
          ).toBe(true);
        }
      }
    });
  }
});

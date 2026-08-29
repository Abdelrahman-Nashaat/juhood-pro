import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";

/**
 * ‏**«اليوم» في التطبيق يُشتقّ من `riyadhTodayIso` — لا من ساعة الخادم.**
 *
 * ‏خادمُ Vercel يعمل بـUTC والمختبر في الدمّام (UTC+3)، فبين ٠٠:٠٠ و٠٣:٠٠ بالرياض
 * ‏يكون يومُ الخادم **أمس**. وقد أُصلح نصفُ العيب في القاعدة (هجرة `0034`)، وبقي
 * ‏نصفُه في التطبيق ثلاثةَ التزامات — وهذه المواضع ما كان يبقى منه:
 *
 *   • «طلبات هذا الشهر» في لوحة التحكّم: `now.getMonth()` شهرُ UTC.
 *   • أعمدةُ الطلبات والتقارير: `created_at.slice(0, 7)` شهرُ UTC.
 *   • مهمّةُ المواعيد المجدولة: `today` يومُ UTC ⇒ طلبٌ يستحقّ اليوم لا يُنبَّه عليه.
 *   • تواريخُ افتراضية في نماذج العميل: ساعةُ الجهاز، وجهازٌ على UTC يُدخل يومًا آخر.
 *
 * ‏والفحصُ نصّيّ لأنّ العيب **صامتٌ في كل حالة**: رقمٌ أقلّ بواحد، أو تنبيهٌ لا يخرج.
 * ‏لا شيء يحمرّ، فلا يُمسك إلّا بمنع الصيغة نفسِها من العودة.
 *
 * ‏**وحدُّه المعلَن — صنفٌ لا يراه:** تحويلٌ **صحيحٌ** أُلحقت به إزاحةٌ خاطئة. وقع فعلًا:
 * `${riyadhMonthStartIso(5)}T00:00:00Z` ‏— يومٌ بتقويم الرياض ثمّ `Z`، فيصير الثالثة
 * ‏فجرًا بالرياض وتسقط أوّلُ ثلاث ساعاتٍ من أقدم شهرٍ في نافذة الرسم. المطابقةُ هنا
 * ‏تنظر في **مصدر** اليوم لا في المنطقة المُلحقة به. والحارسُ الوحيد لهذا الصنف هو أن
 * ‏يُقرَأ السطر: كلُّ نصٍّ زمنيٍّ يُبنى من يوم رياضٍ يحمل `+03:00` لا `Z`.
 */

const ROOT = resolve(process.cwd(), "src");

/**
 * ‏المصادرُ المسموح لها بتحويل الساعة إلى يوم — وهي الموضعُ الذي يُعرَّف فيه «اليوم».
 * ‏استثناءٌ بالاسم، مكتوبٌ سببُه، لا نمطٌ فضفاض يبتلع الغد.
 */
const ALLOWED = new Set([
  // ‏`riyadhTodayIso` و`riyadhMonthStartIso` و`riyadhMonthKey` تُعرَّف هنا.
  "lib/utils.ts",
]);

/*
 * ‏**المقياس: ساعةٌ خامٌ تُحوَّل إلى يومٍ أو شهرٍ أو سنة** — لا مجرّد قراءة ساعة.
 *
 * ‏وصيغتي الأولى منعت `toISOString().slice(0, 10)` مطلقًا فأعطت **إنذارين كاذبين**:
 * ‏`parsed.toISOString().slice(0, 10) !== value` في `actions/tests.ts` تتحقّق من أنّ
 * ‏تاريخًا **مُدخَلًا** موجودٌ في التقويم؛ و`d(start)` في نموذج المدى تقصّ يومًا من
 * ‏تاريخٍ بُني من `riyadhTodayIso()` أصلًا. وكلاهما سليمٌ تمامًا.
 *
 * ‏**وإنذارٌ كاذب يُطفئ الفحص.** فالشرط صار على **المصدر**: `new Date()` بلا وسيط أو
 * ‏`Date.now()` ثمّ قصٌّ ليومٍ أو شهر — ومَلفٌّ يُمسك الساعة في متغيّر ثمّ يقرأ منها
 * ‏أجزاءَ التقويم. والسبعةَ عشرَ موضعًا الباقية تقرأ الساعة **طابعَ وقتٍ كاملًا**
 * ‏(`toISOString()` بلا قصّ) وهو لحظةٌ مطلقة لا تتأثّر بمنطقة.
 */
const CLOCK_TO_DAY: [RegExp, string][] = [
  [
    /(?:new Date\(\)|new Date\(Date\.now\(\)[^)]*\))\s*\.toISOString\(\)\s*\.slice\(\s*0\s*,\s*(?:10|7)\s*\)/,
    "يومٌ من ساعة الخادم — استعمل riyadhTodayIso()",
  ],
  [
    /new Date\(\)\s*\.get(?:Month|FullYear|Date)\(\)/,
    "جزءٌ تقويميٌّ من ساعة الخادم — استعمل riyadhMonthStartIso()",
  ],
  [
    /created_at[^\n]*\.slice\(\s*0\s*,\s*7\s*\)/,
    "شهرُ سجلٍّ بتوقيت UTC — استعمل riyadhMonthKey()",
  ],
];

/** ‏ومَلفٌّ يُمسك الساعة ثمّ يقرأ أجزاءَ التقويم منها — وهي صيغةُ لوحة التحكّم القديمة. */
const HOLDS_CLOCK = /=\s*new Date\(\)\s*;/;
const READS_PARTS = /\.get(?:Month|FullYear|Date)\(\)/;

/** ‏التعليقاتُ تُنزَع: شرحُ العيب ليس العيب — وشرحُ هذا الملفّ يذكر الصيغ كلَّها. */
function stripTs(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

describe("حدُّ اليوم في التطبيق — تقويم الرياض", () => {
  const files = walk(ROOT);

  it("‏المصادر مقروءةٌ فعلًا — لا فحصَ على شجرةٍ فارغة", () => {
    expect(files.length).toBeGreaterThan(200);
  });

  it("‏لا موضعَ خارج المسموح يشتقّ يومًا من ساعة الخادم", () => {
    const faults: string[] = [];
    for (const f of files) {
      const rel = relative(ROOT, f).split(sep).join("/");
      if (ALLOWED.has(rel)) continue;
      const src = stripTs(readFileSync(f, "utf8"));
      for (const [re, why] of CLOCK_TO_DAY) {
        if (re.test(src)) faults.push(`${rel}: ${why}`);
      }
      if (HOLDS_CLOCK.test(src) && READS_PARTS.test(src)) {
        faults.push(`${rel}: يُمسك الساعة ثم يقرأ أجزاء التقويم منها — اشتقّها من riyadhTodayIso()`);
      }
    }
    expect(faults, faults.join("\n")).toEqual([]);
  });
});

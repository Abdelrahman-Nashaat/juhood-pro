import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runTestCalc } from "@/lib/tests/run";
import { KNOWN_FIXTURES } from "@/lib/tests/known-fixtures";

/**
 * ‏**حارسُ القراءة يجب أن يوافق نوعَ ما يقرأ — وإلّا حذف الحقلَ بلا صوت.**
 *
 * ‏كتب كشفُ حدود أتربرغ `s(summary.uscs)`، و`s()` تُرجع `null` لأيّ كائن،
 * ‏و`summary.uscs` كائنٌ `{ symbol, nameAr }`. فسقط الشرطُ دائمًا و**لم يُطبع صفَّا
 * ‏التصنيف قطّ** — وهو طلبُ المالك رقم ٢٠ بعينه. لا خطأ في الطرفية، ولا فراغٌ في
 * ‏مكانه: الصفُّ يُحذف كأنّه لم يُطلب.
 *
 * ‏ولا يكفي أن يُصلَح موضعُه: نفسُ الخطأ ممكنٌ في كلّ حقلٍ من عشرات الحقول. فهذا
 * ‏الفحصُ يقابل **نوعَ القيمة وقت التشغيل** (من تشغيل وحدات الحساب على بيانات
 * ‏«الجواب المعروف») بـ**الحارس المكتوب في مصدر الكشف** — ويسقط عند أوّل تنافر.
 *
 * ‏والشرطُ في اتجاهٍ واحد: حقلٌ لا تُخرجه البيانة (`undefined`) لا يُحكَم عليه، لأنّ
 * ‏غيابَه هنا قد يكون فرعًا آخر من فروع الوحدة لا عيبًا.
 */

const DIR = __dirname;
const SOURCES = readdirSync(DIR)
  .filter((f) => f.endsWith(".tsx"))
  .map((f) => ({ file: f, text: stripComments(readFileSync(join(DIR, f), "utf8")) }));

/*
 * ‏التعليقات تُنزع قبل المطابقة: أوّل تشغيلٍ لهذا الفحص أمسك `s(summary.uscs)`
 * ‏المكتوبة **داخل شرحِ `sIn`** — وهي وصفُ العيب لا العيب. ولو تُركت
 * ‏لأطفأنا فحصًا يعمل لأجل تعليق، أو لحذفنا التعليق الذي يشرح لماذا وُضِع.
 */
function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/\/\/[^\n]*/g, " ");
}

/** ‏`s(summary.x)` و`n(summary.x)` كما هي مكتوبةٌ في المصدر. */
function guardedReads(): { file: string; guard: "s" | "n"; key: string }[] {
  const out: { file: string; guard: "s" | "n"; key: string }[] = [];
  for (const { file, text } of SOURCES) {
    for (const m of text.matchAll(/\b([sn])\(summary\.([A-Za-z_0-9]+)\)/g)) {
      out.push({ file, guard: m[1] as "s" | "n", key: m[2] });
    }
  }
  return out;
}

/** ‏أنواعُ مفاتيح الملخّص وقت التشغيل، من كلّ وحدةِ فحصٍ لها بيانةُ جوابٍ معروف. */
function runtimeTypes(): Map<string, Set<string>> {
  const types = new Map<string, Set<string>>();
  for (const [key, fx] of Object.entries(KNOWN_FIXTURES)) {
    const run = runTestCalc(key, fx.raw);
    expect(run.ok, `${key}: تعذّر الحساب — فالأنواع تُقاس على تسعة كشوف لا ثمانية`).toBe(true);
    if (!run.ok) continue;
    for (const [k, v] of Object.entries(run.result.summary as Record<string, unknown>)) {
      if (v == null) continue; // ‏فرعٌ لم يُسلَك في هذه البيانة — لا حكم
      const t = Array.isArray(v) ? "array" : typeof v;
      if (!types.has(k)) types.set(k, new Set());
      types.get(k)!.add(t);
    }
  }
  return types;
}

describe("حارسُ قراءة الملخّص يوافق نوعَ القيمة", () => {
  const reads = guardedReads();

  it("‏هناك قراءاتٌ محروسة أصلًا — وإلّا فالفحص يمرّ على لا شيء", () => {
    expect(reads.length).toBeGreaterThan(30);
  });

  it("‏لا حارسَ يقرأ نوعًا لا يُرجعه أبدًا", () => {
    const types = runtimeTypes();
    const faults: string[] = [];
    for (const r of reads) {
      const seen = types.get(r.key);
      if (!seen || seen.size === 0) continue; // ‏لا بيانةَ تُخرجه — لا حكم
      const want = r.guard === "s" ? "string" : "number";
      if (!seen.has(want)) {
        faults.push(
          `${r.file}: \`${r.guard}(summary.${r.key})\` — والقيمة ${[...seen].join("/")} لا ${want}؛ ` +
            `الحارسُ يُرجع null فيُحذف الحقل بصمت`,
        );
      }
    }
    expect(faults, faults.join("\n")).toEqual([]);
  });
});

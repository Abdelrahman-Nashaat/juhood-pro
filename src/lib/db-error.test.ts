import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/observability/log", () => ({ logError: () => {} }));

const { arDbError, OWN_MESSAGE_PATTERNS } = await import("./db-error");

/**
 * ‏**كلُّ رسالةٍ نرفعها نحن تصل المستخدمَ مفهومة.**
 *
 * ‏العطب: `arDbError` تمرّر العربيّةَ وتُترجم الرموز، وما بينهما — **رسائلُنا نحن
 * ‏بالإنجليزية** — يسقط إلى «تعذّر تنفيذ العملية — حاول مرة أخرى». وهي إجابةٌ خاطئة
 * ‏مرّتين: لا تسمّي السبب، وتقترح محاولةً لن تُغيّر شيئًا.
 *
 * ‏وقد وقع فعلًا: `unknown entity payments` ظلّت شهورًا تُقرأ «تعذّر تنفيذ العملية»،
 * ‏فبقي خمسةُ أزرارِ حذفٍ معطّلةً بلا اسمٍ للعطب.
 */

const MIGRATIONS = resolve(process.cwd(), "supabase", "migrations");

/**
 * ‏رسائلُ لا تُترجَم بقصد، ولكلٍّ سببُها المكتوب. الاستثناءُ بالاسم لا بنمطٍ فضفاض.
 */
const NOT_TRANSLATED = new Map<string, string>([
  // ‏`42501` لها ترجمةٌ بالرمز أصلًا: «ليست لديك صلاحية لهذا الإجراء».
  ["forbidden", "يُترجَم بالرمز 42501"],
  ["forbidden: review/approval requires the tests.review permission", "يُترجَم بالرمز 42501"],
  ["forbidden: report review/approval requires the reports.approve permission", "يُترجَم بالرمز 42501"],
  ["forbidden: correcting an approved test's performed date requires the tests.review permission", "يُترجَم بالرمز 42501"],
  ["forbidden: changing an approved test's instruments requires the tests.review permission", "يُترجَم بالرمز 42501"],
]);

/** ‏نصوصُ `raise exception '…'` الإنجليزية في كل الهجرات. */
function englishRaises(): string[] {
  const out = new Set<string>();
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql"))) {
    const sql = readFileSync(join(MIGRATIONS, f), "utf8");
    for (const m of sql.matchAll(/raise\s+exception\s+'((?:[^']|'')*)'/gi)) {
      const msg = m[1].replace(/''/g, "'");
      if (!/[؀-ۿ]/.test(msg)) out.add(msg);
    }
  }
  return [...out].sort();
}

describe("ترجمةُ أخطاء القاعدة", () => {
  it("‏الهجرات مقروءة — لا فحصَ على مجموعةٍ فارغة", () => {
    expect(englishRaises().length).toBeGreaterThan(8);
  });

  it("‏كلُّ رسالةٍ إنجليزيّة نرفعها إمّا مترجَمةٌ وإمّا مستثناةٌ بسببٍ مكتوب", () => {
    const orphans = englishRaises().filter((msg) => {
      if (NOT_TRANSLATED.has(msg)) return false;
      return !OWN_MESSAGE_PATTERNS.some((re) => re.test(msg));
    });
    expect(
      orphans,
      `رسائل تصل المستخدم كـ«تعذّر تنفيذ العملية»: ${orphans.join(" | ")}`,
    ).toEqual([]);
  });

  it("‏والترجمةُ تُطبَّق فعلًا — لا مجرّد وجودِ نمط", () => {
    expect(arDbError({ code: "22023", message: "unknown entity payments" })).toContain("خريطة صلاحيات الحذف");
    expect(arDbError({ code: "P0002", message: "certificate not found or not in a revocable (valid) state" })).toContain("أُلغيت");
    // ‏والعربيّةُ تمرّ كما هي، والمجهولُ يبقى عامًّا.
    expect(arDbError({ code: "22023", message: "الفاتورة ملغاة — لا تُسجَّل عليها دفعات ولا أقساط." })).toContain("ملغاة");
    expect(arDbError({ code: "XX000", message: "some internal postgres failure" })).toContain("تعذّر تنفيذ العملية");
  });
});

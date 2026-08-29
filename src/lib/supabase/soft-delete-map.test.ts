import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * ‏**كلُّ كيانٍ يناديه التطبيق للحذف الناعم موجودٌ في خريطة الصلاحيات.**
 *
 * ‏العطب الذي أنشأ هذا الملفّ: `_entity_delete_perm` كانت `case` تُعاد كتابتُها **كاملة**
 * ‏في كل هجرة تُضيف كيانًا — فتُسقط ما أضافته الهجراتُ السابقة بلا أن يشتكي شيء. سقطت
 * `invoices` ‏و`payments` في `0006`، ثمّ أسقطت `0033` أربعًا أخرى. النتيجة: **خمسةُ أزرار
 * ‏حذفٍ حقيقيّة** (فاتورة · دفعة · جهاز · تقرير · طبقةُ جسّة) تُظهر «تعذّر تنفيذ العملية»
 * ‏في كل ضغطة، لأنّ `unknown entity` ليست عربيّة فتسقط إلى الرسالة العامّة.
 *
 * ‏ولم يمسكه شيء: الدالّة سليمةٌ نحويًّا، والسياساتُ سليمة، والمفقود **سطرٌ في `case`**.
 * ‏وهذا فحصٌ نصّيّ لأنّ العيب صامتٌ بطبعه، ولأنّ الطرفين في ملفّين لا يلتقيان: نداءٌ في
 * `src/lib/actions/*.ts` ‏وخريطةٌ في `supabase/migrations/*.sql`.
 */

const ROOT = resolve(process.cwd());
const SRC = join(ROOT, "src");
const MIGRATIONS = join(ROOT, "supabase", "migrations");

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx|mts)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

/** ‏الكياناتُ التي ينادي بها التطبيق `app_soft_delete` فعلًا. */
function entitiesUsedInApp(): Set<string> {
  const used = new Set<string>();
  for (const f of walk(SRC)) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/p_entity:\s*"([a-z_]+)"/g)) used.add(m[1]);
  }
  return used;
}

/** ‏الخريطةُ كما تُبنى من الهجرات بالترتيب — صفوفُ `entity_delete_perms`. */
function entitiesInMigrations(): Set<string> {
  const known = new Set<string>();
  for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(MIGRATIONS, f), "utf8");
    /*
     * ‏الاستخراج **من جملة الإدراج وحدها** لا من الملفّ كلّه. صيغتي الأولى التقطت أيّ
     * ‏زوجٍ `('x','y')` في أيّ هجرة — فكانت المجموعة تمتلئ بأسماءٍ لا علاقة لها،
     * ‏والفحصُ يخضرّ لأنه وجد الاسم في مكانٍ آخر لا لأنّ الخريطة تحويه.
     */
    for (const stmt of sql.matchAll(/insert\s+into\s+public\.entity_delete_perms[\s\S]*?;/gi)) {
      for (const m of stmt[0].matchAll(/\(\s*'([a-z_]+)'\s*,\s*'[a-z_.]+'\s*\)/g)) known.add(m[1]);
    }
  }
  return known;
}

describe("خريطة الحذف الناعم", () => {
  const used = entitiesUsedInApp();
  const known = entitiesInMigrations();

  it("‏الطرفان مقروءان — لا فحصَ على مجموعةٍ فارغة", () => {
    expect(used.size).toBeGreaterThanOrEqual(10);
    expect(known.size).toBeGreaterThanOrEqual(13);
  });

  it("‏لا كيانَ يناديه التطبيق وهو غائبٌ عن الخريطة", () => {
    const missing = [...used].filter((e) => !known.has(e)).sort();
    expect(missing, `كيانات بلا صلاحية حذف — كلّ زرٍّ لها يفشل دائمًا: ${missing.join("، ")}`).toEqual([]);
  });

  /*
   * ‏والشكلُ نفسُه ممنوعٌ أن يعود: `case` تُعاد كتابتها هي آليّةُ الإسقاط. الصفوفُ تُضاف
   * ‏بـ`insert … on conflict`، فالهجرةُ الجديدة لا تملك أن تمسّ ما قبلها.
   */
  it("‏ولا هجرةَ جديدة تُعيد كتابة الخريطة كـcase", () => {
    const offenders: string[] = [];
    for (const f of readdirSync(MIGRATIONS).filter((n) => n.endsWith(".sql")).sort()) {
      if (f < "0036") continue; // ‏السجلُّ التاريخيّ يبقى كما وقع
      const sql = readFileSync(join(MIGRATIONS, f), "utf8");
      if (/create or replace function public\._entity_delete_perm[\s\S]{0,400}?case\s+p_entity/i.test(sql)) {
        offenders.push(f);
      }
    }
    expect(offenders, `أضف صفًّا إلى entity_delete_perms بدل إعادة كتابة الدالّة: ${offenders.join("، ")}`).toEqual([]);
  });
});

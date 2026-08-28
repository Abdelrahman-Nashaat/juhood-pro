import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

/**
 * ‏**لا هجرةَ تُعيد `current_date` — يومُ القاعدة ليس يومَ المختبر.**
 *
 * ‏قاعدةُ المشروع تعمل بـ`UTC` والمختبر في الدمّام (`Asia/Riyadh` = UTC+3 بلا توقيتٍ
 * ‏صيفيّ)، فبين **٠٠:٠٠ و٠٣:٠٠ بالرياض** تكون `current_date` **يومَ أمس**. وكان ذلك
 * ‏افتراضَ أربعة أعمدةٍ ودالّتين: تاريخُ استلام العيّنة، وتاريخُ إصدار الفاتورة،
 * ‏وسنةُ الرقم التسلسليّ، واليومُ الذي تُحكَم عليه صلاحيةُ المعايرة.
 *
 * ‏وقِيس بإدخالٍ فعليّ على قاعدة الاختبار، بجدولٍ مؤقّتٍ يحمل الافتراضين معًا:
 *
 *   old_default (current_date)        ⇒ 2026-08-28
 *   new_default (riyadh_today())      ⇒ 2026-08-29     ← والساعةُ ٠١:٣٩ بالرياض
 *
 * ‏فالعيبُ لم يكن نظريًّا: كان **قائمًا في اللحظة التي قِيس فيها**.
 *
 * ‏وهذا الفحصُ نصّيّ لأنّ الهجرات لا تُشغَّل في `vitest`: يمنع أن تعود العادة في
 * ‏هجرةٍ لاحقة، وهي الطريقة الوحيدة التي يعود بها مثلُ هذا — لا أحد يكتبه عمدًا،
 * ‏بل يُنسَخ من جارِه.
 */

// ‏المسار من جذر المستودع: `vitest` لا يضمّ إلّا `src/**` — والفحص يقرأ مجلّدَ الهجرات.
const DIR = resolve(process.cwd(), "supabase", "migrations");

/**
 * ‏يُنزَع ما **يصف** العيب ويُبقى ما **يفعله**: تعليقاتُ `--` والتعليقُ الكتليّ،
 * ‏**والنصوصُ المقتبَسة** — فـ`comment on function '… current_date …'` توثيقٌ لا استعمال.
 *
 * ‏وجرّبتُ قبلها **استثناء الهجرة المصحِّحة باسمها** فكان خطأً مقيسًا: أعدتُ
 * ‏`current_date` إلى سطرٍ حيٍّ فيها — **فمرّ الفحص أخضر**. استثناءُ ملفٍّ لأجل تعليقٍ
 * ‏فيه يُطفئ الفحصَ عن الملفّ الذي يعنيه أكثر من غيره.
 *
 * ‏وحدُّه المعلَن: SQL ديناميكيٌّ مكتوبٌ داخل نصٍّ لن يُفحَص — ولا وجود له هنا.
 */
function stripSql(src: string): string {
  return src
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/'(?:[^']|'')*'/g, " '' ");
}

/**
 * ‏هجراتٌ سُنّت قبل الإصلاح ولا تُعدَّل بأثرٍ رجعيّ: ملفُّ الهجرة سجلٌّ لما جرى،
 * ‏و`0034` هي التي صحّحت أثرَه. تعديلُ القديم يجعل تاريخَ المخطَّط يكذب.
 */
const BEFORE_FIX = new Set([
  "0002_clients_projects_requests.sql",
  "0003_financials.sql",
  "0006_equipment_calibration_testlinks.sql",
]);

describe("الهجرات — يومُ التقويم هو يومُ الرياض", () => {
  const files = readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

  it("‏الهجرات مقروءةٌ فعلًا — لا فحصَ على مجلَّدٍ فارغ", () => {
    expect(files.length).toBeGreaterThan(30);
  });

  it("‏لا هجرةٍ جديدة تستعمل `current_date` أو `to_char(now(), 'YYYY')`", () => {
    const faults: string[] = [];
    for (const f of files) {
      if (BEFORE_FIX.has(f)) continue;
      const sql = stripSql(readFileSync(join(DIR, f), "utf8"));
      if (/\bcurrent_date\b/i.test(sql)) faults.push(`${f}: \`current_date\` — استعمل \`public.riyadh_today()\``);
      if (/to_char\s*\(\s*now\s*\(\s*\)/i.test(sql)) {
        faults.push(`${f}: \`to_char(now(), …)\` — الوقتُ UTC، فاشتقّ اليوم من \`public.riyadh_today()\``);
      }
    }
    expect(faults, faults.join("\n")).toEqual([]);
  });

  it("‏الهجرةُ المصحِّحة موجودةٌ وتُعرّف الدالّة", () => {
    const fix = files.find((f) => f.includes("riyadh_calendar_day"));
    expect(fix, "هجرةُ يوم الرياض مفقودة — عادت الافتراضات إلى UTC").toBeTruthy();
    // ‏مسافاتُ المحاذاة ليست من المعنى — تُطوى قبل المطابقة.
    const sql = readFileSync(join(DIR, fix!), "utf8").replace(/[ 	]+/g, " ");
    expect(sql).toContain("create or replace function public.riyadh_today()");
    // ‏كلُّ موضعٍ عُلم أنّه كان يستعمل يومَ UTC مذكورٌ هنا بالاسم.
    for (const col of [
      ["service_requests", "received_date"],
      ["samples", "received_date"],
      ["invoices", "issue_date"],
      ["installment_plans", "start_date"],
    ]) {
      expect(
        sql,
        `الهجرة لا تُحوّل ${col[0]}.${col[1]} إلى riyadh_today()`,
      ).toContain(`public.${col[0]} alter column ${col[1]} set default public.riyadh_today();`);
    }
    for (const sig of [
      "equipment_calibration_ok(p_equipment_id uuid, p_on date default public.riyadh_today())",
      "gen_installments(p_invoice uuid, p_count int, p_start date default public.riyadh_today(),",
    ]) {
      expect(sql, `افتراضُ اليوم لم يُصحَّح في: ${sig}`).toContain(sig);
    }
    expect(sql, "gen_serial_year لا يشتقّ السنة من يوم الرياض").toContain(
      "to_char(public.riyadh_today(),'YYYY')",
    );
  });
});

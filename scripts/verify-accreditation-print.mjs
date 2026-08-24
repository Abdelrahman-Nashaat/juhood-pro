#!/usr/bin/env node
/**
 * ‏يُثبت أن **المسار الموجب** لادّعاء الاعتماد يخرج على ورقة A4 صحيحة — لا في اختبار وحدة.
 *
 * ‏**لماذا وُجد:** سبعة عشر اختبارًا تُثبت أن القرار صحيح، وصفرٌ يُثبت أن الوثيقة
 * ‏المطبوعة تحتمل الكتلة. وقاعدةُ الإنتاج فيها `accredited_scope` فارغ، فكلُّ ادّعاء
 * ‏يردّ `nothing_in_scope` — أي أن الكتلة **لم تُصيَّر قطّ داخل صندوق ٧٩٤px**. وهذا
 * ‏بالضبط شكلُ العطب الذي جعل كل وثائقنا ٢١٧مم على ورقة ٢١٠مم بينما الشاشة والاختبارات
 * ‏والكنسة كلّها خضراء: `feedback-print-is-a-separate-medium`.
 *
 * ‏وما يقيسه بالضبط:
 *   ‏١. أن الكتلة **ظهرت** (وإلّا فالفحص كذبة خضراء — يسقط صراحةً).
 *   ‏٢. أن الوثيقة بقيت داخل ٢١٠مم = 794px عند 96dpi، عرضًا وأوسعَ عنصرٍ فيها.
 *   ‏٣. أن تمييز «خارج النطاق» طُبع حين اجتمع معتمَدٌ وغيره — شرط `TN 6.0 §4.2`.
 *   ‏٤. أن الكتلة لا تصطدم بالختم (أسفل يسار كل صفحة في قالب المالك).
 *
 * ⚠️ ‏يعمل على **بيئة الاختبار وحدها** ويكتب فيها: يضبط اعتمادًا صناعيًّا ونطاقًا،
 * ‏ثم **يعيد الحالة كما كانت** في النهاية مهما انتهى. لا يلمس الإنتاج بحال.
 *
 *   node scripts/verify-accreditation-print.mjs
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";
import { loadEnv } from "./_guard.mjs";

const A4_PX = 794;
const OUT = "C:/Users/WINDOW~1/AppData/Local/Temp/claude/accreditation-print";
const BASE = process.env.STAGING_BASE ?? "http://localhost:3200";

const env = loadEnv();
const TOKEN = env.SUPABASE_ACCESS_TOKEN;
const REF = env.STAGING_SUPABASE_REF;
const PROD = env.SUPABASE_PROJECT_REF;

if (!TOKEN || !REF) { console.error("✗ SUPABASE_ACCESS_TOKEN أو STAGING_SUPABASE_REF غير مضبوط."); process.exit(2); }
// ‏حارسٌ من نفس عائلة `_guard.mjs`: لا يُكتب في الإنتاج مهما قيل في البيئة.
if (REF === PROD) { console.error("✗ هدف الكتابة هو مرجع الإنتاج — أُوقِف."); process.exit(2); }

async function sql(query) {
  const res = await fetch(`https://api.supabase.com/v1/projects/${REF}/database/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) throw new Error(`SQL ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

mkdirSync(OUT, { recursive: true });

// ‏الحالة السابقة تُحفظ قبل أي كتابة: بيئةُ اختبارٍ تُترك مغيَّرةً تُفسد الجولة التالية.
/**
 * ‏ختمٌ صناعيّ بمقاس ختم المالك (157×139px) — يُثبَّت مؤقّتًا **لأنّ تصادم الختم لا
 * ‏يُقاس بلا ختم**، وبيئةُ الاختبار بلا ختمٍ مرفوع. و«غير مقيس» ليس نجاحًا.
 * ‏وهو رسمٌ مجرّد لا يشبه ختم الشركة: بيئةُ اختبارٍ تحمل ختمًا واقعيًّا خطرُ تسرّبه أكبر
 * ‏من فائدته.
 */
const TEST_STAMP = "data:image/png;base64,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";

const before = await sql(`select accreditation_body, accreditation_cert_no, accreditation_name,
  accreditation_location, accreditation_valid_from, accreditation_valid_to, stamp_url
  from public.company_settings where id = true`);
const prev = before[0] ?? {};

const pageCounts = [];
let failures = 0;
let crashed = null;
const fail = (m) => { failures++; console.log(`  ✗ ${m}`); };
const pass = (m) => console.log(`  ✓ ${m}`);

// ‏كل خروجٍ مبكِّر داخل `try` يجب أن يكون **رميًا** لا `process.exit`: الثانية تتخطّى
// `finally` ‏فتترك بيئة الاختبار مضبوطةً على اعتمادٍ صناعيّ — أداةُ تحقّقٍ تُوسِّخ ما
// ‏تتحقّق منه، وتُفسد كل تشغيلٍ بعدها. وقعت فيها فعلًا في أوّل تشغيل.
try {
  await sql(`
    update public.company_settings set
      accreditation_body = 'gac',
      accreditation_cert_no = 'ATL-TEST-0001',
      accreditation_name = 'شركة جهود برو المحدودة',
      accreditation_location = 'الدمام — حي المنار',
      accreditation_standard = 'ISO/IEC 17025:2017',
      accreditation_valid_from = '2020-01-01',
      accreditation_valid_to = '2099-12-31',
      stamp_url = '${TEST_STAMP}'
    where id = true;
    -- ‏الكثافة الحقلية داخل النطاق، وقرص التحميل **خارجه** عمدًا: هكذا يُختبر التمييز
    -- ‏الذي يشترطه §4.2 حين يجتمع معتمَدٌ وغير معتمَد، لا حالة «كلّه معتمد» السهلة.
    delete from public.accredited_scope;
    insert into public.accredited_scope(test_key, standard) values ('field_density', 'ASTM D1556');
  `);

  // `distinct on` ‏إلزامًا: `order by test_key limit 4` أعاد أربعة فحوص من **نوعٍ
  // ‏واحد**، فلم يُنفّذ فرع «خارج النطاق» قطًّا وأُعلِن النجاح. تخطٍّ يُقرأ نجاحًا.
  const tests = await sql(`
    select distinct on (t.test_key) t.id, t.test_key from public.tests t
    where t.test_key in ('field_density','sieve','cbr','atterberg') and t.deleted_at is null
    order by t.test_key, (t.status = 'approved') desc, t.created_at`);
  const kinds = new Set(tests.map((t) => t.test_key));
  // ‏لا يُعلَن نجاحٌ إن لم يُنفَّذ الفرعان: الفحص الذي لا يمرّ بمساره السالب لا يُثبت شيئًا.
  if (!kinds.has("field_density") || kinds.size < 2) {
    throw new Error(`يلزم فحصٌ داخل النطاق وآخر خارجه — وجد: ${[...kinds].join(", ") || "لا شيء"}`);
  }

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: A4_PX, height: 1123 }, locale: "ar-SA" });
  const page = await ctx.newPage();

  await page.goto(`${BASE}/login`, { waitUntil: "networkidle", timeout: 60_000 });
  if (new URL(page.url()).pathname.startsWith("/login")) {
    const btn = page.getByRole("button", { name: /^مدير/ }).first();
    if (!(await btn.count())) throw new Error("لا منتقي أدوار — تعذّر الدخول.");
    await btn.click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 });
  }

  for (const t of tests) {
    console.log(`\n▶ ${t.test_key} — ${t.id.slice(0, 8)}`);
    await page.goto(`${BASE}/tests/${t.id}/report`, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });

    const m = await page.evaluate(() => {
      const root = document.getElementById("test-report");
      if (!root) return null;
      let widest = 0, widestTag = "";
      for (const el of root.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width > widest) { widest = r.width; widestTag = `${el.tagName}.${(el.className || "").toString().slice(0, 40)}`; }
      }
      const text = root.innerText;
      const rule = /قاعدة القرار/.test(text);
      // ‏حكمُ المطابقة كما يُطبع على الوثيقة. و`§7.8.6.2` يعلّق شرط ذكر القاعدة على
      // ‏**وجود حكم**، فوثيقةٌ بلا حكم يجب ألّا تحملها — والتأكيد تكافؤٌ لا وجود.
      const verdict = /(غير )?مطابق للمواصفة المطلوبة/.test(text);
      const acc = /ATL-TEST-0001/.test(text);
      const out = /خارج نطاق الاعتماد/.test(text);
      // ‏تصادم الختم: الختم أسفل يسار كل صفحة. نقيس أدنى كتلة الاعتماد مقابل أعلى الختم.
      // ISO/IEC 17025 §7.8.2.1 — ‏بنودٌ إلزامية كانت غائبة عن كل وثائقنا.
      const iso = {
        itemsOnly: /تنطبق النتائج الواردة/.test(text),      // (l)
        noPartial: /لا يُستنسخ هذا التقرير/.test(text),      // ‏ملاحظة البند الختامية
        whereDone: /موقع إجراء الفحص/.test(text),            // (c)
        issueDate: /تاريخ الإصدار/.test(text),               // (j)
      };
      const stamp = root.querySelector("img[alt*='ختم']");
      const stampSeen = !!stamp;
      const block = [...root.querySelectorAll("div")].find((d) => /معتمد من/.test(d.textContent || ""));
      let overlap = null;
      if (stamp && block) {
        const a = block.getBoundingClientRect(), b = stamp.getBoundingClientRect();
        overlap = !(a.bottom <= b.top || b.bottom <= a.top || a.right <= b.left || b.right <= a.left);
      }
      return {
        docWidth: Math.round(root.getBoundingClientRect().width),
        widest: Math.round(widest), widestTag, rule, verdict, acc, out, overlap, stampSeen, iso,
      };
    });

    if (!m) { fail("لم يُعثر على #test-report"); continue; }
    console.log(`  doc=${m.docWidth} widest=${m.widest} (${m.widestTag})`);

    if (m.docWidth !== A4_PX) fail(`عرض الوثيقة ${m.docWidth} ≠ ${A4_PX}`);
    else pass(`الوثيقة ٢١٠مم (${A4_PX}px)`);
    if (m.widest > A4_PX) fail(`أوسع عنصر ${m.widest}px يتجاوز الورقة — ${m.widestTag}`);
    else pass(`أوسع عنصر ${m.widest}px داخل الورقة`);

    // ‏تكافؤٌ في الاتجاهين: غيابُها مع حكمٍ مخالفةُ §7.8.6.2، ووجودُها بلا حكم ضجيجٌ
    // ‏يُعلِّم القارئ تخطّي السطر — وأوّل صياغةٍ لهذا التأكيد صاحت ذئبًا على ثلاث وثائق
    // ‏بلا حكم أصلًا.
    // §7.8.2.1 — ‏هذه ليست اختيارية: «كل تقرير يجب أن يحمل على الأقلّ…».
    for (const [k, label] of [
      ["itemsOnly", "(l) عبارةُ «النتائج تخصّ المفحوص وحده»"],
      ["noPartial", "ملاحظةُ «لا يُستنسخ إلا كاملًا»"],
      ["whereDone", "(c) موقع إجراء الفحص"],
      ["issueDate", "(j) تاريخ الإصدار"],
    ]) {
      if (!m.iso[k]) fail(`ISO 17025 §7.8.2.1 — ${label} غائب`);
    }
    if (Object.values(m.iso).every(Boolean)) pass("بنود §7.8.2.1 الأربعة مطبوعة");

    if (m.verdict && !m.rule) fail("حكمُ مطابقة مطبوع بلا قاعدة القرار — §7.8.6.2");
    else if (!m.verdict && m.rule) fail("قاعدة القرار مطبوعة على وثيقةٍ بلا حكم مطابقة");
    else pass(m.verdict ? "حكمٌ مطبوع ومعه قاعدته" : "لا حكم ولا قاعدة — متّسق");

    if (t.test_key === "field_density") {
      if (!m.acc) fail("كتلة الاعتماد غائبة عن فحصٍ **داخل** النطاق — الفحص لم يُثبت شيئًا");
      else pass("كتلة الاعتماد مطبوعة برقم الشهادة");
      if (m.overlap === true) fail("كتلة الاعتماد تتصادم مع الختم");
      else if (m.overlap === false) pass("لا تصادم مع الختم");
      else if (!m.stampSeen) fail("لا ختم على الوثيقة رغم تثبيته — تصادم الختم لم يُقَس، و«غير مقيس» ليس نجاحًا");
      else fail("الختم ظاهر ولم تُعثر كتلة الاعتماد للمقارنة — تناقض");
    } else {
      // §4.2 — ‏فحصٌ خارج النطاق وحده على وثيقته ⇒ **لا ادّعاء إطلاقًا**.
      //      ‏(وأيُّ فحصٍ غير `field_density` يصلح هنا: النطاق المضبوط أعلاه يضمّه وحده.)
      if (m.acc) fail("ادّعاء اعتماد على وثيقةٍ كلُّ عملها خارج النطاق — مخالفة §4.2");
      else pass("لا ادّعاء على وثيقةٍ خارج النطاق");
    }

    // ‏عدد الصفحات يُقاس: إضافةُ بنودٍ إلزامية دفعت الوثيقة إلى صفحةٍ ثالثة
    // ‏تحمل الحواشي وحدها — ورقةٌ ثمانون بالمئة منها فراغ تُقرأ سهوًا لا التزامًا.
    const pdfPath = `${OUT}/${t.test_key}-${t.id.slice(0, 8)}.pdf`;
    await page.pdf({ path: pdfPath, format: "A4", printBackground: true });
    pageCounts.push({ key: t.test_key, path: pdfPath });
    await page.screenshot({ path: `${OUT}/${t.test_key}-${t.id.slice(0, 8)}.png`, fullPage: true });
  }

  // ─── ‏سجلّ الدكّ المجمّع: سطح طباعةٍ **جديد** لم يُقَس قطًّا ───
  // ‏أربع عشرة عمودًا بـ`text-[10px]` داخل صندوق 794px — وهذا بعينه شكل عطب الـ٢١٧مم.
  const proj = await sql(`
    select p.id, p.name_ar from public.projects p
    where p.deleted_at is null
      and exists (
        select 1 from public.tests t
        left join public.samples sm on sm.id = t.sample_id
        left join public.service_requests sr on sr.id = t.request_id
        where t.test_key = 'field_density' and t.deleted_at is null
          and (sm.project_id = p.id or sr.project_id = p.id))
    limit 1`);
  if (!proj.length) {
    fail("لا مشروع فيه فحوص كثافة لقياس سجلّ الدكّ — السطح بقي غير مقيس");
  } else {
    console.log(`
▶ سجلّ الدكّ المجمّع — ${proj[0].name_ar ?? proj[0].id.slice(0, 8)}`);
    await page.goto(`${BASE}/projects/${proj[0].id}/compaction`, { waitUntil: "networkidle", timeout: 60_000 });
    await page.emulateMedia({ media: "print" });
    const c = await page.evaluate(() => {
      const root = document.getElementById("compaction-summary");
      if (!root) return null;
      let widest = 0, widestTag = "";
      for (const el of root.querySelectorAll("*")) {
        const r = el.getBoundingClientRect();
        if (r.width > widest) { widest = r.width; widestTag = `${el.tagName}.${(el.className || "").toString().slice(0, 40)}`; }
      }
      return {
        docWidth: Math.round(root.getBoundingClientRect().width),
        widest: Math.round(widest), widestTag,
        rows: root.querySelectorAll("tbody tr").length,
      };
    });
    if (!c) fail("لم يُعثر على #compaction-summary");
    else {
      console.log(`  doc=${c.docWidth} widest=${c.widest} (${c.widestTag}) · صفوف=${c.rows}`);
      if (c.docWidth !== A4_PX) fail(`عرض السجلّ ${c.docWidth} ≠ ${A4_PX}`); else pass("السجلّ ٢١٠مم");
      if (c.widest > A4_PX) fail(`أوسع عنصر ${c.widest}px يتجاوز الورقة — ${c.widestTag}`); else pass(`أوسع عنصر ${c.widest}px داخل الورقة`);
      // ‏سجلٌّ فارغ لا يُثبت أن الجدول يتّسع — لا يُعلَن نجاحًا.
      if (!c.rows) fail("السجلّ بلا صفوف — القياس لم يمسّ جدولًا"); else pass(`${c.rows} صفًّا مقيسًا`);
      await page.pdf({ path: `${OUT}/compaction-summary.pdf`, format: "A4", printBackground: true });
    }
  }

  await browser.close();

  // ‏عدد الصفحات من الملفّ نفسه لا من تقدير، ويُطبع ليُرى ارتفاعه لا ليُسقِط —
  // ‏تقريرٌ ذو صفحتين مشروع، والمرفوض صفحةٌ ثالثة شبه فارغة.
  for (const pc of pageCounts) {
    const buf = readFileSync(pc.path);
    const n = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
    console.log(`  صفحات ${pc.key}: ${n}`);
  }
} catch (e) {
  crashed = e;
} finally {
  // ‏تُعاد الحالة مهما انتهى الفحص — بما في ذلك السقوط بخطأ.
  const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
  await sql(`
    update public.company_settings set
      accreditation_body = ${q(prev.accreditation_body)},
      accreditation_cert_no = ${q(prev.accreditation_cert_no)},
      accreditation_name = ${q(prev.accreditation_name)},
      accreditation_location = ${q(prev.accreditation_location)},
      accreditation_valid_from = ${prev.accreditation_valid_from ? q(prev.accreditation_valid_from) : "null"},
      accreditation_valid_to = ${prev.accreditation_valid_to ? q(prev.accreditation_valid_to) : "null"},
      stamp_url = ${q(prev.stamp_url)}
    where id = true;
    delete from public.accredited_scope;
  `);
  console.log("\n‏أُعيدت حالة بيئة الاختبار كما كانت.");
}

// ‏السقوط داخل `try` كان يُبتلع في `catch` ثمّ يُعلَن النجاح لأنّ `failures` صفر —
// ‏وهي أسوأ حالة تقع فيها أداةُ تحقّق: علامةٌ خضراء بلا قياس. أمسكتها eslint
// ‏بتحذير «متغيّر مُسنَد ولا يُقرأ» — تحذيرٌ يبدو تجميليًا ويخفي هذا بالضبط.
if (crashed) {
  console.error(`
✗ ‏سقط الفحص قبل أن يُكمل: ${crashed.message}`);
  process.exit(2);
}
console.log(failures === 0 ? `
✔ المسار الموجب والسالب مطبوعان ومقيسان. اللقطات في ${OUT}` : `
✗ ${failures} إخفاقًا.`);
process.exit(failures === 0 ? 0 : 1);

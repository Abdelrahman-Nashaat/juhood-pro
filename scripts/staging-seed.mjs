#!/usr/bin/env node
/**
 * ‏بذرة بيئة الاختبار: مستخدمو Auth + الأدوار + بيانات صناعية للحدّ الأدنى من الرحلة.
 *
 * ‏لماذا هذا ملفٌّ لا خطوات يدوية: staging بلا مستخدمين تفشل فيها كل رحلة قبول برسالة
 * ‏«لا سبيل للدخول» — وهي **نفس أعراض** عطل منتقي الأدوار، فتُشخَّص من الصفر كل مرّة.
 * ‏وبيئةٌ لا تُعاد بناؤها بأمر واحد تتعفّن حتى تصير كذبةً خضراء.
 *
 * ‏كلمات المرور تُولَّد عشوائيًّا وتُكتب في `.env.staging` (خارج Git) وتُقرأ منه في
 * ‏التشغيلات التالية فتثبت. **لا تُطبع قيمة سرّ هنا ولا في أي مخرَج.**
 *
 * ‏وهاتف الشركة يُضبط على الرقم الصحيح: الهجرة 0005 تثبّت الرقم القديم، ولو تُرك لأنتجت
 * ‏staging إنذارًا كاذبًا بعودة عيبٍ أُصلح.
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadEnv } from "./_guard.mjs";
import { STAGING_INSTRUMENTS, LEGACY_CATEGORY_FIXES } from "./staging-instruments.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://api.supabase.com/v1";
const env = loadEnv();
const TOKEN = env.SUPABASE_ACCESS_TOKEN;
const REF = env.STAGING_SUPABASE_REF;
const PROD = env.SUPABASE_PROJECT_REF;

if (!TOKEN || !REF) {
  console.error("✗ SUPABASE_ACCESS_TOKEN أو STAGING_SUPABASE_REF غير مضبوط.");
  process.exit(2);
}
if (PROD && REF === PROD) {
  console.error("✗ الهدف هو الإنتاج — أوقفت التنفيذ قبل أي كتابة.");
  process.exit(2);
}

const SUPA_URL = `https://${REF}.supabase.co`;
const PHONE = "00966 0511451505";

async function mgmt(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path} — ${text.slice(0, 400)}`);
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

const sql = (query) =>
  mgmt(`/projects/${REF}/database/query`, { method: "POST", body: JSON.stringify({ query }) });

/**
 * ‏سلسلة نصّية في SQL. واجهة الإدارة تأخذ نصّ الاستعلام لا معاملات مربوطة، فالاقتباس
 * ‏يدويّ — وتضعيف `'` ليس تجميلًا: اسمٌ عربي فيه فاصلة عليا (مثل «سمكة») يكسر الاستعلام
 * ‏بلا هذا، والقيم هنا تأتي من ملفّ في المستودع لا من مُدخَل مستخدم.
 */
const q = (v) => `'${String(v).replace(/'/g, "''")}'`;

// ── مفاتيح المشروع: تُقرأ ولا تُطبع ──────────────────────────────────────────────
const keys = await mgmt(`/projects/${REF}/api-keys`);
const find = (n) => keys.find((k) => k.name === n || k.type === n)?.api_key;
const ANON = find("anon");
const SERVICE = find("service_role");
if (!ANON || !SERVICE) {
  console.error("✗ تعذّر قراءة مفاتيح المشروع من واجهة الإدارة.");
  process.exit(1);
}

// ── الحسابات: تُقرأ من .env.staging إن وُجدت كي تثبت، وإلا تُولَّد ─────────────────
const STAGING_ENV = resolve(ROOT, ".env.staging");
const prev = {};
if (existsSync(STAGING_ENV)) {
  for (const line of readFileSync(STAGING_ENV, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m) prev[m[1]] = m[2].trim();
  }
}
let prevLogins = {};
try {
  prevLogins = JSON.parse(prev.DEMO_LOGINS ?? "{}");
} catch {
  prevLogins = {};
}

const PEOPLE = [
  { key: "owner", role: "manager", name: "م. حمزة أبو تركي (اختبار)", email: "owner@staging.jpro.sa", title: "مالك المختبر" },
  { key: "manager", role: "manager", name: "مدير المختبر (اختبار)", email: "manager@staging.jpro.sa", title: "مدير المختبر" },
  { key: "engineer", role: "engineer", name: "مهندس الاختبارات (اختبار)", email: "engineer@staging.jpro.sa", title: "مهندس اختبارات" },
  { key: "technician", role: "technician", name: "فنّي المختبر (اختبار)", email: "technician@staging.jpro.sa", title: "فنّي مختبر" },
  { key: "accountant", role: "accountant", name: "محاسب (اختبار)", email: "accountant@staging.jpro.sa", title: "محاسب" },
];

const logins = {};
for (const p of PEOPLE) {
  const kept = prevLogins[p.key];
  const keep = kept && kept.email === p.email && kept.password;
  logins[p.key] = { email: p.email, password: keep ? kept.password : `St1!${randomBytes(18).toString("base64url")}` };
}

// ── إنشاء المستخدمين (مؤكَّدي البريد، فلا رسالة تُرسَل إلى أحد) ────────────────────
async function admin(path, init = {}) {
  const res = await fetch(`${SUPA_URL}/auth/v1${path}`, {
    ...init,
    headers: {
      apikey: SERVICE,
      Authorization: `Bearer ${SERVICE}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status} ${path} — ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

const existing = await admin("/admin/users?per_page=200");
const byEmail = new Map((existing.users ?? []).map((u) => [u.email, u]));

for (const p of PEOPLE) {
  const cred = logins[p.key];
  const found = byEmail.get(p.email);
  const body = { password: cred.password, email_confirm: true, user_metadata: { full_name: p.name } };
  if (found) {
    await admin(`/admin/users/${found.id}`, { method: "PUT", body: JSON.stringify(body) });
  } else {
    await admin("/admin/users", { method: "POST", body: JSON.stringify({ email: p.email, ...body }) });
  }
  process.stdout.write(`  ${p.key.padEnd(11)} ${found ? "حُدِّث" : "أُنشئ"}\n`);
}

/*
 * ‏الدور يُضبط هنا لا عند التسجيل: `handle_new_user` (هجرة 0015) تفرض `technician` على كل
 * ‏تسجيل مهما قالت البيانات الوصفية — تحصينٌ مقصود ضدّ رفع الصلاحية من العميل، فلا يُلتفّ
 * ‏عليه بل يُحترَم ويُصحَّح الدور بعده بامتياز الخادم.
 */
const rows = PEOPLE.map(
  (p) => `('${p.email}','${p.role}','${p.name.replace(/'/g, "''")}','${p.title.replace(/'/g, "''")}')`,
).join(",");

await sql(
  `with wanted(email, role, full_name, job_title) as (values ${rows})
   update public.employees e
      set role = w.role::app_role, full_name = w.full_name, job_title = w.job_title, is_active = true
     from wanted w where e.email = w.email;`,
);

// ── بيانات الشركة: الرقم الصحيح من الترويسة الرسمية، لا الرقم المثبَّت في 0005 ──────
await sql(
  `update public.company_settings set
     name_ar = 'شركة جهود برو المحدودة',
     name_en = 'Juhood Pro Ltd',
     slogan_ar = 'جودة نختبرها.. وثقة نبني عليها',
     cr_number = '2050204481',
     phone = '${PHONE}',
     address = 'الدمام - أمام الراجحي - شارع أبوبكر - حي المنار',
     city = 'الدمام'
   where id = true;`,
);

/*
 * ‏الحدّ الأدنى للرحلة: عميل ← مشروع (رحلة الجسّة تختار أوّل مشروع متاح).
 *
 * ‏`created_by` مُعرَّف `not null default auth.uid()`؛ وواجهة الإدارة تكتب بلا جلسة فتصير
 * ‏القيمة فارغة ويُرفض الصفّ. فيُذكَر المنشئ صراحةً — والمنشئ **موظّف حقيقي في البذرة**
 * ‏لا معرّف مُختلَق، كي يبقى أثر الإنشاء صحيحًا في staging كما هو في الإنتاج.
 */
await sql(
  `insert into public.clients (name_ar, client_type, city, phone, is_active, created_by)
   select 'عميل بيئة الاختبار', 'company', 'الدمام', '00966 500000000', true, e.id
     from public.employees e where e.email = 'manager@staging.jpro.sa'
    and not exists (select 1 from public.clients where name_ar = 'عميل بيئة الاختبار');

   insert into public.projects (client_id, name_ar, location, city, status, created_by)
   select c.id, 'مشروع بيئة الاختبار', 'الدمام - موقع صناعي', 'الدمام', 'active', e.id
     from public.clients c
     cross join public.employees e
    where c.name_ar = 'عميل بيئة الاختبار' and e.email = 'manager@staging.jpro.sa'
      and not exists (select 1 from public.projects where name_ar = 'مشروع بيئة الاختبار');`,
);

/*
 * ‏طلب خدمة — ليس تكملةً شكلية. لقطة الأطراف على الشهادة تُقرأ من **الطلب** لا من العيّنة
 * ‏(`certificates.ts → partySnapshot`)، فاختبارٌ بلا طلب يُنتج شهادةً بلا اسم عميل ولا
 * ‏مشروع: وثيقةٌ سليمةٌ شكلًا وناقصةٌ حيث يهمّ (ISO 17025 §7.8.2.1). ووجوده هنا هو ما
 * ‏يجعل رحلة «اعتماد ← شهادة» على staging تُشبه ما يقع في الإنتاج بدل أن تمرّ على فرعٍ
 * ‏فارغ.
 */
await sql(
  `insert into public.service_requests (client_id, project_id, title, request_type, description, priority, status, created_by)
   select c.id, p.id, 'طلب فحوص بيئة الاختبار', 'soil', 'فحوص تربة ودمك — بيانات صناعية', 'normal', 'in_progress', e.id
     from public.clients c
     join public.projects p on p.client_id = c.id and p.name_ar = 'مشروع بيئة الاختبار'
     cross join public.employees e
    where c.name_ar = 'عميل بيئة الاختبار' and e.email = 'manager@staging.jpro.sa'
      and not exists (select 1 from public.service_requests where title = 'طلب فحوص بيئة الاختبار');`,
);

/*
 * ‏أجهزة وعيّنات: ليستا زينةً في البذرة بل **شرط تشغيل** رحلتَي قبول.
 *
 * ‏رحلة الملصقات تختار عيّنة، ورحلة المعايرة تقرأ شارات الأجهزة على صفحة اختبار. على
 * ‏قاعدة فارغة تفشل الرحلتان بأثرٍ يشبه العطل تمامًا — وهذا بالضبط ما يجعل بيئة اختبار
 * ‏تُقرأ «حمراء دائمًا» فتُهجَر. البيانات هنا صناعية ومعلَّمة، ولا تُنسخ من الإنتاج.
 *
 * ‏وجهاز واحد **لا يتطلّب معايرة**: حالة «لا تتطلب معايرة» فرعٌ حقيقي في الشارات، ولو لم
 * ‏يوجد في البذرة لبقي بلا تنفيذ.
 */
/*
 * ‏القائمة في `staging-instruments.mjs` لا هنا، لأن اختبار وحدة يقرؤها ويثبت أنها تُشبع
 * ‏**كل** متطلّب في `REQUIRED_EQUIPMENT`. بلا ذلك تبقى بوّابة إصدار الشهادة مغلقة على
 * ‏staging إلى الأبد، ويُقرأ ذلك «لا شهادات في هذه البيئة» — نقصَ بياناتٍ لا عيبَ بذرة.
 */
const eqValues = STAGING_INSTRUMENTS
  .map((i) => `(${[i.code, i.nameAr, i.category, i.serial, i.maker, i.model].map(q).join(",")}, ${i.requiresCalibration})`)
  .join(",\n       ");
await sql(
  `insert into public.equipment (code, name_ar, category, serial_no, manufacturer, model, status, requires_calibration, created_by)
   select v.code, v.name_ar, v.category, v.serial_no, v.manufacturer, v.model, 'active', v.req, e.id
     from (values
       ${eqValues}
     ) as v(code, name_ar, category, serial_no, manufacturer, model, req)
     cross join public.employees e
    where e.email = 'manager@staging.jpro.sa'
      and not exists (select 1 from public.equipment q where q.code = v.code);`,
);

/*
 * ‏تصحيح ما كُتب بفئةٍ خاطئة في تشغيلٍ سابق. حارس `not exists (code)` أعلاه يمنع التكرار
 * ‏— ويمنع التصحيح معه — فالصفّ الخاطئ يبقى إلى الأبد ما لم يُحدَّث صراحةً. و`from` في
 * ‏الشرط تجعل التحديث لا يمسّ فئةً صحيحة عُدِّلت يدويًّا بعد ذلك.
 */
for (const f of LEGACY_CATEGORY_FIXES) {
  await sql(
    `update public.equipment set category = ${q(f.to)}
      where code = ${q(f.code)} and category = ${q(f.from)};`,
  );
}

/*
 * ‏شهادة معايرة سارية لكل جهاز يتطلّبها — وإلّا ظهرت الشارة «منتهية» في كل رحلة، وأُغلقت
 * ‏بوّابة الإصدار.
 *
 * ‏والنافذة **تُجدَّد** لا تُكتب مرّة: النافذة الأولى كانت `current_date + 300 يومًا`
 * ‏محسوبةً وقت البذر ومخزَّنة، فبيئةٌ لم تُبذَر منذ عام تنقلب فجأةً إلى «معايرة منتهية»
 * ‏وتصير كل رحلة اعتمادٍ حمراء لسببٍ ليس في المنتج. التجديد يقع فقط حين تقترب النهاية،
 * ‏فلا يُعاد كتابة الصفّ في كل تشغيل بلا داعٍ.
 */
const calTable = await sql(
  `select count(*)::int as n from information_schema.tables
    where table_schema='public' and table_name='calibrations'`,
);
if (calTable[0]?.n) {
  await sql(
    `insert into public.calibrations (equipment_id, certificate_no, calibrated_at, due_at, calibrated_by, result, created_by)
     select q.id, 'CAL-STG-' || q.code, current_date - interval '30 days', current_date + interval '300 days',
            'جهة معايرة (بيئة اختبار)', 'pass', e.id
       from public.equipment q
       cross join public.employees e
      where q.requires_calibration and e.email = 'manager@staging.jpro.sa'
        and not exists (select 1 from public.calibrations c where c.equipment_id = q.id);

     update public.calibrations set
       calibrated_at = current_date - interval '30 days',
       due_at        = current_date + interval '300 days'
      where certificate_no like 'CAL-STG-%' and due_at < current_date + interval '60 days';`,
  );
}

await sql(
  `insert into public.samples (project_id, sample_type, description, source_location, depth_from, depth_to, received_date, status, created_by)
   select p.id, v.stype::sample_type, v.descr, 'موقع بيئة الاختبار', v.df, v.dt, current_date, 'received', e.id
     from (values
       ('disturbed','عيّنة تربة مقلقلة (بيئة اختبار)', 0.5, 1.0),
       ('undisturbed','عيّنة تربة غير مقلقلة (بيئة اختبار)', 1.5, 2.0)
     ) as v(stype, descr, df, dt)
     cross join public.projects p
     cross join public.employees e
    where p.name_ar = 'مشروع بيئة الاختبار' and e.email = 'manager@staging.jpro.sa'
      and not exists (select 1 from public.samples s where s.description = v.descr);`,
);

// ── يُكتب ملفّ البيئة (خارج Git). لا قيمة سرّ تُطبع على الشاشة. ────────────────────
const verifyUsers = PEOPLE.filter((p) => p.key !== "owner")
  .map((p) => `${p.key}:${logins[p.key].email}:${logins[p.key].password}`)
  .join(",");

const lines = [
  "# ‏بيئة الاختبار (staging) — تُولَّد بـ`npm run staging:seed`. خارج Git.",
  "# ‏قاعدة منفصلة تمامًا عن الإنتاج: القبول يكتب هنا ولا يلمس بيانات العميل.",
  `NEXT_PUBLIC_SUPABASE_URL=${SUPA_URL}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${ANON}`,
  `SUPABASE_SERVICE_ROLE_KEY=${SERVICE}`,
  `SUPABASE_PROJECT_REF=${REF}`,
  `DEMO_LOGINS=${JSON.stringify(logins)}`,
  "",
  "# ‏قوائم السماح بالكتابة — بالاسم، بلا متغيّر تجاوز (scripts/_guard.mjs · e2e/guard.ts)",
  `E2E_ALLOWED_SUPABASE_REFS=${REF}`,
  `VERIFY_ALLOWED_SUPABASE_REFS=${REF}`,
  `VERIFY_USERS=${verifyUsers}`,
  "",
  "# ‏منتقي الأدوار مفتوح على staging عمدًا: بلا مفتاح تُفتح البوّابة الثانية (demo.ts)",
  "PREVIEW_ACCESS_KEY=",
  `CRON_SECRET=${prev.CRON_SECRET || randomBytes(24).toString("base64url")}`,
  "",
];
writeFileSync(STAGING_ENV, lines.join("\n"), "utf8");

const counts = await sql(
  `select
     (select count(*) from public.employees) as employees,
     (select count(*) from public.employees where role = 'manager') as managers,
     (select count(*) from public.clients) as clients,
     (select count(*) from public.projects) as projects,
     (select count(*) from public.equipment) as equipment,
     (select count(*) from public.equipment q
        where q.category not in (select unnest(array['balance','oven','proving_ring','sieve_set','compaction_mold',
              'load_frame','sand_cone','nuclear_gauge','ph_meter','cbr_apparatus','casagrande','titration',
              'spt_hammer','split_spoon','other']))) as equipment_bad_category,
     (select count(*) from public.service_requests) as requests,
     (select count(*) from public.samples) as samples,
     (select count(*) from public.company_settings where phone = '${PHONE}') as phone_ok`,
);
console.log(`\n✔ البذرة تمّت — ${JSON.stringify(counts[0])}`);
console.log("✔ كُتب .env.staging (خارج Git). لا قيمة سرّ طُبعت.");

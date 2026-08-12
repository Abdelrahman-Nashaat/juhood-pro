import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

/**
 * حارس سكربتات التحقق.
 *
 * هذه السكربتات **تكتب وتحذف** في القاعدة التي توجَّه إليها: تُنشئ عيّنات واختبارات
 * وتقارير ومعدات، وتُطلق أرقامًا تسلسلية لا تُستعاد. تشغيلها على الإنتاج يلوّث سجلات
 * العميل ويحرق أرقام شهادات حقيقية.
 *
 * القاعدة: **قائمة سماح صريحة بالاسم، بلا أي متغيّر تجاوز.** متغيّر «تجاوز» تستطيع أي
 * أتمتة ضبطه ليس حارسًا. عمليات الإنتاج تعيش في أوامر منفصلة مسمّاة بوضوح.
 *
 * والاعتماديات تُقرأ من البيئة لا من ثوابت في الملف: كلمات المرور كانت مكتوبة هنا
 * حرفيًّا، فدخلت تاريخ Git. إخراجها من الشجرة خطوة أولى — والتدوير يبقى لازمًا.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");

export function loadEnv(file = ".env.local") {
  const env = {};
  const text = readFileSync(resolve(ROOT, file), "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
  }
  return { ...env, ...process.env };
}

function refOf(url) {
  const m = /^https?:\/\/([a-z0-9-]+)\.supabase\./i.exec(url ?? "");
  return m ? m[1] : null;
}

/**
 * يتحقّق أن الهدف مسموح بالكتابة فيه، وإلا أنهى العملية برمز خطأ.
 * يُستدعى في أول سطر من كل سكربت تحقق.
 */
export function assertWritableTarget(env) {
  const ref = refOf(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!ref) {
    console.error("✗ NEXT_PUBLIC_SUPABASE_URL غير مضبوط أو غير مفهوم — لا هدف معروف.");
    process.exit(2);
  }

  const allowed = (env.VERIFY_ALLOWED_SUPABASE_REFS ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean);

  if (!allowed.length) {
    console.error(
      "✗ VERIFY_ALLOWED_SUPABASE_REFS فارغة.\n" +
      "  هذه السكربتات تكتب وتحذف في القاعدة، فلا تعمل إلا على مرجع staging مذكور بالاسم.\n" +
      "  اضبطها في .env.local على مرجع بيئة الاختبار — ولا يوجد متغيّر تجاوز بقصد."
    );
    process.exit(2);
  }
  if (!allowed.includes(ref)) {
    console.error("✗ المرجع المستهدَف ليس ضمن VERIFY_ALLOWED_SUPABASE_REFS — أوقفت التنفيذ قبل أي كتابة.");
    process.exit(2);
  }
  return ref;
}

/**
 * حسابات التحقق من البيئة. لا كلمات مرور في الشيفرة.
 * الصيغة: VERIFY_USERS='manager:a@b.c:pass,engineer:d@e.f:pass,…'
 */
export function verifyUsers(env) {
  const raw = env.VERIFY_USERS ?? "";
  const users = {};
  for (const entry of raw.split(",").map((s) => s.trim()).filter(Boolean)) {
    const i = entry.indexOf(":");
    const j = entry.indexOf(":", i + 1);
    if (i < 0 || j < 0) continue;
    users[entry.slice(0, i)] = { email: entry.slice(i + 1, j), pass: entry.slice(j + 1) };
  }
  const needed = ["manager", "engineer", "technician", "accountant"];
  const missing = needed.filter((r) => !users[r]);
  if (missing.length) {
    console.error(`✗ VERIFY_USERS ناقصة الأدوار: ${missing.join("، ")} — الصيغة role:email:password مفصولة بفواصل.`);
    process.exit(2);
  }
  return users;
}

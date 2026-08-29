/**
 * ‏**تحقّقٌ عدائيّ على سطح المال** — الطلب الثالث لم. حمزة حرفيًّا: «مبالغ العملاء
 * ‏تظهر للمحاسب وحده». وقد أُثبت في الواجهة وفي `client_agreements` بادّعاء الدور،
 * ‏لكنّ الواجهة ليست الحدّ: الحدُّ هو ما تسمح به القاعدة لتوكِنٍ حقيقيّ يضرب REST مباشرةً.
 *
 * ‏وهذا ما يقيسه هذا الملفّ: يسجّل دخولًا **فعليًّا** بكل دور، ويحاول القراءة والكتابة
 * ‏على `invoices` و`payments` و`client_agreements` و`installment_plans`، وعلى إشعارات
 * ‏غيره — ثم يقيس ما رجع. لا قراءةَ سياساتٍ ولا استنتاجَ من الكود.
 *
 * ‏**وفيه سؤالٌ لم يُقس من قبل:** حارسُ «لا دفعةَ على فاتورةٍ ملغاة» يعيش في
 * `recordPaymentAction` ‏وفي الواجهة. فهل يعيش في القاعدة كذلك؟ محاسبٌ يضرب REST
 * ‏مباشرةً يتجاوز الاثنين. الجواب يُقاس هنا، ويُقال كما هو.
 *
 * ‏يُشغَّل على بيئة الكتابة وحدها — يكتب ثمّ ينظّف.
 */
import { loadEnv, assertWritableTarget, verifyUsers } from "./_guard.mjs";

const env = loadEnv();
assertWritableTarget(env);
const URL = env.NEXT_PUBLIC_SUPABASE_URL, ANON = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SVC = env.SUPABASE_SERVICE_ROLE_KEY;
const USERS = verifyUsers(env);

let pass = 0, fail = 0;
const check = (n, c, d = "") => (c ? (pass++, console.log(`  ✓ ${n}`)) : (fail++, console.log(`  ✗ ${n}  ${d}`)));

async function login(email, password) {
  const r = await fetch(`${URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: ANON, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error(`login ${email}: ${JSON.stringify(j)}`);
  return j.access_token;
}
function rest(token, key = ANON) {
  const base = `${URL}/rest/v1`;
  const H = (e = {}) => ({ apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json", ...e });
  return {
    sel: async (p) => { const r = await fetch(`${base}/${p}`, { headers: H() }); return { status: r.status, body: await r.json().catch(() => null) }; },
    ins: async (t, row) => { const r = await fetch(`${base}/${t}`, { method: "POST", headers: H({ Prefer: "return=representation" }), body: JSON.stringify(row) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    upd: async (t, q, patch) => { const r = await fetch(`${base}/${t}?${q}`, { method: "PATCH", headers: H({ Prefer: "return=representation" }), body: JSON.stringify(patch) }); return { status: r.status, body: await r.json().catch(() => null) }; },
    del: async (t, q) => { const r = await fetch(`${base}/${t}?${q}`, { method: "DELETE", headers: H() }); return { status: r.status }; },
    rpc: async (fn, a) => { const r = await fetch(`${base}/rpc/${fn}`, { method: "POST", headers: H(), body: JSON.stringify(a || {}) }); return { status: r.status, body: await r.json().catch(() => null) }; },
  };
}
/** ‏«مُنِع» = رفضٌ صريح، **أو** مجموعةٌ فارغة. وRLS في SELECT تُخفي ولا تُخطئ. */
const denied = (r) => r.status >= 400 || (Array.isArray(r.body) && r.body.length === 0);
const rows = (r) => (Array.isArray(r.body) ? r.body.length : 0);

const tok = {};
for (const [role, u] of Object.entries(USERS)) tok[role] = await login(u.email, u.pass);
const tech = rest(tok.technician), eng = rest(tok.engineer), acc = rest(tok.accountant);
const anon = rest(null);
const svc = rest(SVC, SVC);

console.log("[‏قراءةُ المال — من يرى المبالغ فعلًا]");
for (const [name, api] of [["الفنّي", tech], ["المهندس", eng]]) {
  for (const t of ["invoices", "payments", "client_agreements", "installment_plans"]) {
    const r = await api.sel(`${t}?select=id&limit=1`);
    check(`${name} لا يقرأ ${t}`, denied(r), `status=${r.status} n=${rows(r)}`);
  }
}
for (const t of ["invoices", "payments", "client_agreements"]) {
  const r = await anon.sel(`${t}?select=id&limit=1`);
  check(`المجهول لا يقرأ ${t}`, denied(r), `status=${r.status} n=${rows(r)}`);
}
const accSee = await acc.sel("invoices?select=id,total&limit=1");
check("المحاسب يقرأ الفواتير (وإلّا فالمنع ليس تخصيصًا بل عطلًا)", accSee.status < 300 && rows(accSee) > 0, `status=${accSee.status} n=${rows(accSee)}`);

console.log("\n[‏كتابةُ المال]");
const client = await svc.sel("clients?select=id&deleted_at=is.null&limit=1");
const clientId = client.body?.[0]?.id;
if (!clientId) { console.log("  ✗ لا عميل في البيئة — لا يمكن القياس"); process.exit(1); }
const techPay = await tech.ins("payments", { client_id: clientId, amount: 1 });
check("الفنّي لا يسجّل دفعة", denied(techPay), `status=${techPay.status}`);
const engAgree = await eng.ins("client_agreements", { client_id: clientId, agreed_amount: 1 });
check("المهندس لا يكتب اتّفاق مبلغ", denied(engAgree), `status=${engAgree.status}`);

console.log("\n[‏الحارسُ الذي لم يُقَس: دفعةٌ على فاتورةٍ ملغاة عبر REST]");
// ‏تُنشأ **بدور المحاسب** لا بمفتاح الخدمة: `created_by` افتراضُه `auth.uid()`،
// ‏ومفتاح الخدمة بلا هويّة ⇒ `not null` تنكسر. والفاتورة تُلغى بعد إنشائها.
const inv = await acc.ins("invoices", { client_id: clientId, status: "issued", subtotal: 100, vat_amount: 15, total: 115 });
const invId = Array.isArray(inv.body) ? inv.body[0]?.id : inv.body?.id;
if (invId) await svc.upd("invoices", `id=eq.${invId}`, { status: "cancelled" });
if (!invId) { console.log(`  ✗ تعذّر إنشاء فاتورة للقياس: ${JSON.stringify(inv.body)?.slice(0, 200)}`); process.exit(1); }
const accPayCancelled = await acc.ins("payments", { client_id: clientId, invoice_id: invId, amount: 50 });
const blockedAtDb = denied(accPayCancelled);
check("المحاسب لا يسجّل دفعةً على فاتورةٍ ملغاة — من القاعدة لا من الواجهة", blockedAtDb,
  `status=${accPayCancelled.status} ${JSON.stringify(accPayCancelled.body)?.slice(0, 180)}`);

// ‏تنظيف: ما أنشأناه للقياس يُزال بمفتاح الخدمة مهما كانت النتيجة.
const payId = Array.isArray(accPayCancelled.body) ? accPayCancelled.body[0]?.id : null;
if (payId) await svc.del("payments", `id=eq.${payId}`);
await svc.del("invoices", `id=eq.${invId}`);

/*
 * ‏والاتّجاه الآخر — نصفُ الثغرة الذي يُنسى: مُنع الدخولُ من الباب، فهل بقي الشبّاك؟
 * ‏فاتورةٌ سليمة تُقبض عليها دفعة ثمّ تُلغى ⇒ نفسُ الحالة بالضبط: إيصالٌ قائم
 * ‏و`paid_amount` مجمَّد، لأنّ `recompute_invoice_paid` ترجع مبكرًا عند الإلغاء.
 */
const inv2 = await acc.ins("invoices", { client_id: clientId, status: "issued", subtotal: 100, vat_amount: 15, total: 115 });
const inv2Id = Array.isArray(inv2.body) ? inv2.body[0]?.id : null;
const pay2 = await acc.ins("payments", { client_id: clientId, invoice_id: inv2Id, amount: 50 });
check("المحاسب يسجّل دفعةً على فاتورةٍ سليمة (وإلّا فالحارس يمنع العمل لا العطب)",
  pay2.status < 300 && rows(pay2) === 1, `status=${pay2.status} ${JSON.stringify(pay2.body)?.slice(0, 160)}`);
const cancelPaid = await acc.upd("invoices", `id=eq.${inv2Id}`, { status: "cancelled" });
check("لا تُلغى فاتورةٌ عليها دفعات — الشبّاك مُغلقٌ كالباب", denied(cancelPaid),
  `status=${cancelPaid.status} ${JSON.stringify(cancelPaid.body)?.slice(0, 160)}`);

/*
 * ‏**والمخرجُ الذي تَعِدُ به الرسالة يُمشى، لا يُفترض.** الرسالةُ تقول «احذف الدفعات
 * ‏أوّلًا» — فإن لم يكن الحذفُ ممكنًا فعلًا، فقد شُحنت فاتورةٌ لا يستطيع المحاسب
 * ‏إلغاءها أبدًا. والسلسلةُ ثلاثُ حلقات لم تُقَس واحدةٌ منها: `app_soft_delete` يمسّ
 * `deleted_at` ‏وهو خارج أعمدة `update of` فلا يُطلِق حارسَ الدفعات · ثمّ `payments_after`
 * ‏تُعيد حساب الحالة · وعندها يرى حارسُ الإلغاء صفرًا من الدفعات الحيّة.
 */
const pay2Id = Array.isArray(pay2.body) ? pay2.body[0]?.id : null;
const softDel = await acc.rpc("app_soft_delete", { p_entity: "payments", p_id: pay2Id });
check("المحاسب يحذف الدفعة — المخرجُ الذي تَعِد به الرسالة موجود", softDel.status < 300, `status=${softDel.status} ${JSON.stringify(softDel.body)?.slice(0, 140)}`);
const cancelAfter = await acc.upd("invoices", `id=eq.${inv2Id}`, { status: "cancelled" });
check("وبعد حذفها تُلغى الفاتورة فعلًا — لا فاتورةٌ محبوسةٌ إلى الأبد",
  cancelAfter.status < 300 && Array.isArray(cancelAfter.body) && cancelAfter.body[0]?.status === "cancelled",
  `status=${cancelAfter.status} ${JSON.stringify(cancelAfter.body)?.slice(0, 160)}`);

if (pay2Id) await svc.del("payments", `id=eq.${pay2Id}`);
if (inv2Id) await svc.del("invoices", `id=eq.${inv2Id}`);

console.log("\n[‏الإشعارات — صندوقُ غيرك ليس صندوقك]");
const otherNotif = await tech.sel("notifications?select=id,recipient_id&limit=200");
/*
 * ‏هويّتُه من **التوكِن** لا من استعلام. صيغتي الأولى قرأتها بـ`employees?limit=1`
 * ‏ظنًّا أنّ RLS تُعيد صفَّه وحده — وسجلُّ الموظّفين مقروءٌ للجميع بقصد، فرجع موظّفٌ
 * ‏عشوائيّ وأعلن الفحصُ ٣٤ إشعارًا «أجنبيًّا» وهي كلُّها له. **إنذارٌ كاذبٌ يُطفئ الفحص**،
 * ‏وهو العطبُ نفسُه الذي بُني هذا الملفّ ليمنعه.
 */
const claims = JSON.parse(Buffer.from(tok.technician.split(".")[1], "base64url").toString("utf8"));
const mine = claims.sub ?? null;
const foreign = (otherNotif.body ?? []).filter((n) => n.recipient_id !== mine);
check("الفنّي لا يرى إشعارات غيره", Array.isArray(otherNotif.body) && foreign.length === 0,
  `أجنبيّة=${foreign.length} من ${rows(otherNotif)}`);

console.log(`\n${fail === 0 ? "✔" : "✗"} ${pass} ناجحًا · ${fail} فاشلًا`);
process.exit(fail === 0 ? 0 : 1);

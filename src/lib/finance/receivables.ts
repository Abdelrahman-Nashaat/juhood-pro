/**
 * Shared receivables KPIs — the single definition used by the dashboard and /finance so the
 * two pages can never disagree.
 *
 * Semantics (credit notes reduce receivables, as in the VAT-return engine in reports.ts):
 *  - a document is COLLECTABLE by its INVOICE STATUS — issued/partially_paid/paid/overdue;
 *    drafts and cancelled never count;
 *  - standard invoices and debit notes (383) ADD to receivables;
 *  - credit notes (381) SUBTRACT their unapplied value;
 *  - per-document outstanding is clamped at 0 (overpayment never becomes negative debt).
 */

export type ReceivableDoc = {
  total: number | string;
  paid_amount: number | string;
  status: string;
  zatca_status: string | null;
  note_type: string | null;
  due_date?: string | null;
  issue_date?: string | null;
};

const COLLECTABLE_STATUS = new Set(["issued", "partially_paid", "paid", "overdue"]);

/**
 * ‏**الاستحقاقُ من حالة الفاتورة، لا من حالتها لدى الزكاة.**
 *
 * ‏كان الشرط يزيد `zatca_status ∈ {cleared, reported}`. والزكاةُ **خارج النطاق بأمر
 * ‏المالك**، فكلُّ فاتورةٍ تُنشأ اليوم تبقى `not_submitted` إلى الأبد ⇒ `isCollectable`
 * ‏تُرجع `false` لكلّ شيء، و«المبالغ المستحقة» تطبع **٠٫٠٠ ر.س** فوق دَينٍ قائم.
 *
 * ‏وقِيس على بيانات الإنتاج يوم ٢٠٢٦-٠٨-٢٩: فاتورةٌ `partially_paid` بإجماليّ ١٣٨٠٠
 * ‏ومدفوعٍ ٤٦٠٠ ⇒ **٩٢٠٠ ر.س متبقّية كانت خارج الحساب كلِّه**، والشاشة تقول ٨٦٢٫٥٠
 * ‏(الفاتورة الوحيدة التي صادف أنّ `zatca_status` فيها `reported`) بدل ١٠٠٦٢٫٥٠.
 *
 * ‏وهو **نفسُ العطب** الذي عطّل زرَّ «تسجيل دفعة» خلف `zatca_icv`: ميزةٌ مُطفأةٌ بأمرٍ
 * ‏صريح تُستعمل شرطًا لميزةٍ عاملة. وأخطرُ منه هنا لأنّه لا يُخفي زرًّا بل **يطبع رقمًا
 * ‏واثقًا خاطئًا** على أهمّ مؤشّرٍ ماليّ — وقارئُه لا يفرّق بينه وبين صفرٍ صحيح.
 *
 * ‏وحالةُ الزكاة تبقى إشارةً **مستقلّة**: `needsAttention` في `/finance` تعدّ المسودّات
 * ‏و`rejected` و`signed` — تنبيهٌ إلى عملٍ ناقص، لا حذفٌ للدَّين من الميزان.
 */
export function isCollectable(d: Pick<ReceivableDoc, "status">): boolean {
  return COLLECTABLE_STATUS.has(d.status);
}

const remaining = (d: ReceivableDoc) => Math.max(0, Number(d.total) - Number(d.paid_amount));

export function receivablesKpis(docs: ReceivableDoc[], todayIso: string) {
  const collectable = docs.filter(isCollectable);
  const positives = collectable.filter((d) => d.note_type !== "credit"); // invoices + debit notes
  const credits = collectable.filter((d) => d.note_type === "credit");

  const gross = positives.reduce((s, d) => s + remaining(d), 0);
  const creditRemaining = credits.reduce((s, d) => s + remaining(d), 0);
  const outstanding = Math.max(0, gross - creditRemaining);

  const overdue = positives
    .filter((d) => d.due_date && d.due_date < todayIso && Number(d.paid_amount) < Number(d.total))
    .reduce((s, d) => s + (Number(d.total) - Number(d.paid_amount)), 0);

  // Net invoiced this month (credit notes subtract — may legitimately go negative).
  const month = todayIso.slice(0, 7);
  const inMonth = (d: ReceivableDoc) => (d.issue_date ?? "").startsWith(month);
  const thisMonth =
    positives.filter(inMonth).reduce((s, d) => s + Number(d.total), 0) -
    credits.filter(inMonth).reduce((s, d) => s + Number(d.total), 0);

  return { outstanding, overdue, thisMonth, gross, creditRemaining };
}

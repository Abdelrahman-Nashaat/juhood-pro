import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  Upload,
  Download,
  FileSpreadsheet,
  Printer,
  QrCode,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card } from "@/components/ui/card";
import { SHOWCASE_CASES, type ShowcaseCase } from "@/lib/showcase";

export const metadata: Metadata = { title: "ابدأ من هنا | جهود برو" };

/**
 * أول صفحة يراها المالك بعد الدخول.
 *
 * الغرض واحد: أن يُرى الفرق في نقرة واحدة. النظام يُعيد حساب ورقتَيه المُصدَرتَين
 * بأرقامهما الخام ويصل إلى نتائج مختلفة؛ وهذا الاختلاف — لا قائمة ميزات — هو الردّ
 * الوحيد المفيد على «التقارير مش كويسة».
 */
export default async function StartPage() {
  const supabase = await createClient();

  // لا تُعرض بطاقة لفحص غير موجود أو محذوف: رابط ميّت على هذه الصفحة تحديدًا أسوأ من
  // غياب البطاقة، لأنها الصفحة التي تُبنى عليها الثقة الأولى.
  const { data: liveTests } = await supabase
    .from("tests")
    .select("id, test_key, status")
    .in("id", SHOWCASE_CASES.map((c) => c.testId))
    .is("deleted_at", null);

  const live = new Set((liveTests ?? []).map((t) => t.id));
  const cases = SHOWCASE_CASES.filter((c) => live.has(c.testId));

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-navy">ابدأ من هنا</h1>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          أرسلتم تقريرين وقلتم إن الاختبارات ليست جيدة. أُدخل التقريران إلى النظام
          <strong className="text-navy"> ببياناتهما الخام كما هي</strong>، وأُعيد حسابهما.
          هذه الصفحة تضع رقم ورقتكم ورقم النظام جنبًا إلى جنب — وتشرح سبب كل فرق.
        </p>
      </div>

      {cases.map((c) => (
        <ComparisonCard key={c.testId} c={c} />
      ))}

      {cases.length === 0 && (
        <Card className="p-5 text-sm text-muted-foreground">
          سجلّا المقارنة غير متاحين حاليًا في قاعدة البيانات.
        </Card>
      )}

      <TryItYourself />
      <WhatWeNeed />
    </div>
  );
}

function ComparisonCard({ c }: { c: ShowcaseCase }) {
  const flipsVerdict = c.rows.some((r) => r.severity === "verdict");
  return (
    <Card className="overflow-hidden">
      <div className="border-b border-border bg-muted/40 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-display text-base font-bold text-navy">{c.titleAr}</h2>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
              flipsVerdict ? "bg-red-100 text-red-800" : "bg-amber-100 text-amber-900"
            }`}
          >
            {flipsVerdict ? "يقلب الحكم" : "دقّة الرقم"}
          </span>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">{c.sourceAr}</p>
      </div>

      {/* min-w-0 + overflow-x-auto: الجدول ثلاثة أعمدة نصّية، ولا يجوز أن يدفع الصفحة أفقيًا على الجوال. */}
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-muted/60">
              <th className="border-b border-border p-3 text-start font-semibold text-navy">القياس</th>
              <th className="border-b border-border p-3 text-center font-semibold text-muted-foreground">
                ورقتكم المُصدَرة
              </th>
              <th className="border-b border-border p-3 text-center font-semibold text-navy">النظام</th>
            </tr>
          </thead>
          <tbody>
            {c.rows.map((r) => (
              <tr key={r.label} className="border-b border-border/60 last:border-0">
                <th scope="row" className="p-3 text-start font-medium text-navy">{r.label}</th>
                {/*
                  ‏tabular-nums لا font-mono: بعض القيم جملٌ عربية، والخطّ أحاديّ العرض
                  يُباعد حروفها فتُقرأ بصعوبة — ظهر ذلك عند التصيير.
                */}
                <td className="p-3 text-center tabular-nums text-muted-foreground">{r.theirs}</td>
                <td className="p-3 text-center font-bold tabular-nums text-navy">{r.ours}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 border-t border-border p-5">
        {c.formula && (
          // كتلة مستقلّة باتجاه LTR — انظر التعليق على `formula` في showcase.ts.
          <div dir="ltr" className="overflow-x-auto rounded-lg border border-border bg-muted/50 p-3 text-center">
            <p className="font-mono text-sm font-bold text-navy">{c.formula.expr}</p>
            <p className="mt-1 font-mono text-xs text-muted-foreground">{c.formula.given}</p>
          </div>
        )}
        <div className="flex gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
          <p className="text-sm leading-7 text-navy">
            <span className="font-bold">سبب الفرق: </span>
            {c.causeAr}
          </p>
        </div>
        <div className="flex gap-2.5">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-navy/60" aria-hidden />
          <p className="text-sm leading-7 text-navy">
            <span className="font-bold">الأثر: </span>
            {c.impactAr}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-border bg-muted/20 px-5 py-4">
        <Link
          href={`/tests/${c.testId}/report`}
          className="inline-flex items-center gap-2 rounded-lg bg-navy px-4 py-2 text-sm font-bold text-white transition hover:bg-navy/90"
        >
          افتح الكشف كاملًا
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </Link>
        <Link
          href={`/tests/${c.testId}`}
          className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-navy transition hover:bg-muted"
        >
          البيانات الخام والحساب
        </Link>
      </div>
    </Card>
  );
}

const TRY_STEPS = [
  {
    icon: Printer,
    title: "افتح كشفًا واطبعه",
    body: "من داخل أي كشف اضغط Ctrl+P. الورقة مقاس A4 جاهزة للتسليم — بالترويسة والتواقيع، بلا قصّ ولا فيض أفقي.",
  },
  {
    icon: QrCode,
    title: "امسح باركود شهادة",
    body: "افتح أي شهادة معتمدة وامسح رمزها بجوّالك. صفحة التحقّق تعمل من أي جهاز وبلا تسجيل دخول — وهذا ما يراه عميلكم.",
    href: "/certificates",
    hrefLabel: "الشهادات",
  },
  {
    icon: Wrench,
    title: "جرّب الإصدار بجهاز منتهي المعايرة",
    body: "اربط فحصًا بجهاز معايرته منتهية ثم حاول إصدار شهادة. النظام يرفض ويقول لماذا — المعايرة شرط إصدار لا حقل يُملأ.",
    href: "/equipment",
    hrefLabel: "الأجهزة والمعايرة",
  },
  {
    icon: BadgeCheck,
    title: "أدخل فحصًا جديدًا",
    body: "اختر أي فحص من التسعة وأدخل قراءات. الحساب يظهر لحظيًا مع المعيار المرجعي لكل معادلة، وأي قيمة تقديرية تُوسَم «تقديري» ولا تدخل شهادة.",
    href: "/tests",
    hrefLabel: "الاختبارات",
  },
];

function TryItYourself() {
  return (
    <Card>
      <div className="border-b border-border px-5 py-4">
        <h2 className="font-display text-base font-bold text-navy">جرّب بنفسك — أربع دقائق</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          كل بند منها يعمل الآن على بيانات حقيقية داخل النظام.
        </p>
      </div>
      <ol className="divide-y divide-border/60">
        {TRY_STEPS.map((s, i) => {
          const Icon = s.icon;
          return (
            <li key={s.title} className="flex gap-3.5 p-5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gold/10 text-gold-600">
                <Icon className="h-4.5 w-4.5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-navy">
                  <span className="text-muted-foreground">{i + 1}. </span>
                  {s.title}
                </p>
                <p className="mt-1 text-sm leading-7 text-muted-foreground">{s.body}</p>
                {s.href && (
                  <Link href={s.href} className="mt-1 inline-block py-1 text-sm font-medium text-gold-600 hover:underline">
                    {s.hrefLabel} ←
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

function WhatWeNeed() {
  return (
    <Card className="border-gold/40 bg-gold/5">
      <div className="border-b border-gold/30 px-5 py-4">
        <h2 className="font-display text-base font-bold text-navy">شيئان فقط نحتاجهما منك</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          كل ما عدا هذين البندين مبنيّ وجاهز؛ وهذان لا يمكن لأحد غيركم توفيرهما.
        </p>
      </div>
      <ol className="divide-y divide-gold/20">
        <li className="flex gap-3.5 p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy text-gold">
            <FileSpreadsheet className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-navy">ملف الإكسل الذي يعبّئه الفنيّون في الموقع</p>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              <b className="text-navy">الرفع يعمل الآن:</b> نزّل القالب، عبّئه في الموقع، وارفعه من
              صفحة الاختبارات — تُنشأ العيّنات والفحوص <b className="text-navy">محسوبة</b> دفعةً واحدة،
              ويُعرض عليك ما سيُنشأ قبل أن يُحفظ شيء. وأرسلوا نسخة واحدة معبّأة من ملفكم أنتم — ولو
              بأرقام قديمة — فنطابق أعمدتنا على ورقتكم بدل أن تغيّروا طريقتكم:
            </p>
            <a
              href="/api/templates/field-data"
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-navy/20 bg-white px-3 py-1.5 text-sm font-medium text-navy transition hover:bg-muted"
            >
              <Download className="h-4 w-4" aria-hidden />
              نزّل قالب بيانات الحقل (Excel)
            </a>
            <Link
              href="/tests"
              className="mt-2 ms-2 inline-flex items-center gap-2 rounded-lg border border-navy/20 bg-white px-3 py-1.5 text-sm font-medium text-navy transition hover:bg-muted"
            >
              <Upload className="h-4 w-4" aria-hidden />
              ارفع ورقة معبّأة
            </Link>
          </div>
        </li>
        <li className="flex gap-3.5 p-5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy text-gold">
            <Wrench className="h-4.5 w-4.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-navy">أجهزتكم الحقيقية وشهادات معايرتها</p>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              سجلّ الأجهزة الحالي بيانات عرض بتواريخ معايرة غير حقيقية. النظام يمنع إصدار أي
              شهادة بجهاز منتهي المعايرة — وهذه حماية لا تعمل إلا بأرقام أجهزتكم الصحيحة.
            </p>
            <Link href="/equipment" className="mt-1 inline-block py-1 text-sm font-medium text-gold-600 hover:underline">
              سجلّ الأجهزة والمعايرة ←
            </Link>
          </div>
        </li>
      </ol>
    </Card>
  );
}

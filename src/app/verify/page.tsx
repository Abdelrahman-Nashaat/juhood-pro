import { ShieldCheck, QrCode, FileCheck2 } from "lucide-react";
import { VerifyForm } from "./verify-form";

export default function VerifyHomePage() {
  return (
    <div className="space-y-8">
      <div className="rounded-2xl border border-navy/10 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gold/15 text-gold-600">
          <ShieldCheck className="h-8 w-8" />
        </div>
        <h1 className="font-display text-2xl font-bold text-navy">التحقق من صحة الشهادات</h1>
        {/*
          ‏النصّ السابق كان يعد بما لا يُسلَّم: «أو أدخل رقم الشهادة يدويًا… **وأن بياناتها
          ‏صحيحة**». والرقم المتسلسل يردّ الحمولة المختصرة عمدًا (هجرة 0020) — وجودٌ وحالةٌ
          ‏بلا بيانات، حمايةً من حصاد بيانات العملاء بتجريب أرقام متتابعة. فمن يُدخل رقمًا
          ‏كان يُوعَد ببيانات ثم يُقال له «لا». ووعدٌ يُخلَف على صفحةٍ غرضها إثبات المصداقية
          ‏يضرّ أكثر ممّا يضرّ نقصُ الوعد. وكذلك «أو الختم»: لا رمز على الختم أصلًا.
        */}
        <p className="mx-auto mt-2 max-w-xl text-sm leading-7 text-muted-foreground">
          امسح رمز الـ QR المطبوع على الشهادة أو التقرير لعرض بياناتها كاملة. وإن كان لديك رقم
          الشهادة وحده، فأدخِله للتأكّد من أنها صادرة ومعتمدة من شركة جهود برو المحدودة.
        </p>
        <div className="mx-auto mt-6 max-w-xl">
          <VerifyForm />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: QrCode, title: "امسح الرمز", desc: "وجّه كاميرا الجوال إلى رمز QR على الوثيقة." },
          { icon: FileCheck2, title: "تظهر البيانات كاملة", desc: "العميل والمشروع والنتائج المعتمدة وتاريخ تنفيذ الاختبار." },
          { icon: ShieldCheck, title: "والرقم وحده يكفي للأصالة", desc: "أي رقم غير صحيح أو ملغى يظهر كغير معتمد فورًا." },
        ].map((f) => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="rounded-xl border border-border bg-white p-5 text-center">
              <Icon className="mx-auto mb-2 h-6 w-6 text-navy" />
              <p className="text-sm font-bold text-navy">{f.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{f.desc}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

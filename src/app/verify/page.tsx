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
        <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
          امسح رمز الـ QR الموجود على الشهادة أو الختم، أو أدخل رقم الشهادة يدويًا للتأكد من أنها صادرة
          ومعتمدة من شركة جهود برو المحدودة وأن بياناتها صحيحة.
        </p>
        <div className="mx-auto mt-6 max-w-xl">
          <VerifyForm />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { icon: QrCode, title: "امسح الرمز", desc: "وجّه كاميرا الجوال إلى رمز QR على الشهادة." },
          { icon: FileCheck2, title: "تأكّد من الأصالة", desc: "تظهر بيانات العميل وحالة الاعتماد ومصدرها." },
          { icon: ShieldCheck, title: "مقاومة التزوير", desc: "أي رقم غير صحيح أو ملغى يظهر كغير معتمد فورًا." },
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

import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { getLetterhead } from "@/lib/company/letterhead";
import { ContactLine } from "@/components/company/contact-line";

export const metadata: Metadata = {
  title: "التحقق من الشهادات | جهود برو",
  description: "تحقّق من أصالة شهادات الاعتماد الصادرة عن شركة جهود برو المحدودة لاختبار التربة ومواد البناء.",
};

/*
 * ‏صفحة `/verify` ساكنة، فلولا هذا السطر لَخُبِز رقم الهاتف وقت البناء وبقي على حاله حتى
 * ‏النشرة التالية — أي العيب نفسه الذي أُصلح للتوّ، بصورة أبطأ. ساعة كافية: بيانات الترويسة
 * ‏لا تتغيّر إلا نادرًا، وأسوأ أثر للتأخّر ساعةٌ برقم قديم لا شهرٌ به.
 * ‏و`/verify/[code]` يبقى `force-dynamic` كما هو — الإعداد الأخصّ يغلب.
 */
export const revalidate = 3600;

export default async function VerifyLayout({ children }: { children: React.ReactNode }) {
  // ‏من `company_settings` لا من نصٍّ مكتوب هنا: هذه الصفحة يفتحها من يريد التأكّد من
  // ‏شهادة، فإن أراد الاتصال بالمختبر وجب أن يصل إليه. كان الذيل يحمل الرقم القديم.
  const letterhead = await getLetterhead();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="border-b border-navy/10 bg-navy text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
          <Link href="/verify" className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-nav.png" alt="جهود برو" className="h-10 w-10 rounded-lg border border-gold/40 object-cover" />
            <div className="leading-tight">
              <p className="font-display text-sm font-bold">شركة جهود برو المحدودة</p>
              <p className="text-[10px] text-gold-300">التحقق من الشهادات المعتمدة</p>
            </div>
          </Link>
          <span className="hidden items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs text-gold-200 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5" /> بوابة التحقق الرسمية
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">{children}</main>

      <footer className="border-t border-navy/10 bg-white">
        <div className="mx-auto max-w-3xl px-4 py-5 text-center text-xs text-muted-foreground">
          <p className="font-display font-semibold text-gold-600">جودة نختبرها.. وثقة نبني عليها</p>
          {/* ‏المقاطع لا سلسلة مجموعة: الرقم على **صفحة التحقّق العامة** كان يُعرض مقلوبًا،
              ‏وهي آخر مكان يحتمل ذلك: من يفتحها يسأل «هل هذه جهة حقيقية؟» ويتصل ليتأكّد. */}
          <ContactLine
            className="mt-1"
            parts={[letterhead.nameAr, letterhead.address, letterhead.phone, letterhead.website]}
          />
        </div>
      </footer>
    </div>
  );
}

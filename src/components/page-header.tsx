import * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export function PageHeader({
  title,
  description,
  backHref,
  backLabel,
  children,
}: {
  title: string;
  description?: string;
  backHref?: string;
  backLabel?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        {/*
          ‏الحشوة الرأسية ليست زينة: بلا `py` كان ارتفاع الرابط ١٦px — أقلّ من الحدّ الأدنى
          ‏٢٤×٢٤ في WCAG 2.5.8، وهو رابط «رجوع» يضغطه فنّيّ بإبهامه في الموقع. و`-mx-1`
          ‏يُبقي المحاذاة البصرية كما هي رغم اتّساع منطقة اللمس.
        */}
        {backHref && (
          <Link
            href={backHref}
            className="-mx-1 mb-1 inline-flex items-center gap-1 px-1 py-1.5 text-xs text-muted-foreground transition hover:text-navy"
          >
            <ChevronRight className="h-3.5 w-3.5" />
            {backLabel ?? "رجوع"}
          </Link>
        )}
        <h1 className="font-display text-xl font-bold text-navy lg:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {/*
        ‏`flex-wrap` لا زينة: `shrink-0` بلا التفاف كان يدفع الأزرار خارج شاشة ٣٩٠px، و`body`
        ‏عندنا `overflow-x:hidden` ⇒ الزرّ لا يُقصّ فقط بل **يصير غير قابل للوصول** بلا أي
        ‏شريط تمرير يدلّ عليه. قِيس على الإنتاج: صفّ أزرار التقرير ٦٢٠px داخل ٣٨٠px.
      */}
      {children && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{children}</div>}
    </div>
  );
}

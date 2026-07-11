import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Server-friendly pager for searchParams-driven lists. `makeHref(page)` must preserve the
 * caller's other params. Renders nothing for a single page.
 */
export function ListPagination({
  page, pageSize, total, makeHref,
}: {
  page: number; pageSize: number; total: number; makeHref: (page: number) => string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const clamped = Math.min(Math.max(1, page), pages);
  const btn = "inline-flex h-8 items-center gap-1 rounded-md border border-border px-2.5 text-xs font-medium text-navy hover:bg-muted";
  const disabled = "pointer-events-none opacity-40";
  return (
    <nav className="flex items-center justify-between gap-2 border-t border-border px-4 py-3" aria-label="ترقيم الصفحات">
      <p className="text-xs text-muted-foreground">
        صفحة {clamped} من {pages} — الإجمالي {total}
      </p>
      <div className="flex gap-1.5">
        <Link className={`${btn} ${clamped <= 1 ? disabled : ""}`} href={makeHref(clamped - 1)} aria-disabled={clamped <= 1}>
          <ChevronRight className="h-3.5 w-3.5" /> السابق
        </Link>
        <Link className={`${btn} ${clamped >= pages ? disabled : ""}`} href={makeHref(clamped + 1)} aria-disabled={clamped >= pages}>
          التالي <ChevronLeft className="h-3.5 w-3.5" />
        </Link>
      </div>
    </nav>
  );
}

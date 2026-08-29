import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BellRing, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import { MarkAllReadButton } from "./mark-all-read";

export const metadata: Metadata = { title: "الإشعارات | جهود برو" };

const PAGE_SIZE = 30;

/**
 * ‏**صفحةُ الإشعارات — لأنّ الجرس كان سقفًا صامتًا.**
 *
 * ‏كان الجرس يقرأ **١٢** إشعارًا ويعرض عدّادًا بالكلّ. وعلى بيئة الاختبار كان العدّاد
 * ‏يقول «٥٢ غير مقروء» والقائمةُ فيها اثنا عشر — **ولا سبيل إلى البقيّة**: لا «عرض الكل»،
 * ‏ولا سطرَ يقول إنّ هناك بقيّة. وإشعارٌ لا يراه صاحبُه لم يقع.
 *
 * ‏وهي القاعدة نفسُها التي كُتبت في `SEARCH_ID_CAP`: **حين يُبلَغ السقف يُقال**. سقفٌ
 * ‏صامتٌ يجعل الجزءَ يُقرَأ كاملًا — وهنا الجزءُ رُبعُ ما وقع.
 *
 * ‏والقراءةُ محكومةٌ بـRLS (`recipient_id = auth.uid()`)، فهذه إشعاراتُ صاحبِ الجلسة
 * ‏وحدَه ولو كان مديرًا.
 */
export default async function NotificationsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; unread?: string }>;
}) {
  const ctx = await getEmployeeContext();
  if (!ctx) redirect("/login");
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const onlyUnread = sp.unread === "1";

  const supabase = await createClient();
  let query = supabase
    .from("notifications")
    .select("id, kind, title, body, href, read_at, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (onlyUnread) query = query.is("read_at", null);
  const { data: rows, count, error } = await query;

  const { count: unreadCount, error: unreadError } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .is("read_at", null);

  /*
   * ‏**قراءةٌ تفشل لا تصير «لا إشعارات».** نفسُ عيبِ لوحة التحكّم: صفحةٌ تقول «لا شيء
   * ‏لك» عن استعلامٍ لم يُنفَّذ هي أسوأ من صفحةٍ تقول «تعذّرت القراءة» — الأولى تُنهي
   * ‏السؤال، والثانية تفتحه.
   */
  const failed = !!error || !!unreadError;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
  const qs = (p: number) => {
    const u = new URLSearchParams();
    if (onlyUnread) u.set("unread", "1");
    if (p > 1) u.set("page", String(p));
    const s = u.toString();
    return s ? `/notifications?${s}` : "/notifications";
  };

  return (
    <div>
      <PageHeader
        title="الإشعارات"
        description={
          failed
            ? "تعذّرت قراءة الإشعارات"
            : `${count ?? 0} إشعارًا${(unreadCount ?? 0) > 0 ? ` · ${unreadCount} غير مقروء` : ""}`
        }
        backHref="/dashboard"
        backLabel="لوحة التحكم"
      >
        {(unreadCount ?? 0) > 0 && <MarkAllReadButton />}
      </PageHeader>

      {failed ? (
        <Card>
          <CardContent className="p-6 text-sm leading-6 text-red-900">
            تعذّرت قراءة الإشعارات — أعد تحميل الصفحة، وإن تكرّر فأبلِغ مدير النظام.
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="mb-3 flex gap-2 text-sm">
            <Link
              href="/notifications"
              className={`rounded-lg border px-3 py-1.5 ${onlyUnread ? "border-navy/15 text-navy hover:bg-muted" : "border-gold bg-gold/10 font-semibold text-navy"}`}
            >
              الكل
            </Link>
            <Link
              href="/notifications?unread=1"
              className={`rounded-lg border px-3 py-1.5 ${onlyUnread ? "border-gold bg-gold/10 font-semibold text-navy" : "border-navy/15 text-navy hover:bg-muted"}`}
            >
              غير المقروء{(unreadCount ?? 0) > 0 ? ` (${unreadCount})` : ""}
            </Link>
          </div>

          <Card>
            <CardContent className="p-0">
              {(rows ?? []).length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {onlyUnread ? "لا إشعارات غير مقروءة." : "لا إشعارات بعد."}
                </p>
              ) : (
                <ul>
                  {(rows ?? []).map((n) => {
                    const body = (
                      <>
                        <p className={`text-sm ${n.read_at ? "text-navy/80" : "font-semibold text-navy"}`}>{n.title}</p>
                        {n.body && <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{n.body}</p>}
                        <p className="mt-1 text-[11px] text-muted-foreground/80">{formatDateTime(n.created_at)}</p>
                      </>
                    );
                    return (
                      <li key={n.id} className={`border-b border-border/50 last:border-b-0 ${n.read_at ? "" : "bg-gold/5"}`}>
                        {/*
                          ‏الوجهةُ رابطٌ حقيقيّ لا زرًّا يُوجّه بجافاسكربت: تُفتح في تبويبٍ
                          ‏جديد، وتُقرأ في شريط الحالة، وتعمل بلا جافاسكربت — وهي وجهةٌ
                          ‏محفوظةٌ في السجلّ أصلًا.
                        */}
                        {n.href ? (
                          <Link href={n.href} className="block px-4 py-3 transition hover:bg-muted/60">{body}</Link>
                        ) : (
                          <div className="px-4 py-3">{body}</div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <p className="flex items-center gap-1.5">
              <BellRing className="h-4 w-4 text-gold-600" aria-hidden /> الإجمالي: {count ?? 0}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 && <Link href={qs(page - 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">السابق</Link>}
              <span>صفحة {page} من {totalPages}</span>
              {page < totalPages && <Link href={qs(page + 1)} className="rounded-lg border border-navy/15 px-3 py-1.5 text-navy hover:bg-muted">التالي</Link>}
            </div>
          </div>

          <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
            <CheckCheck className="h-3.5 w-3.5" aria-hidden />
            فتحُ الإشعار من الجرس يجعله مقروءًا. وهذه الصفحة تعرضها كلَّها — الجرس يعرض أحدثَ اثني عشر.
          </p>
        </>
      )}
    </div>
  );
}

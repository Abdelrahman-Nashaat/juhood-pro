"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Notif = {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

function timeAgoAr(iso: string): string {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
  if (s < 60) return rtf.format(-s, "second");
  const m = Math.round(s / 60);
  if (m < 60) return rtf.format(-m, "minute");
  const h = Math.round(m / 60);
  if (h < 24) return rtf.format(-h, "hour");
  return rtf.format(-Math.round(h / 24), "day");
}

/** ‏أحدثُ ما يُعرض في الجرس. وما زاد يُقال عدده ويُفتح في `/notifications`. */
const LIST_LIMIT = 12;

/** In-app notifications bell (spec §4) — Supabase Realtime + RLS-scoped reads. */
export function NotificationsBell({ employeeId }: { employeeId: string }) {
  const router = useRouter();
  const [items, setItems] = React.useState<Notif[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [total, setTotal] = React.useState(0);
  const [failed, setFailed] = React.useState(false);
  const supabaseRef = React.useRef(createClient());

  /*
   * ‏**عيبان أُصلحا هنا، وكلاهما من عائلةٍ واحدة: الصمت.**
   *
   * ‏١. **سقفٌ صامت.** كانت القائمة تقرأ اثني عشر والعدّاد يقول الكلّ. فعلى بيئةٍ فيها
   *    ‏٥٢ غير مقروء يرى صاحبُها اثني عشر **ولا سبيل إلى البقيّة**: لا «عرض الكل»، ولا
   *    ‏سطرَ يقول إنّ هناك بقيّة. وإشعارٌ لا يراه صاحبُه لم يقع. والقاعدة المكتوبة في
   *    `SEARCH_ID_CAP`: **حين يُبلَغ السقف يُقال** — والآن يُقال ومعه بابٌ إلى الكلّ.
   *
   * ‏٢. **خطأُ قراءةٍ مبتلَع.** كان `{ data }` يُقرأ و`error` يُهمَل، فيصير عطلُ شبكةٍ أو
   *    ‏منعٌ بـRLS **«لا إشعارات»** — جوابًا واثقًا يُنهي السؤال. وهو عينُ ما وقع في
   *    ‏لوحة التحكّم. الآن يُقال «تعذّرت القراءة» ويبقى السؤال مفتوحًا.
   */
  const refresh = React.useCallback(async () => {
    const supabase = supabaseRef.current;
    const [list, unreadRes, totalRes] = await Promise.all([
      supabase.from("notifications").select("id, kind, title, body, href, read_at, created_at")
        .order("created_at", { ascending: false }).limit(LIST_LIMIT),
      supabase.from("notifications").select("*", { count: "exact", head: true }).is("read_at", null),
      supabase.from("notifications").select("*", { count: "exact", head: true }),
    ]);
    if (list.error || unreadRes.error || totalRes.error) {
      setFailed(true);
      return;
    }
    setFailed(false);
    setItems((list.data as Notif[]) ?? []);
    setUnread(unreadRes.count ?? 0);
    setTotal(totalRes.count ?? 0);
  }, []);

  React.useEffect(() => {
    void refresh();
    const supabase = supabaseRef.current;
    const channel = supabase
      .channel(`notifications:${employeeId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${employeeId}` }, () => {
        void refresh();
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [employeeId, refresh]);

  /*
   * ‏**ولا يُبتلع خطأُ هذا أيضًا.** كتبتُ زرَّ الصفحة يقرأ `error` ويُعلِنه،
   * ‏وكتبتُ في شرحه أنّ صيغة الجرس تُطلق التحديث ولا تنظر في نتيجته — **ثمّ تركتُ
   * ‏الجرس كما هو** في الالتزام نفسه. زرّان باسمٍ واحد وسلوكين مختلفين — وهو
   * `fix-the-measure-not-the-component` ‏بعينه، في الملفّ الذي أصلحتُ جارَه.
   */
  async function markAllRead() {
    const { error } = await supabaseRef.current
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    if (error) {
      toast.error("تعذّر تحديد الإشعارات كمقروءة — أعد المحاولة.");
      return;
    }
    void refresh();
  }

  async function open(n: Notif) {
    if (!n.read_at) {
      // ‏وفشلُ التأشير لا يمنع الذهاب: الوجهة هي ما يريده المستخدم،
      // ‏وإنما يُقال له لماذا بقي الإشعار غيرَ مقروء.
      const { error } = await supabaseRef.current
        .from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id);
      if (error) toast.error("تعذّر تأشير الإشعار كمقروء.");
      void refresh();
    }
    if (n.href) router.push(n.href);
  }

  return (
    <DropdownMenu onOpenChange={(o) => { if (o) void refresh(); }}>
      <DropdownMenuTrigger asChild>
        <button className="relative rounded-lg p-2 text-navy hover:bg-navy/5" aria-label={`الإشعارات${unread ? ` (${unread} غير مقروء)` : ""}`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -start-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {unread > 99 ? "99+" : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold text-navy">الإشعارات</p>
          {unread > 0 && (
            <button onClick={markAllRead} className="flex items-center gap-1 text-xs text-gold-600 hover:underline">
              <CheckCheck className="h-3.5 w-3.5" /> تحديد الكل كمقروء
            </button>
          )}
        </div>
        <ul className="max-h-96 overflow-y-auto">
          {failed && (
            <li className="px-3 py-6 text-center text-sm text-red-800">
              تعذّرت قراءة الإشعارات — أعد فتح القائمة.
            </li>
          )}
          {!failed && items.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">لا إشعارات.</li>}
          {items.map((n) => (
            <li key={n.id}>
              <button
                onClick={() => void open(n)}
                className={`w-full border-b border-border/50 px-3 py-2.5 text-start transition hover:bg-muted/60 ${n.read_at ? "" : "bg-gold/5"}`}
              >
                <p className={`text-sm ${n.read_at ? "text-navy/80" : "font-semibold text-navy"}`}>{n.title}</p>
                {n.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{n.body}</p>}
                <p className="mt-0.5 text-[11px] text-muted-foreground/80">{timeAgoAr(n.created_at)}</p>
              </button>
            </li>
          ))}
        </ul>
        {!failed && total > 0 && (
          <div className="border-t border-border px-3 py-2 text-center">
            <Link href="/notifications" className="text-xs font-medium text-gold-600 hover:underline">
              {total > items.length
                ? `عرض الكل (${total}) — الجرس يعرض أحدث ${items.length}`
                : "عرض كل الإشعارات"}
            </Link>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

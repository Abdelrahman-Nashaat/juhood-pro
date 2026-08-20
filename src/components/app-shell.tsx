"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import {
  LayoutDashboard,
  ClipboardList,
  Users,
  FlaskConical,
  FileText,
  BadgeCheck,
  Wrench,
  UserCog,
  Settings,
  Receipt,
  ScrollText,
  ShieldAlert,
  Archive,
  Building2,
  TestTubes,
  Drill,
  Compass,
  Loader2,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { signOut } from "@/lib/actions/auth";
import { NotificationsBell } from "@/components/notifications-bell";
import { ROLE_LABELS_AR, type Employee } from "@/lib/types";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  enabled: boolean;
  managerOnly?: boolean;
  /** Restrict to these roles (UX gate; the page itself enforces the real permission). */
  roles?: Employee["role"][];
};

const NAV: NavItem[] = [
  { href: "/start", label: "ابدأ من هنا", icon: Compass, enabled: true },
  { href: "/dashboard", label: "لوحة التحكم", icon: LayoutDashboard, enabled: true },
  { href: "/requests", label: "الطلبات", icon: ClipboardList, enabled: true },
  { href: "/clients", label: "العملاء", icon: Users, enabled: true },
  { href: "/projects", label: "المشاريع", icon: Building2, enabled: true },
  { href: "/certificates", label: "الشهادات", icon: BadgeCheck, enabled: true },
  { href: "/samples", label: "العينات", icon: TestTubes, enabled: true },
  { href: "/boreholes", label: "الجسّات", icon: Drill, enabled: true },
  { href: "/tests", label: "الاختبارات", icon: FlaskConical, enabled: true },
  { href: "/equipment", label: "الأجهزة والمعايرة", icon: Wrench, enabled: true },
  { href: "/reports", label: "التقارير", icon: FileText, enabled: true },
  { href: "/archive", label: "الأرشيف", icon: Archive, enabled: true },
  { href: "/finance", label: "الفوترة والمحاسبة", icon: Receipt, enabled: true, roles: ["manager", "accountant"] },
  { href: "/employees", label: "الموظفون", icon: UserCog, enabled: true, managerOnly: true },
  { href: "/audit", label: "سجل التدقيق", icon: ScrollText, enabled: true, managerOnly: true },
  { href: "/audit/errors", label: "أخطاء النظام", icon: ShieldAlert, enabled: true, managerOnly: true },
  { href: "/settings", label: "الإعدادات", icon: Settings, enabled: true, managerOnly: true },
];

export default function AppShell({
  employee,
  children,
}: {
  employee: Employee;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const asideRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  /*
   * ‏الدرج المغلق على الهاتف كان يبتلع التركيز.
   *
   * ‏كان يُركن خارج الشاشة بـ`translate-x-full` وحده، فيبقى في شجرة الوصول وفي ترتيب
   * ‏التبويب: **أول ضغطة Tab على أي صفحة تهبط على رابط لا يراه أحد**، وقارئ الشاشة يقرأ
   * ‏سبعة عشر رابطًا قبل المحتوى. و`overflow-x: hidden` في `globals.css` كان يخفي العرَض
   * ‏البصريّ وحده فبدا الأمر مُصلَحًا. العلاج `visibility: hidden`: يُخرجه من الشجرة ومن
   * ‏ترتيب التبويب معًا، وينتقل انتقالًا مُتقطّعًا في نهاية الحركة فيبقى الانزلاق كما هو.
   *
   * ‏ولأنه صار درجًا حقيقيًّا: Escape يغلقه، والتركيز يدخله عند الفتح ويعود إلى زرّه عند
   * ‏الإغلاق — وإلا وقف مستخدم لوحة المفاتيح داخل قائمة لا سبيل للخروج منها.
   */
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    // ‏تُنسَخ العقدتان الآن لا في التنظيف: وقتَ التنظيف يكون الدرج قد أُغلق وقد تتغيّر المراجع.
    const aside = asideRef.current;
    const toggle = toggleRef.current;
    aside?.querySelector<HTMLElement>("a,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      // ‏لا يُسترجع التركيز إلا إن كان داخل الدرج فعلًا: إغلاقه بالنقر على الخلفية بالفأرة
      // ‏بينما التركيز في مكان آخر لا يُفترض أن يقفز بالمستخدم إلى الزرّ.
      const inside = aside && document.activeElement && aside.contains(document.activeElement);
      if (inside || document.activeElement === document.body) toggle?.focus();
    };
  }, [open]);

  const items = NAV.filter(
    (i) =>
      (!i.managerOnly || employee.role === "manager") &&
      (!i.roles || i.roles.includes(employee.role)),
  );

  /*
   * ‏أطول مسار مطابق يفوز. بدون ذلك يُضاء «سجل التدقيق» و«أخطاء النظام» معًا داخل
   * ‏/audit/errors، فيبدو الشريط الجانبي وكأنه لا يعرف أين المستخدم واقف.
   */
  const activeHref = items
    .filter((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar */}
      <aside
        ref={asideRef}
        id="app-nav"
        aria-label="القائمة الرئيسية"
        className={`fixed inset-y-0 right-0 z-40 w-64 transform bg-navy text-white transition-[transform,visibility] lg:static lg:visible lg:translate-x-0 print:hidden ${
          open ? "visible translate-x-0" : "invisible translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-nav.png" alt="جهود برو" className="h-9 w-9 rounded-lg border border-gold/40 object-cover" />
          <div className="leading-tight">
            <p className="font-display text-sm font-bold">جهود برو</p>
            <p className="text-[10px] text-gold-300">نظام المختبر</p>
          </div>
        </div>

        <nav className="flex flex-col gap-1 p-3">
          {items.map((item) => {
            const active = item.href === activeHref;
            const Icon = item.icon;
            if (!item.enabled) {
              return (
                <span
                  key={item.href}
                  className="flex cursor-not-allowed items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm text-white/35"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </span>
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[9px] text-white/50">
                    قريبًا
                  </span>
                </span>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition ${
                  active
                    ? "bg-gold/15 font-semibold text-gold"
                    : "text-white/80 hover:bg-white/5"
                }`}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </aside>

      {/* Backdrop (mobile) */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden print:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-navy/10 bg-white px-4 lg:px-6 print:hidden">
          <button
            ref={toggleRef}
            className="rounded-lg p-2 text-navy hover:bg-navy/5 lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "إغلاق القائمة" : "فتح القائمة"}
            aria-expanded={open}
            aria-controls="app-nav"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>

          <div className="ms-auto flex items-center gap-3">
            <NotificationsBell employeeId={employee.id} />
            <div className="text-end leading-tight">
              <p className="text-sm font-semibold text-navy">{employee.full_name}</p>
              <p className="text-xs text-gold-600">{ROLE_LABELS_AR[employee.role]}</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-navy text-sm font-semibold text-gold">
              {employee.full_name.trim().charAt(0)}
            </div>
            <form action={signOut}>
              <SignOutButton />
            </form>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 print:p-0">{children}</main>
      </div>
    </div>
  );
}

/** Disabled + spinner while the sign-out server action runs (slow networks invited double-clicks). */
function SignOutButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      /* ‏الكلمة «خروج» مخفيّة دون ٦٤٠px (`hidden sm:inline`)، فيبقى الزرّ أيقونةً بلا اسم
         ‏متاح: قارئ الشاشة على الهاتف يقول «زر» فقط — وهو الزرّ الذي ينهي الجلسة. اسمٌ
         ‏ثابت لا يعتمد على عرض الشاشة (WCAG 4.1.2). */
      aria-label="تسجيل الخروج"
      className="flex items-center gap-1.5 rounded-lg border border-navy/15 px-3 py-2 text-sm text-navy transition hover:bg-navy/5 disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
      <span className="hidden sm:inline">{pending ? "جارٍ الخروج…" : "خروج"}</span>
    </button>
  );
}

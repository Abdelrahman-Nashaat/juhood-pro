import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Format a number as SAR currency (Arabic-Indic grouping, 2 decimals). */
export function formatSAR(value: number | string | null | undefined): string {
  const n = typeof value === "string" ? Number(value) : value ?? 0;
  if (!Number.isFinite(n)) return "0.00 ر.س";
  return `${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ر.س`;
}

// All display formatting is pinned to KSA time (Asia/Riyadh = UTC+3, no DST): on Vercel the
// server clock is UTC, so unpinned formatting would show 00:00–02:59 KSA events on the
// PREVIOUS day — including on certificates and the public verify page. Shifting the instant
// by +3h and reading UTC parts is DST-free and identical on server and client (no hydration
// mismatch). Date-only strings ("YYYY-MM-DD" parse as UTC midnight) keep their date under +3.
const KSA_OFFSET_MS = 3 * 60 * 60 * 1000;
const toRiyadh = (value: string): Date | null => {
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + KSA_OFFSET_MS);
};

/** Today's date in KSA (Asia/Riyadh, UTC+3) as YYYY-MM-DD — for "as of today" business cutoffs
 *  (overdue receivables, this-month totals). Using the server's UTC date would flip a day early
 *  during 00:00–02:59 Riyadh, so every "today" boundary must go through here. */
export function riyadhTodayIso(): string {
  return new Date(Date.now() + KSA_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * ‏شهرُ لحظةٍ ما **بتقويم الرياض** — `YYYY-MM`.
 *
 * ‏`created_at.slice(0, 7)` يقصّ الشهرَ من نصٍّ بتوقيت UTC، فطلبٌ سُجّل الساعة ٠١:٠٠
 * ‏من أوّل الشهر بالرياض (٢٢:٠٠ UTC من آخر الشهر الماضي) يُحتسب **على الشهر الماضي**
 * ‏في أعمدة لوحة التحكّم. ثلاثُ ساعاتٍ في أوّل كلّ شهر، وهي بالضبط الساعات التي
 * ‏يُكتب فيها عملُ اليوم الميدانيّ.
 */
export function riyadhMonthKey(iso: string | null | undefined): string {
  const d = toRiyadh(iso ?? "");
  return d ? d.toISOString().slice(0, 7) : "";
}

/**
 * ‏أوّلُ يومٍ في الشهر الذي يسبق شهرَ **اليوم بالرياض** بـ`monthsBack` — `YYYY-MM-DD`.
 *
 * ‏و`monthsBack = 0` تعني أوّلَ الشهر الجاري. والمرجعُ `riyadhTodayIso()` لا ساعةُ
 * ‏الخادم: على Vercel هي UTC، فتقع حدودُ الشهر قبل موعدها بثلاث ساعات.
 */
export function riyadhMonthStartIso(monthsBack = 0): string {
  const [y, m] = riyadhTodayIso().split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return d.toISOString().slice(0, 10);
}

/**
 * ISO timestamp N hours before now (an absolute instant, so no timezone shift applies).
 * Lives here, like `riyadhTodayIso`, because reading the clock inside a component render is
 * impure — the lint rule that says so is right, and this is the seam that satisfies it.
 */
export function isoHoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

/** Format an ISO date/timestamp as Gregorian dd/MM/yyyy in KSA time (stable, ar-friendly). */
export function formatDate(value: string | null | undefined): string {
  const d = value ? toRiyadh(value) : null;
  if (!d) return "—";
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

/** Format an ISO date as Umm al-Qura Hijri (KSA official calendar), e.g. ١٥ محرم ١٤٤٨ هـ. */
export function formatHijri(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura", {
      day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Riyadh",
    }).format(d); // locale already appends the era marker "هـ"
  } catch {
    return "—";
  }
}

/** Format a timestamp as dd/MM/yyyy HH:mm in KSA time. */
export function formatDateTime(value: string | null | undefined): string {
  const d = value ? toRiyadh(value) : null;
  if (!d) return "—";
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()} ${hh}:${mi}`;
}

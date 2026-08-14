import "server-only";
import { logError } from "@/lib/observability/log";

/**
 * User-facing Arabic message for a Supabase/Postgres failure. The raw English message is
 * logged server-side (Vercel logs) — it must never reach the Arabic UI verbatim.
 */
export function arDbError(error: { code?: string; message: string }, context?: string): string {
  logError("db.error", { context: context ?? null, code: error.code ?? null, msg: error.message });
  // Our own DB triggers RAISE user-facing Arabic messages (e.g. the ZATCA immutability guards) —
  // pass those through instead of masking them with the generic code mapping.
  if (/[؀-ۿ]/.test(error.message)) return error.message;
  switch (error.code) {
    case "23505": return "القيمة مكرّرة — يوجد سجل آخر بنفس البيانات (رقم أو كود مستخدم من قبل).";
    case "23503": return "لا يمكن التنفيذ — السجل مرتبط ببيانات أخرى قائمة.";
    case "23514": return "قيمة غير مقبولة — تحقق من الحقول المُدخلة.";
    case "42501": return "ليست لديك صلاحية لهذا الإجراء.";
    case "PGRST116": return "السجل غير موجود أو ليست لديك صلاحية الاطلاع عليه.";
    default: return "تعذّر تنفيذ العملية — حاول مرة أخرى، وإن تكرر الخطأ فراجع مدير النظام.";
  }
}

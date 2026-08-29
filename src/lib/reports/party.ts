import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * ‏من أيّ عميلٍ تقريرٌ لم يُربط بعميل عند إنشائه.
 *
 * `reports.client_id` يُكتب مرّةً واحدة: `deriveFromRequest` وقت الإنشاء. فإن أُنشئ التقرير
 * ‏من اختبارٍ لم يكن مربوطًا بطلبٍ **بعد**، بقي العمود فارغًا إلى الأبد ولو رُبط الاختبار
 * ‏لاحقًا. والنتيجة شهادةٌ بلا اسم عميل — عنصرٌ يوجبه ISO 17025 §7.8.2.1(e).
 *
 * ‏وهذا بالضبط ما حدث على الإنتاج: `JPR-CERT-2026-00014` (فوق `JPR-RPT-2026-00016`) سارية
 * ‏ولقطتها `client_name = null`، لأن التقرير أُنشئ و`request_id` فيه `null`.
 *
 * ‏فالطرف يُشتقّ **حيًّا من اختبارات التقرير** وقت الإصدار — مثل بوّابة المعايرة في المسار
 * ‏نفسه تمامًا، وللسبب نفسه: ألّا يتوقّف الحكم على عمر عمودٍ خُزِّن يومًا ما.
 *
 * ‏وتضاربُ العملاء يُرفَض ولا يُختار منه واحد: تقريرٌ يجمع اختبارات عميلين ثم يشهد لأحدهما
 * ‏وثيقةٌ تكذب. أمّا المشروع فقد يتعدّد في دراسةٍ واحدة بحقّ، فيُترك فارغًا عند التعدّد.
 */

export type PartyCandidate = { id?: string | null; client_id: string | null; project_id: string | null };

export type PartyPick =
  | { ok: true; clientId: string | null; projectId: string | null }
  | { ok: false; clients: string[] };

export function pickReportParty(candidates: PartyCandidate[]): PartyPick {
  const clients = [...new Set(candidates.map((c) => c.client_id).filter((v): v is string => !!v))];
  if (clients.length > 1) return { ok: false, clients };

  const projects = [...new Set(candidates.map((c) => c.project_id).filter((v): v is string => !!v))];
  return {
    ok: true,
    clientId: clients[0] ?? null,
    projectId: projects.length === 1 ? projects[0] : null,
  };
}

/**
 * ‏**الطرفُ المعروضُ الآن، لا وقتَ الإصدار وحدَه.**
 *
 * `pickReportParty` ‏كانت تُستدعى في مسار إصدار الشهادة فقط، فتُثبّت العميل على التقرير
 * ‏عندها. والنتيجة أنّ **التقرير المطبوع قبل شهادته** يظهر بـ«العميل: —» وهو عنصرٌ
 * ‏يوجبه ISO 17025 §7.8.2.1(e) — وقيسَ على الإنتاج بالنظر في PDF الصادر عن
 * `JPR-RPT-2026-00016`: ‏الوثيقةُ كاملةٌ إلّا اسم العميل، وهو **مشتقٌّ بلا لبس** من
 * ‏اختباراتها.
 *
 * ‏فتُشتقّ هنا للعرض والتصدير معًا، من المصدر الأوّلي نفسِه (اختبار ← طلب ← عميل)،
 * ‏بلا كتابةٍ في القاعدة: العرضُ لا يغيّر بيانات. وتضاربُ العملاء يُترك فراغًا ولا
 * ‏يُختار منه واحد — وثيقةٌ تشهد لأحد عميلَين تكذب.
 */
export async function resolveDisplayParty(
  supabase: SupabaseClient<Database>,
  report: { client_id: string | null; project_id: string | null },
  testIds: string[],
): Promise<{ clientId: string | null; projectId: string | null; requestSerial: string | null }> {
  const stored = { clientId: report.client_id, projectId: report.project_id, requestSerial: null };
  if (report.client_id || testIds.length === 0) return stored;
  const { data, error } = await supabase
    .from("tests").select("service_requests(id, serial, client_id, project_id)").in("id", testIds).is("deleted_at", null);
  // ‏تعذّرُ القراءة يُترك فراغًا كما هو: لا اسمَ مخترعًا على وثيقة.
  if (error) return stored;
  const rows = (data ?? [])
    .map((r) => (r as { service_requests: (PartyCandidate & { serial?: string | null }) | null }).service_requests)
    .filter((v): v is PartyCandidate & { serial?: string | null } => !!v);
  const picked = pickReportParty(rows);
  if (!picked.ok) return { ...stored, clientId: null };
  /*
   * ‏ورقمُ الطلب كذلك: طلبٌ واحدٌ لا غير. تقريرٌ يجمع اختبارات طلبين لا يحمل رقمَ
   * ‏أحدهما — الوثيقةُ تنسبه إلى الطلب كلِّه، فالنسبةُ إلى واحدٍ من اثنين كذب.
   */
  const serials = [...new Set(rows.map((r) => r.serial).filter((v): v is string => !!v))];
  return {
    clientId: picked.clientId,
    projectId: report.project_id ?? picked.projectId,
    requestSerial: serials.length === 1 ? serials[0] : null,
  };
}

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

export type PartyCandidate = { client_id: string | null; project_id: string | null };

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

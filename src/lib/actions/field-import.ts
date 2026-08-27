"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getEmployeeContext } from "@/lib/auth/permissions";
import { arDbError } from "@/lib/db-error";
import { runTestCalc } from "@/lib/tests/run";
import { getTestDefinition } from "@/lib/tests/registry";
import { readWorkbookGrids } from "@/lib/field-import/read-xlsx";
import { parseFieldWorkbook } from "@/lib/field-import/parse";
import { toRawInputs } from "@/lib/field-import/to-raw";
import type { Json } from "@/lib/supabase/database.types";

/**
 * ‏**استيرادُ ورقة الحقل** — النصف الغائب من طلب م. حمزة عبر واتساب:
 * «‏التقرير يتولّد تلقائيًّا من البيانات المرفوعة من الموقع».
 *
 * ‏كان في النظام قالبٌ يُنزَّل ومحوِّلٌ يُحوِّل — ولا شيء بينهما. فبقي الفنيّ يُعيد إدخال
 * ‏كلّ رقمٍ بيده، وهو نفسه العمل الذي طُلب إلغاؤه.
 *
 * ‏**ولا يكتب هذا الإجراء شيئًا قبل أن يُري المستخدم ماذا سيُكتب.** `commit=false` يقرأ
 * ‏ويحسب ويُرجع تقريرًا فقط. سببه مباشر: ملفٌّ فيه عمودٌ مُزاح يُنشئ عشرين فحصًا خاطئًا
 * ‏في سجلّ مختبر، وحذفُها ليس كعدم إنشائها — الأثرُ يبقى.
 */

export type ImportSheetReport = {
  testKey: string;
  titleAr: string;
  rows: number;
  skippedExamples: number;
  /** ‏سببُ الرفض إن رُفضت الورقة — من مخطّط الوحدة نفسه، لا رسالةٌ عامّة. */
  error: string | null;
  missingRequiredColumns: string[];
  unknownColumnKeys: string[];
  /** ‏خاناتٌ في بيانات الكشف ما زالت بقيمة المثال — تُقال ولا تُحذف تخمينًا. */
  exampleHeaderFields: string[];
  /** ‏معرّف الفحص المُنشَأ — عند التنفيذ فقط. */
  testId?: string;
  sampleCode?: string;
};

export type ImportResult =
  | { ok: false; error: string }
  | {
      ok: true;
      committed: boolean;
      sheets: ImportSheetReport[];
      unrecognizedSheets: string[];
    };

const MAX_BYTES = 8 * 1024 * 1024;

export async function importFieldDataAction(form: FormData): Promise<ImportResult> {
  const ctx = await getEmployeeContext();
  if (!ctx) return { ok: false, error: "غير مصرح." };
  if (!ctx.can("tests.enter")) return { ok: false, error: "ليست لديك صلاحية إدخال الاختبارات." };

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, error: "اختر ملفّ القالب المعبَّأ أوّلًا." };
  if (file.size > MAX_BYTES) return { ok: false, error: "الملفّ أكبر من ٨ ميجابايت — أرسل ورقة الحقل وحدها." };
  if (!/\.xlsx$/i.test(file.name)) return { ok: false, error: "الصيغة المقبولة .xlsx — احفظ الملفّ بصيغة إكسل الحديثة." };

  const commit = form.get("commit") === "1";
  const requestId = typeof form.get("request_id") === "string" ? String(form.get("request_id")) : "";
  const projectId = typeof form.get("project_id") === "string" ? String(form.get("project_id")) : "";

  let parsed: ReturnType<typeof parseFieldWorkbook>;
  try {
    parsed = parseFieldWorkbook(await readWorkbookGrids(Buffer.from(await file.arrayBuffer())));
  } catch {
    // ‏سببُ فشل القراءة عند المستخدم لا عندنا: ملفٌّ تالف أو صيغةٌ قديمة أو محميّ بكلمة مرور.
    return { ok: false, error: "تعذّرت قراءة الملفّ — تأكّد أنه ملفّ إكسل ‎.xlsx غير محميّ بكلمة مرور." };
  }

  if (!parsed.sheets.length) {
    return {
      ok: true,
      committed: false,
      sheets: [],
      unrecognizedSheets: parsed.unrecognizedSheets,
    };
  }

  const supabase = await createClient();
  const sheets: ImportSheetReport[] = [];

  for (const s of parsed.sheets) {
    const base: ImportSheetReport = {
      testKey: s.sheet.testKey,
      titleAr: s.sheet.titleAr,
      rows: s.payload.rows.length,
      skippedExamples: s.skippedExamples,
      error: null,
      missingRequiredColumns: s.missingRequiredColumns,
      unknownColumnKeys: s.unknownColumnKeys,
      exampleHeaderFields: s.exampleHeaderFields,
    };

    if (s.missingRequiredColumns.length) {
      sheets.push({ ...base, error: `أعمدةٌ إلزامية غير موجودة في الورقة: ${s.missingRequiredColumns.join("، ")}` });
      continue;
    }

    /*
     * ‏**كتلةُ بيانات الكشف لم تُعدَّل — فهي قيمُ المثال لا قياسُ أحد.**
     *
     * ‏صفُّ المثال لا يُستورد، وكانت القاعدة على صفوف الجدول وحدها. فمن كتب قراءاته ولم
     * ‏يلمس الكتلة كان يستورد الكثافةَ الجافة القصوى **1.80** ونسبةَ الدك المطلوبة **95٪**
     * ‏من مثالٍ لا من بروكتور — وعليهما يقوم حكمُ «مطابق / غير مطابق» في تقريرٍ يُسلَّم.
     */
    if (s.headerUntouched) {
      sheets.push({
        ...base,
        error: "كتلة «بيانات الكشف» ما زالت بقيم المثال كلِّها — اكتب فيها بيانات كشفك. لا تُستورد قيمُ المثال ولو صحّت قراءاتُ الجدول.",
      });
      continue;
    }

    /*
     * ‏خانةٌ فراغُها يُطبَع واقعةً — تُرفض الورقة ويُسأل عنها بالاسم. «مغمورة؟» في CBR
     * ‏مثالُها: الفارغُ يصير «UNSOAKED / غير مغمورة» على كشفٍ يُسلَّم للعميل.
     */
    if (s.unansweredHeaderFields.length) {
      sheets.push({
        ...base,
        error: `خانةٌ في «بيانات الكشف» تُركت فارغة ولا يصحّ افتراضُ جوابها: ${s.unansweredHeaderFields.join("، ")} — اكتب «نعم» أو «لا» صراحةً.`,
      });
      continue;
    }

    // ‏صفوفٌ لم يُعرف لأيّ تجربةٍ تنتمي: تُقال بعددها وبالقيم المقبولة، ولا تُبتلع.
    if (s.unroutedRows) {
      const splitCol = s.sheet.columns.find((c) => c.key === s.sheet.rowSplit?.columnKey);
      sheets.push({
        ...base,
        error: `عددُ الصفوف غير المقروءة: ${s.unroutedRows} — خانةُ «${splitCol?.labelAr ?? s.sheet.rowSplit?.columnKey}» فيها فارغةٌ أو بقيمةٍ غير معروفة. المقبول: ${s.sheet.rowSplit?.acceptedAr ?? ""}.`,
      });
      continue;
    }

    const raw = toRawInputs(s.sheet, s.payload);
    const run = runTestCalc(s.sheet.testKey, raw);
    if (!run.ok) { sheets.push({ ...base, error: run.error }); continue; }

    if (!commit) { sheets.push(base); continue; }

    /*
     * ‏العيّنة أوّلًا: الفحصُ بلا عيّنة يفقد سلسلة العهدة، وهي أوّل ما يفتحه المدقّق.
     * ‏ووصفُ العيّنة وموقعُها من كتلة «بيانات الكشف» — لا يُخترعان.
     */
    const header = s.payload.header as Record<string, unknown>;
    const str = (k: string) => {
      const v = header[k];
      return typeof v === "string" && v.trim() ? v.trim() : typeof v === "number" ? String(v) : null;
    };
    const { data: sample, error: sErr } = await supabase
      .from("samples")
      .insert({
        request_id: requestId || null,
        project_id: projectId || null,
        // ‏عيّنةُ ردمٍ مأخوذةٌ من الموقع = مضطربة. لا يُخترع نوعٌ آخر من فراغ.
        sample_type: "disturbed",
        description: str("description"),
        source_location: str("location"),
      })
      .select("id, code")
      .single();
    if (sErr) { sheets.push({ ...base, error: arDbError(sErr) }); continue; }

    const def = getTestDefinition(s.sheet.testKey);
    const { data: test, error: tErr } = await supabase
      .from("tests")
      .insert({
        test_key: s.sheet.testKey,
        standard: def?.defaultStandard ?? s.sheet.standard,
        sample_id: sample.id,
        request_id: requestId || null,
        raw_inputs: raw as Json,
        computed: run.result as unknown as Json,
        /*
         * ‏`status` يبقى `in_progress` لا `completed`: القالب لا يحمل **تاريخ التنفيذ**،
         * ‏ولا يُختلق. يفتحه الفنيّ ويكتب التاريخ ويُكمل — والحسابُ جاهزٌ أمامه.
         */
        status: "in_progress",
        assigned_to: ctx.employee?.id ?? null,
      })
      .select("id")
      .single();
    if (tErr) { sheets.push({ ...base, error: arDbError(tErr) }); continue; }

    sheets.push({ ...base, testId: test.id, sampleCode: sample.code ?? undefined });
  }

  if (commit) {
    revalidatePath("/tests");
    revalidatePath("/samples");
    if (requestId) revalidatePath(`/requests/${requestId}`);
  }

  return { ok: true, committed: commit, sheets, unrecognizedSheets: parsed.unrecognizedSheets };
}

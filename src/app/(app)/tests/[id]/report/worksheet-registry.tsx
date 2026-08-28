import type { ComponentType } from "react";
import type { TestKey } from "@/lib/types";
import type { WorksheetProps } from "./worksheet-kit";
import { FieldDensityWorksheet, PlateLoadWorksheet } from "./worksheets";
import {
  MoistureWorksheet, ProctorWorksheet, SieveWorksheet, AtterbergWorksheet,
  CbrWorksheet, ChemicalWorksheet, SptWorksheet,
} from "./worksheets-lab";

/**
 * كل فحص وكشفه. صفحة التقرير تقرأ من هنا بمفتاح واحد بدل سلسلة شروط، فإضافة فحص جديد
 * لاحقًا = سطر واحد هنا ومكوّن واحد — لا تعديل في الصفحة.
 *
 * الكشفان الأولان يوافقان ورقتَي المختبر الصادرتين حرفًا بحرف؛ والسبعة الباقية مبنيّة
 * بنحوهما نفسه (worksheet-kit.tsx) لأن المالك حكم على المخرجات لا على الحسابات:
 * «هذا الإختبارات مش كويسه» جاءت ومعها هاتان الورقتان مرفقتين.
 */

/** مُحوّل: الكشفان القديمان لهما خصائص خاصة سابقة على الشكل الموحّد. */
function FieldDensityAdapter({ summary, ctx }: WorksheetProps) {
  return (
    <FieldDensityWorksheet
      summary={summary as Parameters<typeof FieldDensityWorksheet>[0]["summary"]}
      clientName={ctx.clientName}
      projectName={ctx.projectName}
      sampleCode={ctx.sampleCode}
      performedDate={ctx.performedDate}
      passed={ctx.passed}
    />
  );
}

function PlateLoadAdapter({ summary, ctx }: WorksheetProps) {
  return (
    <PlateLoadWorksheet
      summary={summary as Parameters<typeof PlateLoadWorksheet>[0]["summary"]}
      clientName={ctx.clientName}
      performedDate={ctx.performedDate}
      testNo={ctx.testNo}
    />
  );
}

/*
 * ‏السجلُّ **غيرُ جزئيّ** بقصد: وحدةُ فحصٍ جديدة تُضاف إلى `TestKey` تكسر البناء حتى
 * ‏يُكتب كشفُها. الجزئيّة هنا كانت تسمح بوحدةٍ تُحسب وتُعتمد ولا كشفَ لها — وهو عين
 * ‏عطب سجلّ المخطّطات: أربعةُ مخطّطات كُتبت ولا تصل إليها الوثيقة.
 */
export const WORKSHEETS: Record<TestKey, ComponentType<WorksheetProps>> = {
  field_density: FieldDensityAdapter,
  plate_load: PlateLoadAdapter,
  moisture: MoistureWorksheet,
  proctor: ProctorWorksheet,
  sieve: SieveWorksheet,
  atterberg: AtterbergWorksheet,
  cbr: CbrWorksheet,
  chemical: ChemicalWorksheet,
  spt: SptWorksheet,
};

/** هل لهذا الفحص كشف؟ تستعمله الصفحة لتضييق جدول النتائج إلى المعتمَد وحده. */
export function hasWorksheet(key: string): boolean {
  return key in WORKSHEETS;
}

/**
 * يبحث عن الكشف **داخل** المكوّن لا في جسم الصفحة: إسناد مكوّن إلى متغيّر أثناء التصيير
 * يجعل هويّته جديدة كل مرّة، فيُعاد تركيب الشجرة بلا داعٍ (react-hooks/static-components).
 */
export function TestWorksheet({ testKey, ...props }: WorksheetProps & { testKey: string }) {
  const Component = WORKSHEETS[testKey as TestKey];
  return Component ? <Component {...props} /> : null;
}

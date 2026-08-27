"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, Download, FileSpreadsheet, CircleAlert, CircleCheck, ArrowLeft } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { importFieldDataAction, type ImportResult, type ImportSheetReport } from "@/lib/actions/field-import";

/**
 * ‏**رفعُ ورقة الحقل** — القالبُ يُنزَّل، يُعبَّأ في الموقع، ويُرفَع هنا فتُنشَأ الفحوص محسوبة.
 *
 * ‏وخطوتان لا واحدة: يُقرأ الملفّ ويُعرض **ماذا سيُنشأ** قبل أن يُكتب حرفٌ في القاعدة.
 * ‏عمودٌ مُزاح في ملفٍّ يُنشئ عشرين فحصًا خاطئًا في سجلّ مختبر، وحذفُها بعدُ ليس كعدم
 * ‏إنشائها — الأثرُ يبقى في التدقيق.
 */

type Req = { id: string; label: string };

export function FieldImportDialog({ requests }: { requests: Req[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [pending, start] = React.useTransition();
  const [file, setFile] = React.useState<File | null>(null);
  const [requestId, setRequestId] = React.useState("");
  const [preview, setPreview] = React.useState<ImportResult | null>(null);
  const [done, setDone] = React.useState<ImportSheetReport[] | null>(null);

  const reset = () => { setFile(null); setPreview(null); setDone(null); setRequestId(""); };

  const send = (commit: boolean) => {
    if (!file) { toast.error("اختر الملفّ المعبَّأ أوّلًا"); return; }
    const fd = new FormData();
    fd.set("file", file);
    if (commit) fd.set("commit", "1");
    if (requestId) fd.set("request_id", requestId);
    start(async () => {
      const res = await importFieldDataAction(fd);
      if (!res.ok) { toast.error(res.error); return; }
      if (!commit) { setPreview(res); return; }
      const created = res.sheets.filter((s) => s.testId);
      if (!created.length) { toast.error("لم يُنشأ أيّ فحص — راجع الأسباب أعلاه."); setPreview(res); return; }
      setDone(res.sheets);
      toast.success(`أُنشئ ${created.length} فحصًا محسوبًا`);
      router.refresh();
    });
  };

  const importable = preview?.ok ? preview.sheets.filter((s) => !s.error) : [];
  const blocked = preview?.ok ? preview.sheets.filter((s) => s.error) : [];

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
      <DialogTrigger asChild>
        <Button variant="outline"><Upload className="h-4 w-4" /> رفع بيانات الحقل</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>رفع ورقة الحقل المعبّأة</DialogTitle>
          <DialogDescription>
            نزّل القالب، عبّئه في الموقع، ثم ارفعه هنا — تُنشأ العيّنات والفحوص محسوبةً بدل إعادة إدخال كلّ رقم.
          </DialogDescription>
        </DialogHeader>

        {done ? (
          <div className="flex flex-col gap-3">
            <p className="rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
              <CircleCheck className="ms-1 inline h-4 w-4" aria-hidden />
              تمّ الاستيراد. الفحوص أُنشئت <b>قيد التنفيذ</b> لأنّ القالب لا يحمل تاريخ التنفيذ —
              افتح كلّ فحص واكتب التاريخ ثم أكمِله. الحساب جاهزٌ أمامك.
            </p>
            <ul className="flex flex-col gap-1.5 text-sm">
              {done.filter((s) => s.testId).map((s) => (
                <li key={s.testId}>
                  <a href={`/tests/${s.testId}`} className="inline-flex items-center gap-1.5 font-medium text-navy underline underline-offset-4">
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                    {s.titleAr} — {s.rows} قراءة{s.sampleCode ? ` · عيّنة ${s.sampleCode}` : ""}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <a
              href="/api/templates/field-data"
              className="inline-flex w-fit items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-medium text-navy hover:bg-muted"
            >
              <Download className="h-3.5 w-3.5" /> تنزيل القالب الفارغ
            </a>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="field-file">الملفّ المعبّأ (‎.xlsx)</Label>
              <input
                id="field-file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); }}
                disabled={pending}
                className="block w-full rounded-md border border-border bg-background px-3 py-2 text-sm file:me-3 file:rounded file:border-0 file:bg-navy file:px-3 file:py-1.5 file:text-xs file:text-white"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label>ربطٌ بطلب خدمة (اختياري)</Label>
              <Select value={requestId} onValueChange={setRequestId} disabled={pending}>
                <SelectTrigger aria-label="طلب الخدمة"><SelectValue placeholder="بدون ربط" /></SelectTrigger>
                <SelectContent>
                  {requests.map((r) => <SelectItem key={r.id} value={r.id}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            {preview?.ok && (
              <div className="flex flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs font-semibold text-navy">
                  <FileSpreadsheet className="ms-1 inline h-3.5 w-3.5" aria-hidden />
                  ما سيُنشأ — لم يُكتب شيءٌ بعد
                </p>
                {importable.length === 0 && blocked.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    لا صفوف معبّأة في الملفّ.
                    {preview.unrecognizedSheets.length > 0
                      ? ` وأوراقٌ لم يُعرف لها قالب: ${preview.unrecognizedSheets.join("، ")}.`
                      : " صفوف المثال الأصفر لا تُستورد — اكتب فوقها أو احذفها."}
                  </p>
                )}
                {importable.map((s) => (
                  <p key={s.testKey} className="text-sm text-navy">
                    ✓ <b>{s.titleAr}</b> — {s.rows} قراءة
                    {s.skippedExamples > 0 && (
                      <span className="text-muted-foreground"> · تُخطِّي {s.skippedExamples} صفَّ مثال</span>
                    )}
                  </p>
                ))}
                {blocked.map((s) => (
                  <p key={s.testKey} className="text-sm text-red-700">
                    <CircleAlert className="ms-1 inline h-3.5 w-3.5" aria-hidden />
                    <b>{s.titleAr}</b> — {s.error}
                  </p>
                ))}
                {/*
                  * ‏خانةٌ في بيانات الكشف ما زالت بقيمة المثال: تُقال ولا تُحذف. حذفُها
                  * ‏يمحو قيمًا صحيحةً توافق المثال مصادفةً (0.30 م مقاسُ اللوحة القياسيّ)،
                  * ‏والسكوتُ عنها يُمرِّر كثافةً قصوى ونسبةَ دكٍّ من مثالٍ لا من بروكتور.
                  */}
                {preview.sheets.some((s) => !s.error && s.exampleHeaderFields.length > 0) && (
                  <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                    خاناتٌ في «بيانات الكشف» ما زالت بقيمة المثال — تأكّد أنها قيمُك أنت:{" "}
                    {[...new Set(preview.sheets.filter((s) => !s.error).flatMap((s) => s.exampleHeaderFields))].join("، ")}
                  </p>
                )}
                {preview.sheets.some((s) => s.unknownColumnKeys.length > 0) && (
                  <p className="text-xs text-amber-800">
                    أعمدةٌ لا يعرفها القالب سُتترك:{" "}
                    {preview.sheets.flatMap((s) => s.unknownColumnKeys).join("، ")}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="gap-2">
          {done ? (
            <Button type="button" onClick={() => { setOpen(false); reset(); }}>تمّ</Button>
          ) : preview?.ok && importable.length > 0 ? (
            <>
              <Button type="button" variant="outline" onClick={() => setPreview(null)} disabled={pending}>رجوع</Button>
              <Button type="button" onClick={() => send(true)} disabled={pending}>
                {pending ? "جارٍ الإنشاء…" : `أنشئ ${importable.length} فحصًا`}
              </Button>
            </>
          ) : (
            <Button type="button" onClick={() => send(false)} disabled={pending || !file}>
              {pending ? "جارٍ القراءة…" : "اقرأ الملفّ واعرض ما سيُنشأ"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

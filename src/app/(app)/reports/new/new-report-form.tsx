"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Layers, FlaskConical, BookMarked } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createReportAction } from "@/lib/actions/reports";

export type TemplateOption = { id: string; name: string; typeAr: string };
export type TestOption = { id: string; label: string };

type Mode = "soil_study" | "single_test" | "template";

export function NewReportForm({ templates, tests }: { templates: TemplateOption[]; tests: TestOption[] }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("soil_study");
  const [title, setTitle] = useState("");
  const [templateId, setTemplateId] = useState(templates[0]?.id ?? "");
  const [testId, setTestId] = useState(tests[0]?.id ?? "");
  const [pending, startTransition] = useTransition();

  const create = () =>
    startTransition(async () => {
      const res = await createReportAction(
        mode === "template"
          ? { mode: "template", templateId, title: title || undefined }
          // ‏«مفرد» يُرسل الاختبارَ نفسَه، لا `blank` بنوعٍ مفرد: الأخيرة تُنشئ وثيقةً
          // ‏لا يمكن ربطُ فحصٍ بها بعدُ — وكانت هي السلوك.
          : mode === "single_test"
            ? { mode: "single", testId, title: title || undefined }
            : { mode: "blank", reportType: mode, title: title || undefined },
      );
      if (res.ok && res.id) { toast.success("تم إنشاء التقرير"); router.push(`/reports/${res.id}/edit`); }
      else if (!res.ok) toast.error(res.error);
    });

  return (
    <div className="max-w-2xl space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <ModeChoice active={mode === "soil_study"} onSelect={() => setMode("soil_study")} icon={Layers} title="دراسة تربة مُجمَّعة" desc="عدة اختبارات + قدرة تحمّل + توصيات" />
        <ModeChoice active={mode === "single_test"} onSelect={() => setMode("single_test")} icon={FlaskConical} title="تقرير اختبار مفرد" desc="تقرير لاختبار واحد" />
        <ModeChoice active={mode === "template"} onSelect={() => setMode("template")} icon={BookMarked} title="من قالب" desc="ابدأ من تخطيط محفوظ" />
      </div>

      {mode === "single_test" && (
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground" htmlFor="rpt-test">الاختبار</label>
          {tests.length === 0 ? (
            <p className="text-sm text-muted-foreground">لا توجد اختبارات بعد — أدخل اختبارًا أوّلًا من صفحة «الاختبارات».</p>
          ) : (
            <select id="rpt-test" className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-navy" value={testId} onChange={(e) => setTestId(e.target.value)}>
              {tests.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          )}
        </div>
      )}

      {mode === "template" && (
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">القالب</label>
          {templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">لا توجد قوالب محفوظة بعد. احفظ قالبًا من محرّر أي تقرير.</p>
          ) : (
            <select className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-navy" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name} — {t.typeAr}</option>)}
            </select>
          )}
        </div>
      )}

      <div>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">العنوان (اختياري)</label>
        <input className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-navy" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="يُملأ تلقائيًا إن تُرك فارغًا" />
      </div>

      <Button onClick={create} disabled={pending || (mode === "template" && !templateId) || (mode === "single_test" && !testId)} variant="gold">
        {pending ? "جارٍ الإنشاء…" : "إنشاء ومتابعة التحرير"}
      </Button>
      <p className="text-xs text-muted-foreground">ولإنشاء دراسة من اختبارات محددة، استخدم زر «إنشاء دراسة» في صفحة الطلب.</p>
    </div>
  );
}

function ModeChoice({ active, icon: Icon, title, desc, onSelect }: { active: boolean; icon: typeof Layers; title: string; desc: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex items-start gap-3 rounded-lg border p-4 text-start transition ${active ? "border-navy bg-navy/5 ring-1 ring-navy" : "border-border bg-white hover:bg-muted"}`}
    >
      <Icon className={`h-5 w-5 ${active ? "text-gold-600" : "text-muted-foreground"}`} />
      <div>
        <p className="text-sm font-semibold text-navy">{title}</p>
        <p className="text-xs text-muted-foreground">{desc}</p>
      </div>
    </button>
  );
}

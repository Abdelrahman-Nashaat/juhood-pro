"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Circle } from "lucide-react";
import type { Block } from "@/lib/reports/blocks";
import { evaluateGeotechChecklist, checklistScore } from "@/lib/reports/geotech-checklist";

/**
 * لوحة اكتمال التقرير الجيوتقني — قائمة محتويات التقرير في SBC 303-AR-2024 الباب ٢.
 * تحريرية بحتة: تُظهر ما لم يُرصد في التقرير، ولا تمنع حفظًا ولا اعتمادًا ولا تدّعي امتثالًا.
 */
export function GeotechChecklistPanel({ blocks }: { blocks: Block[] }) {
  const [open, setOpen] = useState(true);
  const results = useMemo(() => evaluateGeotechChecklist(blocks), [blocks]);
  const { present, total } = checklistScore(results);
  const missing = results.filter((r) => !r.present);

  return (
    <div className="rounded-lg border border-border bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-start"
        aria-expanded={open}
      >
        <span className="text-xs font-semibold text-navy">اكتمال التقرير الجيوتقني</span>
        <span className="flex items-center gap-2">
          <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${present === total ? "bg-green-100 text-green-700" : "bg-gold/15 text-gold-600"}`}>
            {present}/{total}
          </span>
          {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-border px-3 py-2">
          <p className="mb-2 text-[10px] leading-relaxed text-muted-foreground">
            قائمة محتويات التقرير الجيوتقني في <b className="text-navy">SBC 303-AR-2024، الباب ٢</b>.
            هذه <b className="text-navy">مساعدة تحريرية</b> ترصد ما يقابل كل بند في التقرير — وليست
            ادّعاء امتثال للكود ولا اعتمادًا؛ الحكم للمهندس المسؤول ومسؤول البناء.
          </p>

          <ul className="space-y-1">
            {results.map((r) => (
              <li key={r.id} className="flex items-start gap-1.5 text-[11px]">
                {r.present ? (
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-green-600" />
                ) : (
                  <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                )}
                <span className={r.present ? "text-navy" : "text-muted-foreground"}>
                  {r.labelAr}
                  {r.present && r.evidenceAr && <span className="text-[10px] text-muted-foreground"> — {r.evidenceAr}</span>}
                  {!r.present && <span className="block text-[10px] text-muted-foreground/80">{r.hintAr}</span>}
                </span>
              </li>
            ))}
          </ul>

          {missing.length > 0 && (
            <p className="mt-2 border-t border-border pt-2 text-[10px] text-muted-foreground">
              نصّ الكود يختم القائمة بـ«وبحيث لا يقتصر التقرير على ذلك» — فاكتمال البنود أعلاه حدّ
              أدنى تحريري لا سقف.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

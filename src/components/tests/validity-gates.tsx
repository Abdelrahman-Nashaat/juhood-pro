import { AlertTriangle, CircleAlert, Info } from "lucide-react";
import type { ValidityGate } from "@/lib/tests/types";

const ORDER = { error: 0, warning: 1, info: 2 } as const;

/** Renders standard-defined validity checks (errors block finalization; warnings/info advise). */
export function ValidityGates({ gates }: { gates: ValidityGate[] }) {
  const shown = gates.filter((g) => !(g.severity === "info" && g.passed) || g.detail);
  if (!shown.length) return null;
  const sorted = [...shown].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  return (
    <ul className="flex flex-col gap-2">
      {sorted.map((g) => (
        <li
          key={g.id}
          className={`flex items-start gap-2 rounded-lg border p-2.5 text-sm ${
            g.severity === "error"
              ? "border-red-200 bg-red-50 text-red-700"
              : g.severity === "warning"
                ? "border-orange-200 bg-orange-50 text-orange-700"
                : "border-border bg-muted text-muted-foreground"
          }`}
        >
          <span className="mt-0.5 shrink-0">
            {g.severity === "error" ? (
              <CircleAlert className="h-4 w-4" />
            ) : g.severity === "warning" ? (
              <AlertTriangle className="h-4 w-4" />
            ) : (
              <Info className="h-4 w-4" />
            )}
          </span>
          <div>
            <p>{g.labelAr}</p>
            {g.detail && <p className="mt-0.5 text-xs opacity-80">{g.detail}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

import { Badge } from "@/components/ui/badge";
import { TIER_B_LABEL_AR } from "@/lib/tests/trust";
import type { ComputedField } from "@/lib/tests/types";

/** Renders computed outputs, each tagged with its trust tier. Tier-B values carry the
 *  visible "estimate / not independently verified" label; Tier-A certified values are gold. */
export function ResultsGrid({ fields }: { fields: ComputedField[] }) {
  if (!fields.length) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {fields.map((f) => (
        <div
          key={f.key}
          className={`rounded-lg border p-3 ${
            f.certified && f.trust === "A" ? "border-gold/40 bg-gold/5" : "border-border bg-card"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">{f.labelAr}</p>
            {f.trust === "B" ? (
              <Badge tone="warning">{TIER_B_LABEL_AR}</Badge>
            ) : f.certified ? (
              <Badge tone="gold">معتمد</Badge>
            ) : null}
          </div>
          <p className="mt-1 font-display text-lg font-bold text-navy">
            {f.value ?? "—"}
            {f.value != null && f.unit ? (
              <span className="ms-1 text-sm font-normal text-muted-foreground">{f.unit}</span>
            ) : null}
          </p>
          {f.note && <p className="mt-0.5 text-[11px] text-muted-foreground">{f.note}</p>}
        </div>
      ))}
    </div>
  );
}

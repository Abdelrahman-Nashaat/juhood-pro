import * as React from "react";

/** Small KPI tile used across the finance surfaces (client tab + /finance module). */
export function SummaryCard({
  icon, label, value, tone = "navy",
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone?: "navy" | "green" | "gold" | "red";
}) {
  const toneCls =
    tone === "green" ? "text-green-700" : tone === "gold" ? "text-gold-600" : tone === "red" ? "text-destructive" : "text-navy";
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
      <div className={`flex h-11 w-11 items-center justify-center rounded-lg bg-muted ${toneCls}`}>{icon}</div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className={`font-display text-lg font-bold ${toneCls}`}>{value}</p>
      </div>
    </div>
  );
}

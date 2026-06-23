import { clsx } from "clsx";

import { severityColor } from "../utils/status";


interface SeverityBadgeProps {
  severity: string;
}

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const normalized = severity.toLowerCase();

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.16em]",
        normalized === "high" && "border-rose-200 bg-rose-50 text-rose-600",
        normalized === "medium" && "border-amber-200 bg-amber-50 text-amber-600",
        normalized === "low" && "border-emerald-200 bg-emerald-50 text-emerald-600",
      )}
    >
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: severityColor(severity) }}
      />
      {severity}
    </span>
  );
}

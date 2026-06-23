import { AlertTriangle, Flag, Map, Wrench } from "lucide-react";

import type { DashboardSummary } from "../types";
import { formatNumber } from "../utils/format";


interface DashboardCardsProps {
  summary?: DashboardSummary;
}

const cardConfig = [
  {
    key: "total_surveys" as const,
    label: "Total Surveys",
    accent: "bg-teal-50 text-teal-700",
    icon: Map,
  },
  {
    key: "total_defects" as const,
    label: "Total Defects",
    accent: "bg-orange-50 text-orange-600",
    icon: AlertTriangle,
  },
  {
    key: "high_priority_defects" as const,
    label: "High Priority",
    accent: "bg-rose-50 text-rose-600",
    icon: Flag,
  },
  {
    key: "pending_defects" as const,
    label: "Pending Repairs",
    accent: "bg-amber-50 text-amber-600",
    icon: Wrench,
  },
];


export function DashboardCards({ summary }: DashboardCardsProps) {
  return (
    <div className="grid gap-4 xl:grid-cols-4">
      {cardConfig.map(({ key, label, accent, icon: Icon }) => (
        <article key={key} className="surface-card flex items-center gap-4 p-5">
          <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${accent}`}>
            <Icon className="h-7 w-7" />
          </div>
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-civic-muted">{label}</p>
            <p className="mt-2 font-display text-4xl font-extrabold text-civic-text">
              {formatNumber(summary?.[key] ?? 0)}
            </p>
          </div>
        </article>
      ))}
    </div>
  );
}

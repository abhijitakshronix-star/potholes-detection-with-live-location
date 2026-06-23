import { Pie, PieChart, ResponsiveContainer, Cell } from "recharts";

import type { ChartDatum } from "../types";
import { formatNumber } from "../utils/format";
import { severityColor } from "../utils/status";


interface ChartSummaryCardProps {
  title: string;
  totalLabel: string;
  data: ChartDatum[];
  colorMode?: "severity" | "default";
}

const defaultPalette = ["#ef5f36", "#20a39e", "#f6a33e", "#6fb17a", "#6e8ba5", "#c7c7c7"];


export function ChartSummaryCard({
  title,
  totalLabel,
  data,
  colorMode = "default",
}: ChartSummaryCardProps) {
  const total = data.reduce((sum, item) => sum + item.value, 0);

  return (
    <article className="surface-card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-bold text-civic-text">{title}</h2>
        <button type="button" className="text-sm font-semibold text-sky-600">
          View all
        </button>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <div className="relative h-[260px]">
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                nameKey="label"
                innerRadius={78}
                outerRadius={108}
                paddingAngle={3}
                stroke="#fff"
                strokeWidth={5}
              >
                {data.map((entry, index) => (
                  <Cell
                    key={entry.label}
                    fill={
                      colorMode === "severity"
                        ? severityColor(entry.label)
                        : defaultPalette[index % defaultPalette.length]
                    }
                  />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <p className="font-display text-4xl font-extrabold text-civic-text">{formatNumber(total)}</p>
            <p className="mt-1 text-sm font-semibold uppercase tracking-[0.16em] text-civic-muted">{totalLabel}</p>
          </div>
        </div>

        <div className="space-y-4">
          {data.map((entry, index) => {
            const percent = total ? Math.round((entry.value / total) * 1000) / 10 : 0;
            const color =
              colorMode === "severity"
                ? severityColor(entry.label)
                : defaultPalette[index % defaultPalette.length];

            return (
              <div key={entry.label} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: color }} />
                  <p className="font-semibold text-civic-text">{entry.label}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold text-civic-text">{formatNumber(entry.value)}</p>
                  <p className="text-sm text-civic-muted">{percent}%</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}

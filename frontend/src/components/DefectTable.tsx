import { clsx } from "clsx";

import type { Defect } from "../types";
import { formatDateTime, titleize } from "../utils/format";
import { resolveAssetUrl } from "../services/api";
import { SeverityBadge } from "./SeverityBadge";
import { StatusBadge } from "./StatusBadge";


interface DefectTableProps {
  defects: Defect[];
  selectedId?: string | null;
  onSelect: (defectId: string) => void;
}


export function DefectTable({ defects, selectedId, onSelect }: DefectTableProps) {
  return (
    <div className="overflow-hidden rounded-panel border border-civic-border bg-white shadow-panel">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-civic-border">
          <thead className="bg-civic-bg/80">
            <tr>
              {["Image", "Type", "Confidence", "Severity", "Location", "Status", "Detected"].map((label) => (
                <th
                  key={label}
                  className="px-4 py-4 text-left text-xs font-semibold uppercase tracking-[0.18em] text-civic-muted"
                >
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-civic-border">
            {defects.map((defect) => (
              <tr
                key={defect.id}
                className={clsx(
                  "cursor-pointer transition hover:bg-orange-50/40",
                  selectedId === defect.id && "bg-orange-50/70",
                )}
                onClick={() => onSelect(defect.id)}
              >
                <td className="px-4 py-3">
                  {defect.image_url ? (
                    <img
                      src={resolveAssetUrl(defect.image_url)}
                      alt={defect.defect_type}
                      className="h-14 w-20 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="flex h-14 w-20 items-center justify-center rounded-2xl bg-slate-100 text-xs text-slate-500">
                      No image
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-civic-text">{titleize(defect.defect_type)}</p>
                  <p className="text-sm text-civic-muted">{defect.repair_priority} priority</p>
                </td>
                <td className="px-4 py-3 text-base font-semibold text-civic-text">
                  {Math.round(defect.confidence * 100)}%
                </td>
                <td className="px-4 py-3">
                  <SeverityBadge severity={defect.severity} />
                </td>
                <td className="px-4 py-3 text-sm text-civic-text">
                  {defect.latitude.toFixed(5)}, {defect.longitude.toFixed(5)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge status={defect.status} />
                </td>
                <td className="px-4 py-3 text-sm text-civic-muted">{formatDateTime(defect.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

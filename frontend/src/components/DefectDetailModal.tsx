import type { ReactNode } from "react";
import { Copy, ExternalLink, X } from "lucide-react";

import type { Defect } from "../types";
import { resolveAssetUrl } from "../services/api";
import { formatDateTime, titleize, truncateId } from "../utils/format";
import { SeverityBadge } from "./SeverityBadge";
import { StatusBadge } from "./StatusBadge";


interface DefectDetailModalProps {
  defect?: Defect | null;
  onClose?: () => void;
  actionSlot?: ReactNode;
}

const workflowSteps = ["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"];


export function DefectDetailModal({ defect, onClose, actionSlot }: DefectDetailModalProps) {
  if (!defect) {
    return (
      <div className="surface-card flex min-h-[520px] items-center justify-center p-8 text-center">
        <div>
          <h3 className="font-display text-2xl font-bold text-civic-text">No defect selected</h3>
          <p className="mt-2 text-base text-civic-muted">Pick a marker or defect row to inspect evidence and workflow state.</p>
        </div>
      </div>
    );
  }

  const activeStep = workflowSteps.findIndex((item) => item === defect.status);

  return (
    <div className="surface-card flex h-full flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-civic-border px-5 py-4">
        <div>
          <p className="section-kicker">Defect Details</p>
          <h3 className="mt-2 text-2xl font-bold text-civic-text">{titleize(defect.defect_type)}</h3>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold tracking-[0.16em] text-civic-muted">
            RW-{truncateId(defect.id)}
          </span>
          {onClose ? (
            <button type="button" onClick={onClose} className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-civic-border">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {defect.image_url ? (
          <img
            src={resolveAssetUrl(defect.image_url)}
            alt={defect.defect_type}
            className="h-[220px] w-full rounded-[26px] object-cover"
          />
        ) : (
          <div className="flex h-[220px] items-center justify-center rounded-[26px] bg-slate-100 text-civic-muted">
            No image evidence available
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="field-label">Confidence</p>
            <p className="text-2xl font-extrabold text-emerald-600">{Math.round(defect.confidence * 100)}%</p>
          </div>
          <div>
            <p className="field-label">Severity</p>
            <SeverityBadge severity={defect.severity} />
          </div>
          <div>
            <p className="field-label">Status</p>
            <StatusBadge status={defect.status} />
          </div>
        </div>

        <div className="rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="field-label">GPS Coordinates</p>
              <p className="text-lg font-semibold text-civic-text">
                {defect.latitude.toFixed(6)}, {defect.longitude.toFixed(6)}
              </p>
              <p className="mt-2 text-sm text-civic-muted">Captured {formatDateTime(defect.created_at)}</p>
            </div>
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-civic-border bg-white text-civic-text"
              onClick={() => navigator.clipboard.writeText(`${defect.latitude}, ${defect.longitude}`)}
            >
              <Copy className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div>
          <p className="field-label">Repair Workflow</p>
          <div className="space-y-4">
            {workflowSteps.map((step, index) => {
              const active = activeStep >= index;
              return (
                <div key={step} className="flex items-center gap-3">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold"
                    style={{
                      borderColor: active ? "#f46d30" : "#d1d5db",
                      backgroundColor: active ? "#fff3eb" : "#ffffff",
                      color: active ? "#f46d30" : "#94a3b8",
                    }}
                  >
                    {index + 1}
                  </span>
                  <div className="flex-1">
                    <p className="font-semibold text-civic-text">{step}</p>
                    <p className="text-sm text-civic-muted">
                      {step === defect.status ? "Current state" : active ? "Completed" : "Pending"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {defect.repair_task ? (
          <div className="rounded-[24px] border border-civic-border bg-white p-4">
            <p className="field-label">Assigned Repair Task</p>
            <p className="text-lg font-semibold text-civic-text">{defect.repair_task.contractor_name || "Unassigned contractor"}</p>
            <p className="mt-1 text-sm text-civic-muted">
              Owner {defect.repair_task.assigned_to || "Not assigned"} · Due {defect.repair_task.due_date || "TBD"}
            </p>
          </div>
        ) : null}
      </div>

      <div className="border-t border-civic-border px-5 py-4">
        <div className="flex flex-wrap gap-3">
          {defect.image_url ? (
            <a
              href={resolveAssetUrl(defect.image_url)}
              target="_blank"
              rel="noreferrer"
              className="secondary-button"
            >
              <ExternalLink className="mr-2 h-4 w-4" />
              View Frame
            </a>
          ) : null}
          {actionSlot}
        </div>
      </div>
    </div>
  );
}

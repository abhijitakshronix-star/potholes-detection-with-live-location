import { CheckCircle2, ShieldAlert } from "lucide-react";

import type { InspectionCapability } from "../types";


function titleizeMode(value: string): string {
  return value === "yolo" ? "Real YOLO Inference" : "Demo Mock Inference";
}

interface InspectionCapabilityCardProps {
  capability: InspectionCapability;
  compact?: boolean;
}

export function InspectionCapabilityCard({
  capability,
  compact = false,
}: InspectionCapabilityCardProps) {
  const isRealReady = capability.ready_for_real_detection;
  const runtimeLabel = capability.model_loadable ? "Loaded" : "Unavailable";
  const compatibilityLabel = capability.compatible_model_classes.length
    ? capability.compatible_model_classes.join(", ")
    : "No mapped road-damage classes";

  return (
    <div
      className={`rounded-[26px] border px-5 py-5 ${
        isRealReady
          ? "border-emerald-200 bg-emerald-50"
          : "border-amber-200 bg-amber-50"
      }`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-1 flex h-11 w-11 items-center justify-center rounded-2xl ${
            isRealReady ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-700"
          }`}
        >
          {isRealReady ? <CheckCircle2 className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
        </div>

        <div className="min-w-0 flex-1">
          <p className="section-kicker">Inspection Capability</p>
          <h3 className="mt-2 text-xl font-bold text-civic-text">
            {isRealReady ? "Real detection mode ready" : "Workflow demo mode"}
          </h3>
          <p className="mt-2 text-sm leading-6 text-civic-text">
            Detector: {titleizeMode(capability.detector_mode)}. Road-only ROI filter:{" "}
            {capability.road_region_filter_enabled ? "enabled" : "disabled"}.
          </p>

          {!compact ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <div className="rounded-[20px] border border-white/70 bg-white/70 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Model weights</p>
                <p className="mt-1 font-semibold text-civic-text">
                  {capability.model_weights_present ? "Detected" : "Missing"}
                </p>
              </div>
              <div className="rounded-[20px] border border-white/70 bg-white/70 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Model runtime</p>
                <p className="mt-1 font-semibold text-civic-text">{runtimeLabel}</p>
              </div>
              <div className="rounded-[20px] border border-white/70 bg-white/70 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Compatible labels</p>
                <p className="mt-1 font-semibold text-civic-text">{compatibilityLabel}</p>
              </div>
              <div className="rounded-[20px] border border-white/70 bg-white/70 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Sample demo clip</p>
                <a
                  className="mt-1 inline-block font-semibold text-orange-600 underline-offset-4 hover:underline"
                  href={capability.sample_video_source_url}
                  target="_blank"
                  rel="noreferrer"
                >
                  Road-facing source
                </a>
              </div>
            </div>
          ) : null}

          <div className="mt-4 space-y-2">
            {capability.guidance.slice(0, compact ? 2 : 3).map((item) => (
              <div key={item} className="flex gap-3 text-sm text-civic-text">
                <span className="mt-2 h-2 w-2 rounded-full bg-orange-400" />
                <span>{item}</span>
              </div>
            ))}
            {!compact && capability.model_error ? (
              <div className="rounded-[18px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                {capability.model_error}
              </div>
            ) : null}
            {!compact && capability.warnings.length > 0 ? (
              <div className="rounded-[18px] border border-amber-200 bg-amber-100/60 px-4 py-3 text-sm text-amber-800">
                {capability.warnings[0]}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

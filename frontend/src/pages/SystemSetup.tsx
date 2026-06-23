import { useQuery } from "@tanstack/react-query";
import { Camera, CheckCircle2, Cpu, KeyRound, Satellite, ShieldCheck } from "lucide-react";

import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { getInspectionCapability, getReportCapability } from "../services/api";


export function SystemSetupPage() {
  const inspectionQuery = useQuery({ queryKey: ["inspection-capability"], queryFn: getInspectionCapability });
  const reportQuery = useQuery({ queryKey: ["report-capability"], queryFn: getReportCapability });
  const inspection = inspectionQuery.data;
  const report = reportQuery.data;

  return (
    <div className="space-y-7">
      <PageHeader title="System Setup" subtitle="See which parts of the survey workflow are connected, simulated, or ready for field integration." />
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="surface-card p-6">
          <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><Cpu className="h-6 w-6 text-orange-500" /><div><h2 className="text-xl font-bold">Road defect AI</h2><p className="text-sm text-civic-muted">Video and image inference</p></div></div><StatusBadge status={inspection?.ready_for_real_detection ? "Ready" : "Check setup"} /></div>
          <dl className="mt-6 space-y-4 text-sm"><div className="setup-row"><dt>Detector</dt><dd>{inspection?.detector_mode ?? "Checking"}</dd></div><div className="setup-row"><dt>Model loadable</dt><dd>{inspection?.model_loadable ? "Yes" : "No"}</dd></div><div className="setup-row"><dt>Detection threshold</dt><dd>{inspection?.detection_threshold ?? "-"}</dd></div><div className="setup-row"><dt>Road-region filter</dt><dd>{inspection?.road_region_filter_enabled ? "Enabled" : "Disabled"}</dd></div></dl>
        </section>
        <section className="surface-card p-6">
          <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><KeyRound className="h-6 w-6 text-civic-teal" /><div><h2 className="text-xl font-bold">AI report writer</h2><p className="text-sm text-civic-muted">Government report narrative</p></div></div><StatusBadge status={report?.ai_report_enabled ? "Connected" : "Fallback active"} /></div>
          <dl className="mt-6 space-y-4 text-sm"><div className="setup-row"><dt>Mode</dt><dd>{report?.provider_mode ?? "Checking"}</dd></div><div className="setup-row"><dt>Model</dt><dd>{report?.model ?? "Not configured"}</dd></div></dl>
          <p className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-civic-muted">{report?.privacy_note}</p>
        </section>
        <section className="surface-card p-6">
          <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><Camera className="h-6 w-6 text-amber-500" /><div><h2 className="text-xl font-bold">Live camera hardware</h2><p className="text-sm text-civic-muted">Vehicle road-facing feed</p></div></div><StatusBadge status="Not connected" /></div>
          <p className="mt-6 text-sm leading-6 text-civic-muted">The application currently uses a prepared road video to simulate live capture. A hardware bridge will later supply the camera stream and timestamps to the same task workflow.</p>
        </section>
        <section className="surface-card p-6">
          <div className="flex items-start justify-between gap-4"><div className="flex items-center gap-3"><Satellite className="h-6 w-6 text-emerald-600" /><div><h2 className="text-xl font-bold">GPS source</h2><p className="text-sm text-civic-muted">Route and defect positioning</p></div></div><StatusBadge status="Simulation ready" /></div>
          <p className="mt-6 text-sm leading-6 text-civic-muted">A supplied GPS CSV is used when available. Otherwise, defects are aligned to the route selected in the survey task so the demo remains end-to-end.</p>
        </section>
      </div>
      <div className="surface-card flex gap-4 p-6"><ShieldCheck className="h-7 w-7 shrink-0 text-emerald-600" /><div><h2 className="text-lg font-bold">Government operating rule</h2><p className="mt-1 text-sm leading-6 text-civic-muted">AI findings and narrative are advisory. An authorized road engineer must verify detections before repair orders or official decisions are issued.</p></div><CheckCircle2 className="ml-auto h-5 w-5 shrink-0 text-emerald-600" /></div>
    </div>
  );
}

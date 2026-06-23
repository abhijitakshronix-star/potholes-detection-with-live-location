import { ArrowRight, ClipboardList, Gauge, MapPinned, Radio, Route, ShieldAlert, Wrench } from "lucide-react";
import { Link } from "react-router-dom";

import { PageHeader } from "../components/PageHeader";
import { inspectionRoutePacks } from "../data/inspectionRoutePacks";
import { titleize } from "../utils/format";


const operatingRoles = [
  {
    title: "Field Survey Team",
    detail: "Capture corridor runs on scheduled routes, attach vehicle and shift IDs, and escalate blocked roads immediately.",
  },
  {
    title: "Ward Engineer",
    detail: "Verify AI findings, mark urgent hazards, and convert valid detections into repair-ready work packages.",
  },
  {
    title: "Maintenance Control Room",
    detail: "Track corridor health, assign contractors, monitor closure evidence, and brief leadership on SLA exceptions.",
  },
] as const;

const priorityUseCases = [
  "Scheduled bus-route and school-zone inspections",
  "Citizen complaint verification with geo-tagged evidence",
  "Contractor before-and-after closure validation",
] as const;

const pilotKpis = [
  { label: "Km inspected per week", target: "35 km+", why: "Proves the team can cover critical wards consistently." },
  { label: "Engineer verification turnaround", target: "< 24 hours", why: "Prevents AI findings from becoming stale." },
  { label: "Urgent defect response", target: "< 48 hours", why: "Shows the platform improves safety action, not just reporting." },
  { label: "False positive tolerance", target: "< 15%", why: "Keeps inspectors confident in the evidence feed." },
] as const;

const operatingRunbook = [
  "Select pilot corridors with high traffic or recurring complaints.",
  "Capture a corridor run at least twice per week using the same vehicle mount and time window.",
  "Verify detections in the control room and promote only confirmed hazards into repair tasks.",
  "Track contractor closure with before-and-after evidence and weekly SLA reporting.",
  "Review corridor KPIs every Friday and adjust the route list before scaling citywide.",
] as const;

const corridorObjectives: Record<string, string> = {
  "ward-12-bus-corridor": "Use this corridor to prove urgent pothole escalation on dense public-transport roads.",
  "riverside-connector-westbound": "Use this corridor to test structural-crack review and arterial-priority maintenance decisions.",
  "airport-link-east-zone": "Use this corridor to validate connector-road safety monitoring for logistics-heavy routes.",
};

function countUrgent(routeId: string): number {
  return (
    inspectionRoutePacks.find((route) => route.id === routeId)?.detections.filter(
      (detection) => detection.repair_priority === "urgent" || detection.repair_priority === "high",
    ).length ?? 0
  );
}

export function PilotProgramPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pilot Program"
        subtitle="Use RoadWatch AI as a controlled government pilot: define ownership, limit the first corridors, and measure whether the platform shortens detection-to-repair response."
        actions={
          <>
            <Link to="/live-inspection" className="primary-button">
              <Radio className="mr-2 h-4 w-4" />
              Launch Live Inspection
            </Link>
            <Link to="/upload" className="secondary-button">
              <ClipboardList className="mr-2 h-4 w-4" />
              Upload Field Survey
            </Link>
          </>
        }
      />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <div className="surface-card p-5">
          <p className="section-kicker">Pilot Length</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-civic-text">6 weeks</p>
          <p className="mt-2 text-sm text-civic-muted">Enough time to compare repeat corridor runs and contractor action speed.</p>
        </div>
        <div className="surface-card p-5">
          <p className="section-kicker">Corridor Count</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-civic-text">3 routes</p>
          <p className="mt-2 text-sm text-civic-muted">Start with one bus corridor, one arterial connector, and one logistics corridor.</p>
        </div>
        <div className="surface-card p-5">
          <p className="section-kicker">Decision Gate</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-civic-text">&lt; 15%</p>
          <p className="mt-2 text-sm text-civic-muted">False-positive tolerance before citywide rollout should be approved.</p>
        </div>
        <div className="surface-card p-5">
          <p className="section-kicker">Primary Outcome</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-civic-text">Faster SLA</p>
          <p className="mt-2 text-sm text-civic-muted">The pilot succeeds only if urgent defects reach action faster than the current manual process.</p>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
        <section className="surface-card p-5">
          <div className="flex items-center gap-3">
            <MapPinned className="h-5 w-5 text-civic-muted" />
            <div>
              <p className="section-kicker">Phase 1</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Operating model</h2>
            </div>
          </div>

          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {operatingRoles.map((role) => (
              <div key={role.title} className="rounded-[24px] border border-civic-border bg-civic-bg/60 p-4">
                <p className="font-semibold text-civic-text">{role.title}</p>
                <p className="mt-3 text-sm leading-6 text-civic-muted">{role.detail}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 rounded-[24px] border border-civic-border bg-white px-5 py-4">
            <p className="section-kicker">Priority Use Cases</p>
            <div className="mt-4 space-y-3">
              {priorityUseCases.map((useCase) => (
                <div key={useCase} className="flex items-start gap-3">
                  <span className="mt-2 h-2.5 w-2.5 rounded-full bg-orange-400" />
                  <p className="text-sm text-civic-text">{useCase}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="surface-card p-5">
          <div className="flex items-center gap-3">
            <Gauge className="h-5 w-5 text-civic-muted" />
            <div>
              <p className="section-kicker">Pilot KPIs</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Success thresholds</h2>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {pilotKpis.map((kpi) => (
              <div key={kpi.label} className="rounded-[24px] border border-civic-border bg-civic-bg/60 p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-semibold text-civic-text">{kpi.label}</p>
                    <p className="mt-2 text-sm leading-6 text-civic-muted">{kpi.why}</p>
                  </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    {kpi.target}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="surface-card p-5">
        <div className="flex items-center gap-3">
          <Route className="h-5 w-5 text-civic-muted" />
          <div>
            <p className="section-kicker">Phase 4</p>
            <h2 className="mt-2 text-2xl font-bold text-civic-text">Controlled pilot corridors</h2>
          </div>
        </div>

        <div className="mt-5 grid gap-4 xl:grid-cols-3">
          {inspectionRoutePacks.map((route) => (
            <div key={route.id} className="rounded-[24px] border border-civic-border bg-white p-5">
              <p className="section-kicker">{route.ward}</p>
              <h3 className="mt-2 text-xl font-bold text-civic-text">{route.title}</h3>
              <p className="mt-3 text-sm leading-6 text-civic-muted">{corridorObjectives[route.id]}</p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Distance</p>
                  <p className="mt-1 font-semibold text-civic-text">{route.distance_km.toFixed(1)} km</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Expected defects</p>
                  <p className="mt-1 font-semibold text-civic-text">{route.detections.length}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Priority items</p>
                  <p className="mt-1 font-semibold text-civic-text">{countUrgent(route.id)}</p>
                </div>
              </div>

              <div className="mt-4 rounded-[20px] border border-civic-border bg-civic-bg/50 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Pilot acceptance</p>
                <p className="mt-2 text-sm text-civic-text">
                  Validate whether {titleize(route.detections[0]?.defect_type ?? "defects")} on {route.road_name} can be
                  verified and assigned within the same control-room shift.
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[0.95fr_1.05fr]">
        <section className="surface-card p-5">
          <div className="flex items-center gap-3">
            <Wrench className="h-5 w-5 text-civic-muted" />
            <div>
              <p className="section-kicker">Weekly Runbook</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">How to use the product properly</h2>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {operatingRunbook.map((step, index) => (
              <div key={step} className="flex gap-4 rounded-[24px] border border-civic-border bg-civic-bg/60 p-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-orange-50 font-bold text-orange-600">
                  {index + 1}
                </div>
                <p className="text-sm leading-6 text-civic-text">{step}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="surface-card p-5">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-civic-muted" />
            <div>
              <p className="section-kicker">Go / No-Go</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Decision checklist before scaling</h2>
            </div>
          </div>

          <div className="mt-5 space-y-4">
            {[
              "Engineers trust the verification queue enough to approve or reject detections quickly.",
              "Urgent hazards move from detection to assigned repair faster than the current manual route.",
              "The same corridor can be rescanned without confusing duplicate defects or stale closures.",
              "Leadership receives ward-level summaries that connect defects to action, cost, and safety.",
            ].map((item) => (
              <div key={item} className="flex gap-3 rounded-[24px] border border-civic-border bg-white px-4 py-4">
                <ArrowRight className="mt-0.5 h-4 w-4 text-orange-500" />
                <p className="text-sm leading-6 text-civic-text">{item}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

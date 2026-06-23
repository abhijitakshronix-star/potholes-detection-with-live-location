import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Camera, ClipboardCheck, MapPinned, Plus, Route } from "lucide-react";
import { Link } from "react-router-dom";

import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { listSurveys } from "../services/api";
import type { SurveyRun } from "../types";
import { formatDateTime } from "../utils/format";


function routeSummary(survey: SurveyRun): string {
  if (!survey.route_geojson) {
    return "Route not selected";
  }
  try {
    const properties = JSON.parse(survey.route_geojson).properties ?? {};
    if (properties.start_label && properties.end_label) {
      return `${properties.start_label} to ${properties.end_label}`;
    }
  } catch {
    return "Saved survey corridor";
  }
  return "Saved survey corridor";
}

export function SurveyTasksPage() {
  const surveysQuery = useQuery({ queryKey: ["surveys"], queryFn: listSurveys });
  const surveys = surveysQuery.data ?? [];
  const active = surveys.filter((survey) => !["completed", "failed"].includes(survey.status.toLowerCase())).length;
  const completed = surveys.filter((survey) => survey.status.toLowerCase() === "completed").length;

  return (
    <div className="space-y-7">
      <PageHeader
        title="Survey Tasks"
        subtitle="Create one road survey task and carry it from route planning through AI inspection and government-ready reporting."
        actions={
          <Link to="/surveys/new" className="primary-button">
            <Plus className="mr-2 h-4 w-4" />
            New Road Survey
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <div className="workflow-stat">
          <ClipboardCheck className="h-5 w-5 text-orange-500" />
          <div><p className="text-sm text-civic-muted">All survey tasks</p><p className="text-3xl font-extrabold">{surveys.length}</p></div>
        </div>
        <div className="workflow-stat">
          <Camera className="h-5 w-5 text-civic-teal" />
          <div><p className="text-sm text-civic-muted">In progress</p><p className="text-3xl font-extrabold">{active}</p></div>
        </div>
        <div className="workflow-stat">
          <MapPinned className="h-5 w-5 text-emerald-600" />
          <div><p className="text-sm text-civic-muted">Completed surveys</p><p className="text-3xl font-extrabold">{completed}</p></div>
        </div>
      </div>

      {surveys.length ? (
        <div className="overflow-hidden rounded-[22px] border border-civic-border bg-white shadow-panel">
          <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(220px,1fr)_140px_120px] gap-4 border-b border-civic-border bg-slate-50/70 px-6 py-4 text-xs font-bold uppercase tracking-[0.14em] text-civic-muted max-lg:hidden">
            <span>Survey task</span><span>Road corridor</span><span>Status</span><span>Action</span>
          </div>
          <div className="divide-y divide-civic-border">
            {surveys.map((survey) => (
              <div key={survey.id} className="grid gap-4 px-6 py-5 transition hover:bg-orange-50/30 lg:grid-cols-[minmax(0,1.5fr)_minmax(220px,1fr)_140px_120px] lg:items-center">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-muted">RW-{survey.id.slice(0, 8).toUpperCase()}</p>
                  <h2 className="mt-1 text-lg font-bold text-civic-text">{survey.title}</h2>
                  <p className="mt-1 text-sm text-civic-muted">Created {formatDateTime(survey.created_at)}</p>
                </div>
                <div className="flex items-start gap-2 text-sm text-civic-text"><Route className="mt-0.5 h-4 w-4 shrink-0 text-civic-muted" /><span>{routeSummary(survey)}</span></div>
                <StatusBadge status={survey.status.replace(/_/g, " ")} />
                <Link to={`/surveys/${survey.id}`} className="secondary-button px-4 py-2.5">
                  Open <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <EmptyState
          title="No road surveys yet"
          description="Create the first task, select its road corridor, and choose simulated capture or a recorded road video."
          action={<Link to="/surveys/new" className="primary-button">Create First Survey</Link>}
        />
      )}
    </div>
  );
}

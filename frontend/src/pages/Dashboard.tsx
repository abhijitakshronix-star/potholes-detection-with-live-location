import { useQuery } from "@tanstack/react-query";
import { ClipboardList, Radio } from "lucide-react";
import { Link } from "react-router-dom";

import { ChartSummaryCard } from "../components/ChartSummaryCard";
import { DashboardCards } from "../components/DashboardCards";
import { DefectMap } from "../components/DefectMap";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { StatusBadge } from "../components/StatusBadge";
import { getDashboardSummary, getMapDefects, listSurveys } from "../services/api";
import { parseRouteCoordinates } from "../utils/geo";
import { formatDate, formatNumber } from "../utils/format";


export function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: getDashboardSummary,
  });
  const surveysQuery = useQuery({
    queryKey: ["surveys"],
    queryFn: listSurveys,
  });
  const mapQuery = useQuery({
    queryKey: ["dashboard-map"],
    queryFn: () => getMapDefects(),
  });

  const summary = dashboardQuery.data;
  const surveys = surveysQuery.data ?? [];
  const focusSurvey = surveys[0];
  const routeCoordinates = parseRouteCoordinates(focusSurvey);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Monitor defect volume, repair urgency, and the latest completed survey runs from one operations overview."
        actions={
          <>
            <Link to="/live-inspection" className="primary-button">
              <Radio className="mr-2 h-4 w-4" />
              Launch Live Inspection
            </Link>
            <Link to="/pilot-program" className="secondary-button">
              <ClipboardList className="mr-2 h-4 w-4" />
              Open Pilot Program
            </Link>
          </>
        }
      />

      <DashboardCards summary={summary} />

      <div className="grid gap-6 xl:grid-cols-[1fr_1fr_1.45fr]">
        <ChartSummaryCard title="Defects by Type" totalLabel="Total" data={summary?.defects_by_type ?? []} />
        <ChartSummaryCard
          title="Severity Mix"
          totalLabel="Total"
          data={summary?.defects_by_severity ?? []}
          colorMode="severity"
        />
        <div className="surface-card p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="section-kicker">Route Preview</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Map View</h2>
            </div>
            <p className="text-sm text-civic-muted">{focusSurvey?.title ?? "No survey selected"}</p>
          </div>
          <div className="h-[420px] overflow-hidden rounded-[26px]">
            <DefectMap
              defects={mapQuery.data?.features ?? []}
              routeCoordinates={routeCoordinates}
              interactive={false}
              className="h-full"
            />
          </div>
          <div className="mt-4 flex flex-wrap gap-5 text-sm text-civic-muted">
            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-rose-500" /> High</span>
            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-amber-500" /> Medium</span>
            <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-emerald-500" /> Low</span>
          </div>
        </div>
      </div>

      {surveys.length > 0 ? (
        <div className="surface-card overflow-hidden">
          <div className="flex items-center justify-between border-b border-civic-border px-6 py-5">
            <div>
              <p className="section-kicker">Recent Surveys</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Latest route scans</h2>
            </div>
            <p className="text-sm text-civic-muted">{formatNumber(summary?.total_surveys ?? 0)} total surveys</p>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-civic-border">
              <thead className="bg-civic-bg/80">
                <tr>
                  {["Survey", "Date", "Frames", "Defects", "Status"].map((label) => (
                    <th
                      key={label}
                      className="px-6 py-4 text-left text-xs font-semibold uppercase tracking-[0.18em] text-civic-muted"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-civic-border">
                {surveys.map((survey) => (
                  <tr key={survey.id}>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-civic-text">{survey.title}</p>
                      <p className="text-sm text-civic-muted">{survey.description}</p>
                    </td>
                    <td className="px-6 py-4 text-sm text-civic-muted">{formatDate(survey.created_at)}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-civic-text">{survey.processed_frames}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-civic-text">{survey.total_defects}</td>
                    <td className="px-6 py-4">
                      <StatusBadge status={survey.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <EmptyState
          title="No surveys available yet"
          description="Upload a survey or seed the demo dataset to populate the dashboard with routes, detections, and reportable defects."
        />
      )}
    </div>
  );
}

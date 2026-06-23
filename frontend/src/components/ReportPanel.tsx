import { Download, FileSpreadsheet, LoaderCircle } from "lucide-react";

import type { ReportRecord, SurveyRun } from "../types";
import { formatDateTime } from "../utils/format";
import { reportDownloadUrl } from "../services/api";


interface ReportPanelProps {
  surveys: SurveyRun[];
  selectedSurveyId: string;
  onSurveyChange: (surveyId: string) => void;
  onGenerate: () => void;
  reports: ReportRecord[];
  generating: boolean;
}


export function ReportPanel({
  surveys,
  selectedSurveyId,
  onSurveyChange,
  onGenerate,
  reports,
  generating,
}: ReportPanelProps) {
  return (
    <div className="grid gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
      <div className="surface-card p-6">
        <p className="section-kicker">Report Builder</p>
        <h2 className="mt-3 text-3xl font-bold text-civic-text">Export operational reports</h2>
        <p className="mt-2 text-base text-civic-muted">
          Generate PDF, CSV, and Excel artifacts from the saved survey and defect records.
        </p>

        <label className="mt-6 block">
          <span className="field-label">Survey run</span>
          <select className="field-input" value={selectedSurveyId} onChange={(event) => onSurveyChange(event.target.value)}>
            {surveys.map((survey) => (
              <option key={survey.id} value={survey.id}>
                {survey.title}
              </option>
            ))}
          </select>
        </label>

        <button type="button" className="primary-button mt-6 w-full" onClick={onGenerate} disabled={generating}>
          {generating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="mr-2 h-4 w-4" />}
          Generate Report Package
        </button>
      </div>

      <div className="space-y-4">
        {reports.map((report) => (
          <div key={report.id} className="surface-card flex flex-col gap-4 p-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="section-kicker">Road Inspection Package</p>
              <h3 className="mt-2 text-2xl font-bold text-civic-text">{report.report_type.replace(/_/g, " ")}</h3>
              <p className="mt-2 text-sm text-civic-muted">Generated {formatDateTime(report.created_at)}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              {(["pdf", "csv", "xlsx"] as const).map((format) => (
                <a key={format} href={reportDownloadUrl(report.id, format)} className="secondary-button" target="_blank" rel="noreferrer">
                  <Download className="mr-2 h-4 w-4" />
                  {format.toUpperCase()}
                </a>
              ))}
            </div>
          </div>
        ))}

        {reports.length === 0 ? (
          <div className="surface-card p-8 text-center">
            <h3 className="text-2xl font-bold text-civic-text">No reports generated yet</h3>
            <p className="mt-2 text-base text-civic-muted">
              Choose a survey and create its first inspection export package.
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

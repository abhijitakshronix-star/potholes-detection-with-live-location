import axios from "axios";

import type {
  DashboardSummary,
  Defect,
  DemoSeedResponse,
  InspectionCapability,
  MapFeatureCollection,
  RepairTask,
  RepairTaskPayload,
  RepairTaskUpdatePayload,
  ReportCapability,
  RouteSearchResult,
  ReportRecord,
  SampleVideoDemoResponse,
  RoutePlanRequest,
  RoutePlanResponse,
  SurveyRun,
  SurveyTaskPayload,
  SurveyStatus,
  UploadSurveyResponse,
} from "../types";


const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000/api";

export const apiClient = axios.create({
  baseURL: configuredBaseUrl,
});

export const backendOrigin = new URL(configuredBaseUrl).origin;

export function resolveAssetUrl(url?: string | null): string {
  if (!url) {
    return "";
  }
  return url.startsWith("http") ? url : `${backendOrigin}${url}`;
}

export function reportDownloadUrl(reportId: string, format: "pdf" | "csv" | "xlsx"): string {
  return `${configuredBaseUrl}/reports/${reportId}/download?format=${format}`;
}

function normalizeRepairTaskPayload<T extends RepairTaskPayload | RepairTaskUpdatePayload>(payload: T): T {
  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [
      key,
      typeof value === "string" && value.trim() === "" ? null : value,
    ]),
  ) as T;
}

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await apiClient.get<DashboardSummary>("/dashboard/summary");
  return data;
}

export async function getInspectionCapability(): Promise<InspectionCapability> {
  const { data } = await apiClient.get<InspectionCapability>("/system/inspection-capability");
  return data;
}

export async function createSurveyTask(payload: SurveyTaskPayload): Promise<SurveyRun> {
  const { data } = await apiClient.post<SurveyRun>("/surveys/tasks", payload);
  return data;
}

export async function saveSurveyRoute(surveyId: string, route: RoutePlanResponse): Promise<SurveyRun> {
  const { data } = await apiClient.patch<SurveyRun>(`/surveys/${surveyId}/route`, route);
  return data;
}

export async function uploadSurveyCapture(surveyId: string, payload: FormData): Promise<UploadSurveyResponse> {
  const { data } = await apiClient.post<UploadSurveyResponse>(`/surveys/${surveyId}/capture/upload`, payload, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
}

export async function startSimulatedCapture(surveyId: string): Promise<UploadSurveyResponse> {
  const { data } = await apiClient.post<UploadSurveyResponse>(`/surveys/${surveyId}/capture/simulate`);
  return data;
}
export async function getReportCapability(): Promise<ReportCapability> {
  const { data } = await apiClient.get<ReportCapability>("/system/report-capability");
  return data;
}
export async function listSurveys(): Promise<SurveyRun[]> {
  const { data } = await apiClient.get<SurveyRun[]>("/surveys");
  return data;
}

export async function getSurvey(surveyId: string): Promise<SurveyRun> {
  const { data } = await apiClient.get<SurveyRun>(`/surveys/${surveyId}`);
  return data;
}

export async function getSurveyStatus(surveyId: string): Promise<SurveyStatus> {
  const { data } = await apiClient.get<SurveyStatus>(`/surveys/${surveyId}/status`);
  return data;
}

export async function uploadSurvey(payload: FormData): Promise<UploadSurveyResponse> {
  const { data } = await apiClient.post<UploadSurveyResponse>("/surveys/upload", payload, {
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return data;
}

export async function listDefects(params?: Record<string, string | undefined>): Promise<Defect[]> {
  const { data } = await apiClient.get<Defect[]>("/defects", { params });
  return data;
}

export async function getSurveyDefects(surveyId: string): Promise<Defect[]> {
  const { data } = await apiClient.get<Defect[]>(`/surveys/${surveyId}/defects`);
  return data;
}

export async function getDefect(defectId: string): Promise<Defect> {
  const { data } = await apiClient.get<Defect>(`/defects/${defectId}`);
  return data;
}

export async function updateDefectStatus(defectId: string, status: string): Promise<Defect> {
  const { data } = await apiClient.patch<Defect>(`/defects/${defectId}/status`, { status });
  return data;
}

export async function getMapDefects(params?: Record<string, string | undefined>): Promise<MapFeatureCollection> {
  const { data } = await apiClient.get<MapFeatureCollection>("/map/defects", { params });
  return data;
}

export async function searchRouteLocations(query: string): Promise<RouteSearchResult[]> {
  const { data } = await apiClient.get<RouteSearchResult[]>("/routes/search", { params: { q: query } });
  return data;
}
export async function planInspectionRoute(payload: RoutePlanRequest): Promise<RoutePlanResponse> {
  const { data } = await apiClient.post<RoutePlanResponse>("/routes/plan", payload);
  return data;
}

export async function seedDemo(includeReports = true): Promise<DemoSeedResponse> {
  const { data } = await apiClient.post<DemoSeedResponse>("/demo/seed", {
    include_reports: includeReports,
  });
  return data;
}

export async function runSampleVideoDemo(): Promise<SampleVideoDemoResponse> {
  const { data } = await apiClient.post<SampleVideoDemoResponse>("/demo/sample-video");
  return data;
}

export async function listReports(surveyId: string): Promise<ReportRecord[]> {
  const { data } = await apiClient.get<ReportRecord[]>(`/reports/${surveyId}`);
  return data;
}

export async function generateReport(surveyId: string): Promise<ReportRecord> {
  const { data } = await apiClient.post<ReportRecord>(`/reports/${surveyId}/generate`, {
    generated_by: "roadwatch-web",
  });
  return data;
}

export async function listRepairTasks(params?: Record<string, string | undefined>): Promise<RepairTask[]> {
  const { data } = await apiClient.get<RepairTask[]>("/repair-tasks", { params });
  return data;
}

export async function createRepairTask(payload: RepairTaskPayload): Promise<RepairTask> {
  const { data } = await apiClient.post<RepairTask>("/repair-tasks", normalizeRepairTaskPayload(payload));
  return data;
}

export async function updateRepairTask(
  taskId: string,
  payload: RepairTaskUpdatePayload,
): Promise<RepairTask> {
  const { data } = await apiClient.patch<RepairTask>(`/repair-tasks/${taskId}`, normalizeRepairTaskPayload(payload));
  return data;
}

export async function uploadRepairTaskImage(
  taskId: string,
  kind: "before" | "after",
  file: File,
): Promise<RepairTask> {
  const formData = new FormData();
  formData.append("image", file);

  const { data } = await apiClient.post<RepairTask>(`/repair-tasks/${taskId}/images`, formData, {
    params: { kind },
    headers: {
      "Content-Type": "multipart/form-data",
    },
  });
  return data;
}

import { useEffect, useRef, useState, startTransition } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Download,
  FileSearch,
  FileVideo,
  Gauge,
  LoaderCircle,
  MapPinned,
  MapPin,
  Navigation,
  Radio,
  Route,
  Satellite,
  ScanSearch,
  UploadCloud,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { SeverityBadge } from "../components/SeverityBadge";
import { StatusBadge } from "../components/StatusBadge";
import { SurveyRouteMap } from "../components/SurveyRouteMap";
import { SurveyWorkflowSteps } from "../components/SurveyWorkflowSteps";
import {
  createSurveyTask,
  generateReport,
  getInspectionCapability,
  getReportCapability,
  getSurvey,
  getSurveyDefects,
  getSurveyStatus,
  listReports,
  planInspectionRoute,
  reportDownloadUrl,
  resolveAssetUrl,
  saveSurveyRoute,
  searchRouteLocations,
  startSimulatedCapture,
  uploadSurveyCapture,
} from "../services/api";
import type { Defect, LatLng, RoutePlanResponse, RouteSearchResult, SurveyRun, SurveyStatus } from "../types";
import { formatDateTime, titleize } from "../utils/format";
import { useDebounce } from "../utils/useDebounce";


function stepFromSurvey(survey?: SurveyRun | null): number {
  if (!survey) return 0;
  const status = survey.status.toLowerCase();
  if (status === "completed") return 4;
  if (status === "processing" || status === "queued") return 3;
  if (status === "ready_for_capture") return 2;
  return survey.route_geojson ? 2 : 1;
}

function parseSavedRoute(survey?: SurveyRun | null): {
  route: RoutePlanResponse | null;
  start: RouteSearchResult | null;
  end: RouteSearchResult | null;
} {
  if (!survey?.route_geojson) return { route: null, start: null, end: null };
  try {
    const payload = JSON.parse(survey.route_geojson);
    const coordinates = payload.geometry?.coordinates ?? [];
    const properties = payload.properties ?? {};
    if (coordinates.length < 2) return { route: null, start: null, end: null };
    const geometry = coordinates.map(([longitude, latitude]: [number, number]) => ({ latitude, longitude }));
    const route: RoutePlanResponse = {
      provider: properties.provider ?? "Saved survey route",
      start_label: properties.start_label ?? "Survey start",
      end_label: properties.end_label ?? "Survey end",
      distance_meters: properties.distance_meters ?? 0,
      duration_seconds: properties.duration_seconds ?? 0,
      geometry,
      road_names: properties.road_names ?? [],
    };
    return {
      route,
      start: { label: route.start_label, ...geometry[0], source: route.provider },
      end: { label: route.end_label, ...geometry[geometry.length - 1], source: route.provider },
    };
  } catch {
    return { route: null, start: null, end: null };
  }
}

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
}

function getRouteProgress(geometry: LatLng[], progressPercent: number): {
  coveredGeometry: LatLng[];
  currentPosition: LatLng | null;
} {
  if (geometry.length === 0) {
    return { coveredGeometry: [], currentPosition: null };
  }
  if (geometry.length === 1) {
    return { coveredGeometry: geometry, currentPosition: geometry[0] };
  }

  const progress = clampPercent(progressPercent) / 100;
  const scaledIndex = progress * (geometry.length - 1);
  const lowerIndex = Math.min(Math.floor(scaledIndex), geometry.length - 1);
  const upperIndex = Math.min(lowerIndex + 1, geometry.length - 1);
  const fraction = scaledIndex - lowerIndex;
  const lowerPoint = geometry[lowerIndex];
  const upperPoint = geometry[upperIndex];
  const currentPosition: LatLng = [
    lowerPoint[0] + (upperPoint[0] - lowerPoint[0]) * fraction,
    lowerPoint[1] + (upperPoint[1] - lowerPoint[1]) * fraction,
  ];
  const coveredGeometry = geometry.slice(0, lowerIndex + 1);
  if (coveredGeometry[coveredGeometry.length - 1] !== currentPosition) {
    coveredGeometry.push(currentPosition);
  }

  return { coveredGeometry, currentPosition };
}

function isVideoAsset(url?: string | null): boolean {
  return Boolean(url?.match(/\.(mp4|mov|m4v|webm|avi)(\?|$)/i));
}

function provenanceLabel(value?: string | null): string {
  return value ? value.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()) : "Not available";
}

function buildAnalysisStages(stage?: string, detectorMode?: string) {
  const normalizedStage = stage ?? "waiting_for_status";
  const order = ["extracting_frames", "running_ai_model", "finalizing_results", "completed"];
  const currentIndex = order.indexOf(normalizedStage);
  const failed = normalizedStage === "failed";

  return [
    {
      key: "capture",
      label: "Capture accepted",
      detail: "Uploaded road footage is stored against this survey task.",
      state: failed ? "done" : "done",
    },
    {
      key: "extracting_frames",
      label: "Frame extraction",
      detail: "Backend samples the road video at the configured inspection interval.",
      state: failed ? "failed" : currentIndex > 0 || normalizedStage === "completed" ? "done" : normalizedStage === "extracting_frames" ? "active" : "waiting",
    },
    {
      key: "running_ai_model",
      label: detectorMode === "mock" ? "Mock detector scanning" : "YOLO road scanning",
      detail: detectorMode === "mock"
        ? "The demonstration detector produces non-operational findings for workflow testing."
        : "The configured YOLO road-damage model checks each extracted frame.",
      state: failed ? "failed" : currentIndex > 1 || normalizedStage === "completed" ? "done" : normalizedStage === "running_ai_model" ? "active" : "waiting",
    },
    {
      key: "finalizing_results",
      label: "GPS match and duplicate merge",
      detail: "Findings are mapped to the selected route and merged into unique defects.",
      state: failed ? "failed" : normalizedStage === "completed" ? "done" : normalizedStage === "finalizing_results" ? "active" : "waiting",
    },
  ];
}

function AnalysisStep({
  surveyId,
  status,
  survey,
  route,
  routeGeometry,
  detectorReady,
}: {
  surveyId: string | null;
  status?: SurveyStatus | null;
  survey?: SurveyRun | null;
  route?: RoutePlanResponse | null;
  routeGeometry: LatLng[];
  detectorReady: boolean;
}) {
  const progressPercent = clampPercent(status?.progress_percent ?? 0);
  const sourceUrl = status?.video_url ?? survey?.video_url;
  const sourceAssetUrl = resolveAssetUrl(sourceUrl);
  const annotatedVideoUrl = resolveAssetUrl(status?.annotated_video_url ?? survey?.annotated_video_url);
  const isCompleted = status?.status.toLowerCase() === "completed";

  const [liveFrameSrc, setLiveFrameSrc] = useState<string | null>(null);
  const [wsActive, setWsActive] = useState(false);
  const [liveFrameCount, setLiveFrameCount] = useState(0);
  const currentObjectUrlRef = useRef<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!surveyId || isCompleted) return;

    let stopped = false;
    const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "http://localhost:8000/api";
    const wsUrl = `${apiBase.replace(/^http/, "ws")}/surveys/${surveyId}/live-frames`;

    function connect() {
      if (stopped) return;
      const ws = new WebSocket(wsUrl);
      ws.binaryType = "arraybuffer";
      wsRef.current = ws;

      ws.onopen = () => { if (!stopped) setWsActive(true); };

      ws.onmessage = (event: MessageEvent<ArrayBuffer>) => {
        if (stopped) return;
        const blob = new Blob([event.data], { type: "image/jpeg" });
        const url = URL.createObjectURL(blob);
        if (currentObjectUrlRef.current) URL.revokeObjectURL(currentObjectUrlRef.current);
        currentObjectUrlRef.current = url;
        setLiveFrameSrc(url);
        setLiveFrameCount((c) => c + 1);
      };

      ws.onclose = (evt) => {
        if (stopped) return;
        setWsActive(false);
        // Reconnect on abnormal close — code 1000 means the survey finished normally.
        if (evt.code !== 1000) {
          reconnectTimerRef.current = setTimeout(connect, 2000);
        }
      };

      ws.onerror = () => {
        if (!stopped) setWsActive(false);
      };
    }

    connect();

    return () => {
      stopped = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
      if (currentObjectUrlRef.current) {
        URL.revokeObjectURL(currentObjectUrlRef.current);
        currentObjectUrlRef.current = null;
      }
    };
  }, [surveyId, isCompleted]);
  const captureLabel = provenanceLabel(status?.capture_source);
  const gpsLabel = provenanceLabel(status?.location_source);
  const { coveredGeometry, currentPosition } = getRouteProgress(routeGeometry, progressPercent);
  const analyzedKm = route?.distance_meters ? ((route.distance_meters * progressPercent) / 100000).toFixed(2) : null;
  const stages = buildAnalysisStages(status?.analysis_stage, status?.detector_mode);
  const statusLabel = status?.status.toLowerCase() === "failed" ? "Failed" : status?.status.toLowerCase() === "completed" ? "Completed" : "Processing";

  return (
    <div className="grid gap-0 xl:grid-cols-[minmax(0,1.1fr)_440px]">
      <section className="space-y-6 border-b border-civic-border p-6 sm:p-8 xl:border-b-0 xl:border-r">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="section-kicker">Real AI Analysis</p>
            <h2 className="mt-2 font-display text-3xl font-extrabold text-civic-text">
              {status?.status.toLowerCase() === "failed"
                ? "Road footage analysis failed"
                : status?.capture_source === "prepared_demo_video"
                  ? "AI is inspecting prepared demonstration footage"
                  : "AI is inspecting uploaded road footage"}
            </h2>
            <p className="mt-2 max-w-3xl text-civic-muted">
              This screen is driven by backend processing status: uploaded media, extracted frame count, model scan progress, route alignment, and current candidate findings.
            </p>
          </div>
          <StatusBadge status={statusLabel} />
        </div>

        {/* Live detection stream — always visible during processing so user sees progress immediately */}
        {!isCompleted ? (
          <div className="overflow-hidden rounded-[26px] border-2 border-orange-400 shadow-lg">
            <div className="flex items-center gap-3 bg-orange-500 px-5 py-3">
              <Radio className="h-5 w-5 animate-pulse text-white" />
              <p className="font-bold text-white">Live AI Detection — bounding boxes drawn per frame</p>
              <span className="ml-auto rounded-full bg-white/20 px-3 py-1 text-xs font-bold text-white tracking-widest">
                {wsActive ? "SCANNING" : liveFrameCount > 0 ? "CONNECTING" : "WAITING"}
              </span>
              {liveFrameCount > 0 && (
                <span className="rounded-full bg-black/30 px-3 py-1 text-xs font-mono text-white">
                  frame {liveFrameCount}
                </span>
              )}
            </div>
            {liveFrameSrc ? (
              <img
                src={liveFrameSrc}
                alt="Live AI detection frame"
                className="h-[480px] w-full bg-black object-contain"
              />
            ) : (
              <div className="flex h-[480px] flex-col items-center justify-center gap-3 bg-slate-950">
                <LoaderCircle className="h-8 w-8 animate-spin text-orange-400" />
                <p className="text-sm font-semibold text-slate-300">
                  {status?.analysis_stage === "extracting_frames"
                    ? "Extracting road frames from video…"
                    : "Waiting for first detection frame…"}
                </p>
                <p className="text-xs text-slate-500">
                  Frame {status?.processed_frames ?? 0} / {status?.total_frames ?? "?"}
                </p>
              </div>
            )}
          </div>
        ) : null}

        {/* Completed annotated video */}
        {isCompleted && annotatedVideoUrl ? (
          <div className="overflow-hidden rounded-[26px] border-2 border-orange-300 bg-slate-950 shadow-sm">
            <div className="flex items-center gap-3 bg-orange-500 px-5 py-3">
              <ScanSearch className="h-5 w-5 text-white" />
              <p className="font-bold text-white">AI-Annotated Output Video — Detected defects highlighted with bounding boxes</p>
            </div>
            <video
              key={annotatedVideoUrl}
              src={annotatedVideoUrl}
              className="h-[480px] w-full bg-black object-contain"
              controls
              autoPlay
              loop
              muted
            />
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_0.9fr]">
          <div className="overflow-hidden rounded-[26px] border border-civic-border bg-slate-950 shadow-sm">
            {sourceAssetUrl && isVideoAsset(sourceUrl) ? (
              <video
                key={sourceAssetUrl}
                src={sourceAssetUrl}
                className="h-[360px] w-full bg-black object-cover"
                controls
                muted
                autoPlay
                loop
              />
            ) : sourceAssetUrl ? (
              <img src={sourceAssetUrl} alt="Uploaded road inspection source" className="h-[360px] w-full object-cover" />
            ) : (
              <div className="flex h-[360px] items-center justify-center px-6 text-center text-sm text-slate-300">
                The capture source will appear here as soon as the upload is accepted by the backend.
              </div>
            )}
            <div className="grid gap-3 border-t border-white/10 bg-slate-900 px-5 py-4 text-sm text-white md:grid-cols-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Source</p>
                <p className="mt-1 font-bold">{captureLabel}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Location</p>
                <p className="mt-1 font-bold">{gpsLabel}</p>
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Detector</p>
                <p className="mt-1 font-bold">
                  {status?.detector_mode === "mock"
                    ? "Mock detector"
                    : detectorReady
                      ? "Real YOLO model"
                      : "Detector check required"}
                </p>
              </div>
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center gap-3">
              <Gauge className="h-6 w-6 text-orange-500" />
              <div>
                <p className="section-kicker">Processing Progress</p>
                <h3 className="mt-1 text-2xl font-bold text-civic-text">{progressPercent.toFixed(1)}%</h3>
              </div>
            </div>
            <div className="mt-5 h-4 overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-gradient-to-r from-orange-500 to-civic-teal transition-all"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <p className="mt-4 text-sm leading-6 text-civic-muted">
              {status?.analysis_message ?? "Waiting for backend status from the road-analysis worker."}
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="analysis-metric">
                <span>Total frames</span>
                <strong>{status?.total_frames ?? 0}</strong>
              </div>
              <div className="analysis-metric">
                <span>Scanned</span>
                <strong>{status?.processed_frames ?? 0}</strong>
              </div>
              <div className="analysis-metric">
                <span>Findings</span>
                <strong>{status?.total_defects ?? 0}</strong>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-civic-muted">
              Findings shown during processing are live AI candidates. Final report counts are confirmed after duplicate merging.
            </p>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
          <div className="h-[420px] overflow-hidden rounded-[26px] border border-civic-border">
            <SurveyRouteMap
              geometry={routeGeometry}
              coveredGeometry={coveredGeometry}
              currentPosition={currentPosition}
            />
          </div>
          <div className="surface-card p-5">
            <div className="flex items-center gap-3">
              <MapPinned className="h-6 w-6 text-civic-teal" />
              <div>
                <p className="section-kicker">Route Coverage</p>
                <h3 className="mt-1 text-2xl font-bold">{analyzedKm ? `${analyzedKm} km analyzed` : "Analyzing selected route"}</h3>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-civic-muted">
              The teal line follows backend processing progress across the saved survey corridor. It is calculated from the same processed-frame status used by the AI worker.
            </p>
            <div className="mt-5 rounded-2xl border border-civic-border bg-slate-50 p-4 text-sm">
              <p className="font-bold text-civic-text">{route?.start_label ?? "Survey start"}</p>
              <p className="my-2 text-civic-muted">to</p>
              <p className="font-bold text-civic-text">{route?.end_label ?? "Survey destination"}</p>
            </div>
          </div>
        </div>
      </section>

      <aside className="space-y-5 bg-slate-50/70 p-6 sm:p-8">
        <div className="surface-card p-5">
          <div className="flex items-center gap-3">
            <Cpu className="h-6 w-6 text-orange-500" />
            <div>
              <p className="section-kicker">Live Worker Stages</p>
              <h3 className="mt-1 text-2xl font-bold">What is happening now</h3>
            </div>
          </div>
          <div className="mt-5 space-y-3">
            {stages.map((stage) => (
              <div key={stage.key} className={`rounded-2xl border p-4 ${
                stage.state === "active"
                  ? "border-orange-200 bg-orange-50"
                  : stage.state === "done"
                    ? "border-emerald-200 bg-emerald-50"
                    : stage.state === "failed"
                      ? "border-rose-200 bg-rose-50"
                      : "border-civic-border bg-white"
              }`}>
                <div className="flex items-start gap-3">
                  {stage.state === "active" ? (
                    <LoaderCircle className="mt-0.5 h-5 w-5 animate-spin text-orange-500" />
                  ) : stage.state === "done" ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 text-emerald-600" />
                  ) : stage.state === "failed" ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 text-rose-600" />
                  ) : (
                    <FileSearch className="mt-0.5 h-5 w-5 text-civic-muted" />
                  )}
                  <div>
                    <p className="font-bold text-civic-text">{stage.label}</p>
                    <p className="mt-1 text-sm leading-6 text-civic-muted">{stage.detail}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="surface-card p-5">
          <p className="section-kicker">Evidence Provenance</p>
          <h3 className="mt-2 text-2xl font-bold text-civic-text">
            {provenanceLabel(status?.evidence_classification)}
          </h3>
          <div className="mt-4 space-y-2 text-sm text-civic-muted">
            {(status?.provenance_notes ?? []).map((note) => (
              <p key={note} className="rounded-xl border border-civic-border bg-slate-50 px-3 py-2">
                {note}
              </p>
            ))}
          </div>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            Decision status: {provenanceLabel(status?.official_use_status)}
          </div>
        </div>

        <div className="surface-card p-5">
          <p className="section-kicker">Operator Note</p>
          <p className="mt-3 text-sm leading-6 text-civic-muted">
            Counts and progress come from the backend survey record. Use the evidence provenance above to distinguish prepared demonstration inputs from uploaded field evidence.
          </p>
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-800">
            Keep this tab open during long CPU analysis. The page polls every few seconds until completion.
          </div>
        </div>
      </aside>
    </div>
  );
}

function LocationSearch({
  label,
  placeholder,
  query,
  onQueryChange,
  results,
  selected,
  onSelect,
  loading,
}: {
  label: string;
  placeholder: string;
  query: string;
  onQueryChange: (value: string) => void;
  results: RouteSearchResult[];
  selected: RouteSearchResult | null;
  onSelect: (result: RouteSearchResult) => void;
  loading: boolean;
}) {
  return (
    <div className="relative">
      <label>
        <span className="field-label">{label}</span>
        <div className="relative">
          <MapPin className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-muted" />
          <input
            className="field-input pl-11"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={placeholder}
          />
          {loading ? <LoaderCircle className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-orange-500" /> : null}
        </div>
      </label>
      {query.length >= 2 && !selected && results.length ? (
        <div className="absolute z-[500] mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-civic-border bg-white p-2 shadow-2xl">
          {results.map((result) => (
            <button
              type="button"
              key={`${result.latitude}-${result.longitude}`}
              onClick={() => onSelect(result)}
              className="w-full rounded-xl px-3 py-3 text-left transition hover:bg-orange-50"
            >
              <p className="text-sm font-semibold text-civic-text">{result.label}</p>
              <p className="mt-1 text-xs text-civic-muted">{result.source}</p>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function TaskStep({ onCreated, creating }: { onCreated: (payload: { title: string; description: string }) => void; creating: boolean }) {
  const [title, setTitle] = useState("Ward 12 Road Condition Survey");
  const [description, setDescription] = useState("Scheduled road-surface inspection for municipal engineering review.");

  return (
    <div className="mx-auto max-w-3xl px-6 py-9 sm:px-9">
      <h2 className="font-display text-3xl font-extrabold text-civic-text">Create the survey task</h2>
      <p className="mt-2 text-lg text-civic-muted">This single task will hold the route, footage, GPS trail, AI findings, review decisions, and final report.</p>
      <div className="mt-8 space-y-5">
        <label><span className="field-label">Survey task name</span><input className="field-input" value={title} onChange={(event) => setTitle(event.target.value)} /></label>
        <label><span className="field-label">Purpose and field instructions</span><textarea className="field-input min-h-32" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <div className="rounded-2xl border border-civic-border bg-slate-50 px-5 py-4 text-sm text-civic-muted">
          The task begins as a draft. No camera, GPS, or AI processing starts until the route and capture method are confirmed.
        </div>
        <button type="button" className="primary-button" disabled={!title.trim() || creating} onClick={() => onCreated({ title, description })}>
          {creating ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <ArrowRight className="mr-2 h-4 w-4" />}
          Create Task and Select Route
        </button>
      </div>
    </div>
  );
}

export function SurveyWorkspacePage() {
  const { surveyId: routeSurveyId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [survey, setSurvey] = useState<SurveyRun | null>(null);
  const [activeStep, setActiveStep] = useState(routeSurveyId ? 1 : 0);
  const [highestStep, setHighestStep] = useState(routeSurveyId ? 1 : 0);
  const [startQuery, setStartQuery] = useState("");
  const [endQuery, setEndQuery] = useState("");
  const [startLocation, setStartLocation] = useState<RouteSearchResult | null>(null);
  const [endLocation, setEndLocation] = useState<RouteSearchResult | null>(null);
  const [plannedRoute, setPlannedRoute] = useState<RoutePlanResponse | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [gpsFile, setGpsFile] = useState<File | null>(null);
  const deferredStartQuery = useDebounce(startQuery, 400);
  const deferredEndQuery = useDebounce(endQuery, 400);
  const surveyId = survey?.id ?? routeSurveyId ?? null;

  const surveyQuery = useQuery({
    queryKey: ["survey", routeSurveyId],
    queryFn: () => getSurvey(routeSurveyId!),
    enabled: Boolean(routeSurveyId),
  });

  useEffect(() => {
    if (!surveyQuery.data) return;
    setSurvey(surveyQuery.data);
    const saved = parseSavedRoute(surveyQuery.data);
    setPlannedRoute(saved.route);
    setStartLocation(saved.start);
    setEndLocation(saved.end);
    setStartQuery(saved.start?.label ?? "");
    setEndQuery(saved.end?.label ?? "");
    const nextStep = stepFromSurvey(surveyQuery.data);
    setHighestStep((current) => Math.max(current, nextStep));
    setActiveStep((current) => (current <= 1 ? nextStep : current));
  }, [surveyQuery.data]);

  const capabilityQuery = useQuery({ queryKey: ["inspection-capability"], queryFn: getInspectionCapability });
  const reportCapabilityQuery = useQuery({ queryKey: ["report-capability"], queryFn: getReportCapability });
  const startResultsQuery = useQuery({
    queryKey: ["route-search", deferredStartQuery],
    queryFn: () => searchRouteLocations(deferredStartQuery),
    enabled: deferredStartQuery.trim().length >= 2 && !startLocation,
  });
  const endResultsQuery = useQuery({
    queryKey: ["route-search", deferredEndQuery],
    queryFn: () => searchRouteLocations(deferredEndQuery),
    enabled: deferredEndQuery.trim().length >= 2 && !endLocation,
  });

  const createMutation = useMutation({
    mutationFn: ({ title, description }: { title: string; description: string }) => createSurveyTask({ title, description }),
    onSuccess: (created) => {
      setSurvey(created);
      setHighestStep(1);
      setActiveStep(1);
      void queryClient.invalidateQueries({ queryKey: ["surveys"] });
      navigate(`/surveys/${created.id}`, { replace: true });
    },
  });

  const routeMutation = useMutation({
    mutationFn: async () => {
      if (!surveyId || !startLocation || !endLocation) throw new Error("Select both route locations.");
      const route = await planInspectionRoute({ start: startLocation, end: endLocation });
      const updatedSurvey = await saveSurveyRoute(surveyId, route);
      return { route, updatedSurvey };
    },
    onSuccess: ({ route, updatedSurvey }) => {
      setPlannedRoute(route);
      setSurvey(updatedSurvey);
      setHighestStep(2);
    },
  });

  const captureMutation = useMutation({
    mutationFn: async (mode: "simulate" | "upload") => {
      if (!surveyId) throw new Error("Create a survey task first.");
      if (mode === "simulate") return startSimulatedCapture(surveyId);
      if (!videoFile) throw new Error("Select a road video before starting analysis.");
      const formData = new FormData();
      formData.append("video", videoFile);
      if (gpsFile) formData.append("gps_file", gpsFile);
      return uploadSurveyCapture(surveyId, formData);
    },
    onSuccess: () => {
      setHighestStep(3);
      setActiveStep(3);
      setSurvey((current) => (current ? { ...current, status: "processing" } : current));
      void queryClient.invalidateQueries({ queryKey: ["survey-status", surveyId] });
      void queryClient.invalidateQueries({ queryKey: ["survey", surveyId] });
    },
  });

  const statusQuery = useQuery({
    queryKey: ["survey-status", surveyId],
    queryFn: () => getSurveyStatus(surveyId!),
    enabled: Boolean(surveyId) && highestStep >= 3,
    refetchInterval: (query) => {
      const status = query.state.data?.status.toLowerCase();
      return status && ["completed", "failed"].includes(status) ? false : 2500;
    },
  });

  useEffect(() => {
    if (statusQuery.data?.status.toLowerCase() !== "completed") return;
    startTransition(() => {
      setHighestStep((current) => Math.max(current, 4));
      setActiveStep((current) => (current === 3 ? 4 : current));
    });
    void queryClient.invalidateQueries({ queryKey: ["survey", surveyId] });
    void queryClient.invalidateQueries({ queryKey: ["survey-defects", surveyId] });
  }, [queryClient, statusQuery.data?.status, surveyId]);

  const defectsQuery = useQuery({
    queryKey: ["survey-defects", surveyId],
    queryFn: () => getSurveyDefects(surveyId!),
    enabled: Boolean(surveyId) && highestStep >= 4,
  });
  const reportsQuery = useQuery({
    queryKey: ["reports", surveyId],
    queryFn: () => listReports(surveyId!),
    enabled: Boolean(surveyId) && highestStep >= 4,
  });
  useEffect(() => {
    if (reportsQuery.data?.length) setHighestStep(5);
  }, [reportsQuery.data]);

  const reportMutation = useMutation({
    mutationFn: () => generateReport(surveyId!),
    onSuccess: async () => {
      setHighestStep(5);
      await queryClient.invalidateQueries({ queryKey: ["reports", surveyId] });
    },
  });

  const routeGeometry: LatLng[] = (plannedRoute?.geometry ?? []).map((point) => [point.latitude, point.longitude]);
  const defects = defectsQuery.data ?? [];
  const reports = reportsQuery.data ?? [];

  if (surveyQuery.isError && routeSurveyId) {
    return (
      <div className="mx-auto max-w-[1580px] overflow-hidden rounded-[24px] border border-civic-border bg-white shadow-panel">
        <div className="flex flex-wrap items-center gap-4 border-b border-civic-border px-6 py-5 sm:px-8">
          <Link to="/" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-civic-border bg-white text-civic-text"><ArrowLeft className="h-4 w-4" /></Link>
          <h1 className="font-display text-2xl font-extrabold text-civic-text">Survey Not Found</h1>
        </div>
        <div className="p-10 text-center">
          <p className="text-lg font-semibold text-civic-text">Survey <span className="font-mono text-sm text-civic-muted">{routeSurveyId}</span> does not exist.</p>
          <p className="mt-2 text-civic-muted">The database may have been reset. Please go back and create a new survey.</p>
          <Link to="/" className="primary-button mt-6 inline-flex">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Survey Tasks
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1580px] overflow-hidden rounded-[24px] border border-civic-border bg-white shadow-panel">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-civic-border px-6 py-5 sm:px-8">
        <div className="flex items-center gap-4">
          <Link to="/" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-civic-border bg-white text-civic-text"><ArrowLeft className="h-4 w-4" /></Link>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-muted">{survey ? `RW-${survey.id.slice(0, 8).toUpperCase()}` : "New road survey"}</p>
            <h1 className="mt-1 font-display text-2xl font-extrabold text-civic-text">{survey?.title ?? "Create a complete road survey"}</h1>
          </div>
        </div>
        <StatusBadge status={(survey?.status ?? "Draft").replace(/_/g, " ")} />
      </div>

      <SurveyWorkflowSteps activeStep={activeStep} highestStep={highestStep} onSelect={setActiveStep} />

      {activeStep === 0 ? (
        <TaskStep
          creating={createMutation.isPending}
          onCreated={(draft) => createMutation.mutate(draft)}
        />
      ) : null}

      {activeStep === 1 ? (
        <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_390px]">
          <section className="border-b border-civic-border p-6 sm:p-8 xl:border-b-0 xl:border-r">
            <h2 className="font-display text-3xl font-extrabold text-civic-text">Choose the road corridor</h2>
            <p className="mt-2 text-civic-muted">Search real road locations. The live routing provider will snap them to a drivable road when available.</p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <LocationSearch
                label="Survey start"
                placeholder="Search start road"
                query={startQuery}
                onQueryChange={(value) => { setStartQuery(value); setStartLocation(null); setPlannedRoute(null); }}
                results={startResultsQuery.data ?? []}
                selected={startLocation}
                onSelect={(result) => { setStartLocation(result); setStartQuery(result.label); setPlannedRoute(null); }}
                loading={startResultsQuery.isFetching}
              />
              <LocationSearch
                label="Survey destination"
                placeholder="Search destination road"
                query={endQuery}
                onQueryChange={(value) => { setEndQuery(value); setEndLocation(null); setPlannedRoute(null); }}
                results={endResultsQuery.data ?? []}
                selected={endLocation}
                onSelect={(result) => { setEndLocation(result); setEndQuery(result.label); setPlannedRoute(null); }}
                loading={endResultsQuery.isFetching}
              />
            </div>
            <div className="mt-5 h-[500px] overflow-hidden rounded-[22px] border border-civic-border bg-slate-100">
              <SurveyRouteMap start={startLocation} end={endLocation} geometry={routeGeometry} />
            </div>
          </section>
          <aside className="space-y-6 bg-slate-50/70 p-6 sm:p-8">
            <div>
              <Route className="h-6 w-6 text-orange-500" />
              <h3 className="mt-4 text-2xl font-bold text-civic-text">Route confirmation</h3>
              <p className="mt-2 text-sm leading-6 text-civic-muted">The saved route becomes the GPS fallback when a hardware GPS file is not supplied.</p>
            </div>
            {plannedRoute ? (
              <div className="space-y-3 rounded-2xl border border-civic-border bg-white p-5">
                <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-muted">Distance</p><p className="mt-1 text-2xl font-extrabold">{(plannedRoute.distance_meters / 1000).toFixed(1)} km</p></div>
                <div><p className="text-xs font-bold uppercase tracking-[0.14em] text-civic-muted">Estimated capture</p><p className="mt-1 font-bold">{Math.max(1, Math.round(plannedRoute.duration_seconds / 60))} minutes</p></div>
                <p className="border-t border-civic-border pt-3 text-sm text-civic-muted">{plannedRoute.provider}</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-civic-border bg-white p-5 text-sm text-civic-muted">Select both locations, then calculate the road corridor.</div>
            )}
            {routeMutation.error ? <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{routeMutation.error.message}</p> : null}
            {!plannedRoute ? (
              <button type="button" className="primary-button w-full" disabled={!startLocation || !endLocation || routeMutation.isPending} onClick={() => routeMutation.mutate()}>
                {routeMutation.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Navigation className="mr-2 h-4 w-4" />}
                Calculate and Save Route
              </button>
            ) : (
              <button type="button" className="primary-button w-full" onClick={() => { setHighestStep(2); setActiveStep(2); }}>
                Continue to Capture <ArrowRight className="ml-2 h-4 w-4" />
              </button>
            )}
          </aside>
        </div>
      ) : null}

      {activeStep === 2 ? (
        <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_430px]">
          <section className="border-b border-civic-border p-6 sm:p-8 xl:border-b-0 xl:border-r">
            <h2 className="font-display text-3xl font-extrabold text-civic-text">Capture the road survey</h2>
            <p className="mt-2 text-civic-muted">Use the simulator now, or upload a real road-facing video and GPS CSV collected by the field team.</p>
            <div className="mt-7 grid gap-5 md:grid-cols-2">
              <button type="button" onClick={() => captureMutation.mutate("simulate")} disabled={captureMutation.isPending} className="group rounded-[22px] border-2 border-orange-200 bg-orange-50/50 p-6 text-left transition hover:border-orange-400">
                <Radio className="h-7 w-7 text-orange-500" />
                <h3 className="mt-5 text-xl font-bold">Run prepared survey demo</h3>
                <p className="mt-2 text-sm leading-6 text-civic-muted">Processes the bundled road video through the same backend pipeline. Location is interpolated along the selected route, not measured by live GPS.</p>
                <span className="mt-6 inline-flex items-center text-sm font-bold text-orange-600">Run prepared demo <ArrowRight className="ml-2 h-4 w-4" /></span>
              </button>
              <div className="rounded-[22px] border border-civic-border bg-white p-6">
                <UploadCloud className="h-7 w-7 text-civic-teal" />
                <h3 className="mt-5 text-xl font-bold">Upload recorded road video</h3>
                <div className="mt-5 space-y-4">
                  <div>
                    <span className="field-label">Road video</span>
                    <div className="relative flex cursor-pointer items-center gap-3 rounded-2xl border border-civic-border bg-white px-4 py-3 shadow-sm transition hover:border-orange-300">
                      <span className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-civic-text">Choose File</span>
                      <span className="truncate text-sm text-civic-muted">{videoFile?.name ?? "No file chosen"}</span>
                      <input type="file" accept="video/*" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(event) => setVideoFile(event.target.files?.[0] ?? null)} />
                    </div>
                  </div>
                  <div>
                    <span className="field-label">GPS CSV (optional)</span>
                    <div className="relative flex cursor-pointer items-center gap-3 rounded-2xl border border-civic-border bg-white px-4 py-3 shadow-sm transition hover:border-orange-300">
                      <span className="shrink-0 rounded-xl bg-slate-100 px-3 py-1.5 text-sm font-semibold text-civic-text">Choose File</span>
                      <span className="truncate text-sm text-civic-muted">{gpsFile?.name ?? "No file chosen"}</span>
                      <input type="file" accept=".csv,text/csv" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" onChange={(event) => setGpsFile(event.target.files?.[0] ?? null)} />
                    </div>
                  </div>
                  <button type="button" className="secondary-button w-full" disabled={!videoFile || captureMutation.isPending} onClick={() => captureMutation.mutate("upload")}><FileVideo className="mr-2 h-4 w-4" />Upload and Analyze</button>
                </div>
              </div>
            </div>
            {captureMutation.error ? <p className="mt-5 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{captureMutation.error.message}</p> : null}
          </section>
          <aside className="space-y-5 bg-slate-50/70 p-6 sm:p-8">
            <h3 className="text-2xl font-bold">Field readiness</h3>
            <div className="readiness-row"><Camera className="text-amber-500" /><div><p className="font-bold">Live camera hardware</p><p>Not connected in this POC</p></div><StatusBadge status="Pending" /></div>
            <div className="readiness-row"><Satellite className="text-emerald-600" /><div><p className="font-bold">Route-based location fallback</p><p>Selected route is ready; device GPS remains optional</p></div><StatusBadge status="Ready" /></div>
            <div className="readiness-row"><ScanSearch className="text-emerald-600" /><div><p className="font-bold">AI road detector</p><p>{capabilityQuery.data?.ready_for_real_detection ? "Real YOLO model loaded" : "Detector requires setup"}</p></div><StatusBadge status={capabilityQuery.data?.ready_for_real_detection ? "Ready" : "Check"} /></div>
            <div className="rounded-2xl border border-civic-border bg-white p-5">
              <p className="font-bold">Before field capture</p>
              <ul className="mt-3 space-y-2 text-sm text-civic-muted"><li>Camera faces the road surface</li><li>Windshield and dashboard do not block the frame</li><li>GPS timestamps match video time</li><li>Driver does not operate this screen while moving</li></ul>
            </div>
          </aside>
        </div>
      ) : null}

      {activeStep === 3 ? (
        <AnalysisStep
          surveyId={surveyId}
          status={statusQuery.data}
          survey={surveyQuery.data ?? survey}
          route={plannedRoute}
          routeGeometry={routeGeometry}
          detectorReady={Boolean(capabilityQuery.data?.ready_for_real_detection)}
        />
      ) : null}

      {activeStep === 4 ? (
        <div className="p-6 sm:p-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div><h2 className="font-display text-3xl font-extrabold">Review AI findings</h2><p className="mt-2 text-civic-muted">An engineer should verify these findings before the report is treated as an official maintenance record.</p></div>
            <div className="flex gap-3"><Link to={`/survey-review/${surveyId}`} className="secondary-button">Open Detailed Review</Link><button type="button" className="primary-button" onClick={() => { setHighestStep(5); setActiveStep(5); }}>Continue to Report <ArrowRight className="ml-2 h-4 w-4" /></button></div>
          </div>
          <div className="mt-7 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {defects.slice(0, 9).map((defect: Defect) => (
              <div key={defect.id} className="overflow-hidden rounded-[20px] border border-civic-border bg-white">
                {defect.image_url ? <img src={resolveAssetUrl(defect.image_url)} alt="Detected road defect" className="h-44 w-full object-cover" /> : null}
                <div className="p-4"><div className="flex items-start justify-between gap-3"><div><p className="font-bold">{titleize(defect.defect_type)}</p><p className="mt-1 text-sm text-civic-muted">Confidence {Math.round(defect.confidence * 100)}%</p></div><SeverityBadge severity={defect.severity} /></div></div>
              </div>
            ))}
          </div>
          {!defects.length ? <div className="mt-8 rounded-2xl border border-dashed border-civic-border p-8 text-center text-civic-muted">No defects were found in this survey. The report can still record a clear-road result.</div> : null}
        </div>
      ) : null}

      {activeStep === 5 ? (
        <div className="grid gap-0 xl:grid-cols-[390px_minmax(0,1fr)]">
          <aside className="border-b border-civic-border bg-slate-50/70 p-6 sm:p-8 xl:border-b-0 xl:border-r">
            <h2 className="font-display text-3xl font-extrabold">Generate report</h2>
            <p className="mt-3 text-civic-muted">Create the official survey package from the saved route, AI detections, evidence, severity, and review status.</p>
            <div className="mt-6 rounded-2xl border border-civic-border bg-white p-5">
              <p className="text-sm font-bold">AI narrative provider</p>
              <p className="mt-2 text-sm text-civic-muted">{reportCapabilityQuery.data?.provider_mode ?? "Checking configuration"}</p>
              <p className="mt-3 text-xs leading-5 text-civic-muted">{reportCapabilityQuery.data?.privacy_note}</p>
            </div>
            <button type="button" className="primary-button mt-6 w-full" disabled={reportMutation.isPending} onClick={() => reportMutation.mutate()}>{reportMutation.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <ScanSearch className="mr-2 h-4 w-4" />}Generate AI Report</button>
          </aside>
          <section className="p-6 sm:p-8">
            <div className="flex items-center gap-3"><CheckCircle2 className="h-6 w-6 text-emerald-600" /><div><h3 className="text-2xl font-bold">Report packages</h3><p className="text-sm text-civic-muted">View or download every generated version.</p></div></div>
            <div className="mt-6 space-y-4">
              {reports.map((report) => (
                <div key={report.id} className="flex flex-col gap-4 rounded-[20px] border border-civic-border p-5 md:flex-row md:items-center md:justify-between">
                  <div><p className="font-bold">{titleize(report.report_type)}</p><p className="mt-1 text-sm text-civic-muted">Generated {formatDateTime(report.created_at)}</p></div>
                  <div className="flex flex-wrap gap-2">{(["pdf", "csv", "xlsx"] as const).map((format) => <a key={format} href={reportDownloadUrl(report.id, format)} target="_blank" rel="noreferrer" className="secondary-button px-4 py-2.5"><Download className="mr-2 h-4 w-4" />{format.toUpperCase()}</a>)}</div>
                </div>
              ))}
              {!reports.length ? <div className="rounded-[20px] border border-dashed border-civic-border p-10 text-center"><p className="font-bold">No report generated yet</p><p className="mt-2 text-sm text-civic-muted">Generate the first official package when review is complete.</p></div> : null}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}

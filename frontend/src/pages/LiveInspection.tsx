import { useMutation } from "@tanstack/react-query";
import { startTransition, useEffect, useMemo, useState } from "react";

import type { LucideIcon } from "lucide-react";
import {
  CarFront,
  ClipboardList,
  Gauge,
  MapPinned,
  PauseCircle,
  PlayCircle,
  Radio,
  RotateCcw,
  Route,
  ShieldAlert,
  Target,
} from "lucide-react";

import { InspectionReplayMap } from "../components/InspectionReplayMap";
import { PageHeader } from "../components/PageHeader";
import { SeverityBadge } from "../components/SeverityBadge";
import { StatusBadge } from "../components/StatusBadge";
import { inspectionRoutePacks } from "../data/inspectionRoutePacks";
import { planInspectionRoute, resolveAssetUrl } from "../services/api";
import type { InspectionRoutePack, LatLng } from "../types";
import { formatDateTime, titleize } from "../utils/format";
import { buildInspectionActions, buildInspectionNarrative } from "../utils/inspection";
import { buildPlannedRoutePack } from "../utils/liveRoutePlanning";


type ReplayStatus = "idle" | "running" | "paused" | "completed";
type CorridorMode = "library" | "planner";

const DEFAULT_ROUTE_ID = inspectionRoutePacks[0].id;
const PLANNED_ROUTE_ID = "live-planned-corridor";

function formatKm(value: number): string {
  return `${value.toFixed(1)} km`;
}

function formatMinutesFromSeconds(value: number): string {
  return `${Math.max(1, Math.round(value / 60))} min`;
}

function formatCoordinate(point?: LatLng | null): string {
  if (!point) {
    return "Not set";
  }
  return `${point[0].toFixed(5)}, ${point[1].toFixed(5)}`;
}

function MetricTile({
  icon: Icon,
  label,
  value,
  detail,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="surface-card p-5">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-orange-500">
          <Icon className="h-5 w-5" />
        </div>
        <div>
          <p className="section-kicker">{label}</p>
          <p className="mt-2 font-display text-3xl font-extrabold text-civic-text">{value}</p>
          <p className="mt-1 text-sm text-civic-muted">{detail}</p>
        </div>
      </div>
    </div>
  );
}

function RoutePackCard({
  route,
  selected,
  onSelect,
}: {
  route: InspectionRoutePack;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-[24px] border p-4 text-left transition ${
        selected
          ? "border-orange-300 bg-orange-50 shadow-lg shadow-orange-100/50"
          : "border-civic-border bg-white hover:border-orange-200"
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="section-kicker">{route.ward}</p>
          <h3 className="mt-2 text-xl font-bold text-civic-text">{route.title}</h3>
          <p className="mt-2 text-sm text-civic-muted">
            {route.start_label} - {route.end_label}
          </p>
        </div>
        <StatusBadge status={selected ? "Selected" : route.zone} />
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Distance</p>
          <p className="mt-1 font-semibold text-civic-text">{formatKm(route.distance_km)}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Duration</p>
          <p className="mt-1 font-semibold text-civic-text">{route.estimated_duration_min} min</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Expected findings</p>
          <p className="mt-1 font-semibold text-civic-text">{route.detections.length} defects</p>
        </div>
      </div>
    </button>
  );
}

export function LiveInspectionPage() {
  const [selectedRouteId, setSelectedRouteId] = useState(DEFAULT_ROUTE_ID);
  const [replayStatus, setReplayStatus] = useState<ReplayStatus>("idle");
  const [checkpointIndex, setCheckpointIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [corridorMode, setCorridorMode] = useState<CorridorMode>("library");
  const [plannerStartPoint, setPlannerStartPoint] = useState<LatLng | null>(null);
  const [plannerEndPoint, setPlannerEndPoint] = useState<LatLng | null>(null);
  const [plannedRoutePack, setPlannedRoutePack] = useState<InspectionRoutePack | null>(null);

  const routePacks = useMemo(
    () => (plannedRoutePack ? [plannedRoutePack, ...inspectionRoutePacks] : inspectionRoutePacks),
    [plannedRoutePack],
  );
  const selectedRoute = useMemo(
    () => routePacks.find((route) => route.id === selectedRouteId) ?? routePacks[0],
    [routePacks, selectedRouteId],
  );
  const checkpointIndexById = useMemo(
    () => new Map(selectedRoute.checkpoints.map((checkpoint, index) => [checkpoint.id, index])),
    [selectedRoute],
  );
  const currentCheckpoint =
    selectedRoute.checkpoints[Math.min(checkpointIndex, selectedRoute.checkpoints.length - 1)] ?? null;
  const discoveredDetections = useMemo(
    () =>
      selectedRoute.detections.filter(
        (detection) => (checkpointIndexById.get(detection.checkpoint_id) ?? Number.POSITIVE_INFINITY) <= checkpointIndex,
      ),
    [checkpointIndex, checkpointIndexById, selectedRoute],
  );
  const latestDetection = discoveredDetections[discoveredDetections.length - 1] ?? null;
  const nextDetection = selectedRoute.detections.find(
    (detection) => (checkpointIndexById.get(detection.checkpoint_id) ?? Number.POSITIVE_INFINITY) > checkpointIndex,
  );
  const progress = selectedRoute.checkpoints.length <= 1 ? 1 : checkpointIndex / (selectedRoute.checkpoints.length - 1);
  const coveredKm = Number((selectedRoute.distance_km * progress).toFixed(1));
  const processedFrames = Math.round(selectedRoute.total_frames * progress);
  const urgentCount = discoveredDetections.filter(
    (detection) => detection.repair_priority === "urgent" || detection.repair_priority === "high",
  ).length;
  const briefingText = useMemo(
    () => buildInspectionNarrative(selectedRoute, discoveredDetections, coveredKm, replayStatus),
    [coveredKm, discoveredDetections, replayStatus, selectedRoute],
  );
  const actionItems = useMemo(
    () => buildInspectionActions(selectedRoute, discoveredDetections),
    [discoveredDetections, selectedRoute],
  );

  const planRouteMutation = useMutation({
    mutationFn: () => {
      if (!plannerStartPoint || !plannerEndPoint) {
        throw new Error("Choose both a start point and an end point on the map.");
      }

      return planInspectionRoute({
        start: {
          latitude: plannerStartPoint[0],
          longitude: plannerStartPoint[1],
        },
        end: {
          latitude: plannerEndPoint[0],
          longitude: plannerEndPoint[1],
        },
      });
    },
    onSuccess: (route) => {
      const liveRoutePack = buildPlannedRoutePack(route);

      startTransition(() => {
        setPlannedRoutePack(liveRoutePack);
        setSelectedRouteId(liveRoutePack.id);
        setReplayStatus("idle");
        setCheckpointIndex(0);
      });
    },
  });

  const plannedRouteGeometry = useMemo(
    () => (planRouteMutation.data?.geometry ?? []).map((point) => [point.latitude, point.longitude] as LatLng),
    [planRouteMutation.data],
  );

  useEffect(() => {
    if (replayStatus !== "running") {
      return;
    }

    const maxIndex = selectedRoute.checkpoints.length - 1;
    const timer = window.setInterval(() => {
      setCheckpointIndex((current) => (current >= maxIndex ? current : current + 1));
    }, Math.max(350, 1100 / playbackSpeed));

    return () => window.clearInterval(timer);
  }, [playbackSpeed, replayStatus, selectedRoute.checkpoints.length]);

  useEffect(() => {
    if (replayStatus === "running" && checkpointIndex >= selectedRoute.checkpoints.length - 1) {
      setReplayStatus("completed");
    }
  }, [checkpointIndex, replayStatus, selectedRoute.checkpoints.length]);

  const handleSelectRoute = (routeId: string) => {
    if (routeId === selectedRouteId) {
      return;
    }

    startTransition(() => {
      setSelectedRouteId(routeId);
      setCheckpointIndex(0);
      setReplayStatus("idle");
      setCorridorMode(routeId === PLANNED_ROUTE_ID ? "planner" : "library");
    });
  };

  const handleStartReplay = () => {
    if (replayStatus === "completed") {
      setCheckpointIndex(0);
    }
    setReplayStatus("running");
  };

  const handleResetReplay = () => {
    setCheckpointIndex(0);
    setReplayStatus("idle");
  };

  const handleEnablePlanner = () => {
    setCorridorMode("planner");
  };

  const handleResetPlanner = () => {
    startTransition(() => {
      setPlannerStartPoint(null);
      setPlannerEndPoint(null);
      setPlannedRoutePack(null);
      setSelectedRouteId(DEFAULT_ROUTE_ID);
      setReplayStatus("idle");
      setCheckpointIndex(0);
    });
    planRouteMutation.reset();
  };

  const handlePlanningPointSelect = (point: LatLng) => {
    setCorridorMode("planner");
    setReplayStatus("idle");
    setCheckpointIndex(0);

    if (!plannerStartPoint || plannerEndPoint) {
      setPlannerStartPoint(point);
      setPlannerEndPoint(null);
      setPlannedRoutePack(null);
      if (selectedRouteId === PLANNED_ROUTE_ID) {
        setSelectedRouteId(DEFAULT_ROUTE_ID);
      }
      planRouteMutation.reset();
      return;
    }

    setPlannerEndPoint(point);
    setPlannedRoutePack(null);
    if (selectedRouteId === PLANNED_ROUTE_ID) {
      setSelectedRouteId(DEFAULT_ROUTE_ID);
    }
    planRouteMutation.reset();
  };

  const liveFrameUrl = resolveAssetUrl(latestDetection?.image_url ?? currentCheckpoint?.image_url ?? "");
  const plannerStatus = !plannerStartPoint
    ? "Click the map to choose a start point."
    : !plannerEndPoint
      ? "Now click the map to choose the end point."
      : planRouteMutation.isPending
        ? "Computing a live drivable corridor from the selected points."
        : planRouteMutation.data
          ? "Live corridor ready. Start the inspection replay to simulate detection events on the planned route."
          : "Start and end points are ready. Compute the live route.";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Live Inspection"
        subtitle="Choose a prepared government corridor or plan a live route on the city map, then replay a road-inspection run with officer-ready findings."
      />

      <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        <MetricTile
          icon={Route}
          label="Selected Corridor"
          value={selectedRoute.ward}
          detail={`${selectedRoute.start_label} - ${selectedRoute.end_label}`}
        />
        <MetricTile
          icon={CarFront}
          label="Coverage"
          value={formatKm(coveredKm)}
          detail={`${formatKm(selectedRoute.distance_km)} total route`}
        />
        <MetricTile
          icon={ClipboardList}
          label="Detections"
          value={String(discoveredDetections.length)}
          detail={`${processedFrames} of ${selectedRoute.total_frames} frames processed`}
        />
        <MetricTile
          icon={ShieldAlert}
          label="Urgent Items"
          value={String(urgentCount)}
          detail="Escalated for rapid maintenance action"
        />
      </div>

      <div className="grid gap-5 xl:grid-cols-[300px_minmax(0,1fr)_380px]">
        <aside className="space-y-5">
          <div className="surface-card p-5">
            <div className="flex items-center gap-3">
              <MapPinned className="h-5 w-5 text-civic-muted" />
              <div>
                <p className="section-kicker">Corridor Mode</p>
                <h2 className="mt-2 text-2xl font-bold text-civic-text">Choose how to inspect</h2>
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              <button
                type="button"
                className={corridorMode === "library" ? "primary-button" : "secondary-button"}
                onClick={() => setCorridorMode("library")}
              >
                <Radio className="mr-2 h-4 w-4" />
                Demo corridor replay
              </button>
              <button
                type="button"
                className={corridorMode === "planner" ? "primary-button" : "secondary-button"}
                onClick={handleEnablePlanner}
              >
                <Target className="mr-2 h-4 w-4" />
                Live route planner
              </button>
            </div>

            <div className="mt-5 rounded-[24px] border border-civic-border bg-civic-bg/80 p-4">
              <p className="section-kicker">Live Planner</p>
              <p className="mt-3 text-sm leading-6 text-civic-text">{plannerStatus}</p>

              <div className="mt-4 grid gap-3">
                <div className="rounded-[20px] border border-civic-border bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Start point</p>
                  <p className="mt-1 font-semibold text-civic-text">{formatCoordinate(plannerStartPoint)}</p>
                </div>
                <div className="rounded-[20px] border border-civic-border bg-white px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">End point</p>
                  <p className="mt-1 font-semibold text-civic-text">{formatCoordinate(plannerEndPoint)}</p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => planRouteMutation.mutate()}
                  disabled={!plannerStartPoint || !plannerEndPoint || planRouteMutation.isPending}
                >
                  <Route className="mr-2 h-4 w-4" />
                  {planRouteMutation.isPending ? "Planning route" : "Compute live route"}
                </button>
                <button type="button" className="secondary-button" onClick={handleResetPlanner}>
                  <RotateCcw className="mr-2 h-4 w-4" />
                  Clear planner
                </button>
              </div>

              {planRouteMutation.error ? (
                <p className="mt-4 rounded-[18px] border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {planRouteMutation.error instanceof Error
                    ? planRouteMutation.error.message
                    : "Unable to compute the live corridor right now."}
                </p>
              ) : null}

              {planRouteMutation.data ? (
                <div className="mt-4 rounded-[20px] border border-civic-border bg-white px-4 py-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Distance</p>
                      <p className="mt-1 font-semibold text-civic-text">
                        {formatKm(planRouteMutation.data.distance_meters / 1000)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Estimated drive</p>
                      <p className="mt-1 font-semibold text-civic-text">
                        {formatMinutesFromSeconds(planRouteMutation.data.duration_seconds)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm text-civic-muted">{planRouteMutation.data.provider}</p>
                </div>
              ) : null}
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center gap-3">
              <Route className="h-5 w-5 text-civic-muted" />
              <div>
                <p className="section-kicker">Corridor Library</p>
                <h2 className="mt-2 text-2xl font-bold text-civic-text">Choose a route</h2>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              {routePacks.map((route) => (
                <RoutePackCard
                  key={route.id}
                  route={route}
                  selected={route.id === selectedRouteId}
                  onSelect={() => handleSelectRoute(route.id)}
                />
              ))}
            </div>
          </div>

          <div className="surface-card p-5">
            <p className="section-kicker">Replay Controls</p>
            <div className="mt-3 flex items-center gap-3">
              <StatusBadge
                status={
                  replayStatus === "idle"
                    ? "Ready"
                    : replayStatus === "running"
                      ? "Processing"
                      : replayStatus === "paused"
                        ? "Paused"
                        : "Completed"
                }
              />
              <p className="text-sm text-civic-muted">{selectedRoute.source_note}</p>
            </div>

            <div className="mt-5 flex flex-wrap gap-3">
              {replayStatus === "running" ? (
                <button type="button" className="primary-button" onClick={() => setReplayStatus("paused")}>
                  <PauseCircle className="mr-2 h-4 w-4" />
                  Pause Replay
                </button>
              ) : (
                <button type="button" className="primary-button" onClick={handleStartReplay}>
                  <PlayCircle className="mr-2 h-4 w-4" />
                  {replayStatus === "paused" ? "Resume Replay" : "Start Inspection"}
                </button>
              )}
              <button type="button" className="secondary-button" onClick={handleResetReplay}>
                <RotateCcw className="mr-2 h-4 w-4" />
                Reset
              </button>
            </div>

            <label className="mt-5 block">
              <span className="field-label">Replay speed</span>
              <select
                className="field-input"
                value={playbackSpeed}
                onChange={(event) => setPlaybackSpeed(Number(event.target.value))}
              >
                {[1, 2, 4].map((speed) => (
                  <option key={speed} value={speed}>
                    {speed}x speed
                  </option>
                ))}
              </select>
            </label>

            <div className="mt-5 rounded-[24px] border border-civic-border bg-civic-bg/80 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Progress</p>
                  <p className="mt-2 text-lg font-bold text-civic-text">{Math.round(progress * 100)}%</p>
                </div>
                <Gauge className="h-5 w-5 text-civic-muted" />
              </div>
              <div className="mt-3 h-3 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-500 to-orange-400 transition-all"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              </div>
              <p className="mt-3 text-sm text-civic-muted">
                {currentCheckpoint ? `Current checkpoint: ${currentCheckpoint.label}` : "Waiting for route replay."}
              </p>
            </div>
          </div>
        </aside>

        <section className="space-y-5">
          <div className="surface-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="section-kicker">Operational Map</p>
                <h2 className="mt-2 text-2xl font-bold text-civic-text">
                  {corridorMode === "planner" ? "Live route planning and inspection" : selectedRoute.title}
                </h2>
                <p className="mt-2 text-sm text-civic-muted">
                  {corridorMode === "planner"
                    ? "Click once for the start point and once for the end point. After the route is computed, the inspection replay uses that real corridor geometry."
                    : "Click any corridor on the map or use the library to switch routes. The teal line shows inspected road already covered."}
                </p>
              </div>
              <div className="rounded-[24px] border border-civic-border bg-civic-bg/80 px-4 py-3 text-right">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Next checkpoint</p>
                <p className="mt-2 font-semibold text-civic-text">{currentCheckpoint?.label ?? selectedRoute.start_label}</p>
                <p className="text-sm text-civic-muted">{currentCheckpoint?.road_name ?? selectedRoute.road_name}</p>
              </div>
            </div>

            <div className="mt-5 h-[620px] overflow-hidden rounded-[26px]">
              <InspectionReplayMap
                routePacks={routePacks}
                selectedRouteId={selectedRouteId}
                currentCheckpoint={currentCheckpoint}
                discoveredDetections={discoveredDetections}
                onSelectRoute={handleSelectRoute}
                planningEnabled={corridorMode === "planner"}
                planningStartPoint={plannerStartPoint}
                planningEndPoint={plannerEndPoint}
                plannedRouteGeometry={plannedRouteGeometry}
                onPlanningPointSelect={handlePlanningPointSelect}
              />
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              <div className="rounded-[24px] border border-civic-border bg-white px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Route</p>
                <p className="mt-2 font-semibold text-civic-text">{selectedRoute.road_name}</p>
                <p className="text-sm text-civic-muted">{selectedRoute.zone} zone operations corridor</p>
              </div>
              <div className="rounded-[24px] border border-civic-border bg-white px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Inspection source</p>
                <p className="mt-2 font-semibold text-civic-text">
                  {selectedRouteId === PLANNED_ROUTE_ID ? "Live route with demo detections" : "Replay-based live demo"}
                </p>
                <p className="text-sm text-civic-muted">
                  {selectedRouteId === PLANNED_ROUTE_ID
                    ? "Real route geometry plus simulated defect events for pilot storytelling"
                    : "Recorded survey video plus matched GPS checkpoints"}
                </p>
              </div>
              <div className="rounded-[24px] border border-civic-border bg-white px-4 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Next likely finding</p>
                <p className="mt-2 font-semibold text-civic-text">
                  {nextDetection ? titleize(nextDetection.defect_type) : "Inspection complete"}
                </p>
                <p className="text-sm text-civic-muted">
                  {nextDetection ? `${nextDetection.road_name} - ${nextDetection.lane}` : "Final officer reply ready"}
                </p>
              </div>
            </div>
          </div>
        </section>

        <aside className="space-y-5">
          <div className="surface-card overflow-hidden">
            <div className="border-b border-civic-border px-5 py-4">
              <p className="section-kicker">Live Frame</p>
              <h2 className="mt-2 text-2xl font-bold text-civic-text">Evidence feed</h2>
            </div>

            <div className="p-5">
              <div className="overflow-hidden rounded-[24px] border border-civic-border bg-slate-100">
                {liveFrameUrl ? (
                  <img src={liveFrameUrl} alt="Inspection frame" className="h-[220px] w-full object-cover" />
                ) : (
                  <div className="flex h-[220px] items-center justify-center text-sm text-civic-muted">
                    No replay frame available
                  </div>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-civic-text">{currentCheckpoint?.label ?? selectedRoute.start_label}</p>
                  <p className="text-sm text-civic-muted">
                    {currentCheckpoint ? formatDateTime(currentCheckpoint.captured_at) : "Awaiting route launch"}
                  </p>
                </div>
                {latestDetection ? <SeverityBadge severity={latestDetection.severity} /> : <StatusBadge status="Monitoring" />}
              </div>

              <p className="mt-4 text-sm text-civic-muted">
                {latestDetection
                  ? `Latest confirmed defect: ${titleize(latestDetection.defect_type)} on ${latestDetection.road_name}.`
                  : "Replay is monitoring road frames and will post detections here as checkpoints are processed."}
              </p>
            </div>
          </div>

          <div className="surface-card p-5">
            <div className="flex items-center gap-3">
              <Radio className="h-5 w-5 text-civic-muted" />
              <div>
                <p className="section-kicker">Detection Console</p>
                <h2 className="mt-2 text-2xl font-bold text-civic-text">Live findings</h2>
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {discoveredDetections.length > 0 ? (
                discoveredDetections.map((detection) => (
                  <div key={detection.id} className="rounded-[22px] border border-civic-border bg-civic-bg/70 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-civic-text">{titleize(detection.defect_type)}</p>
                        <p className="mt-1 text-sm text-civic-muted">
                          {detection.road_name} - {detection.lane}
                        </p>
                      </div>
                      <SeverityBadge severity={detection.severity} />
                    </div>
                    <p className="mt-3 text-sm text-civic-muted">{detection.recommendation}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-[22px] border border-dashed border-civic-border bg-civic-bg/50 p-5 text-sm text-civic-muted">
                  No defects posted yet. Start the replay to stream pothole and crack events into the operations console.
                </div>
              )}
            </div>
          </div>

          <div className="surface-card p-5">
            <p className="section-kicker">{replayStatus === "completed" ? "Final Reply" : "Officer Briefing"}</p>
            <h2 className="mt-2 text-2xl font-bold text-civic-text">
              {replayStatus === "completed" ? "Inspection conclusion" : "Current answer"}
            </h2>
            <p className="mt-4 text-base leading-7 text-civic-text">{briefingText}</p>

            <div className="mt-5 space-y-3">
              {actionItems.map((item) => (
                <div key={item} className="flex gap-3 rounded-[22px] border border-civic-border bg-civic-bg/70 px-4 py-3">
                  <span className="mt-2 h-2.5 w-2.5 rounded-full bg-orange-400" />
                  <p className="text-sm text-civic-text">{item}</p>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

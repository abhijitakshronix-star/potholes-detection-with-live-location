import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ArrowRight, Clock3, MapPinned, PlayCircle, ScanSearch, Video } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { DefectMap } from "../components/DefectMap";
import { EmptyState } from "../components/EmptyState";
import { InspectionCapabilityCard } from "../components/InspectionCapabilityCard";
import { PageHeader } from "../components/PageHeader";
import { SeverityBadge } from "../components/SeverityBadge";
import { StatusBadge } from "../components/StatusBadge";
import { getInspectionCapability, getSurvey, getSurveyDefects, resolveAssetUrl } from "../services/api";
import type { Defect, MapFeature } from "../types";
import { formatDateTime, formatPercent, titleize, truncateId } from "../utils/format";
import { parseRouteCoordinates } from "../utils/geo";


interface BoxStyle {
  defectId: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

function formatPlaybackTimestamp(value: number): string {
  const totalSeconds = Math.max(0, Math.floor(value));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function buildMapFeature(defect: Defect): MapFeature {
  return {
    type: "Feature",
    geometry: {
      type: "Point",
      coordinates: [defect.longitude, defect.latitude],
    },
    properties: {
      id: defect.id,
      survey_run_id: defect.survey_run_id,
      defect_type: defect.defect_type,
      confidence: defect.confidence,
      severity: defect.severity,
      repair_priority: defect.repair_priority,
      status: defect.status,
      image_url: defect.image_url,
      frame_number: defect.frame_number,
      timestamp_seconds: defect.timestamp_seconds,
      duplicate_group_id: defect.duplicate_group_id,
    },
  };
}

function buildOperatorReply(defect: Defect | null, totalDefects: number): string {
  if (!defect) {
    return `Video review is active. ${totalDefects} detections are ready for analyst validation, map verification, and export into the maintenance workflow.`;
  }

  return `${titleize(defect.defect_type)} is the current focus item at ${formatPlaybackTimestamp(defect.timestamp_seconds)}. Severity is ${defect.severity.toLowerCase()} and the repair priority is ${defect.repair_priority.toLowerCase()}, so this evidence can now be verified on the map and forwarded to the field repair queue.`;
}

export function SurveyReviewPage() {
  const { surveyId = "" } = useParams();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerFrameRef = useRef<HTMLDivElement | null>(null);
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);
  const [currentTimeSeconds, setCurrentTimeSeconds] = useState(0);
  const [videoDimensions, setVideoDimensions] = useState({ width: 0, height: 0 });
  const [playerDimensions, setPlayerDimensions] = useState({ width: 0, height: 0 });

  const surveyQuery = useQuery({
    queryKey: ["survey", surveyId],
    queryFn: () => getSurvey(surveyId),
    enabled: Boolean(surveyId),
  });
  const capabilityQuery = useQuery({
    queryKey: ["inspection-capability"],
    queryFn: getInspectionCapability,
  });

  const defectsQuery = useQuery({
    queryKey: ["survey-defects", surveyId],
    queryFn: () => getSurveyDefects(surveyId),
    enabled: Boolean(surveyId),
  });

  const defects = useMemo(
    () =>
      [...(defectsQuery.data ?? [])].sort((left, right) => left.timestamp_seconds - right.timestamp_seconds),
    [defectsQuery.data],
  );

  useEffect(() => {
    if (!defects.length || selectedDefectId) {
      return;
    }

    setSelectedDefectId(defects[0].id);
  }, [defects, selectedDefectId]);

  useEffect(() => {
    const node = playerFrameRef.current;
    if (!node) {
      return;
    }

    const updateDimensions = () => {
      setPlayerDimensions({
        width: node.clientWidth,
        height: node.clientHeight,
      });
    };

    updateDimensions();
    const observer = new ResizeObserver(updateDimensions);
    observer.observe(node);

    return () => observer.disconnect();
  }, [surveyQuery.data?.id]);

  const syncedDefect = useMemo(() => {
    if (!defects.length) {
      return null;
    }

    let nearest: Defect | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const defect of defects) {
      const distance = Math.abs(defect.timestamp_seconds - currentTimeSeconds);
      if (distance < nearestDistance) {
        nearest = defect;
        nearestDistance = distance;
      }
    }

    return nearestDistance <= 1.5 ? nearest : null;
  }, [currentTimeSeconds, defects]);

  useEffect(() => {
    if (!syncedDefect || syncedDefect.id === selectedDefectId) {
      return;
    }

    setSelectedDefectId(syncedDefect.id);
  }, [selectedDefectId, syncedDefect]);

  const selectedDefect = useMemo(
    () => defects.find((defect) => defect.id === selectedDefectId) ?? syncedDefect ?? defects[0] ?? null,
    [defects, selectedDefectId, syncedDefect],
  );

  const activeDefects = useMemo(
    () =>
      defects.filter((defect) => Math.abs(defect.timestamp_seconds - currentTimeSeconds) <= 0.65),
    [currentTimeSeconds, defects],
  );

  const overlayBoxes = useMemo<BoxStyle[]>(() => {
    if (
      videoDimensions.width === 0 ||
      videoDimensions.height === 0 ||
      playerDimensions.width === 0 ||
      playerDimensions.height === 0
    ) {
      return [];
    }

    const scale = Math.min(
      playerDimensions.width / videoDimensions.width,
      playerDimensions.height / videoDimensions.height,
    );
    const renderedWidth = videoDimensions.width * scale;
    const renderedHeight = videoDimensions.height * scale;
    const offsetLeft = (playerDimensions.width - renderedWidth) / 2;
    const offsetTop = (playerDimensions.height - renderedHeight) / 2;

    return activeDefects.map((defect) => ({
      defectId: defect.id,
      left: offsetLeft + defect.bbox_x1 * scale,
      top: offsetTop + defect.bbox_y1 * scale,
      width: Math.max(12, (defect.bbox_x2 - defect.bbox_x1) * scale),
      height: Math.max(12, (defect.bbox_y2 - defect.bbox_y1) * scale),
    }));
  }, [activeDefects, playerDimensions, videoDimensions]);

  const mapFeatures = useMemo(() => defects.map(buildMapFeature), [defects]);
  const routeCoordinates = useMemo(() => parseRouteCoordinates(surveyQuery.data), [surveyQuery.data]);
  const surveyAssetUrl = resolveAssetUrl(surveyQuery.data?.video_url);
  const playbackSource = /\.(mp4|webm|ogg|mov)(\?.*)?$/i.test(surveyAssetUrl) ? surveyAssetUrl : "";
  const fallbackEvidence =
    playbackSource === ""
      ? surveyAssetUrl || resolveAssetUrl(selectedDefect?.image_url)
      : resolveAssetUrl(selectedDefect?.image_url);

  const handleJumpToDefect = (defect: Defect) => {
    setSelectedDefectId(defect.id);
    setCurrentTimeSeconds(defect.timestamp_seconds);

    if (videoRef.current) {
      videoRef.current.currentTime = defect.timestamp_seconds;
    }
  };

  if (!surveyId) {
    return (
      <EmptyState
        title="No survey selected"
        description="Choose or upload a survey first, then open the review page to inspect the road video and detections."
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={surveyQuery.data?.title ?? "Survey Review"}
        subtitle="Review uploaded road footage with synced detections, jump to defect timestamps, and validate the route against the live map."
        actions={
          surveyId ? (
            <>
              <Link to={`/map?survey=${surveyId}`} className="secondary-button">
                Open Map View
                <ArrowRight className="ml-2 h-4 w-4" />
              </Link>
              <Link to="/upload" className="secondary-button">
                Back To Upload
              </Link>
            </>
          ) : undefined
        }
      />

      {surveyQuery.data ? (
        <>
          {capabilityQuery.data ? <InspectionCapabilityCard capability={capabilityQuery.data} compact /> : null}

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            <div className="surface-card p-5">
              <div className="flex items-center gap-3">
                <Video className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="section-kicker">Survey Status</p>
                  <div className="mt-2">
                    <StatusBadge status={surveyQuery.data.status} />
                  </div>
                </div>
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center gap-3">
                <ScanSearch className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="section-kicker">Detections</p>
                  <p className="mt-2 text-3xl font-extrabold text-civic-text">{defects.length}</p>
                </div>
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center gap-3">
                <PlayCircle className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="section-kicker">Frames Processed</p>
                  <p className="mt-2 text-3xl font-extrabold text-civic-text">
                    {surveyQuery.data.processed_frames}/{surveyQuery.data.total_frames}
                  </p>
                </div>
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center gap-3">
                <Clock3 className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="section-kicker">Playback Clock</p>
                  <p className="mt-2 text-3xl font-extrabold text-civic-text">
                    {formatPlaybackTimestamp(currentTimeSeconds)}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_380px]">
            <section className="surface-card overflow-hidden">
              <div className="border-b border-civic-border px-5 py-4">
                <p className="section-kicker">Road Video Review</p>
                <h2 className="mt-2 text-2xl font-bold text-civic-text">Moving footage with detection overlays</h2>
              </div>

              <div className="p-5">
                <div ref={playerFrameRef} className="relative aspect-video overflow-hidden rounded-[28px] border border-civic-border bg-slate-950">
                  {playbackSource ? (
                    <>
                      <video
                        ref={videoRef}
                        controls
                        className="h-full w-full object-contain"
                        src={playbackSource}
                        onLoadedMetadata={(event) => {
                          setVideoDimensions({
                            width: event.currentTarget.videoWidth,
                            height: event.currentTarget.videoHeight,
                          });
                        }}
                        onTimeUpdate={(event) => setCurrentTimeSeconds(event.currentTarget.currentTime)}
                        onSeeked={(event) => setCurrentTimeSeconds(event.currentTarget.currentTime)}
                      />
                      <div className="pointer-events-none absolute inset-0">
                        {overlayBoxes.map((box) => (
                          <div
                            key={box.defectId}
                            className={`absolute rounded-[16px] border-2 ${
                              box.defectId === selectedDefect?.id
                                ? "border-amber-300 shadow-[0_0_0_9999px_rgba(15,23,42,0.14)]"
                                : "border-emerald-300"
                            }`}
                            style={{
                              left: `${box.left}px`,
                              top: `${box.top}px`,
                              width: `${box.width}px`,
                              height: `${box.height}px`,
                            }}
                          />
                        ))}
                      </div>
                    </>
                  ) : fallbackEvidence ? (
                    <img src={fallbackEvidence} alt="Selected defect evidence" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-300">
                      No road video is attached to this survey. Evidence images will still appear in the defect timeline below.
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-civic-text">
                      {selectedDefect ? titleize(selectedDefect.defect_type) : "Awaiting detection sync"}
                    </p>
                    <p className="text-sm text-civic-muted">
                      {selectedDefect
                        ? `Frame ${selectedDefect.frame_number} at ${formatPlaybackTimestamp(selectedDefect.timestamp_seconds)}`
                        : "Play the video or select a defect from the timeline."}
                    </p>
                  </div>
                  {selectedDefect ? <SeverityBadge severity={selectedDefect.severity} /> : <StatusBadge status="Monitoring" />}
                </div>

                <p className="mt-4 text-sm text-civic-muted">
                  Bounding boxes are drawn from backend detections nearest to the current playback timestamp, so operators can verify what the model flagged before dispatching repairs.
                </p>
              </div>
            </section>

            <aside className="space-y-5">
              <div className="surface-card p-5">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="h-5 w-5 text-orange-500" />
                  <div>
                    <p className="section-kicker">Current Finding</p>
                    <h2 className="mt-2 text-2xl font-bold text-civic-text">Operator summary</h2>
                  </div>
                </div>

                {selectedDefect ? (
                  <div className="mt-5 space-y-4">
                    <div className="rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-civic-text">{titleize(selectedDefect.defect_type)}</p>
                          <p className="mt-1 text-sm text-civic-muted">Defect #{truncateId(selectedDefect.id)}</p>
                        </div>
                        <SeverityBadge severity={selectedDefect.severity} />
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Confidence</p>
                          <p className="mt-1 font-semibold text-civic-text">{formatPercent(selectedDefect.confidence)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Priority</p>
                          <p className="mt-1 font-semibold text-civic-text">{titleize(selectedDefect.repair_priority)}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Status</p>
                          <p className="mt-1 font-semibold text-civic-text">{selectedDefect.status}</p>
                        </div>
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Captured</p>
                          <p className="mt-1 font-semibold text-civic-text">
                            {formatPlaybackTimestamp(selectedDefect.timestamp_seconds)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-[24px] border border-civic-border bg-white p-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Location</p>
                      <p className="mt-2 text-base font-semibold text-civic-text">
                        {selectedDefect.latitude.toFixed(5)}, {selectedDefect.longitude.toFixed(5)}
                      </p>
                      <p className="mt-2 text-sm text-civic-muted">{buildOperatorReply(selectedDefect, defects.length)}</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-5 text-sm text-civic-muted">
                    No detections are available for this survey yet. Once processing completes, the review panel will sync to the video timeline automatically.
                  </p>
                )}
              </div>

              <div className="surface-card p-5">
                <div className="flex items-center gap-3">
                  <MapPinned className="h-5 w-5 text-orange-500" />
                  <div>
                    <p className="section-kicker">Survey Metadata</p>
                    <h2 className="mt-2 text-2xl font-bold text-civic-text">Processing context</h2>
                  </div>
                </div>

                <div className="mt-5 space-y-4 text-sm text-civic-text">
                  <div className="rounded-[22px] border border-civic-border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Created</p>
                    <p className="mt-2 font-semibold">{formatDateTime(surveyQuery.data.created_at)}</p>
                  </div>
                  <div className="rounded-[22px] border border-civic-border bg-white p-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-civic-muted">Description</p>
                    <p className="mt-2 leading-6 text-civic-muted">
                      {surveyQuery.data.description ?? "No description was provided for this survey run."}
                    </p>
                  </div>
                </div>
              </div>
            </aside>
          </div>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
            <section className="surface-card p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="section-kicker">Map Validation</p>
                  <h2 className="mt-2 text-2xl font-bold text-civic-text">Route and defect positions</h2>
                </div>
                <p className="text-sm text-civic-muted">
                  {routeCoordinates.length > 1 ? "Survey route loaded" : "GPS not supplied, using generated route points"}
                </p>
              </div>

              <div className="mt-5 h-[460px] overflow-hidden rounded-[28px]">
                <DefectMap
                  defects={mapFeatures}
                  routeCoordinates={routeCoordinates}
                  selectedId={selectedDefect?.id ?? null}
                  onSelect={(defectId) => {
                    const defect = defects.find((item) => item.id === defectId);
                    if (defect) {
                      handleJumpToDefect(defect);
                      return;
                    }

                    setSelectedDefectId(defectId);
                  }}
                  className="h-full"
                />
              </div>
            </section>

            <aside className="surface-card p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="section-kicker">Defect Timeline</p>
                  <h2 className="mt-2 text-2xl font-bold text-civic-text">Jump to detections</h2>
                </div>
                <p className="text-sm text-civic-muted">{defects.length} items</p>
              </div>

              <div className="mt-5 space-y-3">
                {defects.length > 0 ? (
                  defects.map((defect) => (
                    <button
                      type="button"
                      key={defect.id}
                      className={`w-full rounded-[22px] border p-4 text-left transition ${
                        defect.id === selectedDefect?.id
                          ? "border-orange-300 bg-orange-50 shadow-lg shadow-orange-100/50"
                          : "border-civic-border bg-white hover:border-orange-200"
                      }`}
                      onClick={() => handleJumpToDefect(defect)}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <p className="font-semibold text-civic-text">{titleize(defect.defect_type)}</p>
                          <p className="mt-1 text-sm text-civic-muted">
                            {formatPlaybackTimestamp(defect.timestamp_seconds)} - frame {defect.frame_number}
                          </p>
                        </div>
                        <SeverityBadge severity={defect.severity} />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-civic-muted">
                        <span>{formatPercent(defect.confidence)} confidence</span>
                        <span>Priority {titleize(defect.repair_priority)}</span>
                      </div>
                    </button>
                  ))
                ) : (
                  <div className="rounded-[22px] border border-dashed border-civic-border bg-civic-bg/50 p-5 text-sm text-civic-muted">
                    No detections are available yet for this survey. If the run is still processing, wait a moment and refresh.
                  </div>
                )}
              </div>
            </aside>
          </div>
        </>
      ) : surveyQuery.isLoading ? (
        <EmptyState
          title="Loading survey review"
          description="Fetching the uploaded road video, timeline data, and route context."
        />
      ) : (
        <EmptyState
          title="Survey not found"
          description="The requested survey could not be loaded. Start a new upload or launch the sample road-video demo from the Upload page."
        />
      )}
    </div>
  );
}

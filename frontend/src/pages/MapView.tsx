import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRightLeft,
  ExternalLink,
  Filter,
  LoaderCircle,
  Navigation,
  Plus,
  Route,
  Search,
  X,
} from "lucide-react";
import { useSearchParams } from "react-router-dom";

import { DefectDetailModal } from "../components/DefectDetailModal";
import { DefectMap } from "../components/DefectMap";
import { EmptyState } from "../components/EmptyState";
import { PageHeader } from "../components/PageHeader";
import { SeverityBadge } from "../components/SeverityBadge";
import {
  createRepairTask,
  getDefect,
  getMapDefects,
  listDefects,
  listSurveys,
  planInspectionRoute,
  resolveAssetUrl,
  searchRouteLocations,
} from "../services/api";
import type { Defect, LatLng, RoutePlanResponse, RouteSearchResult } from "../types";
import { formatDateTime, titleize } from "../utils/format";
import { parseRouteCoordinates } from "../utils/geo";
import { severityColor } from "../utils/status";

function routeGeometryToLatLng(route?: RoutePlanResponse | null): LatLng[] {
  return route?.geometry.map((point) => [point.latitude, point.longitude] as LatLng) ?? [];
}

function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

function formatDuration(seconds: number): string {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}

function googleMapsDirectionsUrl(start: RouteSearchResult, end: RouteSearchResult): string {
  const origin = `${start.latitude},${start.longitude}`;
  const destination = `${end.latitude},${end.longitude}`;
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}&travelmode=driving`;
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
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-civic-muted" />
          <input
            className="field-input pl-11 text-sm"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder={placeholder}
          />
          {loading ? (
            <LoaderCircle className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-orange-500" />
          ) : null}
        </div>
      </label>
      {query.length >= 2 && !selected && results.length ? (
        <div className="absolute z-[500] mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-civic-border bg-white p-2 shadow-2xl">
          {results.map((result) => (
            <button
              type="button"
              key={`${result.source}-${result.latitude}-${result.longitude}`}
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

export function MapViewPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [surveyId, setSurveyId] = useState<string>(() => searchParams.get("survey") ?? "");
  const [defectType, setDefectType] = useState("");
  const [status, setStatus] = useState("");
  const [ward, setWard] = useState("");
  const [severityFilters, setSeverityFilters] = useState({
    high: true,
    medium: true,
    low: true,
  });
  const [selectedDefectId, setSelectedDefectId] = useState<string | null>(null);
  const [startQuery, setStartQuery] = useState("");
  const [endQuery, setEndQuery] = useState("");
  const [startLocation, setStartLocation] = useState<RouteSearchResult | null>(null);
  const [endLocation, setEndLocation] = useState<RouteSearchResult | null>(null);
  const [plannedRoute, setPlannedRoute] = useState<RoutePlanResponse | null>(null);
  const deferredStartQuery = useDeferredValue(startQuery);
  const deferredEndQuery = useDeferredValue(endQuery);

  const surveysQuery = useQuery({
    queryKey: ["surveys"],
    queryFn: listSurveys,
  });

  useEffect(() => {
    const requestedSurveyId = searchParams.get("survey");
    const surveys = surveysQuery.data ?? [];

    if (!surveys.length) {
      return;
    }

    if (requestedSurveyId && surveys.some((survey) => survey.id === requestedSurveyId)) {
      if (surveyId !== requestedSurveyId) {
        setSurveyId(requestedSurveyId);
      }
      return;
    }

    // Keep the requested survey selected while the refetch that includes it is still in flight.
    if (requestedSurveyId && surveyId === requestedSurveyId && surveysQuery.isFetching) {
      return;
    }

    if (!surveyId || !surveys.some((survey) => survey.id === surveyId)) {
      setSurveyId(surveys[0].id);
    }
  }, [searchParams, surveyId, surveysQuery.data, surveysQuery.isFetching]);

  useEffect(() => {
    if (!surveyId) {
      return;
    }

    if (searchParams.get("survey") === surveyId) {
      return;
    }

    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("survey", surveyId);
    setSearchParams(nextParams, { replace: true });
  }, [searchParams, setSearchParams, surveyId]);

  const startResultsQuery = useQuery({
    queryKey: ["map-route-search", "start", deferredStartQuery],
    queryFn: () => searchRouteLocations(deferredStartQuery),
    enabled: deferredStartQuery.trim().length >= 2 && !startLocation,
  });

  const endResultsQuery = useQuery({
    queryKey: ["map-route-search", "end", deferredEndQuery],
    queryFn: () => searchRouteLocations(deferredEndQuery),
    enabled: deferredEndQuery.trim().length >= 2 && !endLocation,
  });

  const directionsMutation = useMutation({
    mutationFn: async () => {
      if (!startLocation || !endLocation) {
        throw new Error("Select start and destination first.");
      }
      return planInspectionRoute({ start: startLocation, end: endLocation });
    },
    onSuccess: (route) => {
      setPlannedRoute(route);
    },
  });

  const baseFilters = {
    survey_id: surveyId || undefined,
    defect_type: defectType || undefined,
    status: status || undefined,
    ward: ward || undefined,
  };

  const mapQuery = useQuery({
    queryKey: ["map-defects", baseFilters],
    queryFn: () => getMapDefects(baseFilters),
  });

  const defectListQuery = useQuery({
    queryKey: ["defects", baseFilters],
    queryFn: () => listDefects(baseFilters),
  });

  const detailQuery = useQuery({
    queryKey: ["defect", selectedDefectId],
    queryFn: () => getDefect(selectedDefectId!),
    enabled: Boolean(selectedDefectId),
  });

  const createTaskMutation = useMutation({
    mutationFn: (defect: Defect) =>
      createRepairTask({
        defect_id: defect.id,
        priority: defect.repair_priority,
        status: defect.status,
        remarks: "Created from map detail panel.",
      }),
    onSuccess: async (_, defect) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["defect", defect.id] }),
        queryClient.invalidateQueries({ queryKey: ["repair-tasks"] }),
        queryClient.invalidateQueries({ queryKey: ["defects"] }),
      ]);
    },
  });

  const severityAllows = (severity: string) => severityFilters[severity.toLowerCase() as keyof typeof severityFilters];

  const filteredFeatures = (mapQuery.data?.features ?? []).filter((feature) => severityAllows(feature.properties.severity));
  const filteredDefects = (defectListQuery.data ?? []).filter((defect) => severityAllows(defect.severity));

  useEffect(() => {
    if (!filteredDefects.length) {
      setSelectedDefectId(null);
      return;
    }

    if (!selectedDefectId || !filteredDefects.some((defect) => defect.id === selectedDefectId)) {
      setSelectedDefectId(filteredDefects[0].id);
    }
  }, [filteredDefects, selectedDefectId]);

  const selectedSurvey = surveysQuery.data?.find((survey) => survey.id === surveyId);
  const routeCoordinates = parseRouteCoordinates(selectedSurvey);
  const plannedRouteCoordinates = useMemo(() => routeGeometryToLatLng(plannedRoute), [plannedRoute]);
  const mapRouteCoordinates = plannedRouteCoordinates.length > 1 ? plannedRouteCoordinates : routeCoordinates;
  const selectedDefect = detailQuery.data ?? filteredDefects.find((defect) => defect.id === selectedDefectId) ?? null;
  const googleMapsUrl = startLocation && endLocation ? googleMapsDirectionsUrl(startLocation, endLocation) : null;

  const wardOptions = useMemo(
    () =>
      Array.from(
        new Set(
          (mapQuery.data?.features ?? [])
            .map((feature) => feature.properties.ward)
            .filter((value): value is string => Boolean(value)),
        ),
      ),
    [mapQuery.data?.features],
  );

  const defectTypeOptions = useMemo(
    () =>
      Array.from(
        new Set((defectListQuery.data ?? []).map((defect) => defect.defect_type)),
      ),
    [defectListQuery.data],
  );

  const clearFilters = () => {
    setDefectType("");
    setStatus("");
    setWard("");
    setSeverityFilters({ high: true, medium: true, low: true });
  };

  const resetDirections = () => {
    setStartQuery("");
    setEndQuery("");
    setStartLocation(null);
    setEndLocation(null);
    setPlannedRoute(null);
    directionsMutation.reset();
  };

  const swapDirections = () => {
    setStartQuery(endLocation?.label ?? "");
    setEndQuery(startLocation?.label ?? "");
    setStartLocation(endLocation);
    setEndLocation(startLocation);
    setPlannedRoute(null);
    directionsMutation.reset();
  };

  const updateStartQuery = (value: string) => {
    setStartQuery(value);
    setStartLocation(null);
    setPlannedRoute(null);
    directionsMutation.reset();
  };

  const updateEndQuery = (value: string) => {
    setEndQuery(value);
    setEndLocation(null);
    setPlannedRoute(null);
    directionsMutation.reset();
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Map View"
        subtitle="Filter, inspect, and dispatch defects directly from the geospatial operations workspace."
      />

      {filteredFeatures.length > 0 || filteredDefects.length > 0 ? (
        <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,1fr)_360px]">
          <aside className="surface-card p-5">
            <div className="flex items-center gap-3">
              <Filter className="h-5 w-5 text-civic-muted" />
              <h2 className="text-2xl font-bold text-civic-text">Filters</h2>
            </div>

            <div className="mt-5 rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
              <div className="flex items-center gap-2">
                <Route className="h-4 w-4 text-orange-500" />
                <p className="font-bold text-civic-text">Directions</p>
              </div>
              <div className="mt-4 space-y-3">
                <LocationSearch
                  label="Start"
                  placeholder="Search start"
                  query={startQuery}
                  onQueryChange={updateStartQuery}
                  results={startResultsQuery.data ?? []}
                  selected={startLocation}
                  onSelect={(result) => {
                    setStartLocation(result);
                    setStartQuery(result.label);
                    setPlannedRoute(null);
                  }}
                  loading={startResultsQuery.isFetching}
                />
                <LocationSearch
                  label="Destination"
                  placeholder="Search destination"
                  query={endQuery}
                  onQueryChange={updateEndQuery}
                  results={endResultsQuery.data ?? []}
                  selected={endLocation}
                  onSelect={(result) => {
                    setEndLocation(result);
                    setEndQuery(result.label);
                    setPlannedRoute(null);
                  }}
                  loading={endResultsQuery.isFetching}
                />
                {directionsMutation.error ? (
                  <p className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">
                    {directionsMutation.error instanceof Error
                      ? directionsMutation.error.message
                      : "Could not calculate directions."}
                  </p>
                ) : null}
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    className="primary-button px-3 py-2"
                    disabled={!startLocation || !endLocation || directionsMutation.isPending}
                    onClick={() => directionsMutation.mutate()}
                    aria-label="Calculate directions"
                  >
                    {directionsMutation.isPending ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Navigation className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="secondary-button px-3 py-2"
                    disabled={!startLocation && !endLocation}
                    onClick={swapDirections}
                    aria-label="Swap directions"
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                  </button>
                  <button type="button" className="secondary-button px-3 py-2" onClick={resetDirections} aria-label="Clear directions">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {plannedRoute ? (
                  <div className="rounded-2xl border border-civic-border bg-white p-3 text-sm">
                    <p className="font-bold text-civic-text">
                      {formatDistance(plannedRoute.distance_meters)} - {formatDuration(plannedRoute.duration_seconds)}
                    </p>
                    <p className="mt-1 text-xs text-civic-muted">{plannedRoute.provider}</p>
                    {googleMapsUrl ? (
                      <a className="mt-3 inline-flex items-center text-xs font-bold text-orange-600" href={googleMapsUrl} target="_blank" rel="noreferrer">
                        <ExternalLink className="mr-1 h-3 w-3" />
                        Open in Google Maps
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="field-label">Survey</span>
                <select className="field-input" value={surveyId} onChange={(event) => setSurveyId(event.target.value)}>
                  {surveysQuery.data?.map((survey) => (
                    <option key={survey.id} value={survey.id}>
                      {survey.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="field-label">Defect type</span>
                <select className="field-input" value={defectType} onChange={(event) => setDefectType(event.target.value)}>
                  <option value="">All defect types</option>
                  {defectTypeOptions.map((value) => (
                    <option key={value} value={value}>
                      {titleize(value)}
                    </option>
                  ))}
                </select>
              </label>

              <div>
                <span className="field-label">Severity</span>
                <div className="space-y-3 rounded-[24px] border border-civic-border bg-civic-bg/70 p-4">
                  {(["high", "medium", "low"] as const).map((value) => (
                    <label key={value} className="flex items-center gap-3">
                      <input
                        type="checkbox"
                        checked={severityFilters[value]}
                        onChange={(event) =>
                          setSeverityFilters((current) => ({ ...current, [value]: event.target.checked }))
                        }
                      />
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: severityColor(value) }} />
                      <span className="font-semibold capitalize text-civic-text">{value}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="field-label">Status</span>
                <select className="field-input" value={status} onChange={(event) => setStatus(event.target.value)}>
                  <option value="">All statuses</option>
                  {["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"].map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="field-label">Ward</span>
                <select className="field-input" value={ward} onChange={(event) => setWard(event.target.value)}>
                  <option value="">All wards</option>
                  {wardOptions.map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>

              <button type="button" className="secondary-button w-full" onClick={clearFilters}>
                Clear Filters
              </button>
            </div>
          </aside>

          <section className="space-y-5">
            <div className="surface-card p-4">
              <div className="h-[540px] overflow-hidden rounded-[26px]">
                <DefectMap
                  defects={filteredFeatures}
                  routeCoordinates={mapRouteCoordinates}
                  directionStart={
                    startLocation
                      ? { label: startLocation.label, coordinate: [startLocation.latitude, startLocation.longitude] }
                      : null
                  }
                  directionEnd={
                    endLocation
                      ? { label: endLocation.label, coordinate: [endLocation.latitude, endLocation.longitude] }
                      : null
                  }
                  routeColor={plannedRoute ? "#f46d30" : "#1fb7bd"}
                  selectedId={selectedDefectId}
                  onSelect={setSelectedDefectId}
                  className="h-full"
                />
              </div>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="section-kicker">Detected Along Route</p>
                  <h2 className="mt-2 text-2xl font-bold text-civic-text">
                    Showing {filteredDefects.length} defects
                  </h2>
                </div>
                <p className="text-sm text-civic-muted">Sorted by captured time</p>
              </div>

              <div className="mt-5 grid gap-4 xl:grid-cols-5">
                {filteredDefects.slice(0, 10).map((defect) => (
                  <button
                    type="button"
                    key={defect.id}
                    className={`rounded-[24px] border p-3 text-left transition ${
                      selectedDefectId === defect.id
                        ? "border-orange-300 bg-orange-50 shadow-lg shadow-orange-100/50"
                        : "border-civic-border bg-white hover:border-orange-200"
                    }`}
                    onClick={() => setSelectedDefectId(defect.id)}
                  >
                    {defect.image_url ? (
                      <img
                        src={resolveAssetUrl(defect.image_url)}
                        alt={defect.defect_type}
                        className="h-24 w-full rounded-2xl object-cover"
                      />
                    ) : (
                      <div className="flex h-24 items-center justify-center rounded-2xl bg-slate-100 text-sm text-slate-500">
                        No image
                      </div>
                    )}
                    <div className="mt-3">
                      <p className="font-semibold text-civic-text">{titleize(defect.defect_type)}</p>
                      <p className="mt-1 text-sm text-civic-muted">{formatDateTime(defect.created_at)}</p>
                    </div>
                    <div className="mt-3 flex">
                      <SeverityBadge severity={defect.severity} />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          <div className="min-h-[720px]">
            <DefectDetailModal
              defect={selectedDefect}
              actionSlot={
                selectedDefect ? (
                  selectedDefect.repair_task ? (
                    <span className="secondary-button cursor-default">Task already created</span>
                  ) : (
                    <button
                      type="button"
                      className="primary-button"
                      onClick={() => void createTaskMutation.mutateAsync(selectedDefect)}
                      disabled={createTaskMutation.isPending}
                    >
                      {createTaskMutation.isPending ? (
                        <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="mr-2 h-4 w-4" />
                      )}
                      Create Task
                    </button>
                  )
                ) : null
              }
            />
          </div>
        </div>
      ) : (
        <EmptyState
          title="No mapped defects found"
          description="Try loading the demo dataset or adjusting the selected survey and filter criteria."
        />
      )}
    </div>
  );
}

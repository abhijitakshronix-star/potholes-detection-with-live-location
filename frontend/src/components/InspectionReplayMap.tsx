import { useEffect, useMemo } from "react";

import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  TileLayer,
  Tooltip,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";

import type { InspectionCheckpoint, InspectionReplayDetection, InspectionRoutePack, LatLng } from "../types";
import { mapTileAttribution, mapTileUrl } from "../utils/map";
import { severityColor } from "../utils/status";

import "leaflet/dist/leaflet.css";


interface InspectionReplayMapProps {
  routePacks: InspectionRoutePack[];
  selectedRouteId: string;
  currentCheckpoint?: InspectionCheckpoint | null;
  discoveredDetections: InspectionReplayDetection[];
  onSelectRoute: (routeId: string) => void;
  planningEnabled?: boolean;
  planningStartPoint?: LatLng | null;
  planningEndPoint?: LatLng | null;
  plannedRouteGeometry?: LatLng[];
  onPlanningPointSelect?: (point: LatLng) => void;
}

function buildDetectionMarker(severity: string) {
  const color = severityColor(severity);
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:18px;
        height:18px;
        border-radius:9999px;
        background:${color};
        border:3px solid rgba(255,255,255,0.95);
        box-shadow:0 10px 28px rgba(15,23,42,0.18);
      "></div>
    `,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

function buildVehicleMarker() {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:26px;
        height:26px;
        border-radius:9999px;
        background:#0f172a;
        border:4px solid #f46d30;
        box-shadow:0 12px 30px rgba(15,23,42,0.22);
      "></div>
    `,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function InspectionReplayViewport({
  routePacks,
  selectedRouteId,
  plannedRouteGeometry,
}: {
  routePacks: InspectionRoutePack[];
  selectedRouteId: string;
  plannedRouteGeometry?: LatLng[];
}) {
  const map = useMap();

  const selectedRoute = routePacks.find((route) => route.id === selectedRouteId) ?? routePacks[0];

  useEffect(() => {
    const focusPoints =
      plannedRouteGeometry && plannedRouteGeometry.length > 1
        ? plannedRouteGeometry
        : selectedRoute?.checkpoints.map((checkpoint) => checkpoint.coordinate) ?? [];
    if (!focusPoints.length) {
      return;
    }

    if (focusPoints.length === 1) {
      map.setView(focusPoints[0], 14);
      return;
    }

    map.fitBounds(L.latLngBounds(focusPoints), { padding: [42, 42] });
  }, [map, selectedRoute]);

  return null;
}

function PlanningClickCapture({
  enabled,
  onSelectPoint,
}: {
  enabled: boolean;
  onSelectPoint?: (point: LatLng) => void;
}) {
  useMapEvents({
    click(event) {
      if (!enabled || !onSelectPoint) {
        return;
      }

      onSelectPoint([event.latlng.lat, event.latlng.lng]);
    },
  });

  return null;
}

export function InspectionReplayMap({
  routePacks,
  selectedRouteId,
  currentCheckpoint,
  discoveredDetections,
  onSelectRoute,
  planningEnabled = false,
  planningStartPoint,
  planningEndPoint,
  plannedRouteGeometry = [],
  onPlanningPointSelect,
}: InspectionReplayMapProps) {
  const selectedRoute = routePacks.find((route) => route.id === selectedRouteId) ?? routePacks[0];
  const selectedRouteCoordinates = selectedRoute?.checkpoints.map((checkpoint) => checkpoint.coordinate) ?? [];
  const travelledCoordinates = useMemo<LatLng[]>(
    () =>
      selectedRouteCoordinates.length > 0 && currentCheckpoint
        ? selectedRouteCoordinates.slice(0, selectedRoute.checkpoints.findIndex((item) => item.id === currentCheckpoint.id) + 1)
        : [],
    [currentCheckpoint, selectedRoute, selectedRouteCoordinates],
  );
  const defaultCenter = selectedRouteCoordinates[0] ?? routePacks[0]?.checkpoints[0]?.coordinate ?? [18.5204, 73.8567];

  return (
    <MapContainer center={defaultCenter} zoom={13} zoomControl={false} className="h-full w-full rounded-[26px]">
      <TileLayer url={mapTileUrl} attribution={mapTileAttribution} />
      <ZoomControl position="topright" />
      <InspectionReplayViewport
        routePacks={routePacks}
        selectedRouteId={selectedRouteId}
        plannedRouteGeometry={plannedRouteGeometry}
      />
      <PlanningClickCapture enabled={planningEnabled} onSelectPoint={onPlanningPointSelect} />

      {routePacks.map((route) => {
        const positions = route.checkpoints.map((checkpoint) => checkpoint.coordinate);
        const selected = route.id === selectedRouteId;

        return (
          <Polyline
            key={route.id}
            positions={positions}
            pathOptions={{
              color: selected ? "#f46d30" : "#94a3b8",
              opacity: selected ? 0.92 : 0.45,
              weight: selected ? 6 : 4,
            }}
            eventHandlers={{ click: () => onSelectRoute(route.id) }}
          >
            <Tooltip sticky>
              <div className="space-y-1">
                <p className="font-semibold text-slate-900">{route.title}</p>
                <p className="text-xs text-slate-600">{route.start_label} - {route.end_label}</p>
              </div>
            </Tooltip>
          </Polyline>
        );
      })}

      {plannedRouteGeometry.length > 1 ? (
        <Polyline
          positions={plannedRouteGeometry}
          pathOptions={{
            color: "#0f172a",
            opacity: 0.9,
            weight: 5,
            dashArray: "8 10",
          }}
        />
      ) : null}

      {travelledCoordinates.length > 1 ? (
        <Polyline positions={travelledCoordinates} pathOptions={{ color: "#20a39e", opacity: 1, weight: 6 }} />
      ) : null}

      {selectedRoute?.checkpoints.length ? (
        <>
          <CircleMarker
            center={selectedRoute.checkpoints[0].coordinate}
            radius={8}
            pathOptions={{ color: "#0f172a", fillColor: "#ffffff", fillOpacity: 1, weight: 3 }}
          >
            <Tooltip direction="top" opacity={1}>Start - {selectedRoute.start_label}</Tooltip>
          </CircleMarker>
          <CircleMarker
            center={selectedRoute.checkpoints[selectedRoute.checkpoints.length - 1].coordinate}
            radius={8}
            pathOptions={{ color: "#0f172a", fillColor: "#f46d30", fillOpacity: 1, weight: 3 }}
          >
            <Tooltip direction="top" opacity={1}>Finish - {selectedRoute.end_label}</Tooltip>
          </CircleMarker>
        </>
      ) : null}

      {discoveredDetections.map((detection) => (
        <Marker key={detection.id} position={detection.coordinate} icon={buildDetectionMarker(detection.severity)}>
          <Tooltip direction="top" offset={[0, -8]} opacity={1}>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">{detection.defect_type.replace(/_/g, " ")}</p>
              <p className="text-xs text-slate-600">{detection.road_name} - {detection.severity}</p>
            </div>
          </Tooltip>
        </Marker>
      ))}

      {currentCheckpoint ? (
        <Marker position={currentCheckpoint.coordinate} icon={buildVehicleMarker()}>
          <Tooltip direction="top" offset={[0, -10]} opacity={1}>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Inspection Vehicle</p>
              <p className="text-xs text-slate-600">{currentCheckpoint.label}</p>
            </div>
          </Tooltip>
        </Marker>
      ) : null}

      {planningStartPoint ? (
        <CircleMarker
          center={planningStartPoint}
          radius={8}
          pathOptions={{ color: "#0f172a", fillColor: "#20a39e", fillOpacity: 1, weight: 3 }}
        >
          <Tooltip direction="top" opacity={1}>Planner start</Tooltip>
        </CircleMarker>
      ) : null}

      {planningEndPoint ? (
        <CircleMarker
          center={planningEndPoint}
          radius={8}
          pathOptions={{ color: "#0f172a", fillColor: "#f46d30", fillOpacity: 1, weight: 3 }}
        >
          <Tooltip direction="top" opacity={1}>Planner end</Tooltip>
        </CircleMarker>
      ) : null}
    </MapContainer>
  );
}

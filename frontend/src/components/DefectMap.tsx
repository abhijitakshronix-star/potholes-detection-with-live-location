import { useEffect, useMemo } from "react";

import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, ZoomControl, useMap } from "react-leaflet";

import type { LatLng, MapFeature } from "../types";
import { mapTileAttribution, mapTileUrl } from "../utils/map";
import { severityColor } from "../utils/status";

import "leaflet/dist/leaflet.css";


interface DefectMapProps {
  defects: MapFeature[];
  selectedId?: string | null;
  onSelect?: (defectId: string) => void;
  routeCoordinates?: LatLng[];
  directionStart?: {
    label: string;
    coordinate: LatLng;
  } | null;
  directionEnd?: {
    label: string;
    coordinate: LatLng;
  } | null;
  routeColor?: string;
  className?: string;
  interactive?: boolean;
}

function buildMarker(severity: string, selected: boolean) {
  const color = severityColor(severity);
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:${selected ? 24 : 18}px;
        height:${selected ? 24 : 18}px;
        border-radius:9999px;
        background:${color};
        border:4px solid rgba(255,255,255,0.95);
        box-shadow:0 10px 28px rgba(15,23,42,0.18);
      "></div>
    `,
    iconSize: [selected ? 24 : 18, selected ? 24 : 18],
    iconAnchor: [selected ? 12 : 9, selected ? 12 : 9],
  });
}

function buildRouteMarker(label: string, color: string) {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        display:flex;
        align-items:center;
        justify-content:center;
        width:34px;
        height:34px;
        border-radius:12px;
        background:${color};
        color:white;
        border:3px solid white;
        box-shadow:0 12px 30px rgba(15,23,42,0.24);
        font:800 13px Manrope,sans-serif;
      ">${label}</div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}


function MapViewportController({
  routeCoordinates,
  positions,
}: {
  routeCoordinates: LatLng[];
  positions: LatLng[];
}) {
  const map = useMap();

  useEffect(() => {
    const focusPoints = routeCoordinates.length > 1 ? routeCoordinates : positions;
    if (!focusPoints.length) {
      return;
    }

    if (focusPoints.length === 1) {
      map.setView(focusPoints[0], 15);
      return;
    }

    const bounds = L.latLngBounds(focusPoints);
    map.fitBounds(bounds, { padding: [36, 36] });
  }, [map, positions, routeCoordinates]);

  return null;
}

export function DefectMap({
  defects,
  selectedId,
  onSelect,
  routeCoordinates = [],
  directionStart = null,
  directionEnd = null,
  routeColor = "#1fb7bd",
  className,
  interactive = true,
}: DefectMapProps) {
  const positions = defects.map((feature) => [
    feature.geometry.coordinates[1],
    feature.geometry.coordinates[0],
  ]) as LatLng[];

  const routeMarkerPositions = [
    directionStart?.coordinate,
    directionEnd?.coordinate,
  ].filter(Boolean) as LatLng[];
  const focusPositions = [...positions, ...routeMarkerPositions];

  const center = useMemo<LatLng>(() => {
    if (routeCoordinates.length > 0) {
      return routeCoordinates[0];
    }
    if (focusPositions.length === 0) {
      return [18.5204, 73.8567];
    }
    return focusPositions[Math.floor(focusPositions.length / 2)];
  }, [focusPositions, routeCoordinates]);

  return (
    <div className={className}>
      <MapContainer
        center={center}
        zoom={13}
        zoomControl={false}
        scrollWheelZoom={interactive}
        dragging={interactive}
        doubleClickZoom={interactive}
        attributionControl={false}
        className="h-full w-full rounded-[26px]"
      >
        <TileLayer url={mapTileUrl} attribution={mapTileAttribution} />
        <ZoomControl position="topright" />
        <MapViewportController routeCoordinates={routeCoordinates} positions={focusPositions} />

        {routeCoordinates.length > 1 ? (
          <Polyline
            positions={routeCoordinates}
            color={routeColor}
            weight={5}
            opacity={0.9}
          />
        ) : null}

        {directionStart ? (
          <Marker position={directionStart.coordinate} icon={buildRouteMarker("A", "#17313e")}>
            <Tooltip direction="top" offset={[0, -16]} opacity={1}>
              {directionStart.label}
            </Tooltip>
          </Marker>
        ) : null}

        {directionEnd ? (
          <Marker position={directionEnd.coordinate} icon={buildRouteMarker("B", "#f46d30")}>
            <Tooltip direction="top" offset={[0, -16]} opacity={1}>
              {directionEnd.label}
            </Tooltip>
          </Marker>
        ) : null}

        {defects.map((feature) => {
          const position: [number, number] = [
            feature.geometry.coordinates[1],
            feature.geometry.coordinates[0],
          ];
          const isSelected = selectedId === feature.properties.id;

          return (
            <Marker
              key={feature.properties.id}
              position={position}
              icon={buildMarker(feature.properties.severity, isSelected)}
              eventHandlers={
                onSelect
                  ? {
                      click: () => onSelect(feature.properties.id),
                    }
                  : undefined
              }
            >
              <Tooltip direction="top" offset={[0, -12]} opacity={1}>
                <div className="space-y-1">
                  <p className="font-semibold text-slate-900">{feature.properties.defect_type}</p>
                  <p className="text-xs text-slate-600">
                    {feature.properties.severity} severity - {Math.round(feature.properties.confidence * 100)}%
                  </p>
                </div>
              </Tooltip>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}

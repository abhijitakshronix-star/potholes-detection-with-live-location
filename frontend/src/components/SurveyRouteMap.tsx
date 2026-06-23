import { useEffect, useMemo } from "react";

import L from "leaflet";
import { MapContainer, Marker, Polyline, TileLayer, Tooltip, ZoomControl, useMap } from "react-leaflet";

import type { LatLng, RouteSearchResult } from "../types";
import { mapTileAttribution, mapTileUrl } from "../utils/map";

import "leaflet/dist/leaflet.css";


interface SurveyRouteMapProps {
  start?: RouteSearchResult | null;
  end?: RouteSearchResult | null;
  geometry?: LatLng[];
  coveredGeometry?: LatLng[];
  currentPosition?: LatLng | null;
}

function pinIcon(label: string, color: string) {
  return L.divIcon({
    className: "",
    html: `<div style="display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:12px;background:${color};color:white;border:3px solid white;box-shadow:0 10px 26px rgba(15,23,42,.24);font:800 13px Manrope,sans-serif">${label}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function RouteViewport({ points }: { points: LatLng[] }) {
  const map = useMap();

  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 15);
    } else if (points.length > 1) {
      map.fitBounds(L.latLngBounds(points), { padding: [48, 48] });
    }
  }, [map, points]);

  return null;
}

export function SurveyRouteMap({
  start,
  end,
  geometry = [],
  coveredGeometry = [],
  currentPosition = null,
}: SurveyRouteMapProps) {
  const points = useMemo<LatLng[]>(() => {
    if (geometry.length > 1) {
      return geometry;
    }
    return [
      ...(start ? ([[start.latitude, start.longitude]] as LatLng[]) : []),
      ...(end ? ([[end.latitude, end.longitude]] as LatLng[]) : []),
    ];
  }, [end, geometry, start]);

  const center = points[0] ?? ([18.5204, 73.8567] as LatLng);

  return (
    <MapContainer
      center={center}
      zoom={13}
      zoomControl={false}
      attributionControl={false}
      className="h-full min-h-[420px] w-full rounded-[22px]"
    >
      <TileLayer url={mapTileUrl} attribution={mapTileAttribution} />
      <ZoomControl position="bottomright" />
      <RouteViewport points={points} />
      {geometry.length > 1 ? <Polyline positions={geometry} color="#f46d30" weight={6} opacity={0.92} /> : null}
      {coveredGeometry.length > 1 ? <Polyline positions={coveredGeometry} color="#20a39e" weight={8} opacity={0.96} /> : null}
      {start ? (
        <Marker position={[start.latitude, start.longitude]} icon={pinIcon("A", "#17313e")}>
          <Tooltip direction="top" offset={[0, -16]} opacity={1}>{start.label}</Tooltip>
        </Marker>
      ) : null}
      {end ? (
        <Marker position={[end.latitude, end.longitude]} icon={pinIcon("B", "#f46d30")}>
          <Tooltip direction="top" offset={[0, -16]} opacity={1}>{end.label}</Tooltip>
        </Marker>
      ) : null}
      {currentPosition ? (
        <Marker position={currentPosition} icon={pinIcon("AI", "#20a39e")}>
          <Tooltip direction="top" offset={[0, -16]} opacity={1}>Current analyzed position</Tooltip>
        </Marker>
      ) : null}
    </MapContainer>
  );
}

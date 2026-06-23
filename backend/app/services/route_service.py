from math import ceil

import httpx

from app.config import get_settings
from app.schemas.route_schema import RouteCoordinate, RoutePlanRequest, RoutePlanResponse, RouteSearchResult
from app.utils.geo_utils import haversine_distance_meters


MAX_GEOMETRY_POINTS = 240
OFFLINE_ROUTE_LOCATIONS = [
    RouteSearchResult(label="FC Road, Pune, Maharashtra", latitude=18.5223, longitude=73.8414, source="local catalog"),
    RouteSearchResult(label="JM Road, Pune, Maharashtra", latitude=18.5235, longitude=73.8478, source="local catalog"),
    RouteSearchResult(label="Swargate, Pune, Maharashtra", latitude=18.5018, longitude=73.8636, source="local catalog"),
    RouteSearchResult(label="Pune Station Road, Pune, Maharashtra", latitude=18.5289, longitude=73.8744, source="local catalog"),
    RouteSearchResult(label="University Road, Pune, Maharashtra", latitude=18.5526, longitude=73.8247, source="local catalog"),
    RouteSearchResult(label="Airport Road, Pune, Maharashtra", latitude=18.5707, longitude=73.9070, source="local catalog"),
    RouteSearchResult(label="Katraj Road, Pune, Maharashtra", latitude=18.4575, longitude=73.8677, source="local catalog"),
    RouteSearchResult(label="Nagar Road, Pune, Maharashtra", latitude=18.5584, longitude=73.9260, source="local catalog"),
]


class RoutePlanningError(RuntimeError):
    pass


def _format_fallback_label(latitude: float, longitude: float) -> str:
    return f"{latitude:.5f}, {longitude:.5f}"


def _downsample_coordinates(coordinates: list[list[float]]) -> list[RouteCoordinate]:
    if len(coordinates) <= MAX_GEOMETRY_POINTS:
        sampled = coordinates
    else:
        step = ceil(len(coordinates) / MAX_GEOMETRY_POINTS)
        sampled = coordinates[::step]
        if sampled[-1] != coordinates[-1]:
            sampled.append(coordinates[-1])

    return [RouteCoordinate(latitude=point[1], longitude=point[0]) for point in sampled if len(point) >= 2]


def _collect_road_names(legs: list[dict]) -> list[str]:
    road_names: list[str] = []
    seen = set()

    for leg in legs:
        for step in leg.get("steps", []):
            name = step.get("name", "").strip()
            if not name or name in seen:
                continue
            seen.add(name)
            road_names.append(name)
            if len(road_names) >= 6:
                return road_names

    return road_names


def _offline_route(payload: RoutePlanRequest) -> RoutePlanResponse:
    point_count = 16
    geometry = [
        RouteCoordinate(
            latitude=payload.start.latitude + (payload.end.latitude - payload.start.latitude) * index / (point_count - 1),
            longitude=payload.start.longitude + (payload.end.longitude - payload.start.longitude) * index / (point_count - 1),
        )
        for index in range(point_count)
    ]
    distance = haversine_distance_meters(
        payload.start.latitude,
        payload.start.longitude,
        payload.end.latitude,
        payload.end.longitude,
    )
    return RoutePlanResponse(
        provider="Offline corridor preview - confirm road geometry before field use",
        start_label=payload.start.label or _format_fallback_label(payload.start.latitude, payload.start.longitude),
        end_label=payload.end.label or _format_fallback_label(payload.end.latitude, payload.end.longitude),
        distance_meters=distance,
        duration_seconds=max(60.0, distance / 6.94),
        geometry=geometry,
        road_names=[label for label in [payload.start.label, payload.end.label] if label],
    )


def search_route_locations(query: str, limit: int = 6) -> list[RouteSearchResult]:
    normalized = query.strip().lower()
    if len(normalized) < 2:
        return []

    settings = get_settings()
    results: list[RouteSearchResult] = []
    try:
        response = httpx.get(
            f"{settings.geocoding_service_url.rstrip('/')}/search",
            params={"q": query, "format": "jsonv2", "limit": limit, "countrycodes": "in"},
            headers={"User-Agent": "RoadWatch-AI/1.0 municipal-road-survey"},
            timeout=6.0,
        )
        response.raise_for_status()
        for item in response.json():
            results.append(
                RouteSearchResult(
                    label=item.get("display_name", query),
                    latitude=float(item["lat"]),
                    longitude=float(item["lon"]),
                    source="OpenStreetMap Nominatim",
                )
            )
    except (httpx.HTTPError, KeyError, TypeError, ValueError):
        pass

    local_matches = [item for item in OFFLINE_ROUTE_LOCATIONS if normalized in item.label.lower()]
    seen = {(round(item.latitude, 6), round(item.longitude, 6)) for item in results}
    for item in local_matches:
        key = (round(item.latitude, 6), round(item.longitude, 6))
        if key not in seen:
            results.append(item)
            seen.add(key)
        if len(results) >= limit:
            break

    return results[:limit]


def plan_route(payload: RoutePlanRequest) -> RoutePlanResponse:
    if payload.start.latitude == payload.end.latitude and payload.start.longitude == payload.end.longitude:
        raise RoutePlanningError("Start and end points must be different.")

    settings = get_settings()
    coordinates = (
        f"{payload.start.longitude},{payload.start.latitude};"
        f"{payload.end.longitude},{payload.end.latitude}"
    )
    url = f"{settings.route_service_url.rstrip('/')}/route/v1/driving/{coordinates}"

    try:
        response = httpx.get(
            url,
            params={"overview": "full", "geometries": "geojson", "steps": "true"},
            timeout=15.0,
        )
        response.raise_for_status()
        body = response.json()
    except (httpx.HTTPError, ValueError):
        return _offline_route(payload)

    routes = body.get("routes", [])
    if body.get("code") != "Ok" or not routes:
        return _offline_route(payload)

    route = routes[0]
    geometry = route.get("geometry", {}).get("coordinates", [])
    if len(geometry) < 2:
        return _offline_route(payload)

    waypoints = body.get("waypoints", [])
    start_waypoint = waypoints[0] if len(waypoints) > 0 else {}
    end_waypoint = waypoints[1] if len(waypoints) > 1 else {}
    start_label = payload.start.label or start_waypoint.get("name") or _format_fallback_label(
        payload.start.latitude,
        payload.start.longitude,
    )
    end_label = payload.end.label or end_waypoint.get("name") or _format_fallback_label(
        payload.end.latitude,
        payload.end.longitude,
    )

    return RoutePlanResponse(
        provider="OSRM live road routing",
        start_label=start_label,
        end_label=end_label,
        distance_meters=route.get("distance", 0.0),
        duration_seconds=route.get("duration", 0.0),
        geometry=_downsample_coordinates(geometry),
        road_names=_collect_road_names(route.get("legs", [])),
    )

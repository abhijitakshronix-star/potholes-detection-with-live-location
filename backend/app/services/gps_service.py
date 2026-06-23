import json
from dataclasses import asdict, dataclass
from pathlib import Path

import pandas as pd

from app.config import get_settings


settings = get_settings()


@dataclass(slots=True)
class GPSPoint:
    timestamp_seconds: float
    latitude: float
    longitude: float
    speed: float | None = None


def parse_gps_csv(gps_file_path: Path | None) -> list[GPSPoint]:
    if gps_file_path is None or not gps_file_path.exists():
        return []

    dataframe = pd.read_csv(gps_file_path)
    expected_columns = {"timestamp_seconds", "latitude", "longitude"}
    missing_columns = expected_columns.difference(dataframe.columns)
    if missing_columns:
        raise ValueError(f"GPS CSV is missing columns: {sorted(missing_columns)}")

    points: list[GPSPoint] = []
    for record in dataframe.to_dict(orient="records"):
        points.append(
            GPSPoint(
                timestamp_seconds=float(record["timestamp_seconds"]),
                latitude=float(record["latitude"]),
                longitude=float(record["longitude"]),
                speed=float(record["speed"]) if record.get("speed") is not None else None,
            )
        )
    return points


def get_nearest_gps_point(timestamp_seconds: float, gps_points: list[GPSPoint]) -> GPSPoint | None:
    if not gps_points:
        return None
    return min(gps_points, key=lambda point: abs(point.timestamp_seconds - timestamp_seconds))


def generate_dummy_route_points(
    count: int,
    base_latitude: float | None = None,
    base_longitude: float | None = None,
) -> list[GPSPoint]:
    latitude = base_latitude if base_latitude is not None else settings.base_latitude
    longitude = base_longitude if base_longitude is not None else settings.base_longitude
    route_points: list[GPSPoint] = []

    for index in range(max(count, 1)):
        route_points.append(
            GPSPoint(
                timestamp_seconds=float(index),
                latitude=latitude + (index * 0.00025),
                longitude=longitude + ((index % 4) * 0.00018),
                speed=22.0 + (index % 5),
            )
        )
    return route_points


def route_geojson_to_gps_points(route_geojson: str | None, count: int) -> list[GPSPoint]:
    if not route_geojson or count <= 0:
        return []
    try:
        payload = json.loads(route_geojson)
        coordinates = payload.get("geometry", {}).get("coordinates", [])
        valid = [point for point in coordinates if isinstance(point, list) and len(point) >= 2]
    except (json.JSONDecodeError, AttributeError, TypeError):
        return []
    if len(valid) < 2:
        return []

    points: list[GPSPoint] = []
    for index in range(count):
        progress = 0.0 if count == 1 else index / (count - 1)
        route_position = progress * (len(valid) - 1)
        lower_index = min(int(route_position), len(valid) - 2)
        fraction = route_position - lower_index
        start = valid[lower_index]
        end = valid[lower_index + 1]
        longitude = float(start[0]) + (float(end[0]) - float(start[0])) * fraction
        latitude = float(start[1]) + (float(end[1]) - float(start[1])) * fraction
        points.append(
            GPSPoint(
                timestamp_seconds=float(index),
                latitude=latitude,
                longitude=longitude,
                speed=None,
            )
        )
    return points

def attach_location_to_detection(
    timestamp_seconds: float,
    gps_points: list[GPSPoint],
    fallback_route_points: list[GPSPoint],
    frame_index: int = 0,
) -> GPSPoint:
    nearest_point = get_nearest_gps_point(timestamp_seconds, gps_points)
    if nearest_point is not None:
        return nearest_point

    if not fallback_route_points:
        fallback_route_points = generate_dummy_route_points(max(frame_index + 1, 1))

    return fallback_route_points[min(frame_index, len(fallback_route_points) - 1)]


def gps_points_to_dicts(points: list[GPSPoint]) -> list[dict[str, float | None]]:
    return [asdict(point) for point in points]

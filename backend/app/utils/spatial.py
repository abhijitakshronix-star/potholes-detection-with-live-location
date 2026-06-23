from sqlalchemy import Text

from app.config import get_settings


settings = get_settings()

try:
    from geoalchemy2 import Geometry, WKTElement
except ImportError:  # pragma: no cover - optional dependency
    Geometry = None
    WKTElement = None


def postgis_ready() -> bool:
    return (
        settings.postgis_enabled
        and not settings.database_url.startswith("sqlite")
        and Geometry is not None
        and WKTElement is not None
    )


def get_location_point_column_type():
    if postgis_ready():
        return Geometry(geometry_type="POINT", srid=4326, spatial_index=True)
    return Text()


def build_location_point(latitude: float, longitude: float) -> object:
    point_wkt = f"POINT({longitude} {latitude})"
    if postgis_ready():
        return WKTElement(point_wkt, srid=4326)
    return point_wkt

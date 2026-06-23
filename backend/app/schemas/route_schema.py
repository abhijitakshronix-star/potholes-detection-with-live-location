from pydantic import BaseModel, Field


class RoutePlanWaypoint(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    label: str | None = Field(default=None, max_length=120)


class RoutePlanRequest(BaseModel):
    start: RoutePlanWaypoint
    end: RoutePlanWaypoint


class RouteCoordinate(BaseModel):
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)


class RoutePlanResponse(BaseModel):
    provider: str
    start_label: str
    end_label: str
    distance_meters: float = Field(..., ge=0)
    duration_seconds: float = Field(..., ge=0)
    geometry: list[RouteCoordinate]
    road_names: list[str]

class RouteSearchResult(BaseModel):
    label: str
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    source: str
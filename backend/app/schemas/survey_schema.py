from datetime import datetime

from pydantic import BaseModel, ConfigDict


class SurveyTaskCreate(BaseModel):
    title: str
    description: str | None = None
    surveyor_id: str | None = None


class SurveyRouteUpdate(BaseModel):
    provider: str
    start_label: str
    end_label: str
    distance_meters: float
    duration_seconds: float
    geometry: list[dict[str, float]]
    road_names: list[str] = []


class SurveyUploadResponse(BaseModel):
    survey_run_id: str
    status: str
    message: str


class SurveyRunRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    title: str
    description: str | None = None
    surveyor_id: str | None = None
    video_url: str | None = None
    annotated_video_url: str | None = None
    gps_file_url: str | None = None
    status: str
    total_frames: int
    processed_frames: int
    total_defects: int
    route_geojson: str | None = None
    created_at: datetime


class SurveyRunStatus(BaseModel):
    id: str
    status: str
    total_frames: int
    processed_frames: int
    total_defects: int
    progress_percent: float
    analysis_stage: str
    analysis_message: str
    video_url: str | None = None
    annotated_video_url: str | None = None
    gps_file_url: str | None = None
    route_geojson: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    capture_source: str
    location_source: str
    detector_mode: str
    evidence_classification: str
    official_use_status: str
    provenance_notes: list[str]

from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.repair_schema import RepairTaskRead


class DefectStatusUpdate(BaseModel):
    status: str


class DefectRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    survey_run_id: str
    road_segment_id: str | None = None
    defect_type: str
    confidence: float
    severity: str
    repair_priority: str
    latitude: float
    longitude: float
    frame_number: int
    timestamp_seconds: float
    image_url: str | None = None
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    status: str
    duplicate_group_id: str | None = None
    created_at: datetime
    repair_task: RepairTaskRead | None = None


class ChartDatum(BaseModel):
    label: str
    value: int


class RecentSurveyDatum(BaseModel):
    id: str
    title: str
    status: str
    total_defects: int
    created_at: datetime


class DashboardSummary(BaseModel):
    total_surveys: int
    total_defects: int
    high_priority_defects: int
    repaired_defects: int
    pending_defects: int
    defects_by_type: list[ChartDatum]
    defects_by_severity: list[ChartDatum]
    defects_by_status: list[ChartDatum]
    recent_surveys: list[RecentSurveyDatum]

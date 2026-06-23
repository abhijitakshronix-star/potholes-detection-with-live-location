from pydantic import BaseModel


class InspectionCapabilityRead(BaseModel):
    detector_mode: str
    ready_for_real_detection: bool
    mock_mode_enabled: bool
    model_weights_present: bool
    model_loadable: bool
    model_error: str | None = None
    model_weights_path: str
    supported_classes: list[str]
    model_classes: list[str]
    compatible_model_classes: list[str]
    detection_threshold: float
    road_region_filter_enabled: bool
    road_region_polygon: list[list[float]]
    frame_extraction_interval_seconds: int
    sample_video_path: str
    sample_video_source_url: str
    warnings: list[str]
    guidance: list[str]

class ReportCapabilityRead(BaseModel):
    ai_report_enabled: bool
    provider_mode: str
    model: str | None = None
    privacy_note: str
import json
from typing import TYPE_CHECKING

from app.services.model_service import get_detector_mode


if TYPE_CHECKING:
    from app.models.survey import SurveyRun


CAPTURE_SOURCE_LABELS = {
    "prepared_demo_video": "Prepared demonstration road video",
    "uploaded_road_video": "Uploaded road survey video",
    "uploaded_inspection_image": "Uploaded road inspection image",
    "not_captured": "No capture received",
}

LOCATION_SOURCE_LABELS = {
    "uploaded_gps": "Uploaded device GPS",
    "planned_route_fallback": "Selected-route location fallback",
    "synthetic_location_fallback": "Synthetic demonstration location",
    "not_available": "No location source",
}

DETECTOR_MODE_LABELS = {
    "yolo": "Configured YOLO road-damage model",
    "mock": "Mock demonstration detector",
}


def route_properties(route_geojson: str | None) -> dict:
    if not route_geojson:
        return {}
    try:
        payload = json.loads(route_geojson)
        properties = payload.get("properties", {})
        return properties if isinstance(properties, dict) else {}
    except (json.JSONDecodeError, AttributeError, TypeError):
        return {}


def infer_capture_source(survey: "SurveyRun") -> str:
    properties = route_properties(survey.route_geojson)
    stored_source = properties.get("capture_source")
    if stored_source:
        return str(stored_source)

    video_url = survey.video_url or ""
    if "simulated-live-survey" in video_url or "sample-road-video" in video_url:
        return "prepared_demo_video"
    if "/surveys/images/" in video_url:
        return "uploaded_inspection_image"
    if video_url:
        return "uploaded_road_video"
    return "not_captured"


def infer_location_source(survey: "SurveyRun") -> str:
    properties = route_properties(survey.route_geojson)
    stored_source = properties.get("location_source")
    if stored_source:
        return str(stored_source)
    if survey.gps_file_url:
        return "uploaded_gps"
    if survey.route_geojson:
        return "planned_route_fallback"
    return "not_available"


def classify_evidence(capture_source: str, location_source: str) -> str:
    if capture_source == "prepared_demo_video":
        return "demonstration_evidence"
    if capture_source in {"uploaded_road_video", "uploaded_inspection_image"}:
        if location_source == "uploaded_gps":
            return "field_evidence_candidate"
        if location_source == "planned_route_fallback":
            return "field_media_with_inferred_location"
        return "field_media_without_verified_location"
    return "capture_not_available"


def build_provenance_payload(
    *,
    capture_source: str,
    location_source: str,
    detector_mode: str,
) -> dict:
    evidence_classification = classify_evidence(capture_source, location_source)
    notes = [
        CAPTURE_SOURCE_LABELS.get(capture_source, capture_source.replace("_", " ")),
        LOCATION_SOURCE_LABELS.get(location_source, location_source.replace("_", " ")),
        DETECTOR_MODE_LABELS.get(detector_mode, detector_mode.replace("_", " ")),
    ]

    if capture_source == "prepared_demo_video":
        notes.append("The footage was prepared before this survey task and is for workflow demonstration.")
    if location_source == "planned_route_fallback":
        notes.append("Coordinates are interpolated along the selected route and were not measured by device GPS.")
    if location_source == "synthetic_location_fallback":
        notes.append("Coordinates are synthetic and must not be treated as field location evidence.")
    if detector_mode == "mock":
        notes.append("Defect findings are simulated and are not model inference results.")

    return {
        "capture_source": capture_source,
        "location_source": location_source,
        "detector_mode": detector_mode,
        "evidence_classification": evidence_classification,
        "official_use_status": "engineer_verification_required",
        "provenance_notes": notes,
    }


def build_survey_provenance(survey: "SurveyRun") -> dict:
    properties = route_properties(survey.route_geojson)
    detector_mode = str(properties.get("detector_mode") or get_detector_mode())
    return build_provenance_payload(
        capture_source=infer_capture_source(survey),
        location_source=infer_location_source(survey),
        detector_mode=detector_mode,
    )

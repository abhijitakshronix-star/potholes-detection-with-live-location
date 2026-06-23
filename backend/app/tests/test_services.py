from pathlib import Path
import sys
import types

import pandas as pd

from app.ai.yolo_detector import YOLODetector, clip_bbox, normalize_model_label
from app.services.deduplication_service import deduplicate_detections
from app.services.gps_service import attach_location_to_detection, generate_dummy_route_points, parse_gps_csv
from app.services.road_roi_service import filter_detections_to_road_region
from app.services.severity_service import calculate_severity
from app.services.survey_provenance_service import build_provenance_payload


def test_gps_matching_uses_nearest_row(tmp_path: Path):
    gps_file = tmp_path / "gps.csv"
    pd.DataFrame(
        [
            {"timestamp_seconds": 0, "latitude": 18.5204, "longitude": 73.8567, "speed": 21},
            {"timestamp_seconds": 4, "latitude": 18.5208, "longitude": 73.8572, "speed": 22},
            {"timestamp_seconds": 9, "latitude": 18.5212, "longitude": 73.8578, "speed": 24},
        ]
    ).to_csv(gps_file, index=False)

    gps_points = parse_gps_csv(gps_file)
    matched = attach_location_to_detection(4.9, gps_points=gps_points, fallback_route_points=[], frame_index=0)

    assert matched.timestamp_seconds == 4.0
    assert matched.latitude == 18.5208


def test_severity_calculation_flags_large_pothole_as_high():
    result = calculate_severity(
        defect_type="pothole",
        confidence=0.91,
        bbox=(0, 0, 420, 260),
        frame_width=960,
        frame_height=540,
    )

    assert result["severity"] == "high"
    assert result["repair_priority"] == "urgent"


def test_deduplication_merges_nearby_duplicate_defects():
    detections = [
        {
            "survey_run_id": "survey-1",
            "defect_type": "pothole",
            "confidence": 0.83,
            "severity": "high",
            "repair_priority": "urgent",
            "latitude": 18.5204,
            "longitude": 73.8567,
            "frame_number": 30,
            "timestamp_seconds": 3.0,
            "image_url": "/uploads/demo/a.jpg",
            "bbox_x1": 1,
            "bbox_y1": 1,
            "bbox_x2": 4,
            "bbox_y2": 4,
            "status": "New",
        },
        {
            "survey_run_id": "survey-1",
            "defect_type": "pothole",
            "confidence": 0.88,
            "severity": "high",
            "repair_priority": "urgent",
            "latitude": 18.52042,
            "longitude": 73.85672,
            "frame_number": 60,
            "timestamp_seconds": 7.0,
            "image_url": "/uploads/demo/b.jpg",
            "bbox_x1": 1,
            "bbox_y1": 1,
            "bbox_x2": 4,
            "bbox_y2": 4,
            "status": "New",
        },
    ]

    merged = deduplicate_detections(detections, max_distance_meters=8, max_time_seconds=10)

    assert len(merged) == 1
    assert merged[0]["confidence"] == 0.88
    assert merged[0]["duplicate_group_id"].startswith("dup-")


def test_dummy_route_generation_returns_requested_count():
    points = generate_dummy_route_points(5, base_latitude=18.5204, base_longitude=73.8567)

    assert len(points) == 5
    assert points[0].latitude == 18.5204


def test_road_region_filter_keeps_only_lower_surface_detections():
    detections = [
        {"bbox": [100, 420, 240, 650], "defect_type": "pothole"},
        {"bbox": [120, 40, 280, 160], "defect_type": "pothole"},
    ]

    filtered = filter_detections_to_road_region(
        detections,
        frame_width=1280,
        frame_height=720,
        normalized_polygon=[
            [0.0, 0.38],
            [1.0, 0.38],
            [1.0, 1.0],
            [0.0, 1.0],
        ],
    )

    assert len(filtered) == 1
    assert filtered[0]["bbox"] == [100, 420, 240, 650]


def test_normalize_model_label_maps_rdd_codes_to_supported_name():
    aliases = {
        "d40": "pothole",
        "d00": "longitudinal_crack",
    }

    assert normalize_model_label("D40", aliases) == "pothole"
    assert normalize_model_label("Longitudinal Crack", aliases) == "longitudinal_crack"


def test_clip_bbox_clamps_coordinates_to_frame():
    clipped = clip_bbox([-25, 15, 1405, 760], frame_width=1280, frame_height=720)

    assert clipped == [0.0, 15.0, 1280.0, 720.0]


def test_yolo_detector_describe_reports_alias_compatibility(monkeypatch, tmp_path: Path):
    class FakeYOLO:
        def __init__(self, _: str):
            self.names = {0: "D00", 1: "D40", 2: "car"}

        def predict(self, **_: object):
            return []

    monkeypatch.setitem(sys.modules, "ultralytics", types.SimpleNamespace(YOLO=FakeYOLO))

    detector = YOLODetector(
        model_path=tmp_path / "best.pt",
        supported_classes=["pothole", "longitudinal_crack"],
        class_aliases={
            "d00": "longitudinal_crack",
            "d40": "pothole",
        },
    )

    description = detector.describe()

    assert description["compatible_mappings"] == {
        "D00": "longitudinal_crack",
        "D40": "pothole",
    }
    assert description["unsupported_model_classes"] == ["car"]


def test_prepared_demo_provenance_is_not_classified_as_field_evidence():
    payload = build_provenance_payload(
        capture_source="prepared_demo_video",
        location_source="planned_route_fallback",
        detector_mode="yolo",
    )

    assert payload["evidence_classification"] == "demonstration_evidence"
    assert payload["official_use_status"] == "engineer_verification_required"
    assert any("prepared before this survey task" in note for note in payload["provenance_notes"])
    assert any("not measured by device GPS" in note for note in payload["provenance_notes"])

import json
import logging
from datetime import datetime
from pathlib import Path

from app.config import get_settings
from app.database import SessionLocal
from app.models.defect import Defect
from app.services.frame_broadcast_service import cleanup_survey, finish_survey, publish_frame, register_survey
from app.services.model_service import get_detector_mode, load_model_config, select_detector
from app.services.road_roi_service import filter_detections_to_road_region
from app.models.survey import SurveyRun
from app.services.deduplication_service import deduplicate_detections
from app.services.gps_service import (
    attach_location_to_detection,
    generate_dummy_route_points,
    gps_points_to_dicts,
    parse_gps_csv,
    route_geojson_to_gps_points,
)
from app.services.severity_service import calculate_severity
from app.services.storage_service import ensure_upload_subdirectory
from app.services.video_service import create_annotated_video, extract_frames, get_video_frame_count, prepare_image_frame, stream_frames
from app.services.survey_provenance_service import build_provenance_payload
from app.utils.geo_utils import build_route_geojson
from app.utils.image_utils import annotate_frame, annotate_frame_all_detections
from app.utils.spatial import build_location_point, postgis_ready


logger = logging.getLogger(__name__)
settings = get_settings()


def process_survey_upload(
    survey_id: str,
    video_path: str | None = None,
    gps_file_path: str | None = None,
    image_path: str | None = None,
    capture_source: str | None = None,
) -> None:
    session = SessionLocal()

    try:
        detector = select_detector()
        detector_mode = get_detector_mode()
        model_config = load_model_config()
        road_region_filter_enabled = bool(model_config.get("road_region_filter_enabled", True))
        road_region_polygon = model_config.get("road_region_polygon", [])

        survey = session.get(SurveyRun, survey_id)
        if survey is None:
            logger.warning("Survey %s not found for processing.", survey_id)
            return

        survey.status = "processing"
        survey.start_time = datetime.utcnow()
        session.commit()

        gps_points = parse_gps_csv(Path(gps_file_path)) if gps_file_path else []

        # For videos: estimate total frames now (fast, no extraction yet) so the
        # progress bar is meaningful from the first status poll.
        if image_path:
            frame_source = prepare_image_frame(Path(image_path), survey_id)
            estimated_total = len(frame_source)
        else:
            estimated_total = get_video_frame_count(
                Path(video_path), settings.frame_extraction_interval_seconds
            )
            frame_source = stream_frames(
                Path(video_path), survey_id, settings.frame_extraction_interval_seconds
            )

        planned_route_fallback = route_geojson_to_gps_points(survey.route_geojson, estimated_total)
        fallback_route = planned_route_fallback
        if not fallback_route:
            fallback_route = generate_dummy_route_points(max(estimated_total, 1))
        survey.total_frames = estimated_total
        session.commit()

        evidence_directory = ensure_upload_subdirectory("evidence", survey_id)
        annotated_frames_directory = ensure_upload_subdirectory("annotated_frames", survey_id)
        candidate_detections: list[dict] = []
        per_frame_detections: dict[int, list[dict]] = {}
        register_survey(survey_id)

        for frame_index, frame_item in enumerate(frame_source):
            detections = detector.detect(
                frame_path=frame_item["path"],
                frame_number=int(frame_item["frame_number"]),
                timestamp_seconds=float(frame_item["timestamp_seconds"]),
                frame_width=int(frame_item["frame_width"]),
                frame_height=int(frame_item["frame_height"]),
            )
            if road_region_filter_enabled:
                detections = filter_detections_to_road_region(
                    detections,
                    frame_width=int(frame_item["frame_width"]),
                    frame_height=int(frame_item["frame_height"]),
                    normalized_polygon=road_region_polygon,
                )

            per_frame_detections[frame_index] = detections

            for detection_index, detection in enumerate(detections):
                location = attach_location_to_detection(
                    timestamp_seconds=float(detection["timestamp_seconds"]),
                    gps_points=gps_points,
                    fallback_route_points=fallback_route,
                    frame_index=frame_index,
                )
                severity_payload = calculate_severity(
                    defect_type=str(detection["defect_type"]),
                    confidence=float(detection["confidence"]),
                    bbox=tuple(float(value) for value in detection["bbox"]),
                    frame_width=int(frame_item["frame_width"]),
                    frame_height=int(frame_item["frame_height"]),
                )

                evidence_path = evidence_directory / (
                    f"defect_{frame_index:05d}_{detection_index:02d}.jpg"
                )
                annotate_frame(
                    source_path=Path(frame_item["path"]),
                    destination_path=evidence_path,
                    bbox=tuple(float(value) for value in detection["bbox"]),
                    label=f"{detection['defect_type']} {detection['confidence']:.2f}",
                )

                candidate_detections.append(
                    {
                        "survey_run_id": survey.id,
                        "defect_type": str(detection["defect_type"]),
                        "confidence": float(detection["confidence"]),
                        "severity": str(severity_payload["severity"]),
                        "repair_priority": str(severity_payload["repair_priority"]),
                        "latitude": float(location.latitude),
                        "longitude": float(location.longitude),
                        "frame_number": int(detection["frame_number"]),
                        "timestamp_seconds": float(detection["timestamp_seconds"]),
                        "image_url": f"/uploads/evidence/{survey_id}/{evidence_path.name}",
                        "bbox_x1": float(detection["bbox"][0]),
                        "bbox_y1": float(detection["bbox"][1]),
                        "bbox_x2": float(detection["bbox"][2]),
                        "bbox_y2": float(detection["bbox"][3]),
                        "status": "New",
                    }
                )

            # Annotate the full frame with every detection in it (for the video)
            aframe_path = annotated_frames_directory / f"aframe_{frame_index:05d}.jpg"
            annotate_frame_all_detections(
                source_path=Path(frame_item["path"]),
                destination_path=aframe_path,
                detections=detections,
            )
            try:
                publish_frame(survey_id, aframe_path.read_bytes())
            except Exception:
                pass

            survey.processed_frames = frame_index + 1
            survey.total_frames = frame_index + 1  # keep total in sync as we stream
            survey.total_defects = len(candidate_detections)
            session.commit()

        # Stitch annotated frames into a playable MP4
        annotated_video_path = annotated_frames_directory.parent / f"annotated_{survey_id}.mp4"
        created_video = create_annotated_video(annotated_frames_directory, annotated_video_path)
        annotated_video_url = f"/uploads/annotated_frames/{annotated_video_path.name}" if created_video else None

        merged_detections = deduplicate_detections(
            candidate_detections,
            max_distance_meters=settings.max_duplicate_distance_meters,
            max_time_seconds=settings.max_duplicate_time_seconds,
        )

        for candidate in merged_detections:
            location_point = (
                build_location_point(candidate["latitude"], candidate["longitude"])
                if postgis_ready()
                else None
            )

            session.add(
                Defect(
                    survey_run_id=candidate["survey_run_id"],
                    defect_type=candidate["defect_type"],
                    confidence=candidate["confidence"],
                    severity=candidate["severity"],
                    repair_priority=candidate["repair_priority"],
                    latitude=candidate["latitude"],
                    longitude=candidate["longitude"],
                    location_point=location_point,
                    frame_number=candidate["frame_number"],
                    timestamp_seconds=candidate["timestamp_seconds"],
                    image_url=candidate["image_url"],
                    bbox_x1=candidate["bbox_x1"],
                    bbox_y1=candidate["bbox_y1"],
                    bbox_x2=candidate["bbox_x2"],
                    bbox_y2=candidate["bbox_y2"],
                    status=candidate["status"],
                    duplicate_group_id=candidate["duplicate_group_id"],
                )
            )

        location_source = (
            "uploaded_gps"
            if gps_points
            else "planned_route_fallback"
            if planned_route_fallback
            else "synthetic_location_fallback"
        )
        resolved_capture_source = capture_source or (
            "uploaded_inspection_image" if image_path else "uploaded_road_video"
        )
        provenance = build_provenance_payload(
            capture_source=resolved_capture_source,
            location_source=location_source,
            detector_mode=detector_mode,
        )
        route_payload = gps_points_to_dicts(gps_points) if gps_points else gps_points_to_dicts(fallback_route)
        survey.total_defects = len(merged_detections)
        survey.annotated_video_url = annotated_video_url
        route_feature = build_route_geojson(route_payload)
        if survey.route_geojson:
            try:
                route_feature["properties"] = json.loads(survey.route_geojson).get("properties", {})
            except (json.JSONDecodeError, AttributeError):
                pass
        route_feature["properties"].update(provenance)
        survey.route_geojson = json.dumps(route_feature)
        survey.end_time = datetime.utcnow()
        survey.status = "completed"
        session.commit()
    except Exception as exc:  # noqa: BLE001
        logger.exception("Survey processing failed for %s", survey_id)
        survey = session.get(SurveyRun, survey_id)
        if survey is not None:
            survey.status = "failed"
            survey.end_time = datetime.utcnow()
            session.commit()
        raise exc
    finally:
        finish_survey(survey_id)
        cleanup_survey(survey_id)
        session.close()

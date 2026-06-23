import asyncio
import json
from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models.survey import SurveyRun
from app.schemas.survey_schema import (
    SurveyRouteUpdate,
    SurveyRunRead,
    SurveyRunStatus,
    SurveyTaskCreate,
    SurveyUploadResponse,
)
from app.services.detection_service import process_survey_upload
from app.services.frame_broadcast_service import get_next_frame, register_survey as register_broadcast_survey
from app.services.storage_service import copy_local_file, save_upload_file
from app.services.survey_provenance_service import build_survey_provenance


router = APIRouter(prefix="/surveys", tags=["surveys"])


def queue_survey_processing(
    background_tasks: BackgroundTasks,
    survey_id: str,
    video_path: str | None,
    gps_file_path: str | None,
    image_path: str | None,
    capture_source: str,
) -> None:
    background_tasks.add_task(
        process_survey_upload,
        survey_id,
        video_path,
        gps_file_path,
        image_path,
        capture_source,
    )


def _require_survey(db: Session, survey_id: str) -> SurveyRun:
    survey = db.get(SurveyRun, survey_id)
    if survey is None:
        raise HTTPException(status_code=404, detail="Survey task not found.")
    return survey


def _analysis_status_payload(survey: SurveyRun) -> SurveyRunStatus:
    total_frames = max(survey.total_frames, 0)
    processed_frames = max(survey.processed_frames, 0)
    progress_percent = (
        min(100.0, round((processed_frames / total_frames) * 100, 1))
        if total_frames
        else (100.0 if survey.status == "completed" else 0.0)
    )
    normalized_status = survey.status.lower()
    provenance = build_survey_provenance(survey)

    if normalized_status == "failed":
        analysis_stage = "failed"
        analysis_message = "AI road inspection failed. Check the backend logs and uploaded media."
    elif normalized_status == "completed":
        analysis_stage = "completed"
        analysis_message = "AI road inspection is complete. Findings are ready for engineer review."
    elif normalized_status in {"draft", "ready_for_capture"}:
        analysis_stage = "waiting_for_capture"
        analysis_message = "Survey task is ready. Start live capture or upload road footage to begin AI analysis."
    elif total_frames == 0:
        analysis_stage = "extracting_frames"
        analysis_message = "Backend is extracting road frames from the uploaded capture."
    elif processed_frames < total_frames:
        analysis_stage = "running_ai_model"
        detector_label = "YOLO detector" if provenance["detector_mode"] == "yolo" else "mock detector"
        analysis_message = f"The {detector_label} is scanning extracted road frames and matching findings to the route."
    else:
        analysis_stage = "finalizing_results"
        analysis_message = "Frame scanning is complete. Backend is merging duplicates and preparing final defects."

    return SurveyRunStatus(
        id=survey.id,
        status=survey.status,
        total_frames=survey.total_frames,
        processed_frames=survey.processed_frames,
        total_defects=survey.total_defects,
        progress_percent=progress_percent,
        analysis_stage=analysis_stage,
        analysis_message=analysis_message,
        video_url=survey.video_url,
        annotated_video_url=survey.annotated_video_url,
        gps_file_url=survey.gps_file_url,
        route_geojson=survey.route_geojson,
        start_time=survey.start_time,
        end_time=survey.end_time,
        **provenance,
    )


def _queue_existing_survey(
    survey: SurveyRun,
    db: Session,
    background_tasks: BackgroundTasks,
    video_path: str | None,
    video_url: str | None,
    gps_path: str | None,
    gps_url: str | None,
    image_path: str | None,
    image_url: str | None,
    capture_source: str,
) -> SurveyUploadResponse:
    survey.video_url = video_url or image_url
    survey.gps_file_url = gps_url
    survey.status = "processing"
    survey.start_time = datetime.utcnow()
    survey.end_time = None
    survey.total_frames = 0
    survey.processed_frames = 0
    survey.total_defects = 0
    db.commit()

    # Pre-register the frame queue BEFORE the background task starts so that
    # a WebSocket client connecting immediately after this response finds a
    # live queue instead of None (which would close the stream prematurely).
    register_broadcast_survey(survey.id)

    queue_survey_processing(
        background_tasks,
        survey.id,
        video_path,
        gps_path,
        image_path,
        capture_source,
    )
    return SurveyUploadResponse(
        survey_run_id=survey.id,
        status=survey.status,
        message="Survey capture accepted and AI road analysis started.",
    )


@router.post("/tasks", response_model=SurveyRunRead, status_code=status.HTTP_201_CREATED)
def create_survey_task(payload: SurveyTaskCreate, db: Session = Depends(get_db)) -> SurveyRun:
    survey = SurveyRun(
        title=payload.title.strip(),
        description=payload.description,
        surveyor_id=payload.surveyor_id,
        status="draft",
    )
    if not survey.title:
        raise HTTPException(status_code=400, detail="Survey task title is required.")
    db.add(survey)
    db.commit()
    db.refresh(survey)
    return survey


@router.patch("/{survey_id}/route", response_model=SurveyRunRead)
def save_survey_route(
    survey_id: str,
    payload: SurveyRouteUpdate,
    db: Session = Depends(get_db),
) -> SurveyRun:
    survey = _require_survey(db, survey_id)
    coordinates = [
        [point["longitude"], point["latitude"]]
        for point in payload.geometry
        if "latitude" in point and "longitude" in point
    ]
    if len(coordinates) < 2:
        raise HTTPException(status_code=400, detail="The survey route needs at least two map points.")

    survey.route_geojson = json.dumps(
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": coordinates},
            "properties": {
                "provider": payload.provider,
                "start_label": payload.start_label,
                "end_label": payload.end_label,
                "distance_meters": payload.distance_meters,
                "duration_seconds": payload.duration_seconds,
                "road_names": payload.road_names,
            },
        }
    )
    if survey.status == "draft":
        survey.status = "ready_for_capture"
    db.commit()
    db.refresh(survey)
    return survey


@router.post("/{survey_id}/capture/upload", response_model=SurveyUploadResponse, status_code=status.HTTP_202_ACCEPTED)
def upload_task_capture(
    survey_id: str,
    background_tasks: BackgroundTasks,
    video: UploadFile | None = File(default=None),
    image: UploadFile | None = File(default=None),
    gps_file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
) -> SurveyUploadResponse:
    if video is None and image is None:
        raise HTTPException(status_code=400, detail="Upload a road video or inspection image.")

    survey = _require_survey(db, survey_id)
    video_path = video_url = None
    image_path = image_url = None
    gps_path = gps_url = None
    if video is not None:
        video_path, video_url = save_upload_file(video, "surveys", "videos")
    if image is not None:
        image_path, image_url = save_upload_file(image, "surveys", "images")
    if gps_file is not None:
        gps_path, gps_url = save_upload_file(gps_file, "surveys", "gps")

    return _queue_existing_survey(
        survey,
        db,
        background_tasks,
        str(video_path) if video_path else None,
        video_url,
        str(gps_path) if gps_path else None,
        gps_url,
        str(image_path) if image_path else None,
        image_url,
        "uploaded_road_video" if video_path else "uploaded_inspection_image",
    )


@router.post("/{survey_id}/capture/simulate", response_model=SurveyUploadResponse, status_code=status.HTTP_202_ACCEPTED)
def start_simulated_capture(
    survey_id: str,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> SurveyUploadResponse:
    survey = _require_survey(db, survey_id)
    settings = get_settings()
    if not settings.sample_video_path.exists():
        raise HTTPException(status_code=404, detail="The simulated survey video is not available.")

    video_path, video_url = copy_local_file(
        settings.sample_video_path,
        "surveys",
        "videos",
        prefix="simulated-live-survey",
    )
    return _queue_existing_survey(
        survey,
        db,
        background_tasks,
        str(video_path),
        video_url,
        None,
        None,
        None,
        None,
        "prepared_demo_video",
    )


@router.post("/upload", response_model=SurveyUploadResponse, status_code=status.HTTP_202_ACCEPTED)
def upload_survey(
    background_tasks: BackgroundTasks,
    title: str = Form(...),
    description: str | None = Form(default=None),
    surveyor_id: str | None = Form(default=None),
    video: UploadFile | None = File(default=None),
    image: UploadFile | None = File(default=None),
    gps_file: UploadFile | None = File(default=None),
    db: Session = Depends(get_db),
) -> SurveyUploadResponse:
    if video is None and image is None:
        raise HTTPException(status_code=400, detail="Either a video file or image file is required.")

    survey = SurveyRun(title=title, description=description, surveyor_id=surveyor_id, status="draft")
    db.add(survey)
    db.commit()
    db.refresh(survey)

    video_path = video_url = None
    image_path = image_url = None
    gps_path = gps_url = None
    if video is not None:
        video_path, video_url = save_upload_file(video, "surveys", "videos")
    if image is not None:
        image_path, image_url = save_upload_file(image, "surveys", "images")
    if gps_file is not None:
        gps_path, gps_url = save_upload_file(gps_file, "surveys", "gps")

    return _queue_existing_survey(
        survey,
        db,
        background_tasks,
        str(video_path) if video_path else None,
        video_url,
        str(gps_path) if gps_path else None,
        gps_url,
        str(image_path) if image_path else None,
        image_url,
        "uploaded_road_video" if video_path else "uploaded_inspection_image",
    )


@router.get("", response_model=list[SurveyRunRead])
def list_surveys(db: Session = Depends(get_db)) -> list[SurveyRun]:
    return list(db.scalars(select(SurveyRun).order_by(SurveyRun.created_at.desc())))


@router.get("/{survey_id}", response_model=SurveyRunRead)
def get_survey(survey_id: str, db: Session = Depends(get_db)) -> SurveyRun:
    return _require_survey(db, survey_id)


@router.get("/{survey_id}/status", response_model=SurveyRunStatus)
def get_survey_status(survey_id: str, db: Session = Depends(get_db)) -> SurveyRunStatus:
    survey = _require_survey(db, survey_id)
    return _analysis_status_payload(survey)


@router.websocket("/{survey_id}/live-frames")
async def live_frames_websocket(websocket: WebSocket, survey_id: str) -> None:
    """Stream annotated JPEG frames to the browser as the AI detection runs."""
    await websocket.accept()
    loop = asyncio.get_event_loop()
    try:
        while True:
            frame = await loop.run_in_executor(None, get_next_frame, survey_id, 5.0)
            if frame is None:
                # Sentinel: detection finished — send explicit close so client knows
                await websocket.close(code=1000)
                break
            if frame:
                await websocket.send_bytes(frame)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass

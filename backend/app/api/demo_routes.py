from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.survey import SurveyRun
from app.schemas.demo_schema import DemoSeedRequest, DemoSeedResponse, SampleVideoDemoResponse
from app.services.detection_service import process_survey_upload
from app.services.demo_service import seed_demo_data
from app.services.storage_service import copy_local_file
from app.config import get_settings


router = APIRouter(prefix="/demo", tags=["demo"])


@router.post("/seed", response_model=DemoSeedResponse)
def seed_demo(payload: DemoSeedRequest, db: Session = Depends(get_db)) -> DemoSeedResponse:
    result = seed_demo_data(db, include_reports=payload.include_reports)
    return DemoSeedResponse(**result)


@router.post("/sample-video", response_model=SampleVideoDemoResponse, status_code=status.HTTP_202_ACCEPTED)
def run_sample_video_demo(
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
) -> SampleVideoDemoResponse:
    settings = get_settings()
    source_path = settings.sample_video_path

    if not source_path.exists():
        raise HTTPException(
            status_code=404,
            detail=(
                "Sample road video was not found. Download it to "
                f"{source_path} and try again."
            ),
        )

    video_path, video_url = copy_local_file(source_path, "surveys", "videos", prefix="sample-road-video")

    survey = SurveyRun(
        title="Downloaded Road Video Demo",
        description=(
            "Sample road-driving clip queued for survey playback, detection review, and map validation."
        ),
        video_url=video_url,
        status="processing",
        start_time=datetime.utcnow(),
    )
    db.add(survey)
    db.commit()
    db.refresh(survey)

    background_tasks.add_task(
        process_survey_upload,
        survey.id,
        str(video_path),
        None,
        None,
        "prepared_demo_video",
    )

    return SampleVideoDemoResponse(
        survey_run_id=survey.id,
        status=survey.status,
        message=(
            "Sample road video copied into uploads and queued for processing. "
            f"Source page: {settings.sample_video_source_url}"
        ),
    )

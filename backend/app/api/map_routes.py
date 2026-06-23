from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.defect import Defect
from app.utils.geo_utils import build_feature_collection


router = APIRouter(prefix="/map", tags=["map"])


@router.get("/defects")
def get_map_defects(
    survey_id: str | None = None,
    defect_type: str | None = None,
    severity: str | None = None,
    status: str | None = None,
    ward: str | None = None,
    db: Session = Depends(get_db),
) -> dict:
    query = select(Defect).options(selectinload(Defect.road_segment))
    if survey_id:
        query = query.where(Defect.survey_run_id == survey_id)
    if defect_type:
        query = query.where(Defect.defect_type == defect_type)
    if severity:
        query = query.where(Defect.severity == severity)
    if status:
        query = query.where(Defect.status == status)

    defects = list(db.scalars(query))
    features = []

    for defect in defects:
        if ward and (defect.road_segment is None or defect.road_segment.ward != ward):
            continue

        features.append(
            {
                "type": "Feature",
                "geometry": {
                    "type": "Point",
                    "coordinates": [defect.longitude, defect.latitude],
                },
                "properties": {
                    "id": defect.id,
                    "survey_run_id": defect.survey_run_id,
                    "defect_type": defect.defect_type,
                    "confidence": defect.confidence,
                    "severity": defect.severity,
                    "repair_priority": defect.repair_priority,
                    "status": defect.status,
                    "image_url": defect.image_url,
                    "frame_number": defect.frame_number,
                    "timestamp_seconds": defect.timestamp_seconds,
                    "duplicate_group_id": defect.duplicate_group_id,
                    "ward": defect.road_segment.ward if defect.road_segment else None,
                    "road_name": defect.road_segment.road_name if defect.road_segment else None,
                },
            }
        )

    return build_feature_collection(features)

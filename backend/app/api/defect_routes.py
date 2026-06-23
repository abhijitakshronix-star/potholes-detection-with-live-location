from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models.defect import Defect
from app.schemas.defect_schema import DefectRead, DefectStatusUpdate


router = APIRouter(prefix="", tags=["defects"])


@router.get("/defects", response_model=list[DefectRead])
def list_defects(
    survey_id: str | None = None,
    defect_type: str | None = None,
    severity: str | None = None,
    status: str | None = None,
    search: str | None = None,
    db: Session = Depends(get_db),
) -> list[Defect]:
    query = select(Defect).options(selectinload(Defect.repair_task)).order_by(Defect.created_at.desc())
    if survey_id:
        query = query.where(Defect.survey_run_id == survey_id)
    if defect_type:
        query = query.where(Defect.defect_type == defect_type)
    if severity:
        query = query.where(Defect.severity == severity)
    if status:
        query = query.where(Defect.status == status)
    if search:
        pattern = f"%{search}%"
        query = query.where(or_(Defect.defect_type.ilike(pattern), Defect.duplicate_group_id.ilike(pattern)))
    return list(db.scalars(query))


@router.get("/defects/{defect_id}", response_model=DefectRead)
def get_defect(defect_id: str, db: Session = Depends(get_db)) -> Defect:
    defect = db.scalar(select(Defect).options(selectinload(Defect.repair_task)).where(Defect.id == defect_id))
    if defect is None:
        raise HTTPException(status_code=404, detail="Defect not found.")
    return defect


@router.get("/surveys/{survey_id}/defects", response_model=list[DefectRead])
def get_survey_defects(survey_id: str, db: Session = Depends(get_db)) -> list[Defect]:
    return list(
        db.scalars(
            select(Defect)
            .options(selectinload(Defect.repair_task))
            .where(Defect.survey_run_id == survey_id)
            .order_by(Defect.created_at.desc())
        )
    )


@router.patch("/defects/{defect_id}/status", response_model=DefectRead)
def update_defect_status(
    defect_id: str,
    payload: DefectStatusUpdate,
    db: Session = Depends(get_db),
) -> Defect:
    defect = db.scalar(select(Defect).options(selectinload(Defect.repair_task)).where(Defect.id == defect_id))
    if defect is None:
        raise HTTPException(status_code=404, detail="Defect not found.")

    defect.status = payload.status
    db.commit()
    db.refresh(defect)
    return defect

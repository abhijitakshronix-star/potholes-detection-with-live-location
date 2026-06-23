from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.defect import Defect
from app.models.survey import SurveyRun
from app.schemas.defect_schema import ChartDatum, DashboardSummary, RecentSurveyDatum


router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _group_counts(db: Session, column) -> list[ChartDatum]:
    rows = db.execute(select(column, func.count()).group_by(column)).all()
    return [ChartDatum(label=str(label), value=int(value)) for label, value in rows]


@router.get("/summary", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummary:
    total_surveys = db.scalar(select(func.count()).select_from(SurveyRun)) or 0
    total_defects = db.scalar(select(func.count()).select_from(Defect)) or 0
    high_priority_defects = db.scalar(
        select(func.count()).select_from(Defect).where(Defect.repair_priority.in_(["urgent", "high"]))
    ) or 0
    repaired_defects = db.scalar(
        select(func.count()).select_from(Defect).where(Defect.status.in_(["Repaired", "Closed"]))
    ) or 0
    pending_defects = db.scalar(
        select(func.count()).select_from(Defect).where(Defect.status.not_in(["Repaired", "Closed"]))
    ) or 0

    recent_surveys = [
        RecentSurveyDatum(
            id=survey.id,
            title=survey.title,
            status=survey.status,
            total_defects=survey.total_defects,
            created_at=survey.created_at,
        )
        for survey in db.scalars(select(SurveyRun).order_by(SurveyRun.created_at.desc()).limit(5))
    ]

    return DashboardSummary(
        total_surveys=int(total_surveys),
        total_defects=int(total_defects),
        high_priority_defects=int(high_priority_defects),
        repaired_defects=int(repaired_defects),
        pending_defects=int(pending_defects),
        defects_by_type=_group_counts(db, Defect.defect_type),
        defects_by_severity=_group_counts(db, Defect.severity),
        defects_by_status=_group_counts(db, Defect.status),
        recent_surveys=recent_surveys,
    )

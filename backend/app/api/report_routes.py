from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.report import Report
from app.schemas.report_schema import GenerateReportRequest, ReportRead
from app.services.report_service import generate_report_artifacts
from app.services.storage_service import resolve_local_path_from_url


router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/{survey_id}/generate", response_model=ReportRead)
def generate_report(
    survey_id: str,
    payload: GenerateReportRequest,
    db: Session = Depends(get_db),
) -> Report:
    try:
        return generate_report_artifacts(db, survey_id, payload.generated_by)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/{report_id}/download")
def download_report(
    report_id: str,
    format: str = "pdf",
    db: Session = Depends(get_db),
) -> FileResponse:
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found.")

    normalized_format = format.lower()
    artifact_map = {
        "pdf": (report.pdf_url, "application/pdf"),
        "csv": (report.csv_url, "text/csv"),
        "xlsx": (
            report.xlsx_url,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ),
    }
    if normalized_format not in artifact_map:
        raise HTTPException(status_code=400, detail="Supported formats are pdf, csv, and xlsx.")

    url, media_type = artifact_map[normalized_format]
    path = resolve_local_path_from_url(url)
    if path is None or not path.exists():
        raise HTTPException(status_code=404, detail="Requested report artifact not found.")

    return FileResponse(path=path, media_type=media_type, filename=path.name)


@router.get("/{survey_id}", response_model=list[ReportRead])
def list_reports_for_survey(survey_id: str, db: Session = Depends(get_db)) -> list[Report]:
    return list(db.scalars(select(Report).where(Report.survey_run_id == survey_id).order_by(Report.created_at.desc())))

from datetime import datetime
from io import BytesIO

import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Image, PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.defect import Defect
from app.models.report import Report
from app.models.survey import SurveyRun
from app.services.ai_report_service import generate_report_sections
from app.services.storage_service import build_report_path, resolve_local_path_from_url
from app.services.survey_provenance_service import build_survey_provenance


EXPORT_COLUMNS = [
    "defect_id",
    "survey_run_id",
    "defect_type",
    "confidence",
    "severity",
    "repair_priority",
    "latitude",
    "longitude",
    "frame_number",
    "timestamp_seconds",
    "status",
    "image_url",
    "created_at",
    "capture_source",
    "location_source",
    "detector_mode",
    "evidence_classification",
    "official_use_status",
]


def _defect_rows(defects: list[Defect], provenance: dict) -> list[dict]:
    return [
        {
            "defect_id": defect.id,
            "survey_run_id": defect.survey_run_id,
            "defect_type": defect.defect_type,
            "confidence": defect.confidence,
            "severity": defect.severity,
            "repair_priority": defect.repair_priority,
            "latitude": defect.latitude,
            "longitude": defect.longitude,
            "frame_number": defect.frame_number,
            "timestamp_seconds": defect.timestamp_seconds,
            "status": defect.status,
            "image_url": defect.image_url,
            "created_at": defect.created_at.isoformat(),
            "capture_source": provenance["capture_source"],
            "location_source": provenance["location_source"],
            "detector_mode": provenance["detector_mode"],
            "evidence_classification": provenance["evidence_classification"],
            "official_use_status": provenance["official_use_status"],
        }
        for defect in defects
    ]


def _build_summary_tables(defects: list[Defect]) -> tuple[list[list[str]], list[list[str]], list[list[str]]]:
    by_type: dict[str, int] = {}
    by_severity: dict[str, int] = {}
    by_status: dict[str, int] = {}

    for defect in defects:
        by_type[defect.defect_type] = by_type.get(defect.defect_type, 0) + 1
        by_severity[defect.severity] = by_severity.get(defect.severity, 0) + 1
        by_status[defect.status] = by_status.get(defect.status, 0) + 1

    type_rows = [["Defect Type", "Count"], *[[key, str(value)] for key, value in sorted(by_type.items())]]
    severity_rows = [["Severity", "Count"], *[[key, str(value)] for key, value in sorted(by_severity.items())]]
    status_rows = [["Status", "Count"], *[[key, str(value)] for key, value in sorted(by_status.items())]]
    return type_rows, severity_rows, status_rows


def _styled_table(data: list[list[str]], widths: list[int] | None = None) -> Table:
    table = Table(data, colWidths=widths)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#24313d")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#d8dee4")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f6f7f9")]),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    return table


def _chunk_rows(rows: list[list[str]], page_size: int) -> list[list[list[str]]]:
    if len(rows) <= 1:
        return [rows]
    chunks: list[list[list[str]]] = []
    for start in range(1, len(rows), page_size):
        chunks.append([rows[0], *rows[start : start + page_size]])
    return chunks


def _build_pdf_bytes(
    survey: SurveyRun,
    defects: list[Defect],
    report_sections: dict,
    provenance: dict,
) -> bytes:
    buffer = BytesIO()
    document = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=32, leftMargin=32, topMargin=32, bottomMargin=32)
    styles = getSampleStyleSheet()
    story = []

    high_count = len([defect for defect in defects if defect.severity == "high"])
    medium_count = len([defect for defect in defects if defect.severity == "medium"])
    low_count = len([defect for defect in defects if defect.severity == "low"])

    story.append(Paragraph("RoadWatch AI", styles["Title"]))
    story.append(Paragraph(survey.title, styles["Heading2"]))
    story.append(Paragraph(f"Survey date: {survey.created_at:%Y-%m-%d %H:%M}", styles["BodyText"]))
    story.append(Paragraph(f"Generated date: {datetime.utcnow():%Y-%m-%d %H:%M}", styles["BodyText"]))
    story.append(Paragraph("Generated road inspection report for municipal operations review.", styles["BodyText"]))
    story.append(Spacer(1, 12))
    story.append(Paragraph("Recommendation snapshot", styles["Heading3"]))
    story.append(Paragraph(str(report_sections["summary"]), styles["BodyText"]))
    story.append(Spacer(1, 18))

    story.append(Paragraph("Evidence Provenance", styles["Heading2"]))
    story.append(
        _styled_table(
            [
                ["Evidence field", "Recorded source"],
                ["Capture", provenance["capture_source"].replace("_", " ").title()],
                ["Location", provenance["location_source"].replace("_", " ").title()],
                ["Detector", provenance["detector_mode"].upper()],
                ["Classification", provenance["evidence_classification"].replace("_", " ").title()],
                ["Decision status", provenance["official_use_status"].replace("_", " ").title()],
            ],
            widths=[130, 340],
        )
    )
    story.append(Spacer(1, 8))
    for note in provenance["provenance_notes"]:
        story.append(Paragraph(f"- {note}", styles["BodyText"]))
    story.append(Spacer(1, 18))

    story.append(Paragraph("Executive Summary", styles["Heading2"]))
    story.append(
        Paragraph(
            f"Frames processed: {survey.processed_frames} | Total defects: {len(defects)} | "
            f"High: {high_count} | Medium: {medium_count} | Low: {low_count}",
            styles["BodyText"],
        )
    )
    story.append(Spacer(1, 12))

    type_rows, severity_rows, status_rows = _build_summary_tables(defects)
    story.append(Paragraph("Defect Summary", styles["Heading2"]))
    story.append(_styled_table(type_rows, widths=[220, 80]))
    story.append(Spacer(1, 10))
    story.append(_styled_table(severity_rows, widths=[220, 80]))
    story.append(Spacer(1, 10))
    story.append(_styled_table(status_rows, widths=[220, 80]))
    story.append(Spacer(1, 14))

    story.append(Paragraph("Top Priority Repairs", styles["Heading2"]))
    urgent_defects = [defect for defect in defects if defect.repair_priority in {"urgent", "high"}][:5]
    if urgent_defects:
        for defect in urgent_defects:
            story.append(
                Paragraph(
                    (
                        f"{defect.defect_type} at {defect.latitude:.6f}, {defect.longitude:.6f} "
                        f"| Severity: {defect.severity} | Status: {defect.status}"
                    ),
                    styles["BodyText"],
                )
            )
            image_path = resolve_local_path_from_url(defect.image_url)
            if image_path and image_path.exists():
                story.append(Image(str(image_path), width=220, height=140))
            story.append(Spacer(1, 8))
    else:
        story.append(Paragraph("No urgent defects available.", styles["BodyText"]))
    story.append(Spacer(1, 14))
    story.append(PageBreak())

    story.append(Paragraph("Detailed Defect Table", styles["Heading2"]))
    detail_rows = [["ID", "Type", "Conf", "Severity", "Latitude", "Longitude", "Status"]]
    for defect in defects:
        detail_rows.append(
            [
                defect.id[:8],
                defect.defect_type,
                f"{defect.confidence:.2f}",
                defect.severity,
                f"{defect.latitude:.5f}",
                f"{defect.longitude:.5f}",
                defect.status,
            ]
        )
    detail_chunks = _chunk_rows(detail_rows, page_size=18)
    for chunk_index, chunk in enumerate(detail_chunks):
        story.append(_styled_table(chunk, widths=[60, 100, 45, 60, 85, 85, 70]))
        story.append(Spacer(1, 12))
        if chunk_index < len(detail_chunks) - 1:
            story.append(PageBreak())

    story.append(Paragraph("Image Evidence", styles["Heading2"]))
    evidence_defects = [defect for defect in defects if defect.image_url][:6]
    if evidence_defects:
        for defect in evidence_defects:
            image_path = resolve_local_path_from_url(defect.image_url)
            story.append(
                Paragraph(
                    (
                        f"{defect.defect_type} | Priority: {defect.repair_priority} | "
                        f"Lat/Lng: {defect.latitude:.6f}, {defect.longitude:.6f}"
                    ),
                    styles["BodyText"],
                )
            )
            if image_path and image_path.exists():
                story.append(Image(str(image_path), width=220, height=140))
            story.append(Spacer(1, 10))
    else:
        story.append(Paragraph("No image evidence available for this survey.", styles["BodyText"]))
    story.append(Spacer(1, 12))

    story.append(Paragraph("AI-Assisted Recommendations", styles["Heading2"]))
    for recommendation in report_sections["recommendations"]:
        story.append(Paragraph(f"- {recommendation}", styles["BodyText"]))
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            "Decision note: AI-generated narrative is advisory and requires verification by an authorized road engineer.",
            styles["BodyText"],
        )
    )

    document.build(story)
    return buffer.getvalue()


def generate_report_artifacts(session: Session, survey_id: str, generated_by: str | None = None) -> Report:
    survey = session.get(SurveyRun, survey_id)
    if survey is None:
        raise ValueError("Survey not found.")

    defects = list(
        session.scalars(
            select(Defect).where(Defect.survey_run_id == survey_id).order_by(Defect.created_at.desc())
        )
    )
    provenance = build_survey_provenance(survey)
    rows = _defect_rows(defects, provenance)
    report_sections = generate_report_sections(survey, defects, provenance)
    dataframe = pd.DataFrame(rows, columns=EXPORT_COLUMNS)

    pdf_path, pdf_url = build_report_path(f"{survey_id}_inspection_report.pdf", survey_id)
    csv_path, csv_url = build_report_path(f"{survey_id}_inspection_export.csv", survey_id)
    xlsx_path, xlsx_url = build_report_path(f"{survey_id}_inspection_export.xlsx", survey_id)

    pdf_path.write_bytes(_build_pdf_bytes(survey, defects, report_sections, provenance))
    dataframe.to_csv(csv_path, index=False)
    dataframe.to_excel(xlsx_path, index=False)

    report = Report(
        survey_run_id=survey_id,
        report_type=("ai_road_inspection" if report_sections["source"] == "external AI API" else "road_inspection"),
        pdf_url=pdf_url,
        csv_url=csv_url,
        xlsx_url=xlsx_url,
        generated_by=generated_by or "system",
    )
    session.add(report)
    session.commit()
    session.refresh(report)
    return report

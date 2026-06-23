from datetime import datetime

from pydantic import BaseModel, ConfigDict


class GenerateReportRequest(BaseModel):
    generated_by: str | None = "system"


class ReportRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    survey_run_id: str
    report_type: str
    pdf_url: str | None = None
    csv_url: str | None = None
    xlsx_url: str | None = None
    generated_by: str | None = None
    created_at: datetime

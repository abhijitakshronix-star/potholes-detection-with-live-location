from datetime import datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Report(Base):
    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    survey_run_id: Mapped[str] = mapped_column(ForeignKey("survey_runs.id"), index=True)
    report_type: Mapped[str] = mapped_column(String(32))
    pdf_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    csv_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    xlsx_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    generated_by: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    survey_run = relationship("SurveyRun", back_populates="reports")

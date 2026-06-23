from datetime import datetime
from uuid import uuid4

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class SurveyRun(Base):
    __tablename__ = "survey_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    surveyor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    video_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    annotated_video_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    gps_file_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    status: Mapped[str] = mapped_column(String(64), default="queued", index=True)
    start_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    end_time: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    total_frames: Mapped[int] = mapped_column(Integer, default=0)
    processed_frames: Mapped[int] = mapped_column(Integer, default=0)
    total_defects: Mapped[int] = mapped_column(Integer, default=0)
    route_geojson: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    surveyor = relationship("User", back_populates="survey_runs")
    defects = relationship("Defect", back_populates="survey_run", cascade="all, delete-orphan")
    reports = relationship("Report", back_populates="survey_run", cascade="all, delete-orphan")

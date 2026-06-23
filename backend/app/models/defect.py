from datetime import datetime
from uuid import uuid4

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.utils.spatial import get_location_point_column_type


class Defect(Base):
    __tablename__ = "defects"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid4()))
    survey_run_id: Mapped[str] = mapped_column(ForeignKey("survey_runs.id"), index=True)
    road_segment_id: Mapped[str | None] = mapped_column(ForeignKey("road_segments.id"), nullable=True)
    defect_type: Mapped[str] = mapped_column(String(64), index=True)
    confidence: Mapped[float] = mapped_column(Float)
    severity: Mapped[str] = mapped_column(String(32), index=True)
    repair_priority: Mapped[str] = mapped_column(String(32), default="low", index=True)
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    location_point: Mapped[object | None] = mapped_column(
        get_location_point_column_type(),
        nullable=True,
    )
    frame_number: Mapped[int] = mapped_column(Integer)
    timestamp_seconds: Mapped[float] = mapped_column(Float)
    image_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    bbox_x1: Mapped[float] = mapped_column(Float)
    bbox_y1: Mapped[float] = mapped_column(Float)
    bbox_x2: Mapped[float] = mapped_column(Float)
    bbox_y2: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(64), default="New", index=True)
    duplicate_group_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

    survey_run = relationship("SurveyRun", back_populates="defects")
    road_segment = relationship("RoadSegment", back_populates="defects")
    repair_task = relationship("RepairTask", back_populates="defect", uselist=False)

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class RepairTaskCreate(BaseModel):
    defect_id: str
    assigned_to: str | None = None
    contractor_name: str | None = None
    priority: str = "medium"
    due_date: date | None = None
    status: str = "New"
    before_image_url: str | None = None
    after_image_url: str | None = None
    remarks: str | None = None


class RepairTaskUpdate(BaseModel):
    assigned_to: str | None = None
    contractor_name: str | None = None
    priority: str | None = None
    due_date: date | None = None
    status: str | None = None
    before_image_url: str | None = None
    after_image_url: str | None = None
    remarks: str | None = None


class RepairTaskRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    defect_id: str
    assigned_to: str | None = None
    contractor_name: str | None = None
    priority: str
    due_date: date | None = None
    status: str
    before_image_url: str | None = None
    after_image_url: str | None = None
    remarks: str | None = None
    created_at: datetime
    updated_at: datetime

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.defect import Defect
from app.models.repair_task import RepairTask
from app.schemas.repair_schema import RepairTaskCreate, RepairTaskRead, RepairTaskUpdate
from app.services.storage_service import save_upload_file


router = APIRouter(prefix="/repair-tasks", tags=["repair-tasks"])


@router.post("", response_model=RepairTaskRead)
def create_repair_task(payload: RepairTaskCreate, db: Session = Depends(get_db)) -> RepairTask:
    defect = db.get(Defect, payload.defect_id)
    if defect is None:
        raise HTTPException(status_code=404, detail="Defect not found.")

    task = RepairTask(**payload.model_dump())
    db.add(task)
    defect.status = payload.status
    db.commit()
    db.refresh(task)
    return task


@router.get("", response_model=list[RepairTaskRead])
def list_repair_tasks(
    status: str | None = None,
    priority: str | None = None,
    assigned_to: str | None = None,
    db: Session = Depends(get_db),
) -> list[RepairTask]:
    query = select(RepairTask).order_by(RepairTask.updated_at.desc())
    if status:
        query = query.where(RepairTask.status == status)
    if priority:
        query = query.where(RepairTask.priority == priority)
    if assigned_to:
        query = query.where(RepairTask.assigned_to == assigned_to)
    return list(db.scalars(query))


@router.patch("/{task_id}", response_model=RepairTaskRead)
def update_repair_task(
    task_id: str,
    payload: RepairTaskUpdate,
    db: Session = Depends(get_db),
) -> RepairTask:
    task = db.get(RepairTask, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Repair task not found.")

    updates = payload.model_dump(exclude_unset=True)
    for key, value in updates.items():
        setattr(task, key, value)

    if task.defect is not None and payload.status is not None:
        task.defect.status = payload.status

    db.commit()
    db.refresh(task)
    return task


@router.post("/{task_id}/images", response_model=RepairTaskRead)
def upload_repair_task_image(
    task_id: str,
    kind: str,
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
) -> RepairTask:
    task = db.get(RepairTask, task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Repair task not found.")

    if kind not in {"before", "after"}:
        raise HTTPException(status_code=400, detail="Image kind must be either 'before' or 'after'.")

    _, image_url = save_upload_file(image, "repairs", task_id, kind)
    if kind == "before":
        task.before_image_url = image_url
    else:
        task.after_image_url = image_url

    db.commit()
    db.refresh(task)
    return task

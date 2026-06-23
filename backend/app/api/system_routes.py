from fastapi import APIRouter

from app.schemas.system_schema import InspectionCapabilityRead, ReportCapabilityRead
from app.services.ai_report_service import build_report_capability
from app.services.model_service import build_inspection_capability


router = APIRouter(prefix="/system", tags=["system"])


@router.get("/inspection-capability", response_model=InspectionCapabilityRead)
def get_inspection_capability() -> InspectionCapabilityRead:
    return InspectionCapabilityRead(**build_inspection_capability())


@router.get("/report-capability", response_model=ReportCapabilityRead)
def get_report_capability() -> ReportCapabilityRead:
    return ReportCapabilityRead(**build_report_capability())

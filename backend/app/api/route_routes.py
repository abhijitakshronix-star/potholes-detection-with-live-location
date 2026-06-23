from fastapi import APIRouter, HTTPException, Query

from app.schemas.route_schema import RoutePlanRequest, RoutePlanResponse, RouteSearchResult
from app.services.route_service import RoutePlanningError, plan_route, search_route_locations


router = APIRouter(prefix="/routes", tags=["routes"])


@router.get("/search", response_model=list[RouteSearchResult])
def search_routes(q: str = Query(..., min_length=2, max_length=160)) -> list[RouteSearchResult]:
    return search_route_locations(q)


@router.post("/plan", response_model=RoutePlanResponse)
def plan_live_route(payload: RoutePlanRequest) -> RoutePlanResponse:
    try:
        return plan_route(payload)
    except RoutePlanningError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.demo_routes import router as demo_router
from app.api.dashboard_routes import router as dashboard_router
from app.api.defect_routes import router as defect_router
from app.api.map_routes import router as map_router
from app.api.repair_routes import router as repair_router
from app.api.report_routes import router as report_router
from app.api.route_routes import router as route_router
from app.api.system_routes import router as system_router
from app.api.upload_routes import router as survey_router
from app.config import get_settings
from app.database import init_db
from app.services.storage_service import ensure_storage_directories


settings = get_settings()
logging.basicConfig(level=getattr(logging, settings.log_level.upper(), logging.INFO))


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_storage_directories()
    init_db()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ensure_storage_directories()
app.mount("/uploads", StaticFiles(directory=settings.upload_dir), name="uploads")
app.mount("/generated-reports", StaticFiles(directory=settings.report_dir), name="generated-reports")

app.include_router(survey_router, prefix=settings.api_prefix)
app.include_router(defect_router, prefix=settings.api_prefix)
app.include_router(dashboard_router, prefix=settings.api_prefix)
app.include_router(demo_router, prefix=settings.api_prefix)
app.include_router(map_router, prefix=settings.api_prefix)
app.include_router(report_router, prefix=settings.api_prefix)
app.include_router(repair_router, prefix=settings.api_prefix)
app.include_router(route_router, prefix=settings.api_prefix)
app.include_router(system_router, prefix=settings.api_prefix)


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}

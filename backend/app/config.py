import os
from functools import lru_cache
import json
from pathlib import Path

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = Path(__file__).resolve().parents[1]
ULTRALYTICS_RUNTIME_DIR = REPO_ROOT / '.ultralytics'
ULTRALYTICS_RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
os.environ.setdefault('YOLO_CONFIG_DIR', str(ULTRALYTICS_RUNTIME_DIR))
os.environ.setdefault('ULTRALYTICS_SETTINGS_DIR', str(ULTRALYTICS_RUNTIME_DIR))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / '.env',
        env_file_encoding='utf-8',
        case_sensitive=False,
        extra='ignore',
    )

    app_name: str = 'RoadWatch AI API'
    api_prefix: str = '/api'
    database_url: str = Field(
        default='sqlite:///./roadwatch_ai.db',
        alias='DATABASE_URL',
    )
    postgis_enabled: bool = Field(default=False, alias='POSTGIS_ENABLED')
    upload_dir: Path = Field(default=BACKEND_ROOT / 'uploads', alias='UPLOAD_DIR')
    report_dir: Path = Field(default=BACKEND_ROOT / 'generated_reports', alias='REPORT_DIR')
    model_path: Path = Field(
        default=BACKEND_ROOT / 'app' / 'ai' / 'weights' / 'best.pt',
        alias='MODEL_PATH',
    )
    sample_video_path: Path = Field(
        default=REPO_ROOT / 'datasets' / 'samples' / 'mixkit-city-windshield-29335-720.mp4',
        alias='SAMPLE_VIDEO_PATH',
    )
    sample_video_source_url: str = Field(
        default='https://mixkit.co/free-stock-video/cars-driving-through-a-city-early-in-the-morning-29335/',
        alias='SAMPLE_VIDEO_SOURCE_URL',
    )
    use_mock_detector: bool = Field(default=False, alias='USE_MOCK_DETECTOR')
    frame_extraction_interval_seconds: int = Field(
        default=1,
        alias='FRAME_EXTRACTION_INTERVAL_SECONDS',
    )
    base_latitude: float = Field(default=18.5204, alias='BASE_LATITUDE')
    base_longitude: float = Field(default=73.8567, alias='BASE_LONGITUDE')
    max_duplicate_distance_meters: float = Field(
        default=8.0,
        alias='MAX_DUPLICATE_DISTANCE_METERS',
    )
    max_duplicate_time_seconds: float = Field(
        default=10.0,
        alias='MAX_DUPLICATE_TIME_SECONDS',
    )
    cors_origins: list[str] = Field(
        default=['http://localhost:3000', 'http://127.0.0.1:3000'],
        alias='CORS_ORIGINS',
    )
    route_service_url: str = Field(default='https://router.project-osrm.org', alias='ROUTE_SERVICE_URL')
    geocoding_service_url: str = Field(
        default='https://nominatim.openstreetmap.org',
        alias='GEOCODING_SERVICE_URL',
    )
    ai_report_api_url: str | None = Field(default=None, alias='AI_REPORT_API_URL')
    ai_report_api_key: str | None = Field(default=None, alias='AI_REPORT_API_KEY')
    ai_report_model: str | None = Field(default=None, alias='AI_REPORT_MODEL')
    ai_report_timeout_seconds: float = Field(default=30.0, alias='AI_REPORT_TIMEOUT_SECONDS')
    log_level: str = 'INFO'

    @field_validator('upload_dir', 'report_dir', 'model_path', 'sample_video_path', mode='before')
    @classmethod
    def resolve_path(cls, value: str | Path) -> Path:
        value = Path(value)
        if value.is_absolute():
            return value
        return REPO_ROOT / value

    @field_validator('cors_origins', mode='before')
    @classmethod
    def parse_cors_origins(cls, value: str | list[str]) -> list[str]:
        if isinstance(value, list):
            return value
        if not value:
            return ['http://localhost:3000', 'http://127.0.0.1:3000']
        if value.startswith('['):
            return [str(item) for item in json.loads(value)]
        return [item.strip() for item in value.split(',') if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

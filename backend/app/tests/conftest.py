import os
import shutil

import pytest
from fastapi.testclient import TestClient


os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("POSTGIS_ENABLED", "false")
os.environ.setdefault("UPLOAD_DIR", "./test_uploads")
os.environ.setdefault("REPORT_DIR", "./test_reports")
os.environ.setdefault("USE_MOCK_DETECTOR", "true")

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.demo_service import seed_demo_data  # noqa: E402


@pytest.fixture(autouse=True)
def reset_environment():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    shutil.rmtree("./test_uploads", ignore_errors=True)
    shutil.rmtree("./test_reports", ignore_errors=True)


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def seeded_db():
    session = SessionLocal()
    try:
        seed_demo_data(session, include_reports=False)
        yield session
    finally:
        session.close()

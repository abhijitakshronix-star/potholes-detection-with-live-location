from app.database import SessionLocal, init_db
from app.services.demo_service import seed_demo_data
from app.services.storage_service import ensure_storage_directories


def main() -> None:
    ensure_storage_directories()
    init_db()
    session = SessionLocal()
    try:
        summary = seed_demo_data(session, include_reports=True)
        print(summary)
    finally:
        session.close()


if __name__ == "__main__":
    main()

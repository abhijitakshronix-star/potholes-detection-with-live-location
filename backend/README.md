# Backend

RoadWatch AI backend uses FastAPI, SQLAlchemy, and modular services for ingestion, detection orchestration, GPS matching, deduplication, reporting, and repair workflows.

## Main Commands

- Install dependencies: `pip install -r requirements.txt`
- Run API: `uvicorn app.main:app --reload`
- Seed demo data: `python scripts/seed_demo.py`
- Run tests: `python -m pytest app/tests -q`

## Key Endpoints

- `POST /api/surveys/upload`
- `GET /api/dashboard/summary`
- `GET /api/map/defects`
- `POST /api/reports/{survey_id}/generate`
- `GET /api/reports/{report_id}/download?format=pdf|csv|xlsx`
- `POST /api/demo/seed`
- `POST /api/repair-tasks/{task_id}/images`

## Notes

- Mock detector mode can be forced explicitly, but the backend now prefers real inference automatically when compatible weights are available.
- `backend/app/ai/model_config.yaml` now supports class alias mapping, so road-damage weights that emit labels like `D40` can still be normalized to `pothole`.
- `GET /api/system/inspection-capability` reports whether the model weights are present, loadable, and compatible with RoadWatch defect labels.
- The backend now includes scripts to download `RDD2022`, convert Pascal VOC annotations to YOLO format, train a detector, and copy the final `best.pt` into `backend/app/ai/weights/`.
- PostGIS geometry writes are enabled only when `POSTGIS_ENABLED=true`.
- When PostGIS is not enabled, latitude and longitude remain the source of truth for map features.

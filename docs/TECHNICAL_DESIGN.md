# RoadWatch AI Technical Design

## Architecture Overview

RoadWatch AI is a monorepo with a FastAPI backend, a React + TypeScript frontend, and a Postgres/PostGIS database. The backend owns ingestion, inference orchestration, GPS attachment, deduplication, persistence, reporting, and exports. The frontend consumes REST APIs for dashboards, uploads, map rendering, defects, reports, and repair workflows.

## System Components

### Frontend

- React + TypeScript + Vite
- Tailwind-style token-driven CSS
- TanStack Query for API state
- React Router for navigation
- Leaflet for GIS map visualization
- Recharts for dashboard charts

### Backend

- FastAPI for REST APIs and OpenAPI docs
- SQLAlchemy 2.0 ORM for persistence
- Pydantic v2 schemas for request/response models
- OpenCV for frame extraction
- Optional Ultralytics YOLO runtime
- Pandas for GPS parsing and CSV exports
- ReportLab for PDF generation

### Data Layer

- PostgreSQL with PostGIS in Docker for geospatial storage
- Geometry point column for defects when enabled
- Local file storage for uploads, processed frames, and reports

## Processing Flow

1. Client uploads a survey video and optional GPS CSV.
2. Backend stores files and creates a `survey_runs` record.
3. Processing service extracts frames at a configured interval.
4. Detector service chooses YOLO or mock inference.
5. GPS service attaches coordinates to each raw detection.
6. Severity service computes severity and repair priority.
7. Deduplication service merges repeated sightings.
8. Final defects are stored and the survey summary is updated.
9. Dashboard, map, defects, reports, and repair APIs read from persisted records.

## Backend Module Design

### `api/`

- `upload_routes.py`
  - survey ingestion and status endpoints
- `defect_routes.py`
  - defect list, detail, survey-scoped list, status updates
- `dashboard_routes.py`
  - summary metrics and chart payloads
- `map_routes.py`
  - GeoJSON output for filtered defect features
- `report_routes.py`
  - PDF/CSV generation and downloads
- `repair_routes.py`
  - repair task CRUD-lite workflow

### `services/`

- `video_service.py`
  - save uploads, extract frames, process still images
- `detection_service.py`
  - select detector, orchestrate scoring and persistence payload creation
- `gps_service.py`
  - parse GPS CSV, match nearest coordinates, generate fallback route
- `severity_service.py`
  - map detections to severity and repair priority
- `deduplication_service.py`
  - haversine-based defect merge logic
- `report_service.py`
  - create PDFs, CSV exports, and report metadata
- `storage_service.py`
  - abstract local path creation and public-ish asset URLs

### `ai/`

- `yolo_detector.py`
  - thin wrapper around Ultralytics inference
- `mock_detector.py`
  - deterministic pseudo-random demo detections
- `model_config.yaml`
  - class metadata and thresholds

### `utils/`

- `geo_utils.py`
  - haversine distance and GeoJSON helpers
- `image_utils.py`
  - annotation and crop helpers
- `file_utils.py`
  - filename and directory helpers

## Frontend Information Architecture

### App Shell

- Sidebar navigation
- Sticky header with active page title and actions
- Main content area with consistent section spacing

### Pages

- `Dashboard`
  - KPI cards, charts, recent surveys
- `Upload`
  - survey form, upload progress, status polling
- `MapView`
  - map, filters, selected defect detail drawer
- `Defects`
  - filterable table with evidence preview
- `Reports`
  - survey selection, generate/download actions
- `RepairTasks`
  - repair task board/table workflow

## Data Contracts

### Key Entities

- `SurveyRun`
- `Defect`
- `RepairTask`
- `Report`
- `User`
- `RoadSegment`

### GeoJSON Output

- `GET /api/map/defects` returns a `FeatureCollection`
- Each feature contains:
  - point geometry from defect coordinates
  - properties for defect metadata, image, and status

## Deployment Design

### Containers

- `backend`
  - FastAPI app served by Uvicorn
- `frontend`
  - Vite dev server in local compose mode
- `db`
  - Postgres + PostGIS
- `redis`
  - optional future background worker support

### Volumes

- database data
- uploaded files
- generated reports

## Testing Strategy

### Backend

- Service unit tests:
  - GPS matching
  - severity rules
  - deduplication
- API tests:
  - upload endpoint
  - dashboard summary
  - GeoJSON map output

### Frontend

- Component smoke tests for dashboard, upload, and map pages

## Design System Direction

- Light civic-tech interface
- Charcoal sidebar and warm white content surface
- Rust-orange primary actions
- Teal route accents
- Red/orange/green severity scale
- Strong typography hierarchy with data-dense but readable spacing

## Tradeoffs

- In-process background work keeps the POC simple, while service boundaries allow later Celery migration.
- CSV export is implemented directly; richer XLSX formatting can be added later without changing API shape.
- Optional PostGIS geometry writes are feature-flagged to keep local/test flows simpler.

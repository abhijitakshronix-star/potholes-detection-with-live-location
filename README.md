# RoadWatch AI

RoadWatch AI is a production-style pothole and road-defect inspection POC for municipal road departments. It ingests survey videos or images, detects defects, attaches GPS coordinates, displays map-first operations dashboards, and generates PDF, CSV, and Excel reports.

## Features

- Upload road video or single inspection image
- Optional GPS CSV matching by nearest timestamp
- Mock detector fallback when YOLO weights are missing
- Real-model capability check that validates whether the configured weights can actually load
- Class-alias mapping for common road-damage datasets such as `D40 -> pothole`
- Road-surface ROI filtering to suppress non-road detections
- Defect de-duplication by distance and time
- Dashboard metrics and charts
- GIS map view with severity filters and defect detail panel
- Defects inventory with status updates
- PDF, CSV, and XLSX report generation
- Repair workflow with contractor assignment and image evidence uploads
- Demo seed dataset for instant walkthroughs
- Downloaded sample road video flow for moving-footage playback review
- Inspection capability endpoint that reports whether the app is in real or demo mode
- Official `RDD2022` training pipeline for producing and integrating a real `best.pt` model

## Architecture

- `backend/`
  - FastAPI, SQLAlchemy, modular services, report generation, demo seed service
- `frontend/`
  - React, TypeScript, Vite, Tailwind CSS, Leaflet, Recharts, TanStack Query
- `docs/`
  - product, design, API, schema, implementation, and demo documents
- `datasets/`
  - sample GPS CSV
  - road-facing downloaded demo clip

## Tech Stack

- Python
- FastAPI
- SQLAlchemy
- PostgreSQL / PostGIS
- OpenCV
- Ultralytics YOLO
- Pandas
- ReportLab
- React
- TypeScript
- Tailwind CSS
- Leaflet
- Recharts
- Docker Compose

## Quick Start

### Docker

```bash
docker compose up --build
```

Services:

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8000`
- API docs: `http://localhost:8000/docs`

### Local Backend

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Local Frontend

```bash
cd frontend
npm install
npm run dev
```

## Demo Flow

1. Start the app.
2. Open the Upload page.
3. Click `Run Sample Road Video`, `Load Demo Dataset`, or upload a road video plus optional GPS CSV.
4. Use Dashboard, Map View, Defects, Reports, and Repair Tasks to walk the workflow.
5. Open `Review Video` after processing completes to inspect the moving footage with synced detections and map validation.

Detailed script: [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md)

Government presentation and field-input guidance: [docs/GOVERNMENT_DEMO_GUIDE.md](docs/GOVERNMENT_DEMO_GUIDE.md)

## Mock Detector

- Mock mode can be forced with `USE_MOCK_DETECTOR=true`, but RoadWatch now automatically uses the real detector when compatible weights are present.
- To use a real YOLO model, place weights at `backend/app/ai/weights/best.pt` and set `USE_MOCK_DETECTOR=false`.
- The upload and review screens now show the current inspection capability so the app does not overstate demo detections as real AI findings.
- The capability card now reports whether the model could be loaded and whether its class names map to RoadWatch defect labels.

## Real Detection Checklist

1. Use a road-facing survey video where the asphalt is clearly visible.
2. Train a model from the official `RDD2022` dataset or provide compatible road-damage weights.
3. Place trained weights at `backend/app/ai/weights/best.pt`.
4. If you want the repo to produce the model for you, use the built-in scripts in [docs/MODEL_TRAINING.md](docs/MODEL_TRAINING.md).
5. Set `USE_MOCK_DETECTOR=false` in `.env`.
6. If your model uses road-damage dataset labels like `D00`, `D10`, `D20`, or `D40`, keep or extend the alias mapping in `backend/app/ai/model_config.yaml`.
7. Call `GET /api/system/inspection-capability` or check the Upload page banner to verify the app reports `Real detection mode ready`.
8. Validate the model on labeled road-defect footage before treating outputs as operationally reliable.

## Inspection Capability Endpoint

- `GET /api/system/inspection-capability`
- Returns detector mode, model-weight readiness, supported classes, road-region filtering state, and sample-video source details.

## API Documentation

- OpenAPI docs are available at `http://localhost:8000/docs`
- Additional API design notes live in [docs/API_SPEC.md](docs/API_SPEC.md)

## Seed Data

- UI option: `Load Demo Dataset`
- UI option: `Run Sample Road Video`
- CLI option:

```bash
cd backend
python scripts/seed_demo.py
```

## Train a Real Model

The repo now includes scripts to download the official `RDD2022` road-damage dataset, convert it to YOLO format, train a model, and copy the resulting `best.pt` into the live weights path.

Quick path:

```bash
.\.venv\Scripts\python.exe backend\scripts\download_rdd2022.py --country India --extract
.\.venv\Scripts\python.exe backend\scripts\prepare_rdd2022_yolo.py --country India
.\.venv\Scripts\python.exe backend\scripts\train_road_damage_model.py --device cpu --epochs 50 --batch 8 --integrate
```

Full instructions: [docs/MODEL_TRAINING.md](docs/MODEL_TRAINING.md)

## Tests

- Backend: `cd backend && python -m pytest app/tests -q`
- Frontend: `cd frontend && npm test`

## Future Improvements

- Background workers with Celery and Redis
- Live dashcam ingestion
- Road-segment enrichment from external GIS sources
- Authentication and RBAC
- Mobile field survey client
- Before/after repair verification scoring

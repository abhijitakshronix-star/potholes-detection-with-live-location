# RoadWatch AI Implementation Plan

## Phase 1: Foundations

- Set up monorepo structure for backend, frontend, datasets, docs, and Docker
- Define environment-driven backend configuration
- Create SQLAlchemy models and Pydantic schemas
- Add storage helpers and shared utility modules

## Phase 2: Core Backend

- Implement upload and survey tracking APIs
- Implement video frame extraction and image ingestion services
- Implement mock detector and YOLO detector wrapper
- Implement GPS parsing, matching, and dummy route generation
- Implement severity and repair priority rules
- Implement deduplication merge logic
- Persist final defects and update survey summaries

## Phase 3: Operations APIs

- Implement defects, dashboard, map, reports, and repair task routes
- Add GeoJSON map serialization
- Add PDF and CSV report generation
- Add seed data script and sample GPS dataset

## Phase 4: Frontend

- Build React app shell and route structure
- Implement shared token-driven styling system
- Build dashboard, upload, map, defects, reports, and repair task pages
- Add API client and query hooks
- Add chart and map components

## Phase 5: Dev Experience and Delivery

- Add Dockerfiles and docker-compose stack
- Add basic automated tests for backend and frontend
- Add project documentation and demo instructions
- Run smoke verification where dependencies are available

## Assumptions

- The POC uses in-process survey processing instead of Celery workers by default.
- CSV export fulfills the Excel-style requirement for the initial delivery.
- Authentication is seed-ready but not enforced in the POC routes.
- PostGIS is enabled in Docker compose and optional in tests/local lightweight runs.

## Acceptance Checklist

- Backend serves REST APIs and docs
- Frontend renders all MVP pages
- Upload flow produces stored defects
- Dashboard and map visualize stored data
- Reports generate and download
- Repair workflow updates persist
- Seed script enables a no-upload demo path

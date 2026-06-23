# RoadWatch AI Product Requirements

## Product Summary

RoadWatch AI is a web-based municipal road inspection platform that processes road survey videos and images, detects defects with computer vision, attaches GPS coordinates, visualizes findings on a GIS map, and generates operational reports for road departments.

## Target Users

- Municipal road department supervisors
- Field survey teams
- Ward engineers and inspectors
- Contractors managing repair tasks
- Administrative reporting staff

## Problem Statement

Road inspection is often manual, inconsistent, slow, and difficult to audit. Teams need a lightweight system that can turn survey footage into geo-tagged defect evidence, route-level dashboards, and repair-ready reports.

## Product Goals

- Detect common road defects from uploaded survey videos or still images
- Associate each defect with GPS coordinates from uploaded telemetry or a generated fallback route
- De-duplicate repeated detections across nearby frames
- Provide a map-first operations dashboard for triage and repair tracking
- Generate PDF and CSV/Excel reports from stored inspection data
- Support a realistic demo mode when trained model weights are unavailable

## MVP Scope

### In Scope

- Video upload with optional GPS CSV upload
- Frame extraction at a configurable interval
- Real YOLO inference when model weights exist
- Mock inference fallback when model weights are missing or disabled
- Defect classes:
  - pothole
  - longitudinal_crack
  - transverse_crack
  - alligator_crack
  - failed_patch
  - damaged_manhole
  - waterlogging
  - faded_marking
- GPS attachment from nearest timestamp or generated route points
- Defect de-duplication by distance and time
- Dashboard summary metrics
- GeoJSON map API and interactive map page
- Defect detail inspection
- Repair workflow and repair task management
- PDF report generation
- CSV/Excel-style export via CSV download
- Seed data for demo use

### Out of Scope for This POC

- Authentication and RBAC enforcement beyond seed-ready data structures
- Real-time streaming inference
- Mobile app clients
- Citizen complaint intake
- ERP integrations
- Advanced route matching against external GIS road networks
- Budget estimation and PCI scoring

## Functional Requirements

### Upload and Processing

- Users can upload one survey video per survey run.
- Users can optionally upload a GPS CSV file with `timestamp_seconds`, `latitude`, `longitude`, and `speed`.
- Users can optionally upload a single inspection image.
- The system creates a survey run record immediately and processes the upload asynchronously in-process for the POC.
- Survey status transitions through `queued`, `processing`, `completed`, or `failed`.

### Detection Pipeline

- The backend extracts frames at `FRAME_EXTRACTION_INTERVAL_SECONDS`.
- Each extracted frame is passed to the detector service.
- If `backend/app/ai/weights/best.pt` exists and mock mode is off, YOLO inference is used.
- Otherwise, mock detections are generated deterministically enough for demos and tests.
- Each detection includes type, confidence, bounding box, frame number, and timestamp.

### Geospatial Association

- GPS timestamps are matched to the nearest telemetry record.
- If GPS telemetry is missing, the system generates a synthetic route using configured base coordinates.
- Each final defect stores latitude and longitude, and supports a PostGIS point column when enabled.

### Severity and Priority

- Severity is derived from defect class, bounding box area, confidence, and frame size.
- Repair priority is derived from severity and defect type.

### Deduplication

- Detections of the same class within 8 meters and 10 seconds are merged.
- The highest-confidence image is retained.
- Coordinates are averaged.
- Duplicate groups are stored for traceability.

### Dashboards and Operations

- Dashboard exposes top metrics, defect breakdowns, and recent survey runs.
- Map page supports filters by survey, type, severity, status, and ward.
- Defect detail includes image evidence, GPS coordinates, confidence, severity, and status.
- Repair tasks can be created and moved through the workflow:
  - New
  - Verified
  - Assigned
  - In Progress
  - Repaired
  - Closed

### Reporting

- PDF reports are generated from persisted survey and defect data.
- CSV export includes the required operational columns.
- Reports are tracked in the database and downloadable by ID.

## Non-Functional Requirements

- Modular service-oriented backend layout
- Type-safe React frontend in TypeScript
- Local-first file storage with abstraction for object storage migration
- Docker-based local deployment
- Clear logging and error handling
- Seedable demo environment
- Basic automated tests for key backend and frontend behaviors

## Success Metrics for the POC

- Survey can be uploaded and processed end-to-end
- Defects persist in the database
- Dashboard, defects list, and map render stored data
- Reports can be generated and downloaded
- Demo works even without trained model weights

## Risks and Mitigations

- Missing model weights:
  - Mitigated by mock detector fallback
- GPS file inconsistencies:
  - Mitigated by tolerant CSV parsing and fallback route generation
- PostGIS availability in local development:
  - Mitigated by feature-flagged geometry handling and lat/lng fallback fields
- Large video processing latency:
  - Mitigated by frame interval control and synchronous POC pipeline with service boundaries ready for background workers

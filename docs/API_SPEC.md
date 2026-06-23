# RoadWatch AI API Specification

## Base URL

- Local backend: `http://localhost:8000`
- API prefix: `/api`

## Common Response Shape

Errors follow FastAPI defaults with structured `detail` messages. Success responses return resource-specific objects or lists.

## Survey Upload and Tracking

### `POST /api/surveys/upload`

Uploads a survey video with optional GPS CSV and optional survey metadata.

#### Multipart Form Fields

- `title`: string, required
- `description`: string, optional
- `video`: file, optional when `image` is provided
- `image`: file, optional when `video` is provided
- `gps_file`: file, optional
- `surveyor_id`: string, optional

#### Response

```json
{
  "survey_run_id": "srv_123",
  "status": "processing",
  "message": "Survey uploaded and processing started."
}
```

### `GET /api/surveys`

Returns survey runs ordered by creation date.

### `GET /api/surveys/{survey_id}`

Returns a single survey run with summary metadata.

### `GET /api/surveys/{survey_id}/status`

Returns current processing status and progress counters.

```json
{
  "id": "srv_123",
  "status": "completed",
  "total_frames": 72,
  "processed_frames": 72,
  "total_defects": 14
}
```

## Defects

### `GET /api/defects`

Query params:

- `survey_id`
- `defect_type`
- `severity`
- `status`
- `search`

Returns flat defect list for the table view.

### `GET /api/defects/{defect_id}`

Returns full defect detail, including linked repair task when present.

### `GET /api/surveys/{survey_id}/defects`

Returns defects for one survey run.

### `PATCH /api/defects/{defect_id}/status`

Updates defect workflow status.

#### Request Body

```json
{
  "status": "Verified"
}
```

## Map

### `GET /api/map/defects`

Returns defects as GeoJSON `FeatureCollection`.

#### Query Params

- `survey_id`
- `defect_type`
- `severity`
- `status`
- `ward`

#### Response

```json
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Point",
        "coordinates": [73.8569, 18.5205]
      },
      "properties": {
        "id": "def_1",
        "defect_type": "pothole",
        "confidence": 0.91,
        "severity": "high",
        "status": "New",
        "image_url": "/uploads/frames/defect_1.jpg"
      }
    }
  ]
}
```

## Dashboard

### `GET /api/dashboard/summary`

Returns aggregate metrics and chart datasets.

#### Response

```json
{
  "total_surveys": 2,
  "total_defects": 50,
  "high_priority_defects": 11,
  "repaired_defects": 8,
  "pending_defects": 24,
  "defects_by_type": [
    {"label": "pothole", "value": 14}
  ],
  "defects_by_severity": [
    {"label": "high", "value": 11}
  ],
  "defects_by_status": [
    {"label": "New", "value": 12}
  ],
  "recent_surveys": [
    {
      "id": "srv_123",
      "title": "Ward 12 Morning Run",
      "status": "completed",
      "total_defects": 14,
      "created_at": "2026-06-20T12:00:00Z"
    }
  ]
}
```

## Reports

### `POST /api/reports/{survey_id}/generate`

Generates PDF and CSV report artifacts for the requested survey.

#### Request Body

```json
{
  "generated_by": "system"
}
```

#### Response

```json
{
  "report_id": "rep_123",
  "survey_run_id": "srv_123",
  "pdf_url": "/api/reports/rep_123/download?format=pdf",
  "csv_url": "/api/reports/rep_123/download?format=csv"
}
```

### `GET /api/reports/{report_id}/download`

Query param:

- `format`: `pdf` or `csv`

Streams the generated file.

### `GET /api/reports/{survey_id}`

Lists report records for a survey run.

## Repair Tasks

### `POST /api/repair-tasks`

Creates a repair task for a defect.

#### Request Body

```json
{
  "defect_id": "def_1",
  "assigned_to": "Ward Engineer A",
  "contractor_name": "Urban Infra Works",
  "priority": "urgent",
  "due_date": "2026-06-25",
  "status": "Assigned",
  "remarks": "Barricade before repair"
}
```

### `GET /api/repair-tasks`

Optional query params:

- `status`
- `priority`
- `assigned_to`

### `PATCH /api/repair-tasks/{task_id}`

Partial update for assignee, contractor, due date, status, remarks, and before/after image URLs.

## Health and Docs

- `GET /health`
- `GET /docs`
- `GET /openapi.json`

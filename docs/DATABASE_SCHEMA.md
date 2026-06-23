# RoadWatch AI Database Schema

## Database Strategy

- Primary target: PostgreSQL 16 + PostGIS
- ORM: SQLAlchemy 2.0
- Geometry type: `POINT` with SRID 4326 for defect locations when `POSTGIS_ENABLED=true`
- Compatibility path: latitude/longitude float columns remain first-class for all environments

## Tables

### `users`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Application primary key |
| `name` | varchar(255) | Required |
| `email` | varchar(255) | Unique, indexed |
| `role` | varchar(64) | Example: admin, surveyor, engineer |
| `department` | varchar(255) | Optional |
| `ward_id` | varchar(64) | Optional |
| `created_at` | timestamp | Default now |

### `survey_runs`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Survey identifier |
| `title` | varchar(255) | Required |
| `description` | text | Optional |
| `surveyor_id` | FK users.id | Optional for POC |
| `video_url` | varchar(512) | Stored asset path |
| `gps_file_url` | varchar(512) | Optional |
| `status` | varchar(64) | queued, processing, completed, failed |
| `start_time` | timestamp | Processing start |
| `end_time` | timestamp | Processing end |
| `total_frames` | integer | Extracted frames |
| `processed_frames` | integer | Processed frames |
| `total_defects` | integer | Final persisted defects |
| `route_geojson` | text | Serialized route geometry |
| `created_at` | timestamp | Default now |

### `road_segments`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Segment identifier |
| `road_name` | varchar(255) | Optional |
| `ward` | varchar(128) | Optional |
| `zone` | varchar(128) | Optional |
| `road_type` | varchar(128) | Optional |
| `geometry` | geometry(LineString/MultiLineString) or text | Reserved for future GIS enrichment |
| `created_at` | timestamp | Default now |

### `defects`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Defect identifier |
| `survey_run_id` | FK survey_runs.id | Required |
| `road_segment_id` | FK road_segments.id | Optional |
| `defect_type` | varchar(64) | Indexed |
| `confidence` | float | 0 to 1 |
| `severity` | varchar(32) | high, medium, low |
| `repair_priority` | varchar(32) | urgent, high, medium, low |
| `latitude` | float | Required for mapping |
| `longitude` | float | Required for mapping |
| `location_point` | geometry(Point,4326) | Optional PostGIS field |
| `frame_number` | integer | Source frame |
| `timestamp_seconds` | float | Detection time |
| `image_url` | varchar(512) | Evidence image path |
| `bbox_x1` | float | Bounding box |
| `bbox_y1` | float | Bounding box |
| `bbox_x2` | float | Bounding box |
| `bbox_y2` | float | Bounding box |
| `status` | varchar(64) | New, Verified, Assigned, In Progress, Repaired, Closed |
| `duplicate_group_id` | varchar(128) | Dedup trace |
| `created_at` | timestamp | Default now |

Indexes:

- `idx_defects_survey_run_id`
- `idx_defects_defect_type`
- `idx_defects_severity`
- `idx_defects_status`
- optional geospatial index on `location_point`

### `repair_tasks`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Task identifier |
| `defect_id` | FK defects.id | Required |
| `assigned_to` | varchar(255) | Optional |
| `contractor_name` | varchar(255) | Optional |
| `priority` | varchar(32) | urgent, high, medium, low |
| `due_date` | date | Optional |
| `status` | varchar(64) | workflow state |
| `before_image_url` | varchar(512) | Optional |
| `after_image_url` | varchar(512) | Optional |
| `remarks` | text | Optional |
| `created_at` | timestamp | Default now |
| `updated_at` | timestamp | Auto update |

### `reports`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Report identifier |
| `survey_run_id` | FK survey_runs.id | Required |
| `report_type` | varchar(32) | pdf or csv |
| `pdf_url` | varchar(512) | Optional |
| `csv_url` | varchar(512) | Optional |
| `generated_by` | varchar(255) | Optional |
| `created_at` | timestamp | Default now |

### `audit_logs`

| Column | Type | Notes |
|---|---|---|
| `id` | UUID / string PK | Audit identifier |
| `user_id` | FK users.id | Optional |
| `action` | varchar(128) | Required |
| `entity_type` | varchar(64) | Required |
| `entity_id` | varchar(128) | Required |
| `metadata_json` | text / jsonb | Optional |
| `created_at` | timestamp | Default now |

## Relationships

- One user can create many survey runs
- One survey run can have many defects
- One road segment can relate to many defects
- One defect can have zero or one repair task in the POC
- One survey run can have many reports

## Seed Dataset Targets

- 3 users
- 2 survey runs
- 50 defects across supported classes
- 10 repair tasks
- Pune-area coordinates clustered along two routes

## Migration Notes

- SQLite can be used for tests or lightweight local development, but the production compose stack should use Postgres/PostGIS.
- `location_point` population should be conditional when PostGIS is disabled.

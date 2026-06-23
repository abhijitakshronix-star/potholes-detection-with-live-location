# Government Road Survey Demonstration Guide

## Purpose

RoadWatch AI demonstrates how a municipal road department can convert road-facing survey footage into mapped, reviewable defect records and downloadable inspection reports.

The demonstration must not present prepared footage or route-interpolated coordinates as field-collected evidence. Every completed survey records its capture source, location source, detector mode, evidence classification, and verification status.

## What Is Real In The Current POC

- Real road and landmark search using Nominatim when available.
- Real drivable route geometry using OSRM when available.
- Video frame extraction with OpenCV or FFmpeg.
- YOLO inference using `backend/app/ai/weights/best.pt`.
- Road-region filtering that suppresses detections outside the configured road area.
- Timestamp matching against an uploaded GPS CSV.
- Route interpolation when device GPS is not available.
- Duplicate detection merging by time and distance.
- Annotated image evidence for each saved finding.
- PDF, CSV, and XLSX report generation.
- Explicit engineer-verification status before official action.

## What Is Demonstrated, Not Live

- The bundled road video was recorded before the current survey task.
- The prepared demo does not connect to a live vehicle camera.
- When no GPS CSV is uploaded, coordinates are interpolated along the route selected by the operator.
- Prepared demo evidence must not be used as proof that a particular road was inspected on a particular date.

## Recommended Demonstration Flow

1. Create a survey task with the ward, road, purpose, and responsible officer.
2. Search and save the road corridor.
3. Choose `Run prepared survey demo`.
4. Show the backend-driven frame count, AI progress, mapped route coverage, and candidate findings.
5. Open `Evidence Provenance` and explain:
   - capture source,
   - location source,
   - detector mode,
   - evidence classification,
   - engineer-verification requirement.
6. Review the annotated defect evidence.
7. Generate the PDF report and show the same provenance section in the report.
8. Explain that real field footage and GPS use the same upload and processing pipeline.

## Real Field Input Contract

### Road Video

- Forward-facing or downward road-facing camera.
- Road surface clearly visible with minimal dashboard obstruction.
- Stable footage with usable lighting.
- MP4 or another OpenCV/FFmpeg-compatible format.
- Camera operator must not use the application while driving.

### GPS CSV

Required columns:

```csv
timestamp_seconds,latitude,longitude,speed
0,18.5204,73.8567,22
1,18.5206,73.8569,23
```

- `timestamp_seconds` must use the same start time as the video.
- `latitude` and `longitude` must be decimal degrees.
- `speed` is optional.

If GPS is missing, RoadWatch can demonstrate route interpolation, but the result is classified as inferred location rather than device-measured location.

## Government Operating Rule

AI output is advisory. An authorized road engineer must verify evidence before:

- issuing a repair order,
- assigning a contractor,
- publishing an official defect count,
- using coordinates for enforcement or payment,
- certifying that a road was inspected.

## Before Production Deployment

- Validate the model on locally recorded and labeled roads.
- Publish precision, recall, false-positive rate, and false-negative rate by defect class.
- Add authentication, role-based access, and department-level data separation.
- Add tamper-evident audit logs and signed report versions.
- Integrate a field mobile application or approved camera/GPS device.
- Add offline capture and delayed synchronization.
- Define data retention, privacy, hosting, backup, and disaster-recovery policies.
- Complete security, accessibility, load, and device testing.
- Run a controlled pilot on selected corridors before city-wide use.

## Honest Demonstration Statement

Use this wording during a government presentation:

> This demonstration processes prepared road footage through the same backend used for uploaded field footage. The AI detections are real when YOLO mode is shown, while route-based coordinates are explicitly marked as inferred unless a synchronized GPS file is uploaded. All findings require engineer verification.

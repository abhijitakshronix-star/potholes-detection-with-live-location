# RoadWatch AI Demo Script

## Goal

Show a municipal operations user how RoadWatch AI moves from survey ingestion to map triage, reporting, and repair workflow management.

## Demo Flow

1. Start the stack with `docker compose up --build`.
2. Open `http://localhost:3000`.
3. On the Upload page, click `Load Demo Dataset`.
4. Go to the Dashboard page.
   - Highlight KPI cards.
   - Show defects by type and severity.
   - Point out the recent survey table.
5. Open the Map View page.
   - Filter by survey, severity, status, and ward.
   - Click a defect marker.
   - Show evidence image, severity, coordinates, and workflow state.
   - Create a repair task if one does not already exist.
6. Open the Defects page.
   - Search for `pothole`.
   - Change one defect status from `New` to `Verified`.
7. Open the Reports page.
   - Select a survey.
   - Generate the report package.
   - Download PDF, CSV, and XLSX.
8. Open Repair Tasks.
   - Update contractor assignment.
   - Upload an after-repair image.
   - Move a task to `Repaired` or `Closed`.

## Fallback Flow

If you have real footage:

1. Upload a road video and optional GPS CSV.
2. Wait for processing to complete.
3. Continue with the same map, report, and repair workflow steps.

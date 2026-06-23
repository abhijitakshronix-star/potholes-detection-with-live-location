from pathlib import Path


def test_upload_endpoint_accepts_image_file(client):
    image_file = Path(__file__).resolve().parents[3] / "docs" / "designs" / "roadwatch-map-concept.png"

    with image_file.open("rb") as image:
        response = client.post(
            "/api/surveys/upload",
            data={
                "title": "Image Intake Smoke Test",
                "description": "Verify upload endpoint accepts image evidence.",
            },
            files={
                "image": ("roadwatch-map-concept.png", image, "image/png"),
            },
        )

    assert response.status_code == 202
    payload = response.json()
    assert "survey_run_id" in payload


def test_dashboard_summary_returns_counts(client, seeded_db):
    response = client.get("/api/dashboard/summary")

    assert response.status_code == 200
    payload = response.json()
    assert payload["total_surveys"] >= 2
    assert payload["total_defects"] >= 50
    assert len(payload["defects_by_type"]) > 0


def test_map_defects_returns_geojson(client, seeded_db):
    response = client.get("/api/map/defects")

    assert response.status_code == 200
    payload = response.json()
    assert payload["type"] == "FeatureCollection"
    assert len(payload["features"]) > 0
    assert payload["features"][0]["geometry"]["type"] == "Point"


def test_inspection_capability_reports_current_mode(client):
    response = client.get("/api/system/inspection-capability")

    assert response.status_code == 200
    payload = response.json()
    assert payload["detector_mode"] in {"mock", "yolo"}
    assert isinstance(payload["model_loadable"], bool)
    assert "model_error" in payload
    assert isinstance(payload["road_region_filter_enabled"], bool)
    assert len(payload["road_region_polygon"]) >= 3
    assert "model_classes" in payload
    assert "compatible_model_classes" in payload
    assert "warnings" in payload
    assert "guidance" in payload

def test_survey_task_can_save_route(client):
    created = client.post(
        "/api/surveys/tasks",
        json={"title": "Ward 12 Field Survey", "description": "Morning road inspection"},
    )
    assert created.status_code == 201
    survey_id = created.json()["id"]
    assert created.json()["status"] == "draft"

    route = client.patch(
        f"/api/surveys/{survey_id}/route",
        json={
            "provider": "test route",
            "start_label": "FC Road",
            "end_label": "Swargate",
            "distance_meters": 4200,
            "duration_seconds": 720,
            "geometry": [
                {"latitude": 18.5223, "longitude": 73.8414},
                {"latitude": 18.5018, "longitude": 73.8636},
            ],
            "road_names": ["FC Road", "Bajirao Road"],
        },
    )

    assert route.status_code == 200
    assert route.json()["status"] == "ready_for_capture"
    assert "FC Road" in route.json()["route_geojson"]

    status = client.get(f"/api/surveys/{survey_id}/status")

    assert status.status_code == 200
    payload = status.json()
    assert payload["progress_percent"] == 0.0
    assert payload["analysis_stage"] == "waiting_for_capture"
    assert payload["route_geojson"] is not None
    assert payload["video_url"] is None
    assert payload["capture_source"] == "not_captured"
    assert payload["location_source"] == "planned_route_fallback"
    assert payload["detector_mode"] in {"mock", "yolo"}
    assert payload["evidence_classification"] == "capture_not_available"
    assert payload["official_use_status"] == "engineer_verification_required"
    assert payload["provenance_notes"]


def test_report_capability_is_explicit(client):
    response = client.get("/api/system/report-capability")

    assert response.status_code == 200
    payload = response.json()
    assert isinstance(payload["ai_report_enabled"], bool)
    assert payload["provider_mode"] in {"external AI API", "deterministic local fallback"}
    assert "exact GPS coordinates" in payload["privacy_note"]

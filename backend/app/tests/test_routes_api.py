from pathlib import Path

import httpx


def test_plan_route_returns_live_geometry(client, monkeypatch):
    class MockResponse:
        def raise_for_status(self):
            return None

        def json(self):
            return {
                "code": "Ok",
                "waypoints": [{"name": "FC Road"}, {"name": "Swargate"}],
                "routes": [
                    {
                        "distance": 4820.4,
                        "duration": 792.6,
                        "geometry": {
                            "coordinates": [[73.8567, 18.5204], [73.8579, 18.5221], [73.8602, 18.5258]]
                        },
                        "legs": [{"steps": [{"name": "FC Road"}, {"name": "JM Road"}, {"name": "Bajirao Road"}]}],
                    }
                ],
            }

    def mock_get(url, params, timeout):
        assert "route/v1/driving" in url
        assert params["geometries"] == "geojson"
        assert timeout == 15.0
        return MockResponse()

    monkeypatch.setattr(httpx, "get", mock_get)
    response = client.post(
        "/api/routes/plan",
        json={
            "start": {"latitude": 18.5204, "longitude": 73.8567},
            "end": {"latitude": 18.5258, "longitude": 73.8602},
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["provider"] == "OSRM live road routing"
    assert payload["start_label"] == "FC Road"
    assert payload["end_label"] == "Swargate"
    assert payload["distance_meters"] == 4820.4
    assert payload["geometry"][0] == {"latitude": 18.5204, "longitude": 73.8567}
    assert payload["road_names"] == ["FC Road", "JM Road", "Bajirao Road"]


def test_plan_route_rejects_identical_points(client):
    response = client.post(
        "/api/routes/plan",
        json={
            "start": {"latitude": 18.5204, "longitude": 73.8567},
            "end": {"latitude": 18.5204, "longitude": 73.8567},
        },
    )

    assert response.status_code == 400


def test_sample_video_demo_queues_processing(client, monkeypatch):
    sample_video = Path("test_uploads") / "sample-road-demo.mp4"
    sample_video.parent.mkdir(parents=True, exist_ok=True)
    sample_video.write_bytes(b"demo-video-bytes")
    queued: list[tuple[str, str | None, str | None, str | None, str | None]] = []

    from app.api import demo_routes

    def mock_process_survey_upload(
        survey_id: str,
        video_path: str | None,
        gps_file_path: str | None,
        image_path: str | None,
        capture_source: str | None = None,
    ) -> None:
        queued.append((survey_id, video_path, gps_file_path, image_path, capture_source))

    monkeypatch.setattr(demo_routes, "process_survey_upload", mock_process_survey_upload)
    monkeypatch.setattr(demo_routes.get_settings(), "sample_video_path", sample_video)
    monkeypatch.setattr(demo_routes.get_settings(), "sample_video_source_url", "https://example.com/sample-road-video")

    response = client.post("/api/demo/sample-video")

    assert response.status_code == 202
    payload = response.json()
    assert payload["status"] == "processing"
    assert payload["survey_run_id"]
    assert "queued for processing" in payload["message"]
    assert len(queued) == 1
    assert queued[0][0] == payload["survey_run_id"]
    assert queued[0][1] is not None
    assert queued[0][4] == "prepared_demo_video"


def test_route_search_uses_local_catalog_when_geocoder_is_unavailable(client, monkeypatch):
    def unavailable(*args, **kwargs):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx, "get", unavailable)
    response = client.get("/api/routes/search", params={"q": "FC Road"})

    assert response.status_code == 200
    payload = response.json()
    assert payload[0]["label"].startswith("FC Road")
    assert payload[0]["source"] == "local catalog"


def test_plan_route_returns_offline_preview_when_router_is_unavailable(client, monkeypatch):
    def unavailable(*args, **kwargs):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(httpx, "get", unavailable)
    response = client.post(
        "/api/routes/plan",
        json={
            "start": {"latitude": 18.5223, "longitude": 73.8414, "label": "FC Road"},
            "end": {"latitude": 18.5018, "longitude": 73.8636, "label": "Swargate"},
        },
    )

    assert response.status_code == 200
    payload = response.json()
    assert payload["provider"].startswith("Offline corridor preview")
    assert len(payload["geometry"]) >= 2

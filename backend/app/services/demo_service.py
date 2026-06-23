import json
from datetime import datetime, timedelta
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.defect import Defect
from app.models.repair_task import RepairTask
from app.models.report import Report
from app.models.road_segment import RoadSegment
from app.models.survey import SurveyRun
from app.models.user import User
from app.services.gps_service import generate_dummy_route_points
from app.services.gps_service import gps_points_to_dicts
from app.services.report_service import generate_report_artifacts
from app.services.severity_service import calculate_severity
from app.services.storage_service import ensure_upload_subdirectory
from app.utils.geo_utils import build_route_geojson
from app.utils.spatial import build_location_point


DEMO_EMAIL_DOMAIN = "roadwatch.demo"
DEMO_SURVEY_TITLES = [
    "Pune Central Ward Sweep",
    "Riverside Connector Inspection",
]
DEMO_DEFECT_TYPES = [
    "pothole",
    "longitudinal_crack",
    "transverse_crack",
    "alligator_crack",
    "failed_patch",
    "damaged_manhole",
    "waterlogging",
    "faded_marking",
]
DEMO_STATUSES = ["New", "Verified", "Assigned", "In Progress", "Repaired", "Closed"]


def _build_demo_image(
    target_path: Path,
    defect_type: str,
    severity: str,
    confidence: float,
) -> None:
    try:
        from PIL import Image, ImageDraw
    except ImportError:  # pragma: no cover - dependency installation issue
        return

    palette = {
        "high": ("#422122", "#ef4444"),
        "medium": ("#42311f", "#f59e0b"),
        "low": ("#17342f", "#22c55e"),
    }
    background, accent = palette.get(severity, ("#24313d", "#22c55e"))

    image = Image.new("RGB", (960, 540), color="#20252d")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((40, 40, 920, 500), radius=34, fill=background, outline="#ffffff22", width=3)
    draw.rounded_rectangle((120, 180, 840, 410), radius=42, fill="#5e4a36")
    draw.ellipse((315, 165, 645, 445), fill="#2c2320", outline=accent, width=10)
    draw.ellipse((380, 225, 580, 385), fill="#7c6e67")
    draw.rectangle((90, 76, 250, 120), fill=accent)
    draw.text((110, 82), severity.upper(), fill="white")
    draw.text((90, 136), defect_type.replace("_", " ").title(), fill="white")
    draw.text((90, 442), f"Confidence {confidence:.0%}", fill="#e5eef5")
    draw.text((650, 442), "RoadWatch AI Demo Evidence", fill="#e5eef5")
    image.save(target_path, format="JPEG", quality=90)


def _create_demo_users() -> list[User]:
    return [
        User(
            name="Aarav Nair",
            email=f"aarav@{DEMO_EMAIL_DOMAIN}",
            role="admin",
            department="Public Works",
            ward_id="W-12",
        ),
        User(
            name="Meera Joshi",
            email=f"meera@{DEMO_EMAIL_DOMAIN}",
            role="inspector",
            department="Roads & Drainage",
            ward_id="W-11",
        ),
        User(
            name="Ravi Kulkarni",
            email=f"ravi@{DEMO_EMAIL_DOMAIN}",
            role="engineer",
            department="Ward Maintenance",
            ward_id="W-13",
        ),
    ]


def _create_demo_road_segments() -> list[RoadSegment]:
    return [
        RoadSegment(road_name="Main Street Corridor", ward="Ward 12", zone="Central", road_type="arterial"),
        RoadSegment(road_name="Riverside Drive", ward="Ward 11", zone="West", road_type="collector"),
        RoadSegment(road_name="Industrial Park Loop", ward="Ward 13", zone="South", road_type="service"),
        RoadSegment(road_name="Hillcrest Avenue", ward="Ward 12", zone="Central", road_type="residential"),
        RoadSegment(road_name="Airport Link Road", ward="Ward 13", zone="East", road_type="arterial"),
    ]


def _demo_seed_exists(session: Session) -> bool:
    return (
        session.scalar(select(func.count()).select_from(User).where(User.email.like(f"%@{DEMO_EMAIL_DOMAIN}")))
        or 0
    ) > 0


def seed_demo_data(session: Session, include_reports: bool = False) -> dict[str, int | bool]:
    if _demo_seed_exists(session):
        return {
            "created": False,
            "users": int(session.scalar(select(func.count()).select_from(User)) or 0),
            "surveys": int(session.scalar(select(func.count()).select_from(SurveyRun)) or 0),
            "defects": int(session.scalar(select(func.count()).select_from(Defect)) or 0),
            "repair_tasks": int(session.scalar(select(func.count()).select_from(RepairTask)) or 0),
            "reports": int(session.scalar(select(func.count()).select_from(Report)) or 0),
        }

    users = _create_demo_users()
    road_segments = _create_demo_road_segments()
    session.add_all(users + road_segments)
    session.commit()

    survey_runs: list[SurveyRun] = []
    route_lookup: dict[str, list] = {}
    survey_offsets = [(18.5204, 73.8567), (18.5315, 73.8444)]

    for index, title in enumerate(DEMO_SURVEY_TITLES):
        latitude, longitude = survey_offsets[index]
        route_points = generate_dummy_route_points(
            25,
            base_latitude=latitude,
            base_longitude=longitude,
        )
        created_at = datetime.utcnow() - timedelta(days=(2 - index))
        survey = SurveyRun(
            title=title,
            description="Seeded demonstration survey route for RoadWatch AI.",
            surveyor_id=users[index % len(users)].id,
            status="completed",
            start_time=created_at,
            end_time=created_at + timedelta(minutes=14),
            total_frames=25,
            processed_frames=25,
            total_defects=25,
            route_geojson=json.dumps(build_route_geojson(gps_points_to_dicts(route_points))),
            created_at=created_at,
        )
        survey_runs.append(survey)
        route_lookup[title] = route_points

    session.add_all(survey_runs)
    session.commit()

    evidence_directory = ensure_upload_subdirectory("demo")
    defects: list[Defect] = []

    for survey_index, survey in enumerate(survey_runs):
        route_points = route_lookup[survey.title]
        for defect_index in range(25):
            defect_type = DEMO_DEFECT_TYPES[(survey_index * 3 + defect_index) % len(DEMO_DEFECT_TYPES)]
            point = route_points[defect_index]
            road_segment = road_segments[(defect_index + survey_index) % len(road_segments)]
            confidence = round(0.56 + ((defect_index * 0.07) % 0.36), 2)
            bbox = (80.0, 120.0, 420.0 + (defect_index % 4) * 36, 320.0 + (defect_index % 5) * 28)
            severity_payload = calculate_severity(
                defect_type=defect_type,
                confidence=confidence,
                bbox=bbox,
                frame_width=960,
                frame_height=540,
            )
            status = DEMO_STATUSES[(defect_index + survey_index) % len(DEMO_STATUSES)]
            duplicate_group_id = f"demo-{survey_index + 1:02d}-{(defect_index // 2) + 1:03d}"
            evidence_path = evidence_directory / f"{survey.id}_{defect_index + 1:03d}.jpg"
            _build_demo_image(
                evidence_path,
                defect_type=defect_type,
                severity=str(severity_payload["severity"]),
                confidence=confidence,
            )

            defects.append(
                Defect(
                    survey_run_id=survey.id,
                    road_segment_id=road_segment.id,
                    defect_type=defect_type,
                    confidence=confidence,
                    severity=str(severity_payload["severity"]),
                    repair_priority=str(severity_payload["repair_priority"]),
                    latitude=round(point.latitude, 6),
                    longitude=round(point.longitude, 6),
                    location_point=build_location_point(point.latitude, point.longitude),
                    frame_number=defect_index * 30,
                    timestamp_seconds=float(defect_index * 3),
                    image_url=f"/uploads/demo/{evidence_path.name}",
                    bbox_x1=bbox[0],
                    bbox_y1=bbox[1],
                    bbox_x2=bbox[2],
                    bbox_y2=bbox[3],
                    status=status,
                    duplicate_group_id=duplicate_group_id,
                    created_at=survey.created_at + timedelta(minutes=defect_index),
                )
            )

    session.add_all(defects)
    session.commit()

    repair_targets = sorted(
        defects,
        key=lambda item: ("urgent" not in item.repair_priority, "high" not in item.repair_priority, item.created_at),
    )[:10]
    repair_tasks: list[RepairTask] = []
    for task_index, defect in enumerate(repair_targets):
        repair_tasks.append(
            RepairTask(
                defect_id=defect.id,
                assigned_to=users[task_index % len(users)].name,
                contractor_name=f"CivicWorks Batch {1 + (task_index % 3)}",
                priority=defect.repair_priority,
                due_date=(datetime.utcnow() + timedelta(days=task_index + 2)).date(),
                status=defect.status,
                remarks="Seeded repair workflow item for demo.",
                created_at=defect.created_at,
                updated_at=defect.created_at + timedelta(hours=task_index + 1),
            )
        )

    session.add_all(repair_tasks)
    session.commit()

    generated_reports = 0
    if include_reports:
        for survey in survey_runs:
            generate_report_artifacts(session, survey.id, generated_by="demo-seed")
            generated_reports += 1

    return {
        "created": True,
        "users": len(users),
        "surveys": len(survey_runs),
        "defects": len(defects),
        "repair_tasks": len(repair_tasks),
        "reports": generated_reports,
    }

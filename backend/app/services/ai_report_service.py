import json
import logging
from collections import Counter

import httpx

from app.config import get_settings
from app.models.defect import Defect
from app.models.survey import SurveyRun


logger = logging.getLogger(__name__)


def build_report_capability() -> dict:
    settings = get_settings()
    enabled = bool(settings.ai_report_api_url and settings.ai_report_api_key and settings.ai_report_model)
    return {
        "ai_report_enabled": enabled,
        "provider_mode": "external AI API" if enabled else "deterministic local fallback",
        "model": settings.ai_report_model if enabled else None,
        "privacy_note": (
            "Only survey totals, defect categories, severities, priorities, and workflow status are sent to the AI report API. "
            "Images and exact GPS coordinates remain local."
        ),
    }


def _local_sections(
    survey: SurveyRun,
    defects: list[Defect],
    provenance: dict,
) -> dict[str, str | list[str]]:
    severity_counts = Counter(defect.severity for defect in defects)
    priority_counts = Counter(defect.repair_priority for defect in defects)
    high_risk = severity_counts.get("high", 0)
    urgent = priority_counts.get("urgent", 0) + priority_counts.get("high", 0)

    summary = (
        f"Evidence classification: {provenance['evidence_classification'].replace('_', ' ')}. "
        f"The survey processed {survey.processed_frames} road frames and identified {len(defects)} unique defects after "
        f"duplicate filtering. {high_risk} findings are high severity and {urgent} require urgent or high-priority review. "
        "All AI detections should be verified by an authorized road engineer before work orders are issued."
    )
    recommendations = [
        "Verify urgent and high-priority detections against the captured evidence before dispatching a repair team.",
        "Group confirmed findings by corridor and schedule repairs according to safety risk and traffic impact.",
        "Perform a follow-up survey after repair completion and retain before-and-after evidence for audit review.",
    ]
    return {"summary": summary, "recommendations": recommendations, "source": "local fallback"}


def _report_prompt(survey: SurveyRun, defects: list[Defect], provenance: dict) -> str:
    defect_types = Counter(defect.defect_type for defect in defects)
    severities = Counter(defect.severity for defect in defects)
    priorities = Counter(defect.repair_priority for defect in defects)
    statuses = Counter(defect.status for defect in defects)
    payload = {
        "survey_title": survey.title,
        "frames_processed": survey.processed_frames,
        "total_defects": len(defects),
        "defects_by_type": defect_types,
        "defects_by_severity": severities,
        "defects_by_priority": priorities,
        "defects_by_status": statuses,
        "evidence_provenance": provenance,
    }
    return (
        "You are preparing a concise municipal road inspection report for a government engineering department. "
        "Use cautious language: detections are AI-assisted and require engineer verification. Return valid JSON with "
        'two keys: "summary" as one short paragraph and "recommendations" as an array of exactly three actionable items. '
        "Do not invent costs, laws, road names, measurements, or defect counts. Here is the verified aggregate input:\n"
        "Never describe prepared demonstration media, mock detections, or route-interpolated coordinates as field-collected evidence. "
        + json.dumps(payload, default=dict)
    )


def _parse_ai_content(content: str) -> dict[str, str | list[str]]:
    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = cleaned.removeprefix("```json").removeprefix("```")
        cleaned = cleaned.removesuffix("```").strip()
    payload = json.loads(cleaned)
    summary = str(payload["summary"]).strip()
    recommendations = [str(item).strip() for item in payload["recommendations"]][:3]
    if not summary or len(recommendations) != 3:
        raise ValueError("AI report response was incomplete.")
    return {"summary": summary, "recommendations": recommendations, "source": "external AI API"}


def generate_report_sections(
    survey: SurveyRun,
    defects: list[Defect],
    provenance: dict,
) -> dict[str, str | list[str]]:
    settings = get_settings()
    if not (settings.ai_report_api_url and settings.ai_report_api_key and settings.ai_report_model):
        return _local_sections(survey, defects, provenance)

    try:
        response = httpx.post(
            settings.ai_report_api_url,
            headers={
                "Authorization": f"Bearer {settings.ai_report_api_key}",
                "Content-Type": "application/json",
            },
            json={
                "model": settings.ai_report_model,
                "messages": [
                    {"role": "system", "content": "Return only valid JSON. Do not include markdown."},
                    {"role": "user", "content": _report_prompt(survey, defects, provenance)},
                ],
                "temperature": 0.2,
            },
            timeout=settings.ai_report_timeout_seconds,
        )
        response.raise_for_status()
        content = response.json()["choices"][0]["message"]["content"]
        return _parse_ai_content(content)
    except (httpx.HTTPError, KeyError, IndexError, TypeError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("AI report generation failed; using local fallback: %s", exc)
        return _local_sections(survey, defects, provenance)

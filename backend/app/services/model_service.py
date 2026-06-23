from functools import lru_cache
from pathlib import Path

import yaml

from app.ai.mock_detector import MockDetector
from app.ai.yolo_detector import YOLODetector, canonicalize_label
from app.config import get_settings


DEFAULT_MODEL_CONFIG = {
    "supported_classes": [
        "pothole",
        "longitudinal_crack",
        "transverse_crack",
        "alligator_crack",
        "failed_patch",
        "damaged_manhole",
        "waterlogging",
        "faded_marking",
    ],
    "detection_threshold": 0.25,
    "per_class_thresholds": {
        "pothole": 0.25,
    },
    "class_aliases": {
        "d00": "longitudinal_crack",
        "d10": "transverse_crack",
        "d20": "alligator_crack",
        "d40": "pothole",
        "potholes": "pothole",
        "road_pothole": "pothole",
        "road_crack": "longitudinal_crack",
        "manhole_cover_damage": "damaged_manhole",
        "faded_road_marking": "faded_marking",
    },
    "model_image_size": 640,
    "model_iou_threshold": 0.45,
    "model_max_detections": 50,
    "model_device": "auto",
    "road_region_filter_enabled": True,
    "road_region_polygon": [
        [0.0, 0.38],
        [1.0, 0.38],
        [1.0, 1.0],
        [0.0, 1.0],
    ],
}


def _merge_model_config(loaded: dict) -> dict:
    merged = DEFAULT_MODEL_CONFIG.copy()
    merged["class_aliases"] = {
        **DEFAULT_MODEL_CONFIG["class_aliases"],
        **(loaded.get("class_aliases") or {}),
    }
    merged["per_class_thresholds"] = {
        **DEFAULT_MODEL_CONFIG["per_class_thresholds"],
        **(loaded.get("per_class_thresholds") or {}),
    }

    for key, value in loaded.items():
        if key in {"class_aliases", "per_class_thresholds"}:
            continue
        merged[key] = value

    return merged


def load_model_config() -> dict:
    config_path = Path(__file__).resolve().parents[1] / "ai" / "model_config.yaml"
    if not config_path.exists():
        return DEFAULT_MODEL_CONFIG.copy()

    with config_path.open("r", encoding="utf-8") as file:
        loaded = yaml.safe_load(file) or {}

    return _merge_model_config(loaded)


def _normalize_supported_classes(classes: list[str]) -> list[str]:
    deduplicated: list[str] = []
    seen: set[str] = set()
    for item in classes:
        normalized = canonicalize_label(item)
        if normalized and normalized not in seen:
            deduplicated.append(normalized)
            seen.add(normalized)
    return deduplicated


def _normalize_alias_mapping(alias_mapping: dict[str, str]) -> dict[str, str]:
    return {
        canonicalize_label(key): canonicalize_label(value)
        for key, value in alias_mapping.items()
        if canonicalize_label(key) and canonicalize_label(value)
    }


def _normalize_threshold_mapping(threshold_mapping: dict[str, float]) -> dict[str, float]:
    return {
        canonicalize_label(key): float(value)
        for key, value in threshold_mapping.items()
        if canonicalize_label(key)
    }


def _model_signature(model_path: Path) -> tuple[str, int, int]:
    if not model_path.exists():
        return (str(model_path.resolve()), 0, 0)

    stat = model_path.stat()
    return (str(model_path.resolve()), int(stat.st_mtime_ns), int(stat.st_size))


@lru_cache(maxsize=4)
def _build_cached_yolo_detector(
    model_path: str,
    model_signature: tuple[str, int, int],
    supported_classes: tuple[str, ...],
    threshold: float,
    per_class_thresholds: tuple[tuple[str, float], ...],
    class_aliases: tuple[tuple[str, str], ...],
    image_size: int,
    iou_threshold: float,
    max_detections: int,
    device: str,
) -> YOLODetector:
    del model_signature
    normalized_device = None if device == "auto" else device
    return YOLODetector(
        Path(model_path),
        supported_classes=list(supported_classes),
        threshold=threshold,
        per_class_thresholds=dict(per_class_thresholds),
        class_aliases=dict(class_aliases),
        image_size=image_size,
        iou_threshold=iou_threshold,
        max_detections=max_detections,
        device=normalized_device,
    )


def get_detector_mode() -> str:
    settings = get_settings()
    if settings.use_mock_detector or not settings.model_path.exists():
        return "mock"
    return "yolo"


def select_detector() -> MockDetector | YOLODetector:
    model_config = load_model_config()
    supported_classes = _normalize_supported_classes(model_config.get("supported_classes", []))
    class_aliases = _normalize_alias_mapping(model_config.get("class_aliases", {}))
    per_class_thresholds = _normalize_threshold_mapping(model_config.get("per_class_thresholds", {}))
    threshold = float(model_config.get("detection_threshold", 0.35))
    settings = get_settings()

    if get_detector_mode() == "mock":
        return MockDetector(supported_classes=supported_classes, threshold=threshold)

    return _build_cached_yolo_detector(
        model_path=str(settings.model_path),
        model_signature=_model_signature(settings.model_path),
        supported_classes=tuple(supported_classes),
        threshold=threshold,
        per_class_thresholds=tuple(sorted(per_class_thresholds.items())),
        class_aliases=tuple(sorted(class_aliases.items())),
        image_size=int(model_config.get("model_image_size", 960)),
        iou_threshold=float(model_config.get("model_iou_threshold", 0.45)),
        max_detections=int(model_config.get("model_max_detections", 50)),
        device=str(model_config.get("model_device", "auto")),
    )


def inspect_real_detector() -> dict:
    settings = get_settings()
    model_config = load_model_config()
    supported_classes = _normalize_supported_classes(model_config.get("supported_classes", []))

    if not settings.model_path.exists():
        return {
            "model_loadable": False,
            "model_error": None,
            "model_classes": [],
            "compatible_model_classes": [],
            "compatible_mappings": {},
            "warnings": ["Model weights are not present at the configured path."],
        }

    try:
        detector = _build_cached_yolo_detector(
            model_path=str(settings.model_path),
            model_signature=_model_signature(settings.model_path),
            supported_classes=tuple(supported_classes),
            threshold=float(model_config.get("detection_threshold", 0.35)),
            per_class_thresholds=tuple(
                sorted(_normalize_threshold_mapping(model_config.get("per_class_thresholds", {})).items())
            ),
            class_aliases=tuple(sorted(_normalize_alias_mapping(model_config.get("class_aliases", {})).items())),
            image_size=int(model_config.get("model_image_size", 960)),
            iou_threshold=float(model_config.get("model_iou_threshold", 0.45)),
            max_detections=int(model_config.get("model_max_detections", 50)),
            device=str(model_config.get("model_device", "auto")),
        )
        description = detector.describe()
        warnings: list[str] = []
        if not description["compatible_supported_classes"]:
            warnings.append(
                "The loaded model classes do not map to RoadWatch defect labels. Add class_aliases in model_config.yaml or use compatible weights."
            )

        return {
            "model_loadable": True,
            "model_error": None,
            "model_classes": description["model_classes"],
            "compatible_model_classes": description["compatible_supported_classes"],
            "compatible_mappings": description["compatible_mappings"],
            "warnings": warnings,
        }
    except Exception as exc:  # noqa: BLE001
        return {
            "model_loadable": False,
            "model_error": str(exc),
            "model_classes": [],
            "compatible_model_classes": [],
            "compatible_mappings": {},
            "warnings": ["RoadWatch could not load the configured detector weights."],
        }


def build_inspection_capability() -> dict:
    settings = get_settings()
    model_config = load_model_config()
    detector_mode = get_detector_mode()
    model_weights_present = settings.model_path.exists()
    detector_inspection = inspect_real_detector()
    road_region_filter_enabled = bool(model_config.get("road_region_filter_enabled", True))
    road_region_polygon = model_config.get("road_region_polygon", DEFAULT_MODEL_CONFIG["road_region_polygon"])
    compatible_model_classes = detector_inspection["compatible_model_classes"]

    guidance: list[str] = []
    if detector_mode == "mock":
        if not model_weights_present:
            guidance.append("Install trained weights at backend/app/ai/weights/best.pt to enable real inference.")
        else:
            guidance.append("A real model file is present, but USE_MOCK_DETECTOR is still enabled in .env.")
        guidance.append("Set USE_MOCK_DETECTOR=false in .env after the trained weights are validated.")
    else:
        if detector_inspection["model_loadable"]:
            guidance.append("YOLO inference is enabled for uploaded survey frames.")
        else:
            guidance.append("Real inference is selected, but the detector could not be loaded successfully.")

    if road_region_filter_enabled:
        guidance.append("Road-surface ROI filtering is active and keeps detections anchored to the lower road region.")
    else:
        guidance.append("Road-surface ROI filtering is disabled; false positives from sky, dashboard, and buildings may increase.")

    if compatible_model_classes:
        guidance.append(
            f"Compatible defect labels detected in the model: {', '.join(compatible_model_classes)}."
        )
    elif model_weights_present:
        guidance.append("No compatible pothole or road-damage labels were found in the loaded model metadata.")

    guidance.append("Use a road-facing survey clip with visible asphalt and stable forward motion for the most reliable results.")

    return {
        "detector_mode": detector_mode,
        "ready_for_real_detection": (
            detector_mode == "yolo"
            and model_weights_present
            and detector_inspection["model_loadable"]
            and bool(compatible_model_classes)
        ),
        "mock_mode_enabled": settings.use_mock_detector,
        "model_weights_present": model_weights_present,
        "model_loadable": bool(detector_inspection["model_loadable"]),
        "model_error": detector_inspection["model_error"],
        "model_weights_path": str(settings.model_path),
        "supported_classes": _normalize_supported_classes(model_config.get("supported_classes", [])),
        "model_classes": list(detector_inspection["model_classes"]),
        "compatible_model_classes": compatible_model_classes,
        "detection_threshold": float(model_config.get("detection_threshold", 0.35)),
        "road_region_filter_enabled": road_region_filter_enabled,
        "road_region_polygon": road_region_polygon,
        "frame_extraction_interval_seconds": settings.frame_extraction_interval_seconds,
        "sample_video_path": str(settings.sample_video_path),
        "sample_video_source_url": settings.sample_video_source_url,
        "warnings": detector_inspection["warnings"],
        "guidance": guidance,
    }


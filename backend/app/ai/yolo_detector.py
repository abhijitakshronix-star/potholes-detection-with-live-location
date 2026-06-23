import logging
import re
import types
from collections.abc import Mapping
from pathlib import Path

logger = logging.getLogger(__name__)


def canonicalize_label(value: str) -> str:
    normalized = re.sub(r"[^a-z0-9]+", "_", str(value).strip().lower())
    return normalized.strip("_")


def normalize_model_label(value: str, class_aliases: Mapping[str, str]) -> str:
    canonical_label = canonicalize_label(value)
    aliased = class_aliases.get(canonical_label, canonical_label)
    return canonicalize_label(aliased)


def clip_bbox(bbox: list[float], frame_width: int, frame_height: int) -> list[float] | None:
    if len(bbox) < 4 or frame_width <= 0 or frame_height <= 0:
        return None

    x1, y1, x2, y2 = bbox[:4]
    clipped = [
        max(0.0, min(float(frame_width), float(x1))),
        max(0.0, min(float(frame_height), float(y1))),
        max(0.0, min(float(frame_width), float(x2))),
        max(0.0, min(float(frame_height), float(y2))),
    ]

    if clipped[2] <= clipped[0] or clipped[3] <= clipped[1]:
        return None

    return clipped


def _patch_aattn_compat(nn_model: object) -> int:
    """Patch AAttn modules from ultralytics 8.3.63 checkpoints to run under 8.4.75.

    8.3.63 had separate qk (channels: all_head_dim*2) and v (channels: all_head_dim) Conv layers.
    8.4.75 merged them into a single qkv Conv and updated the forward to call self.qkv().
    We replace forward on any module that still carries the old qk/v layout.
    """
    import torch

    def _compat_forward(self, x):  # noqa: ANN001
        B, _, H, W = x.shape
        N = H * W
        # Reconstruct the concatenated qkv tensor from the two old convolutions.
        qkv = torch.cat([self.qk(x), self.v(x)], dim=1).flatten(2).transpose(1, 2)
        if self.area > 1:
            qkv = qkv.reshape(B * self.area, N // self.area, self.all_head_dim * 3)
            B, N, _ = qkv.shape
        q, k, v = (
            qkv.view(B, N, self.num_heads, self.head_dim * 3)
            .permute(0, 2, 3, 1)
            .split([self.head_dim, self.head_dim, self.head_dim], dim=2)
        )
        attn = (q.transpose(-2, -1) @ k) * (self.head_dim**-0.5)
        attn = attn.softmax(dim=-1)
        x = v @ attn.transpose(-2, -1)
        x = x.permute(0, 3, 1, 2)
        v = v.permute(0, 3, 1, 2)
        if self.area > 1:
            x = x.reshape(B // self.area, N * self.area, self.all_head_dim)
            v = v.reshape(B // self.area, N * self.area, self.all_head_dim)
            B, N, _ = x.shape
        x = x.reshape(B, H, W, self.all_head_dim).permute(0, 3, 1, 2).contiguous()
        v = v.reshape(B, H, W, self.all_head_dim).permute(0, 3, 1, 2).contiguous()
        x = x + self.pe(v)
        return self.proj(x)

    patched = 0
    for module in nn_model.modules():
        if hasattr(module, "qk") and hasattr(module, "v") and not hasattr(module, "qkv"):
            module.forward = types.MethodType(_compat_forward, module)
            patched += 1

    if patched:
        logger.info(
            "AAttn compat-patch: rewired %d module(s) (checkpoint from ultralytics 8.3.63).",
            patched,
        )
    return patched


class YOLODetector:
    def __init__(
        self,
        model_path: Path,
        supported_classes: list[str],
        threshold: float = 0.35,
        class_aliases: Mapping[str, str] | None = None,
        per_class_thresholds: Mapping[str, float] | None = None,
        image_size: int = 960,
        iou_threshold: float = 0.45,
        max_detections: int = 50,
        device: str | None = None,
    ) -> None:
        from ultralytics import YOLO

        self.model = YOLO(str(model_path))
        _patch_aattn_compat(self.model.model)
        self.supported_classes = {canonicalize_label(item) for item in supported_classes}
        self.class_aliases = {
            canonicalize_label(key): canonicalize_label(value)
            for key, value in (class_aliases or {}).items()
        }
        self.per_class_thresholds = {
            canonicalize_label(key): float(value)
            for key, value in (per_class_thresholds or {}).items()
        }
        self.threshold = float(threshold)
        self.image_size = int(image_size)
        self.iou_threshold = float(iou_threshold)
        self.max_detections = int(max_detections)
        self.device = device or None
        self.model_classes = self._read_model_classes()

    def _read_model_classes(self) -> list[str]:
        model_names = self.model.names
        if isinstance(model_names, dict):
            return [str(model_names[index]) for index in sorted(model_names)]
        return [str(item) for item in model_names]

    def describe(self) -> dict:
        compatible_mappings: dict[str, str] = {}
        unsupported_model_classes: list[str] = []

        for raw_label in self.model_classes:
            normalized_label = normalize_model_label(raw_label, self.class_aliases)
            if normalized_label in self.supported_classes:
                compatible_mappings[raw_label] = normalized_label
            else:
                unsupported_model_classes.append(raw_label)

        return {
            "model_classes": list(self.model_classes),
            "compatible_mappings": compatible_mappings,
            "compatible_supported_classes": sorted(set(compatible_mappings.values())),
            "unsupported_model_classes": unsupported_model_classes,
        }

    def detect(
        self,
        frame_path: Path,
        frame_number: int,
        timestamp_seconds: float,
        frame_width: int,
        frame_height: int,
    ) -> list[dict]:
        predict_kwargs = {
            "source": str(frame_path),
            "conf": self.threshold,
            "iou": self.iou_threshold,
            "imgsz": self.image_size,
            "max_det": self.max_detections,
            "verbose": False,
        }
        if self.device is not None:
            predict_kwargs["device"] = self.device

        results = self.model.predict(**predict_kwargs)
        detections: list[dict] = []

        for result in results:
            names = result.names
            for box in result.boxes:
                class_index = int(box.cls.item())
                raw_label = str(names[class_index])
                defect_type = normalize_model_label(raw_label, self.class_aliases)
                if defect_type not in self.supported_classes:
                    continue

                confidence = round(float(box.conf.item()), 2)
                minimum_confidence = self.per_class_thresholds.get(defect_type, self.threshold)
                if confidence < minimum_confidence:
                    continue

                clipped_bbox = clip_bbox(
                    [float(value) for value in box.xyxy.tolist()[0]],
                    frame_width=frame_width,
                    frame_height=frame_height,
                )
                if clipped_bbox is None:
                    continue

                detections.append(
                    {
                        "defect_type": defect_type,
                        "confidence": confidence,
                        "bbox": clipped_bbox,
                        "frame_number": frame_number,
                        "timestamp_seconds": timestamp_seconds,
                    }
                )

        return detections

from __future__ import annotations

import json
import random
import shutil
import xml.etree.ElementTree as ET
from dataclasses import asdict, dataclass
from pathlib import Path


RDD2022_CLASS_CODE_TO_NAME = {
    "D00": "longitudinal_crack",
    "D10": "transverse_crack",
    "D20": "alligator_crack",
    "D40": "pothole",
}
YOLO_CLASS_NAMES = list(RDD2022_CLASS_CODE_TO_NAME.values())
YOLO_CLASS_IDS = {
    code: index
    for index, code in enumerate(RDD2022_CLASS_CODE_TO_NAME)
}
COUNTRY_TOKENS = {
    "india": "India",
    "japan": "Japan",
    "czech": "Czech",
    "norway": "Norway",
    "united_states": "United_States",
    "china": "China",
    "china_motorbike": "China_MotorBike",
    "china_drone": "China_Drone",
    "usa": "United_States",
    "us": "United_States",
}
IMAGE_SUFFIXES = {".jpg", ".jpeg", ".png"}


@dataclass(frozen=True)
class RoadDamageObject:
    class_code: str
    class_name: str
    class_id: int
    xmin: int
    ymin: int
    xmax: int
    ymax: int


@dataclass(frozen=True)
class DatasetSample:
    image_path: Path
    xml_path: Path
    country: str
    width: int
    height: int
    objects: list[RoadDamageObject]


def parse_voc_annotation(xml_path: Path) -> tuple[int, int, list[RoadDamageObject]]:
    tree = ET.parse(xml_path)
    root = tree.getroot()

    width = int(float(root.findtext("size/width", default="0")))
    height = int(float(root.findtext("size/height", default="0")))
    if width <= 0 or height <= 0:
        raise ValueError(f"Annotation {xml_path} is missing a valid image size.")

    objects: list[RoadDamageObject] = []
    for object_node in root.findall("object"):
        class_code = (object_node.findtext("name") or "").strip()
        if class_code not in YOLO_CLASS_IDS:
            continue

        bbox_node = object_node.find("bndbox")
        if bbox_node is None:
            continue

        xmin = max(0, int(float(bbox_node.findtext("xmin", default="0"))))
        ymin = max(0, int(float(bbox_node.findtext("ymin", default="0"))))
        xmax = min(width, int(float(bbox_node.findtext("xmax", default=str(width)))))
        ymax = min(height, int(float(bbox_node.findtext("ymax", default=str(height)))))

        if xmax <= xmin or ymax <= ymin:
            continue

        objects.append(
            RoadDamageObject(
                class_code=class_code,
                class_name=RDD2022_CLASS_CODE_TO_NAME[class_code],
                class_id=YOLO_CLASS_IDS[class_code],
                xmin=xmin,
                ymin=ymin,
                xmax=xmax,
                ymax=ymax,
            )
        )

    return width, height, objects


def to_yolo_label_line(obj: RoadDamageObject, width: int, height: int) -> str:
    x_center = ((obj.xmin + obj.xmax) / 2) / width
    y_center = ((obj.ymin + obj.ymax) / 2) / height
    bbox_width = (obj.xmax - obj.xmin) / width
    bbox_height = (obj.ymax - obj.ymin) / height
    return f"{obj.class_id} {x_center:.6f} {y_center:.6f} {bbox_width:.6f} {bbox_height:.6f}"


def infer_country_from_path(path: Path) -> str:
    lowered_parts = [part.lower() for part in path.parts]
    for token, country in COUNTRY_TOKENS.items():
        if token in lowered_parts:
            return country
    return "Unknown"


def build_image_index(source_root: Path) -> dict[str, list[Path]]:
    image_index: dict[str, list[Path]] = {}
    for path in source_root.rglob("*"):
        if path.is_file() and path.suffix.lower() in IMAGE_SUFFIXES:
            image_index.setdefault(path.stem.lower(), []).append(path)
    return image_index


def _path_similarity_score(xml_path: Path, image_path: Path) -> tuple[int, int]:
    xml_parts = [part.lower() for part in xml_path.parts]
    image_parts = [part.lower() for part in image_path.parts]
    shared_parts = len(set(xml_parts) & set(image_parts))

    common_prefix = 0
    for left, right in zip(xml_parts, image_parts, strict=False):
        if left != right:
            break
        common_prefix += 1

    return common_prefix, shared_parts


def resolve_image_for_xml(xml_path: Path, image_index: dict[str, list[Path]]) -> Path | None:
    candidates = image_index.get(xml_path.stem.lower(), [])
    if not candidates:
        return None
    if len(candidates) == 1:
        return candidates[0]
    return max(candidates, key=lambda candidate: _path_similarity_score(xml_path, candidate))


def discover_training_samples(
    source_root: Path,
    countries: set[str] | None = None,
) -> list[DatasetSample]:
    image_index = build_image_index(source_root)
    samples: list[DatasetSample] = []

    normalized_countries = {country.lower() for country in countries} if countries else None
    for xml_path in sorted(source_root.rglob("*.xml")):
        lowered_parts = [part.lower() for part in xml_path.parts]
        if any(part in {"test", "test1", "test2"} for part in lowered_parts):
            continue

        country = infer_country_from_path(xml_path)
        if normalized_countries and country.lower() not in normalized_countries:
            continue

        image_path = resolve_image_for_xml(xml_path, image_index)
        if image_path is None:
            continue

        width, height, objects = parse_voc_annotation(xml_path)
        samples.append(
            DatasetSample(
                image_path=image_path,
                xml_path=xml_path,
                country=country,
                width=width,
                height=height,
                objects=objects,
            )
        )

    return samples


def split_samples(
    samples: list[DatasetSample],
    val_fraction: float = 0.15,
    seed: int = 42,
    max_samples: int | None = None,
) -> tuple[list[DatasetSample], list[DatasetSample]]:
    if not samples:
        return [], []

    grouped_samples: dict[str, list[DatasetSample]] = {}
    for sample in samples:
        grouped_samples.setdefault(sample.country, []).append(sample)

    randomizer = random.Random(seed)
    train_samples: list[DatasetSample] = []
    val_samples: list[DatasetSample] = []

    for country in sorted(grouped_samples):
        country_samples = list(grouped_samples[country])
        randomizer.shuffle(country_samples)
        if max_samples is not None:
            country_samples = country_samples[:max_samples]

        if len(country_samples) <= 1 or val_fraction <= 0:
            train_samples.extend(country_samples)
            continue

        val_count = int(round(len(country_samples) * val_fraction))
        val_count = max(1, min(len(country_samples) - 1, val_count))
        val_samples.extend(country_samples[:val_count])
        train_samples.extend(country_samples[val_count:])

    return train_samples, val_samples


def _reset_output_root(output_root: Path) -> None:
    for name in ("images", "labels"):
        shutil.rmtree(output_root / name, ignore_errors=True)


def _build_export_name(sample: DatasetSample, index: int) -> str:
    country_token = sample.country.lower().replace(" ", "_")
    return f"{country_token}_{sample.image_path.stem}_{index:06d}"


def _write_split(
    samples: list[DatasetSample],
    split_name: str,
    output_root: Path,
    source_root: Path,
) -> list[dict]:
    images_dir = output_root / "images" / split_name
    labels_dir = output_root / "labels" / split_name
    images_dir.mkdir(parents=True, exist_ok=True)
    labels_dir.mkdir(parents=True, exist_ok=True)

    manifest_rows: list[dict] = []
    for index, sample in enumerate(samples):
        export_name = _build_export_name(sample, index)
        image_destination = images_dir / f"{export_name}{sample.image_path.suffix.lower()}"
        label_destination = labels_dir / f"{export_name}.txt"

        shutil.copy2(sample.image_path, image_destination)
        label_lines = [
            to_yolo_label_line(obj, width=sample.width, height=sample.height)
            for obj in sample.objects
        ]
        label_destination.write_text("\n".join(label_lines), encoding="utf-8")

        manifest_rows.append(
            {
                "split": split_name,
                "country": sample.country,
                "image_path": str(sample.image_path),
                "xml_path": str(sample.xml_path),
                "relative_xml_path": str(sample.xml_path.relative_to(source_root)),
                "object_count": len(sample.objects),
                "export_image_path": str(image_destination),
                "export_label_path": str(label_destination),
            }
        )

    return manifest_rows


def write_dataset_yaml(output_root: Path) -> Path:
    dataset_yaml = output_root / "dataset.yaml"
    yaml_lines = [
        f"path: {output_root.resolve().as_posix()}",
        "train: images/train",
        "val: images/val",
        f"nc: {len(YOLO_CLASS_NAMES)}",
        "names:",
    ]
    yaml_lines.extend(
        f"  {index}: {name}"
        for index, name in enumerate(YOLO_CLASS_NAMES)
    )
    dataset_yaml.write_text("\n".join(yaml_lines) + "\n", encoding="utf-8")
    return dataset_yaml


def export_yolo_dataset(
    source_root: Path,
    output_root: Path,
    countries: set[str] | None = None,
    val_fraction: float = 0.15,
    seed: int = 42,
    max_samples_per_country: int | None = None,
) -> dict:
    output_root.mkdir(parents=True, exist_ok=True)
    _reset_output_root(output_root)

    samples = discover_training_samples(source_root=source_root, countries=countries)
    train_samples, val_samples = split_samples(
        samples=samples,
        val_fraction=val_fraction,
        seed=seed,
        max_samples=max_samples_per_country,
    )

    manifest_rows = []
    manifest_rows.extend(_write_split(train_samples, "train", output_root, source_root))
    manifest_rows.extend(_write_split(val_samples, "val", output_root, source_root))

    manifest_path = output_root / "manifest.json"
    manifest_path.write_text(json.dumps(manifest_rows, indent=2), encoding="utf-8")
    dataset_yaml = write_dataset_yaml(output_root)

    summary = {
        "source_root": str(source_root),
        "output_root": str(output_root),
        "countries": sorted({sample.country for sample in samples}),
        "train_images": len(train_samples),
        "val_images": len(val_samples),
        "total_images": len(train_samples) + len(val_samples),
        "class_names": YOLO_CLASS_NAMES,
        "dataset_yaml": str(dataset_yaml),
        "manifest_path": str(manifest_path),
    }
    (output_root / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


def find_extracted_country_root(raw_root: Path, country: str) -> Path | None:
    normalized_country = country.lower()
    exact_candidates = [
        path
        for path in raw_root.rglob("*")
        if path.is_dir() and path.name.lower() == f"rdd2022_{normalized_country}"
    ]
    if exact_candidates:
        return exact_candidates[0]

    for path in raw_root.rglob("*"):
        if not path.is_dir():
            continue
        lowered = path.name.lower()
        if lowered == normalized_country or lowered.endswith(f"_{normalized_country}"):
            return path

    return None


def download_manifest_path(raw_root: Path) -> Path:
    return raw_root / "download_manifest.json"


def save_download_manifest(raw_root: Path, manifest_rows: list[dict]) -> Path:
    manifest_path = download_manifest_path(raw_root)
    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_path.write_text(json.dumps(manifest_rows, indent=2), encoding="utf-8")
    return manifest_path

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))

from app.ai.rdd2022_training import export_yolo_dataset, find_extracted_country_root  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Convert official RDD2022 Pascal VOC annotations into a YOLO dataset for RoadWatch.",
    )
    parser.add_argument(
        "--country",
        action="append",
        dest="countries",
        default=None,
        help="Country dataset to include. Repeat for multiple countries. Defaults to India.",
    )
    parser.add_argument(
        "--source-root",
        type=Path,
        default=None,
        help="Path to an extracted RDD2022 folder. If omitted, the script auto-discovers it under datasets/rdd2022/raw.",
    )
    parser.add_argument(
        "--raw-root",
        type=Path,
        default=REPO_ROOT / "datasets" / "rdd2022" / "raw",
        help="Directory where download_rdd2022.py stores extracted datasets.",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        default=REPO_ROOT / "datasets" / "rdd2022" / "yolo" / "india",
        help="Directory where the converted YOLO dataset will be written.",
    )
    parser.add_argument(
        "--val-fraction",
        type=float,
        default=0.15,
        help="Fraction of training data to reserve for validation.",
    )
    parser.add_argument(
        "--seed",
        type=int,
        default=42,
        help="Deterministic seed for the train/val split.",
    )
    parser.add_argument(
        "--max-samples-per-country",
        type=int,
        default=None,
        help="Optional cap to create a smaller pilot dataset.",
    )
    return parser.parse_args()


def resolve_source_root(raw_root: Path, source_root: Path | None, countries: list[str]) -> Path:
    if source_root is not None:
        return source_root

    if len(countries) == 1:
        discovered = find_extracted_country_root(raw_root, countries[0])
        if discovered is not None:
            return discovered

    return raw_root


def main() -> int:
    args = parse_args()
    selected_countries = args.countries or ["India"]
    source_root = resolve_source_root(args.raw_root, args.source_root, selected_countries)
    if not source_root.exists():
        raise FileNotFoundError(
            f"Source root {source_root} does not exist. Download and extract the dataset first."
        )

    summary = export_yolo_dataset(
        source_root=source_root,
        output_root=args.output_root,
        countries=set(selected_countries),
        val_fraction=args.val_fraction,
        seed=args.seed,
        max_samples_per_country=args.max_samples_per_country,
    )
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

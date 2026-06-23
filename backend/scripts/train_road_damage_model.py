from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime, timezone
from itertools import repeat
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Train a RoadWatch road-damage detector from an RDD2022 YOLO dataset.",
    )
    parser.add_argument(
        "--data",
        type=Path,
        default=REPO_ROOT / "datasets" / "rdd2022" / "yolo" / "india" / "dataset.yaml",
        help="Path to the YOLO dataset.yaml file.",
    )
    parser.add_argument(
        "--base-weights",
        default="yolov8n.pt",
        help="Ultralytics base weights to fine-tune from.",
    )
    parser.add_argument("--epochs", type=int, default=50, help="Training epochs.")
    parser.add_argument("--imgsz", type=int, default=960, help="Training image size.")
    parser.add_argument("--batch", type=int, default=8, help="Batch size.")
    parser.add_argument("--patience", type=int, default=15, help="Early stopping patience.")
    parser.add_argument("--device", default="cpu", help="Training device, for example cpu, 0, or 0,1.")
    parser.add_argument("--workers", type=int, default=0, help="Data loader workers. Use 0 on Windows.")
    parser.add_argument(
        "--project",
        type=Path,
        default=REPO_ROOT / "backend" / "training_runs",
        help="Directory where Ultralytics stores run outputs.",
    )
    parser.add_argument(
        "--name",
        default="rdd2022-india",
        help="Run name inside the training project directory.",
    )
    parser.add_argument(
        "--integrate",
        action="store_true",
        help="Copy the resulting best.pt into backend/app/ai/weights/best.pt after training.",
    )
    parser.add_argument(
        "--integrate-path",
        type=Path,
        default=REPO_ROOT / "backend" / "app" / "ai" / "weights" / "best.pt",
        help="Destination path for the integrated production weights.",
    )
    return parser.parse_args()


def configure_ultralytics_runtime() -> None:
    if sys.platform != "win32":
        return

    import ultralytics.data.dataset as data_dataset
    import ultralytics.utils as ultralytics_utils

    ultralytics_utils.NUM_THREADS = 1
    data_dataset.NUM_THREADS = 1

    def sequential_cache_labels(self, path=Path("./labels.cache")):
        x = {"labels": []}
        nm, nf, ne, nc, msgs = 0, 0, 0, 0, []
        desc = f"{self.prefix}Scanning {path.parent / path.stem}..."
        total = len(self.im_files)
        nkpt, ndim = self.data.get("kpt_shape", (0, 0))
        if self.use_keypoints and (nkpt <= 0 or ndim not in {2, 3}):
            raise ValueError(
                "'kpt_shape' in data.yaml missing or incorrect. Should be a list with [number of keypoints, number of dims (2 for x,y or 3 for x,y,visible)]."
            )

        iterator = zip(
            self.im_files,
            self.label_files,
            repeat(self.prefix),
            repeat(self.use_keypoints),
            repeat(len(self.data["names"])),
            repeat(nkpt),
            repeat(ndim),
        )
        pbar = data_dataset.TQDM(iterator, desc=desc, total=total)
        for args in pbar:
            im_file, lb, shape, segments, keypoint, nm_f, nf_f, ne_f, nc_f, msg = data_dataset.verify_image_label(args)
            nm += nm_f
            nf += nf_f
            ne += ne_f
            nc += nc_f
            if im_file:
                x["labels"].append(
                    {
                        "im_file": im_file,
                        "shape": shape,
                        "cls": lb[:, 0:1],
                        "bboxes": lb[:, 1:],
                        "segments": segments,
                        "keypoints": keypoint,
                        "normalized": True,
                        "bbox_format": "xywh",
                    }
                )
            if msg:
                msgs.append(msg)
            pbar.desc = f"{desc} {nf} images, {nm + ne} backgrounds, {nc} corrupt"
        pbar.close()

        if msgs:
            data_dataset.LOGGER.info("\n".join(msgs))
        if nf == 0:
            data_dataset.LOGGER.warning(f"{self.prefix}WARNING No labels found in {path}. {data_dataset.HELP_URL}")
        x["hash"] = data_dataset.get_hash(self.label_files + self.im_files)
        x["results"] = nf, nm, ne, nc, len(self.im_files)
        x["msgs"] = msgs
        x["version"] = data_dataset.DATASET_CACHE_VERSION
        return x

    data_dataset.YOLODataset.cache_labels = sequential_cache_labels


def main() -> int:
    args = parse_args()
    if not args.data.exists():
        raise FileNotFoundError(f"Dataset file {args.data} does not exist.")

    try:
        from ultralytics import YOLO
    except ImportError as exc:
        raise RuntimeError(
            "Ultralytics is not installed. Install backend requirements and PyTorch before training."
        ) from exc

    configure_ultralytics_runtime()
    args.project.mkdir(parents=True, exist_ok=True)

    model = YOLO(args.base_weights)
    results = model.train(
        data=str(args.data),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        patience=args.patience,
        device=args.device,
        project=str(args.project),
        name=args.name,
        workers=args.workers,
        verbose=True,
    )

    run_directory = Path(results.save_dir)
    best_weights = run_directory / "weights" / "best.pt"
    if not best_weights.exists():
        raise FileNotFoundError(f"Training completed but {best_weights} was not created.")

    summary = {
        "trained_at_utc": datetime.now(timezone.utc).isoformat(),
        "dataset_yaml": str(args.data),
        "base_weights": args.base_weights,
        "epochs": args.epochs,
        "imgsz": args.imgsz,
        "batch": args.batch,
        "device": args.device,
        "run_directory": str(run_directory),
        "best_weights": str(best_weights),
        "integrated_weights": None,
    }

    if args.integrate:
        args.integrate_path.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(best_weights, args.integrate_path)
        summary["integrated_weights"] = str(args.integrate_path)

    summary_path = run_directory / "roadwatch_training_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

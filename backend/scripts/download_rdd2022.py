from __future__ import annotations

import argparse
import json
import shutil
import sys
import urllib.request
import zipfile
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))

from app.ai.rdd2022_training import save_download_manifest  # noqa: E402


COUNTRY_DOWNLOAD_URLS = {
    "India": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_India.zip",
    "Japan": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_Japan.zip",
    "Czech": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_Czech.zip",
    "Norway": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_Norway.zip",
    "United_States": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_United_States.zip",
    "China_MotorBike": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_China_MotorBike.zip",
    "China_Drone": "https://bigdatacup.s3.ap-northeast-1.amazonaws.com/2022/CRDDC2022/RDD2022/Country_Specific_Data_CRDDC2022/RDD2022_China_Drone.zip",
}


def download_file(url: str, destination: Path) -> None:
    destination.parent.mkdir(parents=True, exist_ok=True)
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "RoadWatchAI/1.0"},
    )
    with urllib.request.urlopen(request) as response, destination.open("wb") as output_file:
        shutil.copyfileobj(response, output_file)


def extract_zip(zip_path: Path, extract_root: Path) -> Path:
    destination = extract_root / zip_path.stem
    destination.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "r") as archive:
        archive.extractall(destination)
    return destination


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Download official RDD2022 country datasets for RoadWatch training.",
    )
    parser.add_argument(
        "--country",
        dest="countries",
        action="append",
        choices=sorted(COUNTRY_DOWNLOAD_URLS),
        help="Country-specific archive to download. Repeat for multiple countries. Defaults to India.",
    )
    parser.add_argument(
        "--output-root",
        type=Path,
        default=REPO_ROOT / "datasets" / "rdd2022" / "raw",
        help="Directory to store the downloaded zips and extracted folders.",
    )
    parser.add_argument(
        "--extract",
        action="store_true",
        help="Extract the downloaded zip file after download completes.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Re-download and re-extract even if the target files already exist.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    selected_countries = args.countries or ["India"]
    args.output_root.mkdir(parents=True, exist_ok=True)

    manifest_rows: list[dict] = []
    for country in selected_countries:
        url = COUNTRY_DOWNLOAD_URLS[country]
        zip_name = url.rsplit("/", maxsplit=1)[-1]
        zip_path = args.output_root / zip_name

        if args.force or not zip_path.exists():
            print(f"Downloading {country} from {url}")
            download_file(url, zip_path)
        else:
            print(f"Skipping download for {country}; {zip_path.name} already exists.")

        extracted_path = None
        if args.extract:
            extracted_path = args.output_root / zip_path.stem
            if args.force or not extracted_path.exists():
                print(f"Extracting {zip_path.name} into {extracted_path}")
                extracted_path = extract_zip(zip_path, args.output_root)
            else:
                print(f"Skipping extraction for {country}; {extracted_path.name} already exists.")

        manifest_rows.append(
            {
                "country": country,
                "url": url,
                "zip_path": str(zip_path),
                "zip_size_bytes": zip_path.stat().st_size if zip_path.exists() else None,
                "extracted_path": str(extracted_path) if extracted_path else None,
            }
        )

    manifest_path = save_download_manifest(args.output_root, manifest_rows)
    print(json.dumps({"downloads": manifest_rows, "manifest_path": str(manifest_path)}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

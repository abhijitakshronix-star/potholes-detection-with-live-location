from pathlib import Path
from shutil import copy2, copyfileobj

from fastapi import UploadFile

from app.config import get_settings
from app.utils.file_utils import build_filename, ensure_directory, relative_url


settings = get_settings()


def ensure_storage_directories() -> None:
    ensure_directory(settings.upload_dir)
    ensure_directory(settings.report_dir)


def ensure_upload_subdirectory(*parts: str) -> Path:
    return ensure_directory(settings.upload_dir.joinpath(*parts))


def ensure_report_subdirectory(*parts: str) -> Path:
    return ensure_directory(settings.report_dir.joinpath(*parts))


def save_upload_file(upload_file: UploadFile, *parts: str) -> tuple[Path, str]:
    extension = Path(upload_file.filename or "upload.bin").suffix or ".bin"
    directory = ensure_upload_subdirectory(*parts)
    filename = build_filename("asset", extension)
    destination = directory / filename

    with destination.open("wb") as buffer:
        copyfileobj(upload_file.file, buffer)

    return destination, relative_url(settings.upload_dir, destination, "/uploads")


def save_bytes(content: bytes, filename: str, *parts: str, report_file: bool = False) -> tuple[Path, str]:
    directory = ensure_report_subdirectory(*parts) if report_file else ensure_upload_subdirectory(*parts)
    destination = directory / filename
    destination.write_bytes(content)
    base_path = settings.report_dir if report_file else settings.upload_dir
    url_prefix = "/generated-reports" if report_file else "/uploads"
    return destination, relative_url(base_path, destination, url_prefix)


def copy_local_file(source_path: Path, *parts: str, prefix: str = "asset") -> tuple[Path, str]:
    extension = source_path.suffix or ".bin"
    directory = ensure_upload_subdirectory(*parts)
    destination = directory / build_filename(prefix, extension)
    copy2(source_path, destination)
    return destination, relative_url(settings.upload_dir, destination, "/uploads")


def build_report_path(filename: str, *parts: str) -> tuple[Path, str]:
    directory = ensure_report_subdirectory(*parts)
    destination = directory / filename
    return destination, relative_url(settings.report_dir, destination, "/generated-reports")


def resolve_local_path_from_url(url: str | None) -> Path | None:
    if not url:
        return None
    if url.startswith("/uploads/"):
        relative = url.removeprefix("/uploads/")
        return settings.upload_dir / relative
    if url.startswith("/generated-reports/"):
        relative = url.removeprefix("/generated-reports/")
        return settings.report_dir / relative
    return None

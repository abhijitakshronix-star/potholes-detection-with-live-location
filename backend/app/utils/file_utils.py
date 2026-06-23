from datetime import datetime
from pathlib import Path
from uuid import uuid4


def ensure_directory(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    return path


def build_filename(prefix: str, extension: str) -> str:
    timestamp = datetime.utcnow().strftime("%Y%m%d%H%M%S")
    clean_extension = extension.lstrip(".") or "bin"
    return f"{prefix}_{timestamp}_{uuid4().hex[:8]}.{clean_extension}"


def relative_url(base_path: Path, absolute_path: Path, url_prefix: str) -> str:
    relative_path = absolute_path.relative_to(base_path).as_posix()
    return f"{url_prefix.rstrip('/')}/{relative_path}"

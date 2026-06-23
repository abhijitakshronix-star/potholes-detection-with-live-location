import logging
from pathlib import Path
import subprocess

from app.services.storage_service import ensure_upload_subdirectory

logger = logging.getLogger(__name__)


def _extract_frames_with_cv2(
    video_path: Path,
    survey_id: str,
    interval_seconds: int,
) -> list[dict[str, float | int | str | Path]]:
    import cv2

    frames_directory = ensure_upload_subdirectory("frames", survey_id)
    capture = cv2.VideoCapture(str(video_path))
    fps = capture.get(cv2.CAP_PROP_FPS) or 1
    total_frames = int(capture.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    frame_step = max(int(fps * interval_seconds), 1)

    extracted_frames: list[dict[str, float | int | str | Path]] = []
    frame_index = 0
    exported_index = 0

    while True:
        success, frame = capture.read()
        if not success:
            break

        if frame_index % frame_step == 0:
            timestamp_seconds = frame_index / fps if fps else float(frame_index)
            filename = frames_directory / f"frame_{exported_index:05d}.jpg"
            cv2.imwrite(str(filename), frame)
            height, width = frame.shape[:2]
            extracted_frames.append(
                {
                    "path": filename,
                    "frame_number": frame_index,
                    "timestamp_seconds": round(timestamp_seconds, 2),
                    "frame_width": width,
                    "frame_height": height,
                }
            )
            exported_index += 1

        frame_index += 1

    capture.release()

    if total_frames and not extracted_frames:
        raise RuntimeError("Video was readable but no frames were extracted.")

    return extracted_frames


def _extract_frames_with_ffmpeg(
    video_path: Path,
    survey_id: str,
    interval_seconds: int,
) -> list[dict[str, float | int | str | Path]]:
    try:
        import imageio_ffmpeg
    except ImportError as exc:
        raise RuntimeError("Video frame extraction requires OpenCV or imageio-ffmpeg.") from exc

    frames_directory = ensure_upload_subdirectory("frames", survey_id)
    for existing_frame in frames_directory.glob("frame_*.jpg"):
        existing_frame.unlink()

    metadata_reader = imageio_ffmpeg.read_frames(str(video_path))
    metadata = next(metadata_reader)
    metadata_reader.close()

    fps = float(metadata.get("fps") or 1)
    frame_size = metadata.get("size") or metadata.get("source_size") or (0, 0)
    frame_width = int(frame_size[0]) if len(frame_size) >= 2 else 0
    frame_height = int(frame_size[1]) if len(frame_size) >= 2 else 0
    ffmpeg_path = imageio_ffmpeg.get_ffmpeg_exe()
    output_pattern = frames_directory / "frame_%05d.jpg"

    result = subprocess.run(
        [
            ffmpeg_path,
            "-hide_banner",
            "-loglevel",
            "error",
            "-y",
            "-i",
            str(video_path),
            "-vf",
            f"fps=1/{max(interval_seconds, 1)}",
            str(output_pattern),
        ],
        capture_output=True,
        text=True,
        check=False,
    )

    if result.returncode != 0:
        stderr = result.stderr.strip() or "unknown ffmpeg error"
        raise RuntimeError(f"FFmpeg frame extraction failed: {stderr}")

    extracted_frames: list[dict[str, float | int | str | Path]] = []
    for exported_index, filename in enumerate(sorted(frames_directory.glob("frame_*.jpg"))):
        timestamp_seconds = round(exported_index * max(interval_seconds, 1), 2)
        extracted_frames.append(
            {
                "path": filename,
                "frame_number": int(round(timestamp_seconds * fps)),
                "timestamp_seconds": timestamp_seconds,
                "frame_width": frame_width,
                "frame_height": frame_height,
            }
        )

    if not extracted_frames:
        raise RuntimeError("Video was readable but no frames were extracted.")

    return extracted_frames


def extract_frames(
    video_path: Path,
    survey_id: str,
    interval_seconds: int,
) -> list[dict[str, float | int | str | Path]]:
    try:
        import cv2
    except ImportError:
        return _extract_frames_with_ffmpeg(video_path, survey_id, interval_seconds)

    return _extract_frames_with_cv2(video_path, survey_id, interval_seconds)


def get_video_frame_count(video_path: Path, interval_seconds: int) -> int:
    """Fast estimation of how many frames will be extracted at the given interval."""
    try:
        import cv2
        cap = cv2.VideoCapture(str(video_path))
        fps = cap.get(cv2.CAP_PROP_FPS) or 1.0
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        cap.release()
        if total and fps:
            duration = total / fps
            return max(1, int(duration / max(interval_seconds, 1)))
    except Exception:
        pass
    return 0


def stream_frames(
    video_path: Path,
    survey_id: str,
    interval_seconds: int,
):
    """Generator — yields one frame dict at a time so detection can start immediately."""
    import cv2

    frames_directory = ensure_upload_subdirectory("frames", survey_id)
    capture = cv2.VideoCapture(str(video_path))
    fps = capture.get(cv2.CAP_PROP_FPS) or 1.0
    frame_step = max(int(fps * interval_seconds), 1)

    frame_index = 0
    exported_index = 0

    try:
        while True:
            success, frame = capture.read()
            if not success:
                break
            if frame_index % frame_step == 0:
                timestamp_seconds = frame_index / fps
                filename = frames_directory / f"frame_{exported_index:05d}.jpg"
                cv2.imwrite(str(filename), frame)
                height, width = frame.shape[:2]
                yield {
                    "path": filename,
                    "frame_number": frame_index,
                    "timestamp_seconds": round(timestamp_seconds, 2),
                    "frame_width": width,
                    "frame_height": height,
                }
                exported_index += 1
            frame_index += 1
    finally:
        capture.release()

    if exported_index == 0:
        raise RuntimeError("Video was readable but no frames were extracted.")


def create_annotated_video(
    annotated_frames_dir: Path,
    output_path: Path,
    playback_fps: float = 6.0,
) -> Path | None:
    frame_files = sorted(annotated_frames_dir.glob("aframe_*.jpg"))
    if not frame_files:
        return None

    # Primary: ffmpeg with H.264 (libx264 + yuv420p) — required for browser playback.
    # mp4v (MPEG-4 Part 2) is not decodable by Chrome/Firefox/Safari.
    try:
        import imageio_ffmpeg

        ffmpeg_path = imageio_ffmpeg.get_ffmpeg_exe()
        input_pattern = str(annotated_frames_dir / "aframe_%05d.jpg")
        result = subprocess.run(
            [
                ffmpeg_path,
                "-hide_banner",
                "-loglevel",
                "error",
                "-y",
                "-framerate",
                str(int(playback_fps)),
                "-i",
                input_pattern,
                "-c:v",
                "libx264",
                "-pix_fmt",
                "yuv420p",
                "-preset",
                "fast",
                "-movflags",
                "+faststart",
                str(output_path),
            ],
            capture_output=True,
            text=True,
            check=False,
        )
        if result.returncode == 0 and output_path.exists() and output_path.stat().st_size > 0:
            return output_path
        logger.warning("ffmpeg H.264 encode failed (rc=%d): %s", result.returncode, result.stderr.strip())
    except Exception as exc:
        logger.warning("ffmpeg annotated video encode skipped: %s", exc)

    # Fallback: OpenCV mp4v — works locally but may not play in browsers.
    try:
        import cv2
    except ImportError:
        return None

    first = cv2.imread(str(frame_files[0]))
    if first is None:
        return None

    height, width = first.shape[:2]
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(output_path), fourcc, playback_fps, (width, height))

    for frame_file in frame_files:
        img = cv2.imread(str(frame_file))
        if img is not None:
            writer.write(img)

    writer.release()
    return output_path if output_path.exists() else None


def prepare_image_frame(image_path: Path, survey_id: str) -> list[dict[str, float | int | str | Path]]:
    try:
        from PIL import Image
    except ImportError as exc:
        raise RuntimeError("Pillow is required for image ingestion.") from exc

    frames_directory = ensure_upload_subdirectory("frames", survey_id)
    destination = frames_directory / "frame_00000.jpg"
    if image_path != destination:
        destination.write_bytes(image_path.read_bytes())

    with Image.open(destination) as image:
        width, height = image.size

    return [
        {
            "path": destination,
            "frame_number": 0,
            "timestamp_seconds": 0.0,
            "frame_width": width,
            "frame_height": height,
        }
    ]

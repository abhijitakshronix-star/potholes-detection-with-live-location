from pathlib import Path
from shutil import copyfile

LABEL_COLORS: dict[str, tuple[int, int, int]] = {
    "pothole": (0, 60, 255),
    "longitudinal_crack": (0, 200, 100),
    "transverse_crack": (0, 180, 80),
    "alligator_crack": (0, 160, 60),
    "failed_patch": (200, 100, 0),
    "damaged_manhole": (180, 0, 180),
    "waterlogging": (255, 140, 0),
    "faded_marking": (100, 100, 200),
}


def annotate_frame(
    source_path: Path,
    destination_path: Path,
    bbox: tuple[float, float, float, float],
    label: str,
) -> Path:
    try:
        import cv2
    except ImportError:
        copyfile(source_path, destination_path)
        return destination_path

    frame = cv2.imread(str(source_path))
    if frame is None:
        copyfile(source_path, destination_path)
        return destination_path

    x1, y1, x2, y2 = [int(value) for value in bbox]
    cv2.rectangle(frame, (x1, y1), (x2, y2), (0, 102, 255), 2)
    cv2.putText(
        frame,
        label,
        (x1, max(y1 - 10, 20)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.6,
        (18, 18, 18),
        3,
        cv2.LINE_AA,
    )
    cv2.putText(
        frame,
        label,
        (x1, max(y1 - 10, 20)),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.6,
        (255, 255, 255),
        1,
        cv2.LINE_AA,
    )
    cv2.imwrite(str(destination_path), frame)
    return destination_path


def annotate_frame_all_detections(
    source_path: Path,
    destination_path: Path,
    detections: list[dict],
) -> Path:
    """Draw all detections on one frame and save it."""
    try:
        import cv2
    except ImportError:
        copyfile(source_path, destination_path)
        return destination_path

    frame = cv2.imread(str(source_path))
    if frame is None:
        copyfile(source_path, destination_path)
        return destination_path

    for det in detections:
        x1, y1, x2, y2 = [int(v) for v in det["bbox"]]
        defect_type = str(det.get("defect_type", "defect"))
        confidence = float(det.get("confidence", 0))
        label = f"{defect_type.replace('_', ' ')} {confidence:.0%}"
        color = LABEL_COLORS.get(defect_type, (0, 102, 255))

        cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 1)
        tag_y = max(y1 - 4, th + 4)
        cv2.rectangle(frame, (x1, tag_y - th - 4), (x1 + tw + 4, tag_y + 2), color, -1)
        cv2.putText(frame, label, (x1 + 2, tag_y - 2), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1, cv2.LINE_AA)

    cv2.imwrite(str(destination_path), frame)
    return destination_path

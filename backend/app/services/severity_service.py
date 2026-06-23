def calculate_severity(
    defect_type: str,
    confidence: float,
    bbox: tuple[float, float, float, float],
    frame_width: int,
    frame_height: int,
) -> dict[str, float | str]:
    x1, y1, x2, y2 = bbox
    bbox_area = max(x2 - x1, 0) * max(y2 - y1, 0)
    frame_area = max(frame_width * frame_height, 1)
    area_ratio = bbox_area / frame_area

    severity = "low"
    if defect_type == "pothole" and area_ratio > 0.08:
        severity = "high"
    elif defect_type == "alligator_crack" and area_ratio > 0.12:
        severity = "high"
    elif defect_type == "damaged_manhole" and confidence > 0.8:
        severity = "high"
    elif defect_type == "waterlogging" and confidence > 0.85:
        severity = "high"
    elif defect_type == "pothole" and 0.03 <= area_ratio <= 0.08:
        severity = "medium"
    elif defect_type == "longitudinal_crack" and area_ratio > 0.05:
        severity = "medium"
    elif defect_type == "failed_patch" and confidence > 0.7:
        severity = "medium"

    repair_priority = "low"
    if severity == "high":
        repair_priority = "urgent" if defect_type in {"pothole", "damaged_manhole", "waterlogging"} else "high"
    elif severity == "medium":
        repair_priority = "medium"

    recommendation = "inspection required"
    if repair_priority == "urgent":
        recommendation = "urgent repair"
    elif defect_type in {"alligator_crack", "failed_patch"}:
        recommendation = "resurfacing needed"
    elif severity == "low":
        recommendation = "monitor during next survey"

    return {
        "severity": severity,
        "repair_priority": repair_priority,
        "recommendation": recommendation,
        "area_ratio": round(area_ratio, 4),
    }

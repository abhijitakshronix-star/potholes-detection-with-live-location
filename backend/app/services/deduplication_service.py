from app.utils.geo_utils import haversine_distance_meters


def deduplicate_detections(
    detections: list[dict],
    max_distance_meters: float,
    max_time_seconds: float,
) -> list[dict]:
    groups: list[list[dict]] = []

    for detection in sorted(detections, key=lambda item: item["timestamp_seconds"]):
        matched_group: list[dict] | None = None

        for group in groups:
            representative = max(group, key=lambda item: item["confidence"])
            avg_latitude = sum(item["latitude"] for item in group) / len(group)
            avg_longitude = sum(item["longitude"] for item in group) / len(group)
            same_type = representative["defect_type"] == detection["defect_type"]
            close_in_time = abs(representative["timestamp_seconds"] - detection["timestamp_seconds"]) <= max_time_seconds
            close_in_space = (
                haversine_distance_meters(
                    avg_latitude,
                    avg_longitude,
                    detection["latitude"],
                    detection["longitude"],
                )
                <= max_distance_meters
            )

            if same_type and close_in_time and close_in_space:
                matched_group = group
                break

        if matched_group is None:
            groups.append([detection])
        else:
            matched_group.append(detection)

    merged_detections: list[dict] = []
    for index, group in enumerate(groups, start=1):
        best_detection = max(group, key=lambda item: item["confidence"])
        merged = dict(best_detection)
        merged["latitude"] = round(sum(item["latitude"] for item in group) / len(group), 6)
        merged["longitude"] = round(sum(item["longitude"] for item in group) / len(group), 6)
        merged["duplicate_group_id"] = f"dup-{index:04d}"
        merged["duplicate_count"] = len(group)
        merged_detections.append(merged)

    return merged_detections

from collections.abc import Sequence


NormalizedPoint = tuple[float, float]


def normalized_polygon_to_pixels(
    polygon: Sequence[Sequence[float]],
    frame_width: int,
    frame_height: int,
) -> list[tuple[float, float]]:
    return [
        (
            max(0.0, min(1.0, float(point[0]))) * frame_width,
            max(0.0, min(1.0, float(point[1]))) * frame_height,
        )
        for point in polygon
        if len(point) >= 2
    ]


def point_in_polygon(point: tuple[float, float], polygon: Sequence[tuple[float, float]]) -> bool:
    x, y = point
    is_inside = False
    polygon_size = len(polygon)

    if polygon_size < 3:
        return False

    previous_index = polygon_size - 1
    for current_index in range(polygon_size):
        current_x, current_y = polygon[current_index]
        previous_x, previous_y = polygon[previous_index]

        crosses_scanline = (current_y > y) != (previous_y > y)
        if crosses_scanline:
            denominator = previous_y - current_y
            intersection_x = (previous_x - current_x) * (y - current_y) / denominator + current_x
            if x < intersection_x:
                is_inside = not is_inside

        previous_index = current_index

    return is_inside


def detection_touches_road_region(
    bbox: Sequence[float],
    frame_width: int,
    frame_height: int,
    normalized_polygon: Sequence[Sequence[float]],
) -> bool:
    if len(bbox) < 4 or frame_width <= 0 or frame_height <= 0:
        return False

    polygon = normalized_polygon_to_pixels(normalized_polygon, frame_width, frame_height)
    if len(polygon) < 3:
        return True

    x1, _, x2, y2 = [float(value) for value in bbox[:4]]
    road_contact_point = ((x1 + x2) / 2, y2)
    return point_in_polygon(road_contact_point, polygon)


def filter_detections_to_road_region(
    detections: Sequence[dict],
    frame_width: int,
    frame_height: int,
    normalized_polygon: Sequence[Sequence[float]],
) -> list[dict]:
    return [
        detection
        for detection in detections
        if detection_touches_road_region(
            detection.get("bbox", []),
            frame_width,
            frame_height,
            normalized_polygon,
        )
    ]

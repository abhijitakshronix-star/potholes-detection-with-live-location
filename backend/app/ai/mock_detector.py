import random
from pathlib import Path


class MockDetector:
    def __init__(self, supported_classes: list[str], threshold: float = 0.35) -> None:
        self.supported_classes = supported_classes
        self.threshold = threshold

    def detect(
        self,
        frame_path: Path,
        frame_number: int,
        timestamp_seconds: float,
        frame_width: int,
        frame_height: int,
    ) -> list[dict]:
        seed = hash((frame_path.name, frame_number, round(timestamp_seconds, 1)))
        randomizer = random.Random(seed)

        detections: list[dict] = []
        detection_count = randomizer.choice([0, 1, 1, 2])

        for _ in range(detection_count):
            defect_type = randomizer.choice(self.supported_classes)
            width = randomizer.randint(max(frame_width // 10, 30), max(frame_width // 4, 40))
            height = randomizer.randint(max(frame_height // 12, 30), max(frame_height // 3, 40))
            x1 = randomizer.randint(0, max(frame_width - width - 1, 1))
            y1 = randomizer.randint(max(frame_height // 3, 0), max(frame_height - height - 1, 1))
            bbox = [x1, y1, x1 + width, y1 + height]
            confidence = round(randomizer.uniform(max(self.threshold, 0.45), 0.96), 2)

            detections.append(
                {
                    "defect_type": defect_type,
                    "confidence": confidence,
                    "bbox": bbox,
                    "frame_number": frame_number,
                    "timestamp_seconds": timestamp_seconds,
                }
            )

        return detections

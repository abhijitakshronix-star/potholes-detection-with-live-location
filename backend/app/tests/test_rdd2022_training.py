from pathlib import Path

from app.ai.rdd2022_training import (
    YOLO_CLASS_NAMES,
    discover_training_samples,
    export_yolo_dataset,
    parse_voc_annotation,
    to_yolo_label_line,
)


def _write_sample_annotation(xml_path: Path, label: str) -> None:
    xml_path.parent.mkdir(parents=True, exist_ok=True)
    xml_path.write_text(
        f"""
<annotation>
  <size>
    <width>1280</width>
    <height>720</height>
  </size>
  <object>
    <name>{label}</name>
    <bndbox>
      <xmin>100</xmin>
      <ymin>200</ymin>
      <xmax>500</xmax>
      <ymax>460</ymax>
    </bndbox>
  </object>
</annotation>
""".strip(),
        encoding="utf-8",
    )


def test_parse_voc_annotation_keeps_supported_rdd2022_labels(tmp_path: Path):
    xml_path = tmp_path / "sample.xml"
    _write_sample_annotation(xml_path, "D40")

    width, height, objects = parse_voc_annotation(xml_path)

    assert width == 1280
    assert height == 720
    assert len(objects) == 1
    assert objects[0].class_name == "pothole"
    assert to_yolo_label_line(objects[0], width=width, height=height).startswith("3 ")


def test_discover_training_samples_ignores_test_xmls(tmp_path: Path):
    train_image = tmp_path / "RDD2022_India" / "India" / "train" / "images" / "frame_001.jpg"
    test_image = tmp_path / "RDD2022_India" / "India" / "test" / "images" / "frame_002.jpg"
    train_image.parent.mkdir(parents=True, exist_ok=True)
    test_image.parent.mkdir(parents=True, exist_ok=True)
    train_image.write_bytes(b"train")
    test_image.write_bytes(b"test")

    _write_sample_annotation(
        tmp_path / "RDD2022_India" / "India" / "train" / "annotations" / "frame_001.xml",
        "D40",
    )
    _write_sample_annotation(
        tmp_path / "RDD2022_India" / "India" / "test" / "annotations" / "frame_002.xml",
        "D10",
    )

    samples = discover_training_samples(tmp_path, countries={"India"})

    assert len(samples) == 1
    assert samples[0].country == "India"
    assert samples[0].objects[0].class_name == "pothole"


def test_export_yolo_dataset_writes_dataset_yaml_and_labels(tmp_path: Path):
    source_root = tmp_path / "source"
    image_root = source_root / "RDD2022_India" / "India" / "train" / "images"
    annotation_root = source_root / "RDD2022_India" / "India" / "train" / "annotations"
    image_root.mkdir(parents=True, exist_ok=True)
    annotation_root.mkdir(parents=True, exist_ok=True)

    for index, label in enumerate(("D40", "D10"), start=1):
        image_path = image_root / f"frame_{index:03d}.jpg"
        image_path.write_bytes(b"image-bytes")
        _write_sample_annotation(annotation_root / f"frame_{index:03d}.xml", label)

    output_root = tmp_path / "yolo"
    summary = export_yolo_dataset(
        source_root=source_root,
        output_root=output_root,
        countries={"India"},
        val_fraction=0.5,
        seed=7,
    )

    assert summary["total_images"] == 2
    assert summary["class_names"] == YOLO_CLASS_NAMES
    assert (output_root / "dataset.yaml").exists()
    assert len(list((output_root / "images" / "train").glob("*.jpg"))) == 1
    assert len(list((output_root / "images" / "val").glob("*.jpg"))) == 1
    assert len(list((output_root / "labels" / "train").glob("*.txt"))) == 1
    assert len(list((output_root / "labels" / "val").glob("*.txt"))) == 1

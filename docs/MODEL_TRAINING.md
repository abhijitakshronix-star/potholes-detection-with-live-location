# Model Training

This project can now train a real road-damage model from the official `RDD2022` dataset and copy the resulting `best.pt` into the live RoadWatch weights path.

## Official Dataset

RoadWatch uses the official `RDD2022` challenge dataset published by the RoadDamageDetector project.

- Source repo: `https://github.com/sekilab/RoadDamageDetector`
- Recommended country pack for this project: `RDD2022_India.zip`
- Damage classes:
  - `D00` -> `longitudinal_crack`
  - `D10` -> `transverse_crack`
  - `D20` -> `alligator_crack`
  - `D40` -> `pothole`

## 1. Install Training Dependencies

Use the Python 3.10 virtual environment in the repo root.

```bash
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
.\.venv\Scripts\python.exe -m pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
```

If you have a CUDA-capable GPU, install the matching PyTorch CUDA wheel instead of the CPU wheel.

## 2. Download the Official Dataset

```bash
.\.venv\Scripts\python.exe backend\scripts\download_rdd2022.py --country India --extract
```

Default download location:

- `datasets/rdd2022/raw/RDD2022_India.zip`
- `datasets/rdd2022/raw/RDD2022_India/`

## 3. Convert Pascal VOC to YOLO

```bash
.\.venv\Scripts\python.exe backend\scripts\prepare_rdd2022_yolo.py --country India
```

Default output location:

- `datasets/rdd2022/yolo/india/dataset.yaml`

## 4. Train and Integrate the Model

```bash
.\.venv\Scripts\python.exe backend\scripts\train_road_damage_model.py --device cpu --epochs 50 --batch 8 --integrate
```

This writes training artifacts to:

- `backend/training_runs/rdd2022-india/`

And copies the best checkpoint to:

- `backend/app/ai/weights/best.pt`

## 5. Turn On Real Detection

After `best.pt` exists:

1. Set `USE_MOCK_DETECTOR=false` in `.env`
2. Start the backend
3. Check `GET /api/system/inspection-capability`

RoadWatch will report real-mode readiness only when:

- weights are present
- the detector loads successfully
- the model labels map to supported road-damage classes

## Notes

- `RDD2022_India.zip` is about `502 MB`, so it is the best default for this project.
- For better generalization, you can repeat `--country` with `United_States`, `Japan`, or `Czech`.
- CPU training works, but it is much slower than GPU training.

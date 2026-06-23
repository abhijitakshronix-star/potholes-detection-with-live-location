import { screen } from "@testing-library/react";
import { vi } from "vitest";

import { UploadPage } from "../pages/Upload";
import { renderWithProviders } from "./render";


vi.mock("../services/api", () => ({
  uploadSurvey: vi.fn(),
  seedDemo: vi.fn(),
  runSampleVideoDemo: vi.fn(),
  getSurveyStatus: vi.fn(),
  getInspectionCapability: vi.fn().mockResolvedValue({
    detector_mode: "mock",
    ready_for_real_detection: false,
    mock_mode_enabled: true,
    model_weights_present: false,
    model_loadable: false,
    model_error: null,
    model_weights_path: "backend/app/ai/weights/best.pt",
    supported_classes: ["pothole"],
    model_classes: [],
    compatible_model_classes: [],
    detection_threshold: 0.35,
    road_region_filter_enabled: true,
    road_region_polygon: [[0, 0.38], [1, 0.38], [1, 1], [0, 1]],
    frame_extraction_interval_seconds: 1,
    sample_video_path: "datasets/samples/mixkit-city-windshield-29335-720.mp4",
    sample_video_source_url: "https://mixkit.co/free-stock-video/cars-driving-through-a-city-early-in-the-morning-29335/",
    warnings: ["Model weights are not present at the configured path."],
    guidance: ["Install trained weights."],
  }),
}));


test("upload form renders expected fields", async () => {
  renderWithProviders(<UploadPage />);

  expect(await screen.findByText("Upload Survey")).toBeInTheDocument();
  expect(await screen.findByText("Workflow demo mode")).toBeInTheDocument();
  expect(screen.getByText("Survey title")).toBeInTheDocument();
  expect(screen.getByText("Road video")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Run Sample Road Video/i })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Start Processing/i })).toBeInTheDocument();
});

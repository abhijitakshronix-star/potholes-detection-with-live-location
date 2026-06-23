import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { render } from "@testing-library/react";
import { vi } from "vitest";

import { SurveyReviewPage } from "../pages/SurveyReview";


vi.mock("../components/DefectMap", () => ({
  DefectMap: ({ selectedId }: { selectedId?: string | null }) => <div>Mock map selected {selectedId}</div>,
}));

vi.mock("../services/api", () => ({
  getSurvey: vi.fn().mockResolvedValue({
    id: "survey-1",
    title: "Downloaded Road Video Demo",
    description: "Sample road-driving clip queued for review.",
    video_url: "/uploads/surveys/videos/demo.mp4",
    status: "completed",
    total_frames: 18,
    processed_frames: 18,
    total_defects: 2,
    route_geojson: JSON.stringify({
      geometry: {
        coordinates: [
          [73.8567, 18.5204],
          [73.8579, 18.5221],
        ],
      },
    }),
    created_at: new Date().toISOString(),
  }),
  getSurveyDefects: vi.fn().mockResolvedValue([
    {
      id: "defect-1",
      survey_run_id: "survey-1",
      defect_type: "pothole",
      confidence: 0.91,
      severity: "high",
      repair_priority: "urgent",
      latitude: 18.5204,
      longitude: 73.8567,
      frame_number: 12,
      timestamp_seconds: 4,
      image_url: "/uploads/demo/defect-1.jpg",
      bbox_x1: 10,
      bbox_y1: 20,
      bbox_x2: 110,
      bbox_y2: 120,
      status: "Verified",
      duplicate_group_id: "group-1",
      created_at: new Date().toISOString(),
      repair_task: null,
    },
    {
      id: "defect-2",
      survey_run_id: "survey-1",
      defect_type: "longitudinal_crack",
      confidence: 0.74,
      severity: "medium",
      repair_priority: "high",
      latitude: 18.5211,
      longitude: 73.8574,
      frame_number: 18,
      timestamp_seconds: 7,
      image_url: "/uploads/demo/defect-2.jpg",
      bbox_x1: 20,
      bbox_y1: 30,
      bbox_x2: 90,
      bbox_y2: 100,
      status: "New",
      duplicate_group_id: "group-2",
      created_at: new Date().toISOString(),
      repair_task: null,
    },
  ]),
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
  resolveAssetUrl: vi.fn((value?: string | null) => value ?? ""),
}));

function renderSurveyReviewPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        refetchOnWindowFocus: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/survey-review/survey-1"]}>
        <Routes>
          <Route path="/survey-review/:surveyId" element={<SurveyReviewPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

test("survey review page renders the synced playback workspace", async () => {
  renderSurveyReviewPage();

  expect(await screen.findByText("Downloaded Road Video Demo")).toBeInTheDocument();
  expect(screen.getByText("Workflow demo mode")).toBeInTheDocument();
  expect(screen.getByText("Moving footage with detection overlays")).toBeInTheDocument();
  expect(screen.getByText("Route and defect positions")).toBeInTheDocument();
  expect(screen.getByText("Jump to detections")).toBeInTheDocument();
});

test("survey review jumps to a selected defect from the timeline", async () => {
  renderSurveyReviewPage();

  await userEvent.click(await screen.findByRole("button", { name: /Longitudinal Crack/i }));

  expect(screen.getByText(/current focus item at 0:07/i)).toBeInTheDocument();
});

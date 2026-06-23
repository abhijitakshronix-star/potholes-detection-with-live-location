import { screen } from "@testing-library/react";
import { vi } from "vitest";

import { DashboardPage } from "../pages/Dashboard";
import { renderWithProviders } from "./render";


vi.mock("../components/DefectMap", () => ({
  DefectMap: () => <div data-testid="defect-map" />,
}));

vi.mock("../services/api", () => ({
  getDashboardSummary: vi.fn().mockResolvedValue({
    total_surveys: 2,
    total_defects: 50,
    high_priority_defects: 10,
    repaired_defects: 8,
    pending_defects: 42,
    defects_by_type: [{ label: "pothole", value: 25 }],
    defects_by_severity: [{ label: "high", value: 10 }],
    defects_by_status: [{ label: "New", value: 18 }],
    recent_surveys: [],
  }),
  listSurveys: vi.fn().mockResolvedValue([
    {
      id: "survey-1",
      title: "Demo Survey",
      description: "Demo route",
      status: "completed",
      total_frames: 25,
      processed_frames: 25,
      total_defects: 25,
      route_geojson: null,
      created_at: new Date().toISOString(),
    },
  ]),
  getMapDefects: vi.fn().mockResolvedValue({
    type: "FeatureCollection",
    features: [],
  }),
}));


test("dashboard renders summary content", async () => {
  renderWithProviders(<DashboardPage />);

  expect(await screen.findByText("Dashboard")).toBeInTheDocument();
  expect(await screen.findByText("Latest route scans")).toBeInTheDocument();
  expect(screen.getByTestId("defect-map")).toBeInTheDocument();
});

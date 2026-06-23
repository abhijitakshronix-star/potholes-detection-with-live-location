import { screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("../services/api", () => ({
  listSurveys: vi.fn().mockResolvedValue([
    {
      id: "survey-1",
      title: "Ward 12 Road Condition Survey",
      description: "Scheduled road-surface inspection",
      status: "ready_for_capture",
      total_frames: 0,
      processed_frames: 0,
      total_defects: 0,
      route_geojson: JSON.stringify({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: [
            [73.8414, 18.5223],
            [73.8636, 18.5018],
          ],
        },
        properties: {
          start_label: "FC Road",
          end_label: "Swargate",
        },
      }),
      created_at: "2026-06-22T08:30:00.000Z",
    },
  ]),
}));

import { SurveyTasksPage } from "../pages/SurveyTasks";
import { renderWithProviders } from "./render";


test("survey tasks page is the main road-survey entry point", async () => {
  renderWithProviders(<SurveyTasksPage />);

  expect(await screen.findByText("Survey Tasks")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /New Road Survey/i })).toHaveAttribute("href", "/surveys/new");
  expect(await screen.findByText("Ward 12 Road Condition Survey")).toBeInTheDocument();
  expect(screen.getByText("FC Road to Swargate")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Open/i })).toHaveAttribute("href", "/surveys/survey-1");
});

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, test, vi } from "vitest";

import { MapViewPage } from "../pages/MapView";
import { renderWithProviders } from "./render";

const apiMocks = vi.hoisted(() => ({
  planInspectionRoute: vi.fn(),
  searchRouteLocations: vi.fn(),
}));

vi.mock("../components/DefectMap", () => ({
  DefectMap: ({
    routeCoordinates = [],
    directionStart,
    directionEnd,
  }: {
    routeCoordinates?: unknown[];
    directionStart?: { label: string } | null;
    directionEnd?: { label: string } | null;
  }) => (
    <div data-testid="defect-map">
      Route points {routeCoordinates.length}
      {directionStart ? ` start ${directionStart.label}` : ""}
      {directionEnd ? ` end ${directionEnd.label}` : ""}
    </div>
  ),
}));

vi.mock("../services/api", () => ({
  listSurveys: vi.fn().mockResolvedValue([]),
  getMapDefects: vi.fn().mockResolvedValue({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        geometry: { type: "Point", coordinates: [73.8414, 18.5223] },
        properties: {
          id: "defect-1",
          survey_run_id: "survey-1",
          defect_type: "pothole",
          confidence: 0.91,
          severity: "high",
          repair_priority: "high",
          status: "New",
          image_url: null,
          frame_number: 1,
          timestamp_seconds: 1,
          duplicate_group_id: null,
          ward: "Ward 12",
          road_name: "FC Road",
        },
      },
    ],
  }),
  listDefects: vi.fn().mockResolvedValue([
    {
      id: "defect-1",
      survey_run_id: "survey-1",
      road_segment_id: null,
      defect_type: "pothole",
      confidence: 0.91,
      severity: "high",
      repair_priority: "high",
      latitude: 18.5223,
      longitude: 73.8414,
      frame_number: 1,
      timestamp_seconds: 1,
      image_url: null,
      bbox_x1: 1,
      bbox_y1: 1,
      bbox_x2: 2,
      bbox_y2: 2,
      status: "New",
      duplicate_group_id: null,
      created_at: new Date().toISOString(),
      repair_task: null,
    },
  ]),
  getDefect: vi.fn().mockResolvedValue({
    id: "defect-1",
    survey_run_id: "survey-1",
    road_segment_id: null,
    defect_type: "pothole",
    confidence: 0.91,
    severity: "high",
    repair_priority: "high",
    latitude: 18.5223,
    longitude: 73.8414,
    frame_number: 1,
    timestamp_seconds: 1,
    image_url: null,
    bbox_x1: 1,
    bbox_y1: 1,
    bbox_x2: 2,
    bbox_y2: 2,
    status: "New",
    duplicate_group_id: null,
    created_at: new Date().toISOString(),
    repair_task: null,
  }),
  createRepairTask: vi.fn(),
  planInspectionRoute: (...args: unknown[]) => apiMocks.planInspectionRoute(...args),
  searchRouteLocations: (...args: unknown[]) => apiMocks.searchRouteLocations(...args),
  resolveAssetUrl: vi.fn().mockReturnValue(""),
}));

beforeEach(() => {
  apiMocks.planInspectionRoute.mockReset();
  apiMocks.searchRouteLocations.mockReset();
});

test("map page keeps the original filters and map content", async () => {
  renderWithProviders(<MapViewPage />);

  expect(await screen.findByText("Map View")).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText(/Showing 1 defects/i)).toBeInTheDocument());
  expect(screen.getByText("Filters")).toBeInTheDocument();
  expect(screen.getByText("Directions")).toBeInTheDocument();
  expect(screen.getByTestId("defect-map")).toBeInTheDocument();
});

test("map page can search and calculate directions", async () => {
  apiMocks.searchRouteLocations.mockImplementation((query: string) => {
    if (query.toLowerCase().startsWith("fc")) {
      return Promise.resolve([
      {
        label: "FC Road, Pune, Maharashtra",
        latitude: 18.5223,
        longitude: 73.8414,
        source: "local catalog",
      },
      ]);
    }

    if (query.toLowerCase().startsWith("sw")) {
      return Promise.resolve([
      {
        label: "Swargate, Pune, Maharashtra",
        latitude: 18.5018,
        longitude: 73.8636,
        source: "local catalog",
      },
      ]);
    }

    return Promise.resolve([]);
  });
  apiMocks.planInspectionRoute.mockResolvedValue({
    provider: "OSRM demo routing",
    start_label: "FC Road, Pune, Maharashtra",
    end_label: "Swargate, Pune, Maharashtra",
    distance_meters: 4820.4,
    duration_seconds: 792.6,
    geometry: [
      { latitude: 18.5223, longitude: 73.8414 },
      { latitude: 18.5169, longitude: 73.8521 },
      { latitude: 18.5018, longitude: 73.8636 },
    ],
    road_names: ["FC Road", "JM Road", "Bajirao Road"],
  });

  renderWithProviders(<MapViewPage />);
  await waitFor(() => expect(screen.getByLabelText("Start")).toBeInTheDocument());

  fireEvent.change(screen.getByLabelText("Start"), { target: { value: "FC" } });
  await userEvent.click(await screen.findByText("FC Road, Pune, Maharashtra"));

  fireEvent.change(screen.getByLabelText("Destination"), { target: { value: "Swargate" } });
  await userEvent.click(await screen.findByText("Swargate, Pune, Maharashtra"));

  await userEvent.click(screen.getByRole("button", { name: /Calculate directions/i }));

  await waitFor(() => {
    expect(apiMocks.planInspectionRoute).toHaveBeenCalledWith({
      start: expect.objectContaining({ label: "FC Road, Pune, Maharashtra" }),
      end: expect.objectContaining({ label: "Swargate, Pune, Maharashtra" }),
    });
  });

  expect(await screen.findByText(/4\.8 km - 13 min/i)).toBeInTheDocument();
  expect(screen.getByText("OSRM demo routing")).toBeInTheDocument();
  expect(screen.getByTestId("defect-map")).toHaveTextContent("Route points 3");
  expect(screen.getByRole("link", { name: /Open in Google Maps/i })).toHaveAttribute(
    "href",
    expect.stringContaining("google.com/maps/dir"),
  );
});

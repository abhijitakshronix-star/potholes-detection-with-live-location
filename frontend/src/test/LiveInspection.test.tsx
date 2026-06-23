import { act, fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

import { LiveInspectionPage } from "../pages/LiveInspection";
import { renderWithProviders } from "./render";

const planInspectionRouteMock = vi.fn();


vi.mock("../components/InspectionReplayMap", () => ({
  InspectionReplayMap: ({
    selectedRouteId,
    planningEnabled,
    onPlanningPointSelect,
  }: {
    selectedRouteId: string;
    planningEnabled?: boolean;
    onPlanningPointSelect?: (point: [number, number]) => void;
  }) => (
    <div>
      <div data-testid="inspection-map">Map for {selectedRouteId}</div>
      {planningEnabled ? (
        <div>
          <button type="button" onClick={() => onPlanningPointSelect?.([18.5204, 73.8567])}>
            Pick planner point 1
          </button>
          <button type="button" onClick={() => onPlanningPointSelect?.([18.5258, 73.8602])}>
            Pick planner point 2
          </button>
        </div>
      ) : null}
    </div>
  ),
}));

vi.mock("../services/api", () => ({
  resolveAssetUrl: vi.fn((value?: string | null) => value ?? ""),
  planInspectionRoute: (...args: unknown[]) => planInspectionRouteMock(...args),
}));

test("live inspection renders route library and switches corridors", async () => {
  renderWithProviders(<LiveInspectionPage />);

  expect(await screen.findByText("Live Inspection")).toBeInTheDocument();
  expect(screen.getAllByText("Ward 12 Bus Corridor")[0]).toBeInTheDocument();
  expect(screen.getByText("Riverside Connector Westbound")).toBeInTheDocument();

  await userEvent.click(screen.getByRole("button", { name: /Riverside Connector Westbound/i }));

  expect(screen.getByTestId("inspection-map")).toHaveTextContent("riverside-connector-westbound");
  expect(screen.getAllByText("Karve Road")[0]).toBeInTheDocument();
});

test("live inspection replay completes and produces the final officer reply", async () => {
  vi.useFakeTimers();

  renderWithProviders(<LiveInspectionPage />);

  fireEvent.click(screen.getByRole("button", { name: /Start Inspection/i }));

  act(() => {
    vi.advanceTimersByTime(9000);
  });

  expect(screen.getByText("Inspection conclusion")).toBeInTheDocument();
  expect(screen.getByText(/Inspection completed for Ward 12 Bus Corridor/i)).toBeInTheDocument();

  vi.useRealTimers();
}, 10000);

test("live inspection plans a route and promotes it into the corridor library", async () => {
  planInspectionRouteMock.mockResolvedValue({
    provider: "OSRM demo routing",
    start_label: "FC Road",
    end_label: "Swargate",
    distance_meters: 4820.4,
    duration_seconds: 792.6,
    geometry: [
      { latitude: 18.5204, longitude: 73.8567 },
      { latitude: 18.5221, longitude: 73.8579 },
      { latitude: 18.5258, longitude: 73.8602 },
    ],
    road_names: ["FC Road", "JM Road", "Bajirao Road"],
  });

  renderWithProviders(<LiveInspectionPage />);

  await userEvent.click(screen.getByRole("button", { name: /Live route planner/i }));
  await userEvent.click(screen.getByRole("button", { name: /Pick planner point 1/i }));
  await userEvent.click(screen.getByRole("button", { name: /Pick planner point 2/i }));
  await userEvent.click(screen.getByRole("button", { name: /Compute live route/i }));

  expect(planInspectionRouteMock).toHaveBeenCalledWith({
    start: { latitude: 18.5204, longitude: 73.8567 },
    end: { latitude: 18.5258, longitude: 73.8602 },
  });
  expect(await screen.findAllByText("Live Planned Corridor")).not.toHaveLength(0);
  expect(screen.getByText("OSRM demo routing")).toBeInTheDocument();
  expect(screen.getByTestId("inspection-map")).toHaveTextContent("live-planned-corridor");
});

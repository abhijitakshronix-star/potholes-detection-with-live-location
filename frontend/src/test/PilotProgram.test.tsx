import { screen } from "@testing-library/react";

import { PilotProgramPage } from "../pages/PilotProgram";
import { renderWithProviders } from "./render";


test("pilot program page explains the operating model and controlled corridors", async () => {
  renderWithProviders(<PilotProgramPage />);

  expect(await screen.findByText("Pilot Program")).toBeInTheDocument();
  expect(screen.getByText("Field Survey Team")).toBeInTheDocument();
  expect(screen.getByText(/Scheduled bus-route and school-zone inspections/i)).toBeInTheDocument();
  expect(screen.getByText("Ward 12 Bus Corridor")).toBeInTheDocument();
});

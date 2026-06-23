import type { SurveyRun } from "../types";


export function parseRouteCoordinates(survey?: SurveyRun | null): [number, number][] {
  if (!survey?.route_geojson) {
    return [];
  }

  try {
    const parsed = JSON.parse(survey.route_geojson) as {
      geometry?: {
        coordinates?: number[][];
      };
    };
    return (parsed.geometry?.coordinates ?? [])
      .filter((point) => point.length >= 2)
      .map((point) => [point[1], point[0]] as [number, number]);
  } catch {
    return [];
  }
}

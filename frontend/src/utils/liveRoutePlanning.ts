import { inspectionRoutePacks } from "../data/inspectionRoutePacks";
import type {
  InspectionCheckpoint,
  InspectionReplayDetection,
  InspectionRoutePack,
  LatLng,
  RoutePlanResponse,
} from "../types";


const PLANNED_ROUTE_ASSETS = inspectionRoutePacks.flatMap((route) =>
  route.checkpoints.map((checkpoint) => checkpoint.image_url),
);

const DETECTION_BLUEPRINTS: Array<{
  defect_type: string;
  severity: "high" | "medium" | "low";
  repair_priority: "urgent" | "high" | "medium";
  lane: string;
  recommendation: (roadName: string) => string;
}> = [
  {
    defect_type: "pothole",
    severity: "high",
    repair_priority: "urgent",
    lane: "Left wheel path",
    recommendation: (roadName) => `Dispatch a rapid patching crew within 24 hours on ${roadName}.`,
  },
  {
    defect_type: "alligator_crack",
    severity: "medium",
    repair_priority: "high",
    lane: "Outer lane",
    recommendation: (roadName) => `Schedule structural pavement review on ${roadName} before the next rainfall cycle.`,
  },
  {
    defect_type: "waterlogging",
    severity: "low",
    repair_priority: "medium",
    lane: "Kerb-side lane",
    recommendation: (roadName) => `Inspect the drainage inlets and shoulder runoff points along ${roadName}.`,
  },
  {
    defect_type: "faded_marking",
    severity: "low",
    repair_priority: "medium",
    lane: "Approach lane",
    recommendation: (roadName) => `Bundle line-marking refresh with the next maintenance package for ${roadName}.`,
  },
];

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function sampleIndices(total: number, desired: number): number[] {
  if (total <= 1) {
    return [0];
  }

  const cappedDesired = clamp(desired, 1, total);
  if (cappedDesired === 1) {
    return [Math.floor((total - 1) / 2)];
  }
  const indices = new Set<number>();
  const lastIndex = total - 1;

  for (let index = 0; index < cappedDesired; index += 1) {
    indices.add(Math.round((index * lastIndex) / (cappedDesired - 1)));
  }

  indices.add(0);
  indices.add(lastIndex);

  return [...indices].sort((left, right) => left - right);
}

function coordinateToLatLng(coordinate: { latitude: number; longitude: number }): LatLng {
  return [coordinate.latitude, coordinate.longitude];
}

function buildCheckpointLabel(index: number, checkpointCount: number, route: RoutePlanResponse): string {
  if (index === 0) {
    return route.start_label;
  }
  if (index === checkpointCount - 1) {
    return route.end_label;
  }
  return `Checkpoint ${index + 1}`;
}

function buildRoadName(index: number, roadNames: string[]): string {
  if (roadNames.length === 0) {
    return "Planned municipal corridor";
  }
  return roadNames[index % roadNames.length];
}

export function buildPlannedRoutePack(route: RoutePlanResponse): InspectionRoutePack {
  const geometry = route.geometry.map(coordinateToLatLng);
  const checkpointIndices = sampleIndices(geometry.length, Math.round(route.distance_meters / 500) + 2);
  const checkpointCount = checkpointIndices.length;
  const primaryRoad = buildRoadName(0, route.road_names);
  const routeDurationMinutes = Math.max(5, Math.round(route.duration_seconds / 60));
  const totalFrames = Math.max(96, Math.round(route.distance_meters / 18));
  const startedAt = Date.now();
  const checkpointIntervalMs = Math.max(45000, Math.round((route.duration_seconds * 1000) / Math.max(1, checkpointCount - 1)));

  const checkpoints: InspectionCheckpoint[] = checkpointIndices.map((geometryIndex, index) => ({
    id: `live-plan-cp-${index + 1}`,
    label: buildCheckpointLabel(index, checkpointCount, route),
    road_name: buildRoadName(index, route.road_names),
    coordinate: geometry[geometryIndex],
    image_url: PLANNED_ROUTE_ASSETS[index % PLANNED_ROUTE_ASSETS.length],
    captured_at: new Date(startedAt + checkpointIntervalMs * index).toISOString(),
  }));

  const candidateCheckpoints = (checkpoints.length > 2 ? checkpoints.slice(1, -1) : checkpoints.slice(0, Math.min(2, checkpoints.length))).map(
    (checkpoint, index) => ({ checkpoint, index }),
  );
  const detectionSlots = sampleIndices(candidateCheckpoints.length, Math.round(route.distance_meters / 900));

  const detections: InspectionReplayDetection[] = candidateCheckpoints
    .filter((_, index) => detectionSlots.includes(index))
    .slice(0, DETECTION_BLUEPRINTS.length)
    .map(({ checkpoint, index }) => {
      const blueprint = DETECTION_BLUEPRINTS[index % DETECTION_BLUEPRINTS.length];
      const roadName = checkpoint.road_name;

      return {
        id: `live-plan-d-${index + 1}`,
        checkpoint_id: checkpoint.id,
        coordinate: checkpoint.coordinate,
        road_name: roadName,
        ward: "Pilot Corridor",
        lane: blueprint.lane,
        defect_type: blueprint.defect_type,
        severity: blueprint.severity,
        repair_priority: blueprint.repair_priority,
        confidence: roundToOneDecimal(0.78 + index * 0.05),
        image_url: checkpoint.image_url,
        recommendation: blueprint.recommendation(roadName),
      };
    });

  return {
    id: "live-planned-corridor",
    title: "Live Planned Corridor",
    ward: "Pilot Corridor",
    zone: "Live Map",
    start_label: route.start_label,
    end_label: route.end_label,
    road_name: primaryRoad,
    distance_km: roundToOneDecimal(route.distance_meters / 1000),
    estimated_duration_min: routeDurationMinutes,
    total_frames: totalFrames,
    source_note:
      "Live map corridor selected by the operator. Geometry is real route data, while detections remain simulated until field dashcam capture is connected.",
    checkpoints,
    detections,
  };
}

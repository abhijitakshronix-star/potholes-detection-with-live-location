import type { InspectionReplayDetection, InspectionRoutePack } from "../types";
import { titleize } from "./format";


export function buildInspectionNarrative(
  route: InspectionRoutePack,
  detections: InspectionReplayDetection[],
  coveredKm: number,
  status: "idle" | "running" | "paused" | "completed",
): string {
  if (status === "idle") {
    return `Select the ${route.title} corridor and start the replay to produce an officer-ready inspection brief for ${route.ward}.`;
  }

  const highSeverityCount = detections.filter((item) => item.severity === "high").length;

  if (status === "running" || status === "paused") {
    return `Inspection in progress on ${route.title}. ${coveredKm.toFixed(1)} of ${route.distance_km.toFixed(1)} km reviewed, ${detections.length} defects confirmed, and ${highSeverityCount} high-severity items escalated so far.`;
  }

  const typeCounts = new Map<string, number>();
  for (const detection of detections) {
    typeCounts.set(detection.defect_type, (typeCounts.get(detection.defect_type) ?? 0) + 1);
  }
  const topTypeEntry = [...typeCounts.entries()].sort((left, right) => right[1] - left[1])[0];
  const topType = topTypeEntry ? titleize(topTypeEntry[0]) : "road defects";
  const urgentPotholes = detections.filter(
    (item) => item.defect_type === "pothole" && item.repair_priority === "urgent",
  ).length;
  const escalationLine =
    urgentPotholes > 0
      ? `${urgentPotholes} urgent pothole locations require immediate patching.`
      : highSeverityCount > 0
        ? `${highSeverityCount} high-severity structural defects require engineering action within 48 hours.`
        : "No immediate hazard closures are required beyond planned maintenance follow-up.";

  return `Inspection completed for ${route.title}. ${route.distance_km.toFixed(1)} km covered from ${route.start_label} to ${route.end_label}. ${detections.length} defects were confirmed, led by ${topType}. ${escalationLine} Remaining items should move into planned engineering and maintenance action.`;
}

export function buildInspectionActions(
  route: InspectionRoutePack,
  detections: InspectionReplayDetection[],
): string[] {
  const actions: string[] = [];

  if (detections.some((item) => item.defect_type === "pothole" && item.repair_priority === "urgent")) {
    actions.push(`Deploy a rapid patching crew on ${route.road_name} within 24 hours for the urgent pothole cluster.`);
  }

  if (detections.some((item) => item.defect_type.includes("crack") || item.defect_type === "alligator_crack")) {
    actions.push(`Schedule an engineering review for structural cracking before the next heavy-rain cycle in ${route.ward}.`);
  }

  if (detections.some((item) => item.defect_type === "waterlogging" || item.defect_type === "faded_marking")) {
    actions.push(`Bundle drainage and lane-marking corrections into the next routine maintenance package for ${route.zone}.`);
  }

  actions.push(route.source_note);
  return actions;
}

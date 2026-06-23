export interface ChartDatum {
  label: string;
  value: number;
}

export type LatLng = [number, number];

export interface RecentSurveyDatum {
  id: string;
  title: string;
  status: string;
  total_defects: number;
  created_at: string;
}

export interface DashboardSummary {
  total_surveys: number;
  total_defects: number;
  high_priority_defects: number;
  repaired_defects: number;
  pending_defects: number;
  defects_by_type: ChartDatum[];
  defects_by_severity: ChartDatum[];
  defects_by_status: ChartDatum[];
  recent_surveys: RecentSurveyDatum[];
}

export interface SurveyRun {
  id: string;
  title: string;
  description?: string | null;
  surveyor_id?: string | null;
  video_url?: string | null;
  annotated_video_url?: string | null;
  gps_file_url?: string | null;
  status: string;
  total_frames: number;
  processed_frames: number;
  total_defects: number;
  route_geojson?: string | null;
  created_at: string;
}

export interface SurveyStatus {
  id: string;
  status: string;
  total_frames: number;
  processed_frames: number;
  total_defects: number;
  progress_percent: number;
  analysis_stage: string;
  analysis_message: string;
  video_url?: string | null;
  annotated_video_url?: string | null;
  gps_file_url?: string | null;
  route_geojson?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  capture_source: string;
  location_source: string;
  detector_mode: string;
  evidence_classification: string;
  official_use_status: string;
  provenance_notes: string[];
}

export interface RepairTask {
  id: string;
  defect_id: string;
  assigned_to?: string | null;
  contractor_name?: string | null;
  priority: string;
  due_date?: string | null;
  status: string;
  before_image_url?: string | null;
  after_image_url?: string | null;
  remarks?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Defect {
  id: string;
  survey_run_id: string;
  road_segment_id?: string | null;
  defect_type: string;
  confidence: number;
  severity: string;
  repair_priority: string;
  latitude: number;
  longitude: number;
  frame_number: number;
  timestamp_seconds: number;
  image_url?: string | null;
  bbox_x1: number;
  bbox_y1: number;
  bbox_x2: number;
  bbox_y2: number;
  status: string;
  duplicate_group_id?: string | null;
  created_at: string;
  repair_task?: RepairTask | null;
}

export interface ReportRecord {
  id: string;
  survey_run_id: string;
  report_type: string;
  pdf_url?: string | null;
  csv_url?: string | null;
  xlsx_url?: string | null;
  generated_by?: string | null;
  created_at: string;
}

export interface DemoSeedResponse {
  created: boolean;
  users: number;
  surveys: number;
  defects: number;
  repair_tasks: number;
  reports: number;
}

export interface SampleVideoDemoResponse {
  survey_run_id: string;
  status: string;
  message: string;
}

export interface InspectionCapability {
  detector_mode: string;
  ready_for_real_detection: boolean;
  mock_mode_enabled: boolean;
  model_weights_present: boolean;
  model_loadable: boolean;
  model_error?: string | null;
  model_weights_path: string;
  supported_classes: string[];
  model_classes: string[];
  compatible_model_classes: string[];
  detection_threshold: number;
  road_region_filter_enabled: boolean;
  road_region_polygon: number[][];
  frame_extraction_interval_seconds: number;
  sample_video_path: string;
  sample_video_source_url: string;
  warnings: string[];
  guidance: string[];
}

export interface MapFeature {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    id: string;
    survey_run_id: string;
    defect_type: string;
    confidence: number;
    severity: string;
    repair_priority: string;
    status: string;
    image_url?: string | null;
    frame_number: number;
    timestamp_seconds: number;
    duplicate_group_id?: string | null;
    ward?: string | null;
    road_name?: string | null;
  };
}

export interface MapFeatureCollection {
  type: "FeatureCollection";
  features: MapFeature[];
}

export interface UploadSurveyResponse {
  survey_run_id: string;
  status: string;
  message: string;
}

export interface RepairTaskPayload {
  defect_id: string;
  assigned_to?: string | null;
  contractor_name?: string | null;
  priority?: string;
  due_date?: string | null;
  status?: string;
  before_image_url?: string | null;
  after_image_url?: string | null;
  remarks?: string | null;
}

export interface RepairTaskUpdatePayload {
  assigned_to?: string | null;
  contractor_name?: string | null;
  priority?: string | null;
  due_date?: string | null;
  status?: string | null;
  before_image_url?: string | null;
  after_image_url?: string | null;
  remarks?: string | null;
}

export interface InspectionCheckpoint {
  id: string;
  label: string;
  road_name: string;
  coordinate: LatLng;
  image_url: string;
  captured_at: string;
}

export interface InspectionReplayDetection {
  id: string;
  checkpoint_id: string;
  coordinate: LatLng;
  road_name: string;
  ward: string;
  lane: string;
  defect_type: string;
  severity: string;
  repair_priority: string;
  confidence: number;
  image_url: string;
  recommendation: string;
}

export interface InspectionRoutePack {
  id: string;
  title: string;
  ward: string;
  zone: string;
  start_label: string;
  end_label: string;
  road_name: string;
  distance_km: number;
  estimated_duration_min: number;
  total_frames: number;
  source_note: string;
  checkpoints: InspectionCheckpoint[];
  detections: InspectionReplayDetection[];
}

export interface RoutePlanWaypoint {
  latitude: number;
  longitude: number;
  label?: string | null;
}

export interface RoutePlanCoordinate {
  latitude: number;
  longitude: number;
}

export interface RoutePlanRequest {
  start: RoutePlanWaypoint;
  end: RoutePlanWaypoint;
}

export interface RoutePlanResponse {
  provider: string;
  start_label: string;
  end_label: string;
  distance_meters: number;
  duration_seconds: number;
  geometry: RoutePlanCoordinate[];
  road_names: string[];
}
export interface SurveyTaskPayload {
  title: string;
  description?: string | null;
  surveyor_id?: string | null;
}

export interface RouteSearchResult {
  label: string;
  latitude: number;
  longitude: number;
  source: string;
}

export interface ReportCapability {
  ai_report_enabled: boolean;
  provider_mode: string;
  model?: string | null;
  privacy_note: string;
}

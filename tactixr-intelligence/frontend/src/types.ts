export type Direction = "top" | "bottom" | "left" | "right";
export interface Point {
  x: number;
  y: number;
}
export interface Player extends Point {
  id: string;
  team: "attack" | "defense" | "unassigned";
  role: "outfield" | "goalkeeper" | "corner_taker" | "unknown";
  detected_color: string;
}
export interface Calibration {
  confirmed: boolean;
  x_min: number;
  y_min: number;
  x_max: number;
  y_max: number;
  width_m: number;
  depth_m: number;
  method: "approximate_reference";
}
export interface Tactic {
  scenario: string;
  attacking_direction: Direction;
  players: Player[];
  ball: Point | null;
  calibration: Calibration;
  reviewed: boolean;
}
export interface Extraction {
  status: "success";
  scenario: string;
  attacking_direction: Direction;
  players: Player[];
  ball: Point | null;
  warnings: string[];
  attacking_team_color: string;
  defending_team_color: string;
  requires_review: boolean;
  analysis_ready: boolean;
}
export interface ImportResult {
  original: Record<string, unknown>;
  extraction: Extraction;
}
export interface Validation {
  analysis_ready: boolean;
  counts: Record<string, number>;
  issues: {
    severity: "info" | "warning" | "error";
    code: string;
    message: string;
  }[];
}
export interface MetricPlayer {
  id: string;
  x: number;
  z: number;
  role: string;
}
export interface Lane {
  attacker_id: string;
  quality: number;
  open: boolean;
  separation: number;
  blocker_id: string | null;
  distance: number;
  openness: number;
  interception_angle_deg: number;
}
export interface ScoredLayout {
  threat_score: number;
  free_space_score: number;
  open_lanes: number;
  lanes: Lane[];
  runs: {
    id: string;
    from: { x: number; z: number };
    to: { x: number; z: number };
  }[];
  delivery: {
    target_id: string;
    points: [number, number, number][];
    flight_time: number;
  };
  recommendation: {
    headline: string;
    target_id: string;
    pros: string[];
    cons: string[];
  };
}
export interface Analysis extends ScoredLayout {
  heatmap: {
    x_min: number;
    x_max: number;
    z_min: number;
    z_max: number;
    cols: number;
    rows: number;
    values: number[][];
  };
  scenario_b: ScoredLayout & {
    threat_delta: number;
    improved: boolean;
    attackers: MetricPlayer[];
  };
}
export interface AnalysisResult {
  analysis: Analysis;
  engine_request: {
    attackers: MetricPlayer[];
    defenders: MetricPlayer[];
    corner: "left" | "right";
  };
  validation: Validation;
  calibration: Calibration;
}
export interface SimulationPayload {
  schema_version: "tactixr-simulation/1";
  coordinate_system: "goal_center_metres_xz";
  initial_scenario: "original" | "optimized";
  engine_request: AnalysisResult["engine_request"];
  analysis: Analysis;
  calibration: Calibration;
  validation: Validation;
}
export interface ServiceStatus {
  backend: string;
  engine: string;
  extraction: string;
  ai_insights?: "configured" | "not_configured";
}

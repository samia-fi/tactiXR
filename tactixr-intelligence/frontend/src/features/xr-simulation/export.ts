import type { AnalysisResult, SimulationPayload } from "../../types";

export function simulationPayload(
  result: AnalysisResult,
  scenario: SimulationPayload["initial_scenario"],
): SimulationPayload {
  if (!result.validation.analysis_ready || !result.calibration?.confirmed)
    throw new Error("Analyze a reviewed, calibrated tactic before exporting.");
  if (scenario === "optimized" && !result.analysis.scenario_b)
    throw new Error("No optimized scenario is available.");
  return structuredClone({
    schema_version: "tactixr-simulation/1",
    coordinate_system: "goal_center_metres_xz",
    initial_scenario: scenario,
    engine_request: result.engine_request,
    analysis: result.analysis,
    calibration: result.calibration,
    validation: result.validation,
  });
}

export function simulatorUrl(raw: string): string {
  const url = new URL(raw);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !(url.protocol === "https:" || (local && url.protocol === "http:"))
  )
    throw new Error(
      "Use the simulator HTTPS URL, or http://localhost:8000 for local development. Do not include credentials, parameters or fragments.",
    );
  return url.href;
}

/** Version 1 interchange validation. Pure data validation; no scene or network access. */
export const SCHEMA_VERSION = "tactixr-simulation/1";
export const MAX_IMPORT_BYTES = 1024 * 1024;

function requireValue(ok, message) {
  if (!ok) throw new Error(message);
}
function object(value, name) {
  requireValue(
    value !== null && typeof value === "object" && !Array.isArray(value),
    `${name} must be an object.`,
  );
}
function number(value, min, max, name, integer = false) {
  requireValue(
    typeof value === "number" &&
      Number.isFinite(value) &&
      value >= min &&
      value <= max &&
      (!integer || Number.isInteger(value)),
    `${name} must be ${integer ? "an integer" : "a finite number"} between ${min} and ${max}.`,
  );
}
function text(value, name, max = 2000) {
  requireValue(
    typeof value === "string" && value.length <= max,
    `${name} must be text, at most ${max} characters.`,
  );
}
function list(value, min, max, name) {
  requireValue(
    Array.isArray(value) && value.length >= min && value.length <= max,
    `${name} must contain ${min}–${max} entries.`,
  );
}
function metric(value, name) {
  object(value, name);
  number(value.x, -34, 34, `${name}.x`);
  number(value.z, 0, 52.5, `${name}.z`);
}
function uniqueIds(items, name) {
  const ids = new Set();
  for (const item of items) {
    object(item, name);
    text(item.id, `${name} identifier`, 40);
    requireValue(
      item.id.trim().length > 0 && !ids.has(item.id),
      `${name} identifiers must be nonempty and unique.`,
    );
    ids.add(item.id);
  }
  return ids;
}
function roster(items, name, min = 0) {
  list(items, min, 11, name);
  uniqueIds(items, name);
  for (const p of items) {
    metric(p, p.id);
    requireValue(
      ["", "GK", "TAKER"].includes(p.role),
      `${p.id}: supported roles are empty, GK and TAKER.`,
    );
  }
  requireValue(
    items.filter((p) => p.role === "GK").length <= 1,
    `${name} contains multiple goalkeepers.`,
  );
}
function sameIds(items, expected, name, key = "id") {
  list(items, expected.size, expected.size, name);
  const seen = new Set();
  for (const item of items) {
    object(item, name);
    const id = item[key];
    requireValue(
      expected.has(id) && !seen.has(id),
      `${name} must match receiving player identifiers exactly.`,
    );
    seen.add(id);
  }
}
function layout(value, players, defenders, corner, name) {
  object(value, name);
  number(value.threat_score, 0, 100, `${name}.threat_score`, true);
  number(value.free_space_score, 0, 100, `${name}.free_space_score`);
  number(value.open_lanes, 0, players.length, `${name}.open_lanes`, true);
  const ids = new Set(players.map((p) => p.id)),
    defenderIds = new Set(defenders.map((p) => p.id));
  sameIds(value.lanes, ids, `${name}.lanes`, "attacker_id");
  for (const lane of value.lanes) {
    requireValue(
      typeof lane.open === "boolean",
      "Lane open must be a boolean.",
    );
    number(lane.openness, 0, 1, "Lane openness");
    number(lane.quality, 0, 1, "Lane quality");
    number(lane.interception_angle_deg, 0, 90, "Interception angle");
    number(lane.distance, 0, 150, "Delivery distance");
    number(lane.separation, 0, 150, "Separation");
    requireValue(
      lane.blocker_id === null || defenderIds.has(lane.blocker_id),
      "Lane blocker must identify an existing defender.",
    );
  }
  requireValue(
    value.open_lanes === value.lanes.filter((l) => l.open).length,
    "Open lane count does not match lane data.",
  );
  const runs = value.runs ?? [];
  list(runs, 0, players.length, `${name}.runs`);
  const runIds = new Set();
  for (const run of runs) {
    object(run, "Run");
    requireValue(
      ids.has(run.id) && !runIds.has(run.id),
      "Run identifiers must be unique receiving players.",
    );
    runIds.add(run.id);
    metric(run.from, "Run start");
    metric(run.to, "Run destination");
    const p = players.find((p) => p.id === run.id);
    requireValue(
      Math.abs(p.x - run.from.x) <= 0.011 &&
        Math.abs(p.z - run.from.z) <= 0.011,
      `${run.id}: run start does not match its scenario position.`,
    );
  }
  const d = value.delivery;
  object(d, "Delivery");
  requireValue(
    ids.has(d.target_id),
    "Delivery target must be a receiving attacker.",
  );
  if (d.points !== undefined && d.points !== null) {
    list(d.points, 4, 4, "Cubic delivery points");
    for (const p of d.points) {
      list(p, 3, 3, "Delivery point");
      number(p[0], -34, 34, "Delivery x");
      number(p[1], 0, 20, "Delivery height");
      number(p[2], 0, 52.5, "Delivery z");
    }
    requireValue(
      Math.abs(d.points[0][0] - (corner === "left" ? -34 : 34)) < 0.02 &&
        Math.abs(d.points[0][2]) < 0.02,
      "Delivery origin must match the selected corner flag.",
    );
    const target = runs.find((r) => r.id === d.target_id)?.to,
      end = d.points[3];
    if (target)
      requireValue(
        Math.abs(end[0] - target.x) <= 0.021 &&
          Math.abs(end[2] - target.z) <= 0.021,
        "Delivery endpoint must match the target run.",
      );
  }
  if (d.flight_time !== undefined && d.flight_time !== null)
    number(d.flight_time, 0.001, 120, "Delivery flight time");
  const r = value.recommendation;
  object(r, "Recommendation");
  requireValue(ids.has(r.target_id), "Recommendation target is missing.");
  text(r.headline, "Recommendation");
  for (const key of ["pros", "cons"]) {
    list(r[key], 0, 50, `Recommendation ${key}`);
    r[key].forEach((s) => text(s, "Recommendation text"));
  }
}

export function validateSimulationPayload(value) {
  object(value, "Simulation payload");
  requireValue(
    value.schema_version === SCHEMA_VERSION,
    `Unsupported schema version. Expected ${SCHEMA_VERSION}.`,
  );
  requireValue(
    value.coordinate_system === "goal_center_metres_xz",
    "Only goal_center_metres_xz metric coordinates are supported.",
  );
  requireValue(
    ["original", "optimized"].includes(value.initial_scenario),
    "Select original or optimized initial scenario.",
  );
  const request = value.engine_request;
  object(request, "Engine request");
  requireValue(
    ["left", "right"].includes(request.corner),
    "Corner must be left or right.",
  );
  roster(request.attackers, "Attackers", 1);
  roster(request.defenders, "Defenders");
  const all = [...request.attackers, ...request.defenders];
  uniqueIds(all, "All players");
  requireValue(
    !request.defenders.some((p) => p.role === "TAKER"),
    "A defender cannot be the corner taker.",
  );
  const takers = request.attackers.filter((p) => p.role === "TAKER"),
    receivers = request.attackers.filter((p) => p.role !== "TAKER");
  requireValue(
    takers.length === 1 && receivers.length > 0,
    "Exactly one attacking corner taker and at least one receiver are required.",
  );
  requireValue(
    takers[0].x === (request.corner === "left" ? -34 : 34) && takers[0].z === 0,
    "The taker must use the selected engine corner flag.",
  );
  layout(
    value.analysis,
    receivers,
    request.defenders,
    request.corner,
    "Original analysis",
  );
  const h = value.analysis.heatmap;
  object(h, "Heatmap");
  for (const key of ["x_min", "x_max"])
    number(h[key], -34, 34, `Heatmap ${key}`);
  for (const key of ["z_min", "z_max"])
    number(h[key], 0, 52.5, `Heatmap ${key}`);
  requireValue(
    h.x_max > h.x_min && h.z_max > h.z_min,
    "Heatmap bounds must have positive dimensions.",
  );
  number(h.rows, 1, 100, "Heatmap rows", true);
  number(h.cols, 1, 100, "Heatmap columns", true);
  list(h.values, h.rows, h.rows, "Heatmap values");
  h.values.forEach((row) => {
    list(row, h.cols, h.cols, "Heatmap row");
    row.forEach((v) => number(v, 0, 1, "Heatmap cell"));
  });
  const b = value.analysis.scenario_b;
  if (b !== undefined && b !== null) {
    object(b, "Optimized scenario");
    roster(b.attackers, "Optimized attackers", 1);
    sameIds(
      b.attackers,
      new Set(receivers.map((p) => p.id)),
      "Optimized attackers",
    );
    for (const p of b.attackers)
      requireValue(
        p.role === receivers.find((r) => r.id === p.id).role,
        `${p.id}: optimized role differs from the original.`,
      );
    layout(
      b,
      b.attackers,
      request.defenders,
      request.corner,
      "Optimized analysis",
    );
    requireValue(
      typeof b.improved === "boolean",
      "Optimized improved flag must be a boolean.",
    );
    number(b.threat_delta, 0, 100, "Threat delta", true);
    requireValue(
      b.threat_delta === b.threat_score - value.analysis.threat_score &&
        b.improved === b.threat_delta > 0,
      "Optimized threat change is inconsistent.",
    );
  }
  const c = value.calibration;
  object(c, "Calibration");
  requireValue(
    c.confirmed === true && c.method === "approximate_reference",
    "A confirmed approximate reference calibration is required.",
  );
  for (const key of ["x_min", "x_max", "y_min", "y_max"])
    number(c[key], 0, 1, `Calibration ${key}`);
  requireValue(
    c.x_max > c.x_min && c.y_max > c.y_min,
    "Calibration bounds must have positive dimensions.",
  );
  number(c.width_m, 0.001, 68, "Calibrated width");
  number(c.depth_m, 0.001, 52.5, "Calibrated depth");
  if (value.validation !== undefined)
    requireValue(
      value.validation?.analysis_ready === true,
      "The exported tactic must have passed analysis validation.",
    );
  // Return an independent data tree. Neither caller nor scene mutates the source.
  return JSON.parse(JSON.stringify(value));
}

export function parseSimulationFile(text) {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES)
    throw new Error("Simulation JSON exceeds the 1 MB limit.");
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(
      "This file is not valid JSON. Export Simulation JSON from Intelligence.",
    );
  }
  return validateSimulationPayload(value);
}

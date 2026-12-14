import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import {
  ImportedTacticalSimulation,
  goalCrossing,
  cubicPoint,
  RULES,
} from "../../static/imported-tactical-simulation.js";
import { validateSimulationPayload } from "../../static/tactical-contract.js";
import * as THREE from "../../static/vendor/three.module.js";

// Controlled synthetic fixtures test geometry; these are never displayed as engine results.
function fixture({
  attackers = [{ id: "R1", x: 0, z: 10, role: "" }],
  defenders = [],
  end = { x: 0, z: 8 },
  points,
  flight = 1.5,
  runs,
} = {}) {
  const receivers = structuredClone(attackers),
    taker = { id: "T", x: -34, z: 0, role: "TAKER" };
  const moves =
    runs ??
    receivers.map((p, i) => ({
      id: p.id,
      from: { x: p.x, z: p.z },
      to: i === 0 ? { ...end } : { x: p.x, z: p.z },
    }));
  function scored(players, rs, deliveryPoints) {
    return {
      threat_score: 50,
      free_space_score: 50,
      open_lanes: players.length,
      lanes: players.map((p) => ({
        attacker_id: p.id,
        open: true,
        openness: 1,
        interception_angle_deg: 45,
        blocker_id: null,
        distance: 30,
        separation: 5,
        quality: 0.5,
      })),
      runs: rs,
      delivery: {
        target_id: players[0].id,
        points: deliveryPoints,
        flight_time: flight,
      },
      recommendation: {
        headline: "Synthetic test fixture",
        target_id: players[0].id,
        pros: [],
        cons: [],
      },
    };
  }
  const original = scored(
    receivers,
    moves,
    points ?? [
      [-34, 0.11, 0],
      [-20, 5.8, 3],
      [-10, 5.8, 6],
      [end.x, 2.1, end.z],
    ],
  );
  const optimized = receivers.map((p, i) => ({
    ...p,
    x: p.x + (i === 0 ? 2 : 0),
    z: p.z,
  }));
  const bRuns = optimized.map((p) => ({
    id: p.id,
    from: { x: p.x, z: p.z },
    to: { x: p.x, z: p.z },
  }));
  original.heatmap = {
    x_min: -20.16,
    x_max: 20.16,
    z_min: 0,
    z_max: 16.5,
    rows: 1,
    cols: 1,
    values: [[0.5]],
  };
  original.scenario_b = {
    ...scored(optimized, bRuns, [
      [-34, 0.11, 0],
      [-20, 5.8, 3],
      [-10, 5.8, 6],
      [optimized[0].x, 2.1, optimized[0].z],
    ]),
    attackers: optimized,
    improved: false,
    threat_delta: 0,
  };
  return {
    schema_version: "tactixr-simulation/1",
    coordinate_system: "goal_center_metres_xz",
    initial_scenario: "original",
    engine_request: {
      corner: "left",
      attackers: [taker, ...receivers],
      defenders: structuredClone(defenders),
    },
    analysis: original,
    calibration: {
      confirmed: true,
      method: "approximate_reference",
      x_min: 0,
      y_min: 0,
      x_max: 1,
      y_max: 1,
      width_m: 68,
      depth_m: 52.5,
    },
    validation: { analysis_ready: true },
  };
}
function until(model, predicate, max = 40) {
  for (let t = 0; t < max && !predicate(model); t += 1 / 60)
    model.update(1 / 60);
  assert(
    predicate(model),
    `Stage ${model.stage}, outcome ${JSON.stringify(model.outcome)}`,
  );
  return model;
}
function complete(model) {
  model.play();
  return until(model, (m) => m.stage === "COMPLETED");
}

test("ID-based recommended runs, exact engine curve and flight duration are used", () => {
  const data = fixture(),
    model = new ImportedTacticalSimulation(data);
  const original = JSON.stringify(data);
  model.play();
  until(model, (m) => m.stage === "BALL_IN_FLIGHT");
  model.update(0.25);
  assert.equal(model.flight.duration, 1.5);
  const expected = cubicPoint(
    data.analysis.delivery.points.map((p) => ({ x: p[0], y: p[1], z: p[2] })),
    model.flight.elapsed / 1.5,
  );
  assert.deepEqual(model.ball, expected);
  assert(model.actors.get("R1").position.z < 10);
  assert.equal(model.trajectorySource.startsWith("Engine curve"), true);
  assert.equal(JSON.stringify(data), original);
});
test("reception transfers possession and delivery-only mode does not invent a goal", () => {
  const model = complete(new ImportedTacticalSimulation(fixture()));
  assert.equal(model.outcome.code, "DELIVERY_COMPLETED");
  assert.equal(model.possession, "R1");
  assert(model.eventLog.some((e) => e.stage === "RECEPTION_OR_INTERCEPTION"));
  assert.equal(model.passCount, 0);
});
test("a defender can intercept before the target receives", () => {
  const model = complete(
    new ImportedTacticalSimulation(
      fixture({ defenders: [{ id: "D", x: -33.5, z: 0.2, role: "" }] }),
      "original",
      { followUp: true },
    ),
  );
  assert.equal(model.outcome.code, "INTERCEPTED");
  assert.equal(model.possession, "D");
  assert(!model.eventLog.some((e) => e.stage === "FOLLOW_UP_ACTION"));
});
test("missing goalkeeper: optional deterministic shot can score only through goal geometry", () => {
  const model = complete(
    new ImportedTacticalSimulation(fixture(), "original", { followUp: true }),
  );
  assert.equal(model.outcome.code, "GOAL");
  assert(model.ball.z < -0.2);
  assert(Math.abs(model.ball.x) <= 3.46);
  assert.equal(model.actors.size, 2);
  assert.equal(model.outcome.generatedFollowUp, true);
});
test("explicit goalkeeper can save a generated shot; no fixed defender index assumption", () => {
  const data = fixture({
    defenders: [
      { id: "outfield", x: 15, z: 18, role: "" },
      { id: "keeper", x: 0, z: 1.05, role: "GK" },
    ],
  });
  const model = complete(
    new ImportedTacticalSimulation(data, "original", { followUp: true }),
  );
  assert.equal(model.outcome.code, "SAVED");
  assert.equal(model.possession, "keeper");
});
test("deterministic high lateral carry-over can produce a missed shot", () => {
  const data = fixture({
    flight: 0.8,
    points: [
      [-34, 0.11, 0],
      [-30, 5.8, 3],
      [-34, 5.8, 6],
      [0, 2.1, 8],
    ],
  });
  const model = complete(
    new ImportedTacticalSimulation(data, "original", { followUp: true }),
  );
  assert.equal(model.outcome.code, "SHOT_MISSED");
});
test("generated forward pass uses an existing teammate, transfers possession, then permits a shot", () => {
  const data = fixture({
    attackers: [
      { id: "far", x: 0, z: 30, role: "" },
      { id: "near", x: 3, z: 12, role: "" },
    ],
    end: { x: 0, z: 30 },
    flight: 2,
    points: [
      [-34, 0.11, 0],
      [-25, 5.8, 12],
      [-10, 5.8, 23],
      [0, 2.1, 30],
    ],
  });
  const model = new ImportedTacticalSimulation(data, "original", {
      followUp: true,
    }),
    possessions = new Set();
  model.play();
  until(model, (m) => {
    if (m.possession) possessions.add(m.possession);
    return m.stage === "COMPLETED";
  });
  assert.equal(model.passCount, 1);
  assert(possessions.has("far"));
  assert(possessions.has("near"));
  assert.equal(model.outcome.code, "GOAL");
});
test("insufficient follow-up context is inconclusive rather than a forced goal", () => {
  const data = fixture({
    attackers: [{ id: "far", x: 0, z: 30, role: "" }],
    end: { x: 0, z: 30 },
    flight: 2,
    points: [
      [-34, 0.11, 0],
      [-25, 5.8, 12],
      [-10, 5.8, 23],
      [0, 2.1, 30],
    ],
  });
  assert.equal(
    complete(
      new ImportedTacticalSimulation(data, "original", { followUp: true }),
    ).outcome.code,
    "INCONCLUSIVE",
  );
});
test("missing curve/duration generate a labelled fallback without changing tactical positions", () => {
  const data = fixture();
  delete data.analysis.delivery.points;
  delete data.analysis.delivery.flight_time;
  validateSimulationPayload(data);
  const model = complete(new ImportedTacticalSimulation(data));
  assert(model.trajectorySource.startsWith("Simulation-generated curve"));
  assert.equal(model.outcome.code, "DELIVERY_COMPLETED");
});
test("players without runs stay in place; reception is not forced", () => {
  const data = fixture({
    attackers: [{ id: "R1", x: 15, z: 25, role: "" }],
    runs: [],
  });
  validateSimulationPayload(data);
  const model = complete(new ImportedTacticalSimulation(data));
  assert.deepEqual(model.actors.get("R1").position, { x: 15, y: 0, z: 25 });
  assert.equal(model.possession, null);
  assert.equal(model.outcome.code, "DELIVERY_COMPLETED");
});
test("whole-ball goal detector rejects posts, crossbar, backwards and already-crossed segments", () => {
  assert.equal(
    goalCrossing({ x: 0, y: 1, z: 0.3 }, { x: 0, y: 1, z: -0.4 }).code,
    "GOAL",
  );
  assert.equal(
    goalCrossing({ x: 3.6, y: 1, z: 0.3 }, { x: 3.6, y: 1, z: -0.4 }).code,
    "SHOT_MISSED",
  );
  assert.equal(
    goalCrossing({ x: 0, y: 2.3, z: 0.3 }, { x: 0, y: 2.3, z: -0.4 }).code,
    "SHOT_MISSED",
  );
  assert.equal(
    goalCrossing({ x: 0, y: 1, z: -0.5 }, { x: 0, y: 1, z: -1 }),
    null,
  );
  assert.equal(
    goalCrossing({ x: 0, y: 1, z: -0.5 }, { x: 0, y: 1, z: 0.5 }),
    null,
  );
});
test("pause/resume, single playback, reset and deterministic replay", () => {
  const model = new ImportedTacticalSimulation(fixture());
  assert(model.play());
  assert.equal(model.play(), false);
  model.update(0.2);
  model.pause();
  const paused = model.snapshot();
  model.update(0.2);
  assert.deepEqual(model.snapshot(), paused);
  model.pause();
  until(model, (m) => m.stage === "COMPLETED");
  const outcome = { ...model.outcome };
  model.replay();
  until(model, (m) => m.stage === "COMPLETED");
  assert.deepEqual(model.outcome, outcome);
  model.reset();
  assert.equal(model.stage, "READY");
  assert.equal(model.outcome, null);
  assert.deepEqual(model.actors.get("R1").position, { x: 0, y: 0, z: 10 });
});
test("scenario selection cancels execution and uses optimized runs instead of an A-to-B transition", () => {
  const data = fixture(),
    model = new ImportedTacticalSimulation(data);
  model.play();
  model.update(0.25);
  model.configure("optimized");
  assert.equal(model.stage, "READY");
  assert.equal(model.actors.get("R1").position.x, 2);
  assert.equal(model.layout.runs[0].from.x, 2);
  assert.equal(model.ball.x, -34);
});
test("variable rosters retain every ID, including a non-first keeper and unmoving receivers", () => {
  const data = fixture({
    attackers: Array.from({ length: 10 }, (_, i) => ({
      id: `R${i}`,
      x: i,
      z: 10 + i,
      role: "",
    })),
    defenders: Array.from({ length: 11 }, (_, i) => ({
      id: `D${i}`,
      x: 10 + i,
      z: 25 + i,
      role: i === 8 ? "GK" : "",
    })),
  });
  const model = new ImportedTacticalSimulation(data);
  assert.equal(model.actors.size, 22);
  model.play();
  model.update(0.2);
  assert(model.actors.has("D8"));
  assert.deepEqual(model.actors.get("D8").position, { x: 18, y: 0, z: 33 });
});
test("threat scores do not affect deterministic outcomes", () => {
  const a = fixture(),
    b = structuredClone(a);
  b.analysis.threat_score = 0;
  b.analysis.scenario_b.threat_score = 100;
  assert.deepEqual(
    complete(new ImportedTacticalSimulation(a, "original", { followUp: true }))
      .outcome,
    complete(new ImportedTacticalSimulation(b, "original", { followUp: true }))
      .outcome,
  );
});
test("fixed stepping produces the same result across render frame sizes", () => {
  const a = new ImportedTacticalSimulation(fixture(), "original", {
      followUp: true,
    }),
    b = new ImportedTacticalSimulation(fixture(), "original", {
      followUp: true,
    });
  a.play();
  b.play();
  for (let i = 0; i < 600 && a.running; i++) a.update(1 / 60);
  for (let i = 0; i < 1200 && b.running; i++) b.update(1 / 120);
  assert.deepEqual(a.outcome, b.outcome);
  assert.deepEqual(a.ball, b.ball);
});
test("playback never changes the parent AR transform and schedules no second render loop", () => {
  const world = new THREE.Group(),
    group = new THREE.Group(),
    ball = new THREE.Object3D();
  world.add(group);
  group.add(ball);
  world.position.set(1, 0.7, -2);
  world.rotation.y = 0.8;
  world.scale.setScalar(0.024);
  const before = [
    ...world.position.toArray(),
    ...world.quaternion.toArray(),
    ...world.scale.toArray(),
  ];
  const model = new ImportedTacticalSimulation(fixture());
  model.play();
  until(model, (m) => {
    ball.position.set(m.ball.x, m.ball.y, m.ball.z);
    return m.stage === "COMPLETED";
  });
  assert.deepEqual(
    [
      ...world.position.toArray(),
      ...world.quaternion.toArray(),
      ...world.scale.toArray(),
    ],
    before,
  );
  const app = readFileSync(
    new URL("../../static/app.js", import.meta.url),
    "utf8",
  );
  const controller = readFileSync(
    new URL("../../static/imported-tactical-simulation.js", import.meta.url),
    "utf8",
  );
  assert.equal((app.match(/renderer\.setAnimationLoop\(/g) || []).length, 1);
  assert(
    !/requestAnimationFrame|setInterval|setTimeout|Math\.random|threat_score/.test(
      controller,
    ),
  );
  assert.equal(RULES.step, 1 / 120);
});
test("original Play Kick and scripted shot implementation are preserved", () => {
  const app = readFileSync(
    new URL("../../static/app.js", import.meta.url),
    "utf8",
  ).replace(/\r\n/g, "\n");
  const baseline = execFileSync(
    "git",
    ["show", "5a1516e877e9fb8c58b556e03b7d36be8b26088d:static/app.js"],
    { encoding: "utf8", maxBuffer: 1024 * 1024 },
  );
  const kick = (s) =>
    s.slice(s.indexOf("function play(){"), s.indexOf("$('#side').onclick"));
  assert.equal(
    kick(app).replace("tacticalImport?.active||", ""),
    kick(baseline),
  );
  const follow = (s) =>
    s.slice(s.indexOf("function launch(goal"), s.indexOf("// AI playbook:"));
  assert.equal(follow(app), follow(baseline));
  assert(
    app.includes(
      "$('#play').onclick=()=>tacticalImport?.active?tacticalImport.play():play();",
    ),
  );
});
test("slow rendered frames advance imported time with fixed substeps; inactive-tab gaps are bounded", () => {
  const model = new ImportedTacticalSimulation(fixture());
  model.play();
  model.update(0.8);
  assert(Math.abs(model.time - 0.8) < RULES.step);
  const before = model.time;
  model.update(60);
  assert(model.time - before <= 1 + RULES.step);
});

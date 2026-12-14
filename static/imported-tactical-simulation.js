/** Deterministic stadium-local playback. No renderer, scene, network or tactical scoring. */
export const RULES = Object.freeze({
  step: 1 / 120,
  runLead: 0.6,
  kickDuration: 0.35,
  receptionDuration: 0.45,
  windup: 0.3,
  outcomeHold: 0.65,
  ballRadius: 0.2,
  receiverRadius: 0.85,
  defenderRadius: 0.75,
  keeperRadius: 1,
  receiverReach: 2.35,
  defenderReach: 2.35,
  keeperReach: 2.5,
  shotRange: 24,
  passRange: 22,
  passSpeed: 12,
  shotSpeed: 23,
  keeperSpeed: 3,
  keeperReaction: 0.18,
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const copy = (p) => ({ x: p.x, y: p.y ?? 0, z: p.z });
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const mix = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t,
  y: (a.y ?? 0) + ((b.y ?? 0) - (a.y ?? 0)) * t,
  z: a.z + (b.z - a.z) * t,
});
const fromArray = (p) => ({ x: p[0], y: p[1], z: p[2] });
const smooth = (t) => t * t * (3 - 2 * t);
export function cubicPoint(points, t) {
  const u = 1 - t;
  return {
    x:
      u ** 3 * points[0].x +
      3 * u * u * t * points[1].x +
      3 * u * t * t * points[2].x +
      t ** 3 * points[3].x,
    y:
      u ** 3 * points[0].y +
      3 * u * u * t * points[1].y +
      3 * u * t * t * points[2].y +
      t ** 3 * points[3].y,
    z:
      u ** 3 * points[0].z +
      3 * u * u * t * points[1].z +
      3 * u * t * t * points[2].z +
      t ** 3 * points[3].z,
  };
}

/** Closest point on the swept ball segment to an upright player cylinder. */
export function sweptContact(a, b, player, radius, reach) {
  const dx = b.x - a.x,
    dz = b.z - a.z,
    length = dx * dx + dz * dz;
  const t = length
    ? clamp(((player.x - a.x) * dx + (player.z - a.z) * dz) / length, 0, 1)
    : 0;
  const point = mix(a, b, t);
  if (distance(point, player) > radius || point.y < 0 || point.y > reach)
    return null;
  return { t, point, distance: distance(point, player) };
}

/** The whole simulated ball must cross the line inside the goal opening. */
export function goalCrossing(a, b, radius = RULES.ballRadius) {
  if (a.z < -radius || b.z >= -radius || b.z >= a.z) return null;
  const t = (-radius - a.z) / (b.z - a.z),
    point = mix(a, b, t);
  const inside =
    Math.abs(point.x) <= 3.66 - radius &&
    point.y >= radius &&
    point.y <= 2.44 - radius;
  return { code: inside ? "GOAL" : "SHOT_MISSED", point, t };
}

function aerial(origin, end, height = 5.8) {
  const a = mix(origin, end, 1 / 3),
    b = mix(origin, end, 2 / 3);
  a.y = b.y = height;
  return [copy(origin), a, b, copy(end)];
}
const runningStages = new Set([
  "PLAYER_RUNS",
  "CORNER_DELIVERY",
  "BALL_IN_FLIGHT",
]);

export class ImportedTacticalSimulation {
  constructor(
    payload,
    scenario = "original",
    { followUp = false, onOutcome = () => {} } = {},
  ) {
    this.payload = structuredClone(payload);
    this.onOutcome = onOutcome;
    this.followUp = followUp;
    this.configure(scenario);
  }
  configure(scenario) {
    if (!["original", "optimized"].includes(scenario))
      throw new Error("Unsupported simulation scenario.");
    if (scenario === "optimized" && !this.payload.analysis.scenario_b)
      throw new Error("Optimized scenario is unavailable.");
    this.scenario = scenario;
    this.layout =
      scenario === "optimized"
        ? this.payload.analysis.scenario_b
        : this.payload.analysis;
    const request = this.payload.engine_request;
    const attack =
      scenario === "optimized"
        ? [
            ...this.layout.attackers,
            ...request.attackers.filter((p) => p.role === "TAKER"),
          ]
        : request.attackers;
    this.actors = new Map(
      [
        ...attack.map((p) => ({ ...p, team: "attack" })),
        ...request.defenders.map((p) => ({ ...p, team: "defense" })),
      ].map((p) => [
        p.id,
        {
          id: p.id,
          role: p.role,
          team: p.team,
          initial: copy(p),
          position: copy(p),
          running: false,
          kick: 0,
          heading: 0,
        },
      ]),
    );
    this.reset();
  }
  reset() {
    this.stage = "READY";
    this.stageTime = 0;
    this.time = 0;
    this.accumulator = 0;
    this.paused = false;
    this.outcome = null;
    this.possession = null;
    this.contact = null;
    this.flight = null;
    this.action = null;
    this.passCount = 0;
    this.incoming = { x: 0, y: 0, z: 0 };
    this.engineDelivery = true;
    this.eventLog = [];
    for (const p of this.actors.values()) {
      p.position = copy(p.initial);
      p.running = false;
      p.kick = 0;
      p.heading = 0;
    }
    const origin = this.layout.delivery?.points?.[0];
    this.ball = origin
      ? fromArray(origin)
      : {
          x: this.payload.engine_request.corner === "left" ? -34 : 34,
          y: 0.2,
          z: 0,
        };
    const target = this.actors.get(this.layout.delivery?.target_id),
      run = this.layout.runs?.find((r) => r.id === target?.id);
    const suppliedDuration = this.layout.delivery?.flight_time;
    this.deliveryDuration =
      Number.isFinite(suppliedDuration) && suppliedDuration > 0
        ? suppliedDuration
        : Math.max(
            0.6,
            distance(this.ball, run?.to || target?.initial || this.ball) / 22,
          );
    this.possession =
      [...this.actors.values()].find((p) => p.role === "TAKER")?.id || null;
    this.trajectorySource = origin
      ? "engine"
      : "simulation-generated (missing delivery curve)";
    return this;
  }
  get running() {
    return !["READY", "COMPLETED"].includes(this.stage);
  }
  play() {
    if (this.running) return false;
    this.reset();
    this.transition("PLAYER_RUNS");
    return true;
  }
  replay() {
    this.reset();
    return this.play();
  }
  pause() {
    if (this.running) this.paused = !this.paused;
    return this.paused;
  }
  cancel() {
    this.reset();
  }
  setFollowUp(value) {
    this.followUp = !!value;
    this.reset();
  }
  transition(stage) {
    this.stage = stage;
    this.stageTime = 0;
    this.eventLog.push({ stage, time: this.time });
  }
  finish(code, detail) {
    this.outcome = {
      code,
      detail,
      scenario: this.scenario,
      generatedFollowUp: this.passCount > 0 || this.flight?.kind === "SHOT",
    };
    for (const p of this.actors.values()) {
      p.running = false;
      p.kick = 0;
    }
    this.transition("OUTCOME");
    this.onOutcome({ ...this.outcome });
  }
  startDelivery() {
    const data = this.layout.delivery,
      target = this.actors.get(data?.target_id);
    if (!target) {
      this.finish("INCONCLUSIVE", "No usable delivery target.");
      return;
    }
    const run = this.layout.runs?.find((r) => r.id === target.id),
      end = { ...(run?.to || target.initial), y: 2.1 };
    const supplied = Array.isArray(data.points) && data.points.length === 4;
    const points = supplied
      ? data.points.map(fromArray)
      : aerial(this.ball, end);
    const duration = this.deliveryDuration;
    this.engineDelivery = supplied;
    this.trajectorySource = `${supplied ? "Engine curve" : "Simulation-generated curve"} · ${data.flight_time > 0 ? "engine" : "estimated"} flight time`;
    this.launcher = [...this.actors.values()].find(
      (p) => p.role === "TAKER",
    )?.id;
    this.possession = null;
    this.flight = {
      kind: "DELIVERY",
      points,
      duration,
      elapsed: 0,
      target: target.id,
    };
    this.ball = copy(points[0]);
    this.transition("BALL_IN_FLIGHT");
  }
  updateRuns() {
    const duration = this.deliveryDuration;
    const progress = smooth(
      clamp(this.time / (RULES.runLead + RULES.kickDuration + duration), 0, 1),
    );
    for (const run of this.layout.runs || []) {
      const p = this.actors.get(run.id);
      if (!p || p.team !== "attack" || p.role === "TAKER") continue;
      p.position = mix({ ...run.from, y: 0 }, { ...run.to, y: 0 }, progress);
      p.running =
        progress > 0 && progress < 1 && distance(run.from, run.to) > 0.1;
      if (p.running)
        p.heading = Math.atan2(run.to.x - run.from.x, run.to.z - run.from.z);
    }
  }
  checkContacts(a, b, kind) {
    const candidates = [];
    for (const p of this.actors.values()) {
      if (p.role === "TAKER" || p.id === this.launcher) continue;
      if (kind === "SHOT" && p.team === "attack") continue;
      const keeper = p.team === "defense" && p.role === "GK";
      const hit = sweptContact(
        a,
        b,
        p.position,
        keeper
          ? RULES.keeperRadius
          : p.team === "defense"
            ? RULES.defenderRadius
            : RULES.receiverRadius,
        keeper
          ? RULES.keeperReach
          : p.team === "defense"
            ? RULES.defenderReach
            : RULES.receiverReach,
      );
      if (hit) candidates.push({ ...hit, actor: p });
    }
    candidates.sort(
      (a, b) =>
        a.t - b.t ||
        a.distance - b.distance ||
        (a.actor.team === "defense" ? -1 : 1) -
          (b.actor.team === "defense" ? -1 : 1) ||
        a.actor.id.localeCompare(b.actor.id),
    );
    return candidates[0] || null;
  }
  moveKeeper(dt) {
    if (
      this.flight?.kind !== "SHOT" ||
      this.flight.elapsed < RULES.keeperReaction
    )
      return;
    for (const p of this.actors.values())
      if (p.team === "defense" && p.role === "GK" && p.initial.z <= 6) {
        const x = clamp(this.ball.x, -3.4, 3.4),
          step = clamp(
            x - p.position.x,
            -RULES.keeperSpeed * dt,
            RULES.keeperSpeed * dt,
          );
        p.position.x += step;
        p.running = Math.abs(step) > 0.0001;
        p.heading = Math.atan2(step, 0);
      }
  }
  advanceFlight(dt) {
    const f = this.flight;
    if (!f) return;
    this.moveKeeper(dt);
    const before = copy(this.ball);
    f.elapsed = Math.min(f.duration, f.elapsed + dt);
    const next = cubicPoint(f.points, f.elapsed / f.duration);
    const crossing = f.kind === "SHOT" ? goalCrossing(before, next) : null,
      contact = this.checkContacts(before, next, f.kind);
    // Collisions beyond the goal-line crossing cannot undo a goal/miss.
    if (contact && (!crossing || contact.t < crossing.t)) {
      this.ball = copy(contact.point);
      this.incoming = {
        x: (next.x - before.x) / dt,
        y: (next.y - before.y) / dt,
        z: (next.z - before.z) / dt,
      };
      this.contact = {
        actor: contact.actor,
        point: copy(this.ball),
        kind: f.kind,
      };
      this.possession = contact.actor.id;
      this.launcher = null;
      this.transition("RECEPTION_OR_INTERCEPTION");
      return;
    }
    this.ball = next;
    if (crossing) {
      this.finish(
        crossing.code,
        crossing.code === "GOAL"
          ? "The simulated whole ball crossed the line inside the goal opening."
          : "The simulated shot crossed the line outside the goal opening.",
      );
      return;
    }
    if (
      Math.abs(next.x) > 34 + RULES.ballRadius ||
      next.z > 52.5 + RULES.ballRadius ||
      next.z < -RULES.ballRadius
    ) {
      this.finish(
        "BALL_OUT_OF_PLAY",
        "The simulated ball left the playing area.",
      );
      return;
    }
    if (f.elapsed >= f.duration) {
      if (f.kind === "SHOT")
        this.finish(
          "SHOT_MISSED",
          "The simulated shot did not cross the goal opening.",
        );
      else
        this.finish(
          "DELIVERY_COMPLETED",
          "Ball flight finished without a controlled reception. No successful follow-up is assumed.",
        );
    }
  }
  followUpAction() {
    const holder = this.actors.get(this.possession);
    if (!holder) {
      this.finish("INCONCLUSIVE", "No controlled possession for a follow-up.");
      return;
    }
    if (!this.followUp) {
      this.finish(
        "DELIVERY_COMPLETED",
        `Received by ${holder.id}. Engine supplies no subsequent action; simplified follow-ups are off.`,
      );
      return;
    }
    const range = Math.hypot(holder.position.x, holder.position.z);
    if (range <= RULES.shotRange && holder.position.z > 0.25) {
      const keeper = [...this.actors.values()].find(
        (p) => p.team === "defense" && p.role === "GK",
      );
      const aim = keeper
        ? keeper.position.x >= 0
          ? -2.6
          : 2.6
        : holder.position.x === 0
          ? 0
          : -Math.sign(holder.position.x) * 2.2;
      // A documented deterministic carry-over from the received ball, not an xG/skill model.
      const lateral = clamp(this.incoming.x * 0.12, -3.5, 3.5),
        height = 0.9 + clamp(Math.abs(this.incoming.y) * 0.025, 0, 0.6);
      // Aim is specified at the goal-line crossing, not two metres into the net.
      const extend =
        (holder.position.z + 2) / (holder.position.z + RULES.ballRadius);
      this.action = {
        kind: "SHOT",
        from: holder.id,
        end: {
          x: holder.position.x + (aim + lateral - holder.position.x) * extend,
          y: 0.35 + (height - 0.35) * extend,
          z: -2,
        },
      };
      this.transition("FOLLOW_UP_ACTION");
      return;
    }
    if (this.passCount >= 1) {
      this.finish(
        "INCONCLUSIVE",
        "No supported shot after the single simulated forward pass.",
      );
      return;
    }
    const options = [...this.actors.values()].filter(
      (p) =>
        p.team === "attack" &&
        p.role !== "TAKER" &&
        p.id !== holder.id &&
        Math.hypot(p.position.x, p.position.z) < range - 4 &&
        distance(p.position, holder.position) >= 3 &&
        distance(p.position, holder.position) <= RULES.passRange,
    );
    options.sort(
      (a, b) =>
        Math.hypot(a.position.x, a.position.z) -
          Math.hypot(b.position.x, b.position.z) || a.id.localeCompare(b.id),
    );
    const target = options.find(
      (p) =>
        ![...this.actors.values()].some(
          (d) =>
            d.team === "defense" &&
            sweptContact(
              { ...holder.position, y: 0.35 },
              { ...p.position, y: 0.35 },
              d.position,
              1.2,
              3,
            ),
        ),
    );
    if (!target) {
      this.finish(
        "INCONCLUSIVE",
        "Outside the simplified shot range and no clear forward pass to an existing teammate.",
      );
      return;
    }
    this.action = {
      kind: "PASS",
      from: holder.id,
      target: target.id,
      end: { ...target.position, y: 0.35 },
    };
    this.transition("FOLLOW_UP_ACTION");
  }
  launchAction() {
    const a = this.action,
      holder = this.actors.get(a.from),
      start = { ...holder.position, y: 0.35 },
      end = copy(a.end),
      duration = Math.max(
        0.25,
        distance(start, end) /
          (a.kind === "PASS" ? RULES.passSpeed : RULES.shotSpeed),
      );
    const p1 = mix(start, end, 1 / 3),
      p2 = mix(start, end, 2 / 3);
    p1.y += a.kind === "PASS" ? 0.65 : 0.35;
    p2.y += a.kind === "PASS" ? 0.65 : 0.35;
    this.flight = {
      kind: a.kind,
      points: [start, p1, p2, end],
      duration,
      elapsed: 0,
      target: a.target,
    };
    this.ball = copy(start);
    this.launcher = holder.id;
    this.possession = null;
    if (a.kind === "PASS") this.passCount++;
    this.trajectorySource = `Simulation-generated ${a.kind.toLowerCase()} · deterministic simplified rules`;
  }
  step(dt) {
    this.time += dt;
    this.stageTime += dt;
    for (const p of this.actors.values()) {
      p.running = false;
      p.kick = 0;
    }
    if (runningStages.has(this.stage)) this.updateRuns();
    if (this.stage === "PLAYER_RUNS" && this.stageTime >= RULES.runLead)
      this.transition("CORNER_DELIVERY");
    else if (this.stage === "CORNER_DELIVERY") {
      const taker = [...this.actors.values()].find((p) => p.role === "TAKER");
      if (taker) {
        taker.kick = Math.sin(
          Math.PI * clamp(this.stageTime / RULES.kickDuration, 0, 1),
        );
        const target = this.actors.get(this.layout.delivery?.target_id);
        if (target)
          taker.heading = Math.atan2(
            target.position.x - taker.position.x,
            target.position.z - taker.position.z,
          );
      }
      if (this.stageTime >= RULES.kickDuration) this.startDelivery();
    } else if (this.stage === "BALL_IN_FLIGHT") this.advanceFlight(dt);
    else if (this.stage === "RECEPTION_OR_INTERCEPTION") {
      const p = this.contact.actor;
      this.ball = mix(
        this.contact.point,
        { ...p.position, y: 0.35 },
        smooth(clamp(this.stageTime / RULES.receptionDuration, 0, 1)),
      );
      if (this.stageTime >= RULES.receptionDuration) {
        if (p.team === "defense")
          this.finish(
            p.role === "GK" && this.contact.kind === "SHOT"
              ? "SAVED"
              : "INTERCEPTED",
            `${p.id} controlled the ball within the simplified reach limits.`,
          );
        else {
          this.flight = null;
          this.followUpAction();
        }
      }
    } else if (this.stage === "FOLLOW_UP_ACTION") {
      const holder = this.actors.get(this.action.from);
      if (this.stageTime < RULES.windup) {
        holder.kick = Math.sin((Math.PI * this.stageTime) / RULES.windup);
        this.ball = { ...holder.position, y: 0.35 };
      } else {
        if (this.possession) this.launchAction();
        this.advanceFlight(dt);
      }
    } else if (this.stage === "OUTCOME" && this.stageTime >= RULES.outcomeHold)
      this.transition("COMPLETED");
  }
  update(dt) {
    if (!this.running || this.paused || !Number.isFinite(dt) || dt <= 0) return;
    // Catch up slow rendered frames without tunnelling; cap inactive-tab gaps.
    this.accumulator += Math.min(dt, 1);
    while (this.accumulator >= RULES.step && this.running) {
      this.accumulator -= RULES.step;
      this.step(RULES.step);
    }
  }
  snapshot() {
    return {
      scenario: this.scenario,
      stage: this.stage,
      paused: this.paused,
      time: this.time,
      possession: this.possession,
      outcome: this.outcome ? { ...this.outcome } : null,
      ball: copy(this.ball),
      trajectorySource: this.trajectorySource,
      followUp: this.followUp,
      action: this.action?.kind || null,
      actors: [...this.actors.values()].map((p) => ({
        id: p.id,
        team: p.team,
        role: p.role,
        position: copy(p.position),
      })),
    };
  }
}

import { MAX_IMPORT_BYTES, parseSimulationFile } from "./tactical-contract.js";
import { ImportedTacticalSimulation } from "./imported-tactical-simulation.js";

/** Isolated imported roster and playback inside the original world/AR lifecycle. */
export function createTacticalImport({
  THREE,
  world,
  renderer,
  createPlayer,
  animatePlayer,
  ballTexture,
  originalObjects,
  sharedTextures,
  canImport,
  onEnter,
  onExit,
}) {
  let payload = null,
    pending = null,
    roster = null,
    scenario = "original",
    saved = null,
    readVersion = 0,
    playback = null,
    lastUiTime = -1,
    lastStage = "",
    compared = {},
    frameStamp = null;
  const file = document.querySelector("#tactical-import-file");
  const dialog = document.querySelector("#tactical-import-confirm");
  const root = document.querySelector("#tactical-import-summary");
  const error = document.querySelector("#tactical-import-error");
  const selected = document.querySelector("#tactical-import-selected");
  const controls = [
    ...document.querySelectorAll(
      '#play,#genplay,#mode button,#scen button,#ghost,#side,#holo,#walk,[data-v]:not([data-v="orbit"]),#heat,#lane',
    ),
  ];
  const status = document.querySelector("#status"),
    analytics = document.querySelector("aside");
  const ray = new THREE.Raycaster();
  const playButton = document.querySelector("#play");
  const followUp = document.querySelector("#tactical-import-followup");
  document.body.addEventListener("beforexrselect", (e) => {
    if (
      e.target?.closest?.("#tactical-import-summary,#tactical-import-confirm")
    )
      e.preventDefault();
  });

  function message(value) {
    document.querySelector("#tactical-import-error-text").textContent = value;
    error.hidden = !value;
  }
  function dispose(group) {
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    group.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      for (const material of Array.isArray(o.material)
        ? o.material
        : o.material
          ? [o.material]
          : []) {
        materials.add(material);
        for (const value of Object.values(material))
          if (value?.isTexture && !sharedTextures.includes(value))
            textures.add(value);
      }
    });
    group.removeFromParent();
    geometries.forEach((g) => g.dispose());
    materials.forEach((m) => m.dispose());
    textures.forEach((t) => t.dispose());
  }
  function label(player, id) {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 96;
    const g = canvas.getContext("2d");
    g.fillStyle = "#07132bdd";
    g.fillRect(0, 0, 512, 96);
    g.font = "bold 36px sans-serif";
    g.textAlign = "center";
    g.fillStyle = "white";
    g.fillText(id, 256, 62, 490);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: texture, depthTest: false }),
    );
    sprite.position.y = 2.35;
    sprite.scale.set(3.4, 0.64, 1);
    sprite.userData.player = player;
    player.add(sprite);
  }
  function build(value) {
    const before = new Set(world.children);
    const group = new THREE.Group();
    group.name = "tactixr-imported-roster";
    const map = new Map();
    try {
      for (const [i, data] of [
        ...value.engine_request.attackers,
        ...value.engine_request.defenders,
      ].entries()) {
        const team = value.engine_request.attackers.some(
          (p) => p.id === data.id,
        )
          ? "attack"
          : "defense";
        const p = createPlayer(data, team, i);
        group.add(p);
        p.name = `imported:${data.id}`;
        p.userData.imported = { id: data.id, role: data.role, team };
        p.position.set(data.x, 0, data.z);
        label(p, data.id);
        map.set(data.id, p);
      }
      const ball = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.2, 2),
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: ballTexture,
          emissive: 0x332500,
          emissiveIntensity: 0.35,
        }),
      );
      ball.name = "imported:ball";
      ball.position.set(
        value.engine_request.corner === "left" ? -33.8 : 33.8,
        0.2,
        0.2,
      );
      group.add(ball);
      const trailGeometry = new THREE.BufferGeometry();
      trailGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(new Float32Array(64 * 3), 3),
      );
      trailGeometry.setDrawRange(0, 0);
      const trail = new THREE.Line(
        trailGeometry,
        new THREE.LineBasicMaterial({
          color: 0xffdf6b,
          transparent: true,
          opacity: 0.8,
        }),
      );
      trail.frustumCulled = false;
      group.add(trail);
      return { group, map, ball, trail, trailPoints: [] };
    } catch (e) {
      dispose(group);
      for (const child of [...world.children])
        if (!before.has(child)) dispose(child);
      throw e;
    }
  }
  function syncVisibility() {
    if (!payload) return;
    originalObjects().forEach((o) => (o.visible = false));
  }
  function selectScenario(next) {
    if (!payload || !["original", "optimized"].includes(next)) return;
    if (next === "optimized" && !payload.analysis.scenario_b) {
      message("Optimized positioning is unavailable in this file.");
      return;
    }
    scenario = next;
    if (playback) playback.cancel();
    playback = new ImportedTacticalSimulation(payload, next, {
      followUp: followUp.checked,
      onOutcome: (outcome) => {
        compared[next] = { ...outcome };
      },
    });
    roster.trailPoints = [];
    const receivers =
      next === "optimized"
        ? payload.analysis.scenario_b.attackers
        : payload.engine_request.attackers.filter((p) => p.role !== "TAKER");
    for (const p of [
      ...payload.engine_request.defenders,
      ...payload.engine_request.attackers.filter((p) => p.role === "TAKER"),
      ...receivers,
    ])
      roster.map.get(p.id).position.set(p.x, 0, p.z);
    const score =
      next === "optimized"
        ? payload.analysis.scenario_b.threat_score
        : payload.analysis.threat_score;
    document.querySelector("#tactical-import-description").textContent =
      `${next === "optimized" ? "Optimized" : "Original"} · ${receivers.length} receivers · ${payload.engine_request.defenders.length} defenders · 1 taker · threat ${score}/100 (heuristic)`;
    document.querySelectorAll("[data-import-scenario]").forEach((b) => {
      b.classList.toggle("on", b.dataset.importScenario === next);
      b.setAttribute("aria-pressed", String(b.dataset.importScenario === next));
    });
    document.querySelector('[data-import-scenario="optimized"]').disabled =
      !payload.analysis.scenario_b;
    document.querySelector("#tactical-import-optimized-note").hidden =
      !!payload.analysis.scenario_b;
    selected.textContent =
      "Play Kick executes this scenario’s supplied runs and delivery. Camera views and original coach controls remain paused in imported mode.";
    const entries = document.querySelector("#tactical-import-roster");
    entries.replaceChildren();
    for (const p of roster.map.values()) {
      const item = document.createElement("li"),
        data = p.userData.imported;
      item.textContent = `${data.id} · ${data.team} · ${data.role || "outfield"} · x ${p.position.x.toFixed(2)}, z ${p.position.z.toFixed(2)} m`;
      entries.append(item);
    }
    status.textContent = "Imported tactic · " + next + " · READY";
    lastUiTime = -1;
    frameStamp = null;
    lastStage = "";
    paint();
    renderPlayback();
    syncVisibility();
  }
  function paint() {
    if (!playback || !roster) return;
    for (const actor of playback.actors.values()) {
      const model = roster.map.get(actor.id);
      model.position.set(actor.position.x, actor.position.y, actor.position.z);
      model.rotation.y = actor.heading;
      animatePlayer?.(model, playback.time, actor.running ? 1 : 0);
      if (actor.kick && model.userData.limbs) {
        const leg = model.userData.limbs[0];
        leg.hip.rotation.x = -actor.kick * 1.5;
        leg.knee.rotation.x = actor.kick * 0.7;
      }
    }
    const b = playback.ball;
    roster.ball.position.set(b.x, b.y, b.z);
    roster.ball.rotation.x = playback.time * 8;
    if (playback.running && !playback.paused) {
      const previous = roster.trailPoints.at(-1);
      if (
        !previous ||
        Math.hypot(previous.x - b.x, previous.y - b.y, previous.z - b.z) > 0.02
      )
        roster.trailPoints.push({ ...b });
      if (roster.trailPoints.length > 64) roster.trailPoints.shift();
    }
    const positions = roster.trail.geometry.attributes.position;
    roster.trailPoints.forEach((p, i) => positions.setXYZ(i, p.x, p.y, p.z));
    positions.needsUpdate = true;
    roster.trail.geometry.setDrawRange(0, roster.trailPoints.length);
  }
  function renderPlayback() {
    if (!playback) return;
    document.querySelector("#tactical-import-stage").textContent =
      playback.stage + (playback.paused ? " · PAUSED" : "");
    document.querySelector("#tactical-import-possession").textContent =
      playback.possession || "Free ball";
    document.querySelector("#tactical-import-outcome").textContent =
      playback.outcome
        ? `${playback.outcome.code.replaceAll("_", " ")}: ${playback.outcome.detail}`
        : "Not resolved";
    document.querySelector("#tactical-import-source").textContent =
      playback.trajectorySource;
    document.querySelector("#tactical-import-ball").textContent =
      `x ${playback.ball.x.toFixed(2)}, y ${playback.ball.y.toFixed(2)}, z ${playback.ball.z.toFixed(2)} m`;
    document.querySelector("#tactical-import-comparison").textContent = [
      "original",
      "optimized",
    ]
      .map(
        (k) =>
          `${k}: ${compared[k]?.code.replaceAll("_", " ") || "not played"}${compared[k] ? (compared[k].generatedFollowUp ? " (simplified follow-up)" : " (delivery only)") : ""}`,
      )
      .join(" · ");
    const pause = document.querySelector("#tactical-import-pause");
    pause.disabled = !playback.running;
    pause.textContent = playback.paused ? "Resume" : "Pause";
    playButton.disabled = playback.running;
    followUp.disabled = playback.running;
    status.textContent = `Imported tactic · ${scenario} · ${playback.stage}${playback.paused ? " · paused" : ""}${playback.outcome ? " · " + playback.outcome.code.replaceAll("_", " ") + " (simulated)" : ""}`;
    const entries = document.querySelector("#tactical-import-roster");
    for (const [i, model] of [...roster.map.values()].entries()) {
      const d = model.userData.imported;
      entries.children[i].textContent =
        `${d.id} · ${d.team} · ${d.role || "outfield"} · x ${model.position.x.toFixed(2)}, z ${model.position.z.toFixed(2)} m`;
    }
    lastUiTime = playback.time;
    lastStage = playback.stage + (playback.paused ? "paused" : "");
  }
  function play(replay = false) {
    if (!playback) return false;
    if (renderer.xr.isPresenting && !world.visible) {
      message("Place the pitch on the surface before starting playback.");
      return false;
    }
    const started = replay ? playback.replay() : playback.play();
    if (!started) return false;
    roster.trailPoints = [];
    frameStamp = null;
    message("");
    paint();
    renderPlayback();
    return true;
  }
  function update(dt, elapsedTime) {
    if (!playback) return;
    const delta =
      Number.isFinite(elapsedTime) && frameStamp !== null
        ? Math.max(0, elapsedTime - frameStamp)
        : dt;
    frameStamp = Number.isFinite(elapsedTime) ? elapsedTime : null;
    // The existing AR placement owns world transforms; playback only touches children.
    if (renderer.xr.isPresenting && !world.visible) return;
    playback.update(delta);
    paint();
    if (
      playback.time - lastUiTime >= 0.1 ||
      playback.stage + (playback.paused ? "paused" : "") !== lastStage
    )
      renderPlayback();
  }
  function apply() {
    if (!pending) return;
    if (!canImport()) {
      message(
        "Return to Sandbox and wait for analysis, animations, dragging or the XR session to finish before importing.",
      );
      dialog.close();
      return;
    }
    const next = pending;
    let candidate;
    try {
      candidate = build(next);
    } catch {
      message(
        "Could not build this roster. The previous simulation is unchanged.",
      );
      dialog.close();
      return;
    }
    if (!payload) {
      saved = {
        objects: originalObjects().map((o) => [o, o.visible]),
        controls: controls.map((b) => [b, b.disabled]),
        analyticsHidden: analytics.hidden,
        status: status.textContent,
      };
      onEnter();
      controls.forEach((b) => (b.disabled = true));
      analytics.hidden = true;
    }
    const previous = roster;
    if (playback) playback.cancel();
    compared = {};
    roster = candidate;
    payload = next;
    pending = null;
    world.add(roster.group);
    root.hidden = false;
    document.body.classList.add("tactical-import-mode");
    message("");
    selectScenario(
      next.initial_scenario === "optimized" && next.analysis.scenario_b
        ? "optimized"
        : "original",
    );
    if (previous) dispose(previous.group);
    dialog.close();
  }
  function exit() {
    if (!payload) return;
    if (renderer.xr.isPresenting) {
      message("Exit the AR/VR session first, then return to original mode.");
      return;
    }
    dispose(roster.group);
    if (playback) playback.cancel();
    playback = null;
    roster = null;
    payload = null;
    root.hidden = true;
    document.body.classList.remove("tactical-import-mode");
    message("");
    saved.objects.forEach(([o, visible]) => (o.visible = visible));
    saved.controls.forEach(([b, disabled]) => (b.disabled = disabled));
    analytics.hidden = saved.analyticsHidden;
    status.textContent = saved.status;
    saved = null;
    onExit();
  }
  document.querySelector("#import-tactic").onclick = () => {
    if (!canImport()) {
      message(
        "Return to Sandbox and wait for analysis, animations, dragging or the XR session to finish before importing.",
      );
      return;
    }
    file.click();
  };
  file.addEventListener("change", async () => {
    const chosen = file.files?.[0];
    file.value = "";
    if (!chosen) return;
    const version = ++readVersion;
    try {
      if (chosen.size > MAX_IMPORT_BYTES)
        throw new Error("Simulation JSON exceeds the 1 MB limit.");
      const content = await chosen.text();
      if (version !== readVersion) return;
      const next = parseSimulationFile(content);
      pending = next;
      const receivers = next.engine_request.attackers.filter(
        (p) => p.role !== "TAKER",
      );
      document.querySelector("#tactical-import-confirm-text").textContent =
        `Import ${receivers.length} receivers, ${next.engine_request.defenders.length} defenders and one corner taker? Original mode remains available. Playback uses actual scenario runs and delivery; geometric reception/interception rules are simplified. Optional follow-up actions are simulation-generated, not predictions. Missing keepers are not invented.`;
      message("");
      dialog.showModal();
    } catch (e) {
      if (version !== readVersion) return;
      pending = null;
      message(e.message || "Could not read the selected file.");
    }
  });
  document.querySelector("#tactical-import-apply").onclick = apply;
  document.querySelector("#tactical-import-cancel").onclick = () => {
    pending = null;
    dialog.close();
  };
  dialog.addEventListener("cancel", () => (pending = null));
  document.querySelector("#tactical-import-exit").onclick = exit;
  document.querySelector("#tactical-import-pause").onclick = () => {
    playback?.pause();
    frameStamp = null;
    renderPlayback();
  };
  document.querySelector("#tactical-import-replay").onclick = () => play(true);
  document.querySelector("#tactical-import-reset").onclick = () => {
    playback?.reset();
    frameStamp = null;
    if (roster) roster.trailPoints = [];
    paint();
    renderPlayback();
  };
  followUp.onchange = () => {
    playback?.setFollowUp(followUp.checked);
    frameStamp = null;
    if (roster) roster.trailPoints = [];
    paint();
    renderPlayback();
  };
  document.querySelector("#tactical-import-dismiss").onclick = () =>
    message("");
  document
    .querySelectorAll("[data-import-scenario]")
    .forEach(
      (b) => (b.onclick = () => selectScenario(b.dataset.importScenario)),
    );
  renderer.domElement.addEventListener("pointerdown", (e) => {
    if (!payload) return;
    const rect = renderer.domElement.getBoundingClientRect();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        (-(e.clientY - rect.top) / rect.height) * 2 + 1,
      ),
      getCamera(),
    );
    const hit = ray.intersectObjects([...roster.map.values()], true)[0];
    const player = hit?.object.userData.player;
    if (player?.userData.imported) {
      const p = player.userData.imported;
      selected.textContent = `${p.id} · ${p.team} · ${p.role || "outfield"} · x ${player.position.x.toFixed(2)} m, z ${player.position.z.toFixed(2)} m. Edit in Intelligence and analyze again to change the starting tactic.`;
    }
  });
  // Camera is provided through a narrow callback, never another app's internals.
  let getCamera = () => null;
  return {
    get active() {
      return payload !== null;
    },
    syncVisibility,
    play,
    update,
    setCameraProvider(fn) {
      getCamera = fn;
    },
  };
}

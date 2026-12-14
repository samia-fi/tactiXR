import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import vm from "node:vm";
import * as THREE from "../../static/vendor/three.module.js";

const source = readFileSync(
  new URL("../../static/app.js", import.meta.url),
  "utf8",
).replace(/\r\n/g, "\n");
const placement = (s) =>
  s.slice(
    s.indexOf("// ===== Start AR:"),
    s.indexOf("// ===== Touch hitboxes"),
  );
const sessions = (s) =>
  s.slice(
    s.indexOf("renderer.xr.addEventListener('sessionstart'"),
    s.indexOf("// Synthesised audio"),
  );
function harness({ native = true, hit = true } = {}) {
  const elements = new Map(),
    listeners = new Map(),
    classes = new Set(),
    messages = [],
    calls = [];
  const $ = (key) => {
    if (!elements.has(key)) elements.set(key, { hidden: true });
    return elements.get(key);
  };
  const scene = new THREE.Scene(),
    world = new THREE.Group(),
    stadium = new THREE.Group(),
    camera = new THREE.PerspectiveCamera();
  scene.add(world);
  world.add(stadium);
  camera.position.set(0, 1.6, 0);
  const events = new Map(),
    s = {
      environmentBlendMode: "alpha-blend",
      addEventListener: (name, fn) => events.set(name, fn),
      requestReferenceSpace: async () => ({}),
      requestHitTestSource: async () => {
        if (!hit) throw Error("Unsupported hit test");
        return {};
      },
    };
  const xr = {
    isPresenting: false,
    getReferenceSpace: () => ({}),
    getSession: () => s,
    setReferenceSpaceType: (value) => calls.push(["space", value]),
    addEventListener: (name, fn) => {
      const handlers = listeners.get(name) || [];
      handlers.push(fn);
      listeners.set(name, handlers);
    },
    setSession: async () => {
      xr.isPresenting = true;
      for (const fn of listeners.get("sessionstart") || []) fn();
    },
  };
  const context = {
    THREE,
    scene,
    world,
    stadium,
    camera,
    renderer: { xr },
    $,
    V: (...p) => new THREE.Vector3(...p),
    sky: new THREE.Color(0x071333),
    fog: {},
    sim: null,
    tween: null,
    xr: null,
    setView: () => {},
    exitXR: () => {},
    enterXR: async (kind) => calls.push(["fallback", kind]),
    toast: (message) => messages.push(message),
    document: {
      body: {
        classList: {
          add: (value) => classes.add(value),
          remove: (value) => classes.delete(value),
        },
        addEventListener: () => {},
      },
    },
    navigator: {
      xr: {
        isSessionSupported: async () => native,
        requestSession: async (mode, options) => {
          calls.push(["session", mode, options]);
          return s;
        },
      },
    },
  };
  vm.createContext(context);
  vm.runInContext(
    sessions(source) +
      placement(source) +
      ";globalThis.api={startAR,arFrame,placeAR,get reticle(){return reticle;}};",
    context,
  );
  return {
    ...context,
    elements,
    listeners,
    events,
    messages,
    calls,
    classes,
    api: context.api,
  };
}

test("original native AR placement and session handlers remain unchanged from baseline", () => {
  const baseline = execFileSync(
    "git",
    ["show", "5a1516e877e9fb8c58b556e03b7d36be8b26088d:static/app.js"],
    { encoding: "utf8", maxBuffer: 1024 * 1024 },
  );
  assert.equal(placement(source), placement(baseline));
  assert.equal(sessions(source), sessions(baseline));
});
test("mocked native AR: placement, replacement and cleanup retain imported positions in the same world", async () => {
  const h = harness(),
    imported = new THREE.Group(),
    player = new THREE.Object3D();
  player.position.set(3, 0, 9);
  imported.add(player);
  h.world.add(imported);
  await h.api.startAR();
  assert.equal(h.world.visible, false);
  assert.equal(h.world.scale.x, 0.024);
  assert(h.classes.has("ar"));
  h.api.arFrame({ getHitTestResults: () => [] });
  assert.equal(h.api.reticle.visible, false);
  h.api.placeAR();
  assert.equal(h.world.visible, false);
  const frame = {
    getHitTestResults: () => [
      {
        getPose: () => ({
          transform: {
            matrix: new THREE.Matrix4().makeTranslation(1, 0.7, -2).elements,
          },
        }),
      },
    ],
  };
  h.api.arFrame(frame);
  assert.equal(h.api.reticle.visible, true);
  h.events.get("select")();
  assert.equal(h.world.visible, true);
  assert.equal(h.world.position.y, 0.7);
  assert.deepEqual(player.position.toArray(), [3, 0, 9]);
  assert.equal(imported.parent, h.world);
  assert.equal(h.elements.get("#replace").hidden, false);
  h.elements.get("#replace").onclick();
  assert.equal(h.world.visible, false);
  h.api.arFrame(frame);
  h.events.get("select")();
  assert.equal(h.world.visible, true);
  for (const fn of h.listeners.get("sessionend")) fn();
  assert.equal(h.world.visible, true);
  assert.equal(h.world.scale.x, 1);
  assert.equal(h.api.reticle.visible, false);
  assert(!h.classes.has("ar"));
  assert.deepEqual(player.position.toArray(), [3, 0, 9]);
});
test("unavailable native AR selects the existing camera fallback", async () => {
  const h = harness({ native: false });
  await h.api.startAR();
  assert.deepEqual(h.calls, [["fallback", "cam"]]);
});
test("unavailable hit testing reports floating native AR", async () => {
  const h = harness({ hit: false });
  await h.api.startAR();
  assert.equal(h.world.visible, true);
  assert(h.messages.some((s) => s.includes("Surface detection unavailable")));
});

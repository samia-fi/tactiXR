import { test, expect } from "@playwright/test";
import type { APIRequestContext, Page } from "@playwright/test";
test.describe.configure({ timeout: 120000 });
test.use({
  launchOptions: {
    args: [
      "--enable-webgl",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  },
});
let payload: any, noKeeper: any, large: any;
async function analyze(request: APIRequestContext, big = false, keeper = true) {
  const players: any[] = [
    { id: "Corner", team: "attack", role: "corner_taker", x: 0.004, y: -0.034 },
  ];
  for (let i = 0; i < (big ? 10 : 2); i++)
    players.push({
      id: `Runner${i + 1}`,
      team: "attack",
      role: "outfield",
      x: 0.3 + i * 0.04,
      y: 0.15 + i * 0.02,
    });
  for (let i = 0; i < (big ? 11 : 2); i++)
    players.push({
      id: `Defender${i + 1}`,
      team: "defense",
      role: i === 0 && keeper ? "goalkeeper" : "outfield",
      x: 0.4 + i * 0.015,
      y: 0.03 + i * 0.015,
    });
  const response = await request.post(
    "http://localhost:8001/api/board-vision/analyze",
    {
      data: {
        scenario: "attacking_corner",
        attacking_direction: "top",
        players,
        ball: { x: 0.01, y: 0.01 },
        reviewed: true,
        calibration: {
          confirmed: true,
          x_min: 0,
          y_min: 0,
          x_max: 1,
          y_max: 1,
          width_m: 68,
          depth_m: 52.5,
          method: "approximate_reference",
        },
      },
    },
  );
  expect(response.ok()).toBe(true);
  const result = await response.json();
  return {
    schema_version: "tactixr-simulation/1",
    coordinate_system: "goal_center_metres_xz",
    initial_scenario: "optimized",
    ...result,
  };
}
test.beforeAll(async ({ request }) => {
  payload = await analyze(request);
  noKeeper = await analyze(request, false, false);
  large = await analyze(request, true);
});
test("Intelligence exports the real analysis and the original importer accepts its download", async ({
  page,
}) => {
  const players = [
    ...payload.engine_request.attackers,
    ...payload.engine_request.defenders,
  ].map((p: any) => ({
    id: p.id,
    team: payload.engine_request.attackers.some((a: any) => a.id === p.id)
      ? "attack"
      : "defense",
    role:
      p.role === "TAKER"
        ? "corner_taker"
        : p.role === "GK"
          ? "goalkeeper"
          : "outfield",
    detected_color: p.role === "GK" ? "red" : "blue",
    x: (p.x + 34) / 68,
    y: p.z / 52.5,
  }));
  const extraction = {
    status: "success",
    scenario: "attacking_corner",
    coordinate_system: { type: "normalized", origin: "top_left" },
    attacking_direction: "top",
    attacking_team_color: "blue",
    defending_team_color: "red",
    players,
    ball: { x: 0.01, y: 0.01 },
    warnings: [],
    requires_review: true,
    analysis_ready: false,
  };
  await page.route("**/api/board-vision/extract", (r) =>
    r.fulfill({ json: { original: extraction, extraction } }),
  );
  await page.goto("http://localhost:5174");
  await page
    .getByRole("button", { name: "XR Simulation", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Export Simulation JSON" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Import Tactical Board", exact: true })
    .click();
  await page.locator("input[type=file]").setInputFiles({
    name: "board.png",
    mimeType: "image/png",
    buffer: Buffer.from("test image"),
  });
  await page
    .getByRole("button", { name: "Extract tactic", exact: true })
    .click();
  await page.getByLabel("I confirm this rectangle").check();
  await page.getByLabel("I reviewed player positions").check();
  const analyzeButton = page.getByRole("button", {
    name: "Analyze confirmed tactic",
  });
  await expect(analyzeButton).toBeEnabled();
  await analyzeButton.click();
  await expect(
    page.getByRole("heading", { name: "Delivery lane detail" }),
  ).toBeVisible({ timeout: 20000 });
  await page
    .getByRole("button", { name: "XR Simulation", exact: true })
    .click();
  await page.getByRole("button", { name: "Optimized", exact: true }).click();
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Simulation JSON" }).click();
  const download = await event;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  const exported = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  expect(exported.schema_version).toBe("tactixr-simulation/1");
  expect(exported.initial_scenario).toBe("optimized");
  expect(exported.analysis.delivery.points).toHaveLength(4);
  expect(exported.calibration.confirmed).toBe(true);
  const simulator = await page.context().newPage();
  await original(simulator);
  await load(simulator, exported);
  await simulator.locator("#tactical-import-apply").click();
  await expect(simulator.locator("#tactical-import-roster li")).toHaveCount(5);
  await simulator.screenshot({ path: "test-results/imported-simulator.png" });
  await simulator.close();
  await page.screenshot({
    path: "test-results/intelligence-xr.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Tactical Workspace", exact: true })
    .click();
  await page.getByLabel("Player list").selectOption("1");
  await page
    .getByRole("textbox", { name: "Identifier", exact: true })
    .fill("EditedRunner");
  await page
    .getByRole("button", { name: "XR Simulation", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Export Simulation JSON" }),
  ).toBeDisabled();
});
async function load(page: Page, value: any) {
  await page.locator("#tactical-import-file").setInputFiles({
    name: "simulation.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(value)),
  });
}
async function original(page: Page) {
  await page.goto("http://localhost:8000");
  await expect(page.locator("#status")).toContainText("Drag any player", {
    timeout: 20000,
  });
}
test("original simulator works without Intelligence: roster, editing, scenarios, animations, cameras and QR", async ({
  page,
}) => {
  const errors: string[] = [],
    calls: any[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().endsWith("/analyze") && r.method() === "POST")
      calls.push(r.postDataJSON());
  });
  await page.route("**:8001/**", (r) => r.abort());
  await original(page);
  expect(calls[0].attackers).toHaveLength(7);
  expect(calls[0].defenders).toHaveLength(8);
  expect(calls[0].defenders[0].role).toBe("GK");
  const point = await page.evaluate(async () => {
    const url = "/static/vendor/three.module.js";
    const T = await import(/* @vite-ignore */ url);
    const c = new T.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 500);
    c.position.set(20, 19, 38);
    c.lookAt(3, 0, 8);
    c.updateMatrixWorld();
    const p = new T.Vector3(2, 0.9, 6).project(c);
    return {
      x: ((p.x + 1) * innerWidth) / 2,
      y: ((1 - p.y) * innerHeight) / 2,
    };
  });
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.move(point.x + 65, point.y - 15, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => calls.length).toBeGreaterThan(1);
  expect(calls.at(-1).attackers[0].x).not.toBe(2);
  await page.locator("[data-s=B]").click();
  await expect(page.locator("[data-s=B]")).toHaveClass("on");
  await page.locator("[data-s=A]").click();
  await page.locator("#play").click();
  await page.waitForTimeout(2100);
  await page.locator("#qrbtn").evaluate((b: HTMLElement) => b.click());
  await expect(page.locator("#qrurl")).toHaveValue("http://localhost:8000/");
  await page.locator("#qrclose").evaluate((b: HTMLElement) => b.click());
  await page.locator("[data-v=taker]").evaluate((b: HTMLElement) => b.click());
  await expect(page.locator("[data-v=taker]")).toHaveClass("on");
  await page.locator("[data-v=orbit]").evaluate((b: HTMLElement) => b.click());
  expect(errors).toEqual([]);
});
test("validated import is explicit, isolated, supports real original/optimized positions and restores original mode", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await original(page);
  await page.route("**:8001/**", (r) => r.abort());
  await load(page, payload);
  await expect(page.locator("#tactical-import-confirm")).toBeVisible();
  await expect(page.locator("#tactical-import-summary")).toBeHidden();
  await page.locator("#tactical-import-cancel").click();
  await expect(page.locator("#play")).toBeEnabled();
  await load(page, payload);
  await page.locator("#tactical-import-apply").click();
  await expect(page.locator("#tactical-import-description")).toContainText(
    "Optimized",
  );
  await expect(page.locator("#tactical-import-roster li")).toHaveCount(5);
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("[data-import-scenario=original]").click();
  const runner = payload.engine_request.attackers.find(
    (p: any) => p.id === "Runner1",
  );
  await expect(page.locator("#tactical-import-roster")).toContainText(
    `Runner1 · attack · outfield · x ${runner.x.toFixed(2)}, z ${runner.z.toFixed(2)}`,
  );
  await page.locator("[data-import-scenario=optimized]").click();
  const optimized = payload.analysis.scenario_b.attackers.find(
    (p: any) => p.id === "Runner1",
  );
  await expect(page.locator("#tactical-import-roster")).toContainText(
    `Runner1 · attack · outfield · x ${optimized.x.toFixed(2)}, z ${optimized.z.toFixed(2)}`,
  );
  const previous = await page.locator("#tactical-import-roster").textContent();
  const invalid = structuredClone(payload);
  invalid.engine_request.attackers[1].x = Infinity;
  await load(page, invalid);
  await expect(page.locator("#tactical-import-error")).toBeVisible();
  expect(await page.locator("#tactical-import-roster").textContent()).toBe(
    previous,
  );
  await load(page, noKeeper);
  await page.locator("#tactical-import-apply").click();
  await expect(page.locator("#tactical-import-roster")).not.toContainText(
    " · GK · ",
  );
  await load(page, large);
  await page.locator("#tactical-import-apply").click();
  await expect(page.locator("#tactical-import-roster li")).toHaveCount(22);
  const noOptimized = structuredClone(payload);
  noOptimized.initial_scenario = "original";
  delete noOptimized.analysis.scenario_b;
  await load(page, noOptimized);
  await page.locator("#tactical-import-apply").click();
  await expect(page.locator("[data-import-scenario=optimized]")).toBeDisabled();
  await expect(page.locator("#tactical-import-optimized-note")).toBeVisible();
  await page.locator("#tactical-import-exit").click();
  await expect(page.locator("#tactical-import-summary")).toBeHidden();
  await expect(page.locator("#play")).toBeEnabled();
  await expect(page.locator("aside")).toBeVisible();
  await page.locator("[data-s=B]").click();
  await page.locator("[data-s=A]").click();
  expect(errors).toEqual([]);
});
test("contract rejects malformed, inconsistent and unsafe payloads before touching the scene", async ({
  page,
}) => {
  await original(page);
  const failures = await page.evaluate(async (data) => {
    const url = "/static/tactical-contract.js";
    const { parseSimulationFile, validateSimulationPayload } = await import(
      /* @vite-ignore */ url
    );
    const checks: Record<string, boolean> = {};
    const attempt = (name: string, fn: () => void) => {
      try {
        fn();
        checks[name] = false;
      } catch {
        checks[name] = true;
      }
    };
    attempt("invalid JSON", () => parseSimulationFile("{"));
    attempt("oversized JSON", () =>
      parseSimulationFile(" ".repeat(1024 * 1024 + 1)),
    );
    const changes: Record<string, (v: any) => void> = {
      version: (v) => (v.schema_version = "bad"),
      coordinates: (v) => (v.coordinate_system = "normalized"),
      duplicate: (v) =>
        (v.engine_request.defenders[0].id = v.engine_request.attackers[0].id),
      infinite: (v) => (v.engine_request.attackers[1].x = Infinity),
      range: (v) => (v.engine_request.attackers[1].z = 90),
      role: (v) => (v.engine_request.defenders[0].role = "striker"),
      corner: (v) => (v.engine_request.corner = "middle"),
      optimizedIDs: (v) => (v.analysis.scenario_b.attackers[0].id = "missing"),
      runIDs: (v) => (v.analysis.runs[0].id = "missing"),
      runStart: (v) => (v.analysis.runs[0].from.x += 1),
      trajectory: (v) => (v.analysis.delivery.points[0][0] = 0),
      calibration: (v) => (v.calibration.confirmed = false),
      roster: (v) =>
        v.engine_request.defenders.push(
          ...v.engine_request.defenders,
          ...v.engine_request.defenders,
          ...v.engine_request.defenders,
          ...v.engine_request.defenders,
          ...v.engine_request.defenders,
        ),
      heatmap: (v) => (v.analysis.heatmap.values[0][0] = 2),
    };
    for (const [name, change] of Object.entries(changes)) {
      const v = structuredClone(data);
      change(v);
      attempt(name, () => validateSimulationPayload(v));
    }
    checks.valid = !!validateSimulationPayload(data);
    return checks;
  }, payload);
  expect(Object.values(failures).every(Boolean), JSON.stringify(failures)).toBe(
    true,
  );
  await page.locator("#tactical-import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{"),
  });
  await expect(page.locator("#tactical-import-error")).toContainText(
    "not valid JSON",
  );
  await expect(page.locator("#play")).toBeEnabled();
});
test("VR entry remains capability-gated; camera fallback can open and exit with an imported roster", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "xr", {
      configurable: true,
      value: {
        isSessionSupported: async (mode: string) => mode === "immersive-vr",
        addEventListener: () => {},
      },
    });
  });
  await original(page);
  await page.locator("#xrbtn").click();
  await expect(page.locator("#VRButton")).toContainText("ENTER VR");
  await page.locator("#xrbtn").click();
  await load(page, payload);
  await page.locator("#tactical-import-apply").click();
  await page.locator("#startar").click();
  await expect(page.locator("#xrexit")).toBeVisible();
  await expect(page.locator("#tactical-import-summary")).toBeVisible();
  await page.locator("#xrexit").click();
  await expect(page.locator("#xrexit")).toBeHidden();
  await expect(page.locator("#tactical-import-summary")).toBeVisible();
  await page.locator("#tactical-import-exit").click();
});

import { test, expect } from "@playwright/test";
import type { Page, APIRequestContext } from "@playwright/test";
test.describe.configure({ timeout: 180000 });
test.use({
  launchOptions: {
    args: [
      "--enable-webgl",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});
async function realPayload(request: APIRequestContext) {
  const response = await request.post(
    "http://localhost:8001/api/board-vision/analyze",
    {
      data: {
        scenario: "attacking_corner",
        attacking_direction: "top",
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
        ball: { x: 0.01, y: 0.01 },
        players: [
          {
            id: "Corner",
            team: "attack",
            role: "corner_taker",
            x: 0.004,
            y: -0.034,
          },
          { id: "Receiver", team: "attack", role: "outfield", x: 0.55, y: 0.2 },
          { id: "Runner", team: "attack", role: "outfield", x: 0.4, y: 0.3 },
          {
            id: "Keeper",
            team: "defense",
            role: "goalkeeper",
            x: 0.5,
            y: 0.02,
          },
        ],
      },
    },
  );
  expect(response.ok()).toBe(true);
  return {
    schema_version: "tactixr-simulation/1",
    coordinate_system: "goal_center_metres_xz",
    initial_scenario: "original",
    ...(await response.json()),
  };
}
async function importPayload(page: Page, payload: any) {
  await page
    .locator("#tactical-import-file")
    .setInputFiles({
      name: "tactic.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(payload)),
    });
  await page.locator("#tactical-import-apply").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText("READY");
}

test("imported Play Kick moves actual roster meshes, pauses, resets, replays and switches scenarios safely", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const payload = await realPayload(request);
  await page.goto("http://localhost:8000");
  await expect(page.locator("#status")).toContainText("Drag any player", {
    timeout: 20000,
  });
  await importPayload(page, payload);
  const initial = await page.locator("#tactical-import-roster").textContent();
  await page.locator("#play").click();
  await expect(page.locator("#play")).toBeDisabled();
  await expect(page.locator("#tactical-import-stage")).not.toHaveText("READY");
  await page.locator("#tactical-import-pause").click();
  await expect(page.locator("#tactical-import-stage")).toContainText("PAUSED");
  const paused = await page.locator("#tactical-import-roster").textContent(),
    ball = await page.locator("#tactical-import-ball").textContent();
  await page.waitForTimeout(400);
  expect(await page.locator("#tactical-import-roster").textContent()).toBe(
    paused,
  );
  expect(await page.locator("#tactical-import-ball").textContent()).toBe(ball);
  await page.locator("#tactical-import-pause").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText(
    /BALL_IN_FLIGHT|RECEPTION_OR_INTERCEPTION/,
    { timeout: 30000 },
  );
  await expect(page.locator("#tactical-import-ball")).not.toHaveText(ball!);
  await expect(page.locator("#tactical-import-roster")).not.toHaveText(
    initial!,
  );
  await page.screenshot({ path: "test-results/imported-ball-flight.png" });
  await page.locator("#tactical-import-replay").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText(
    /PLAYER_RUNS|CORNER_DELIVERY/,
  );
  await page.locator("#tactical-import-reset").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText("READY");
  expect(await page.locator("#tactical-import-roster").textContent()).toBe(
    initial,
  );
  await page.locator("#play").click();
  await page.locator("[data-import-scenario=optimized]").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText("READY");
  await expect(page.locator("#tactical-import-description")).toContainText(
    "Optimized",
  );
  await page.locator("#tactical-import-followup").check();
  await page.locator("#play").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText("COMPLETED", {
    timeout: 60000,
  });
  await expect(page.locator("#tactical-import-outcome")).toHaveText(
    /GOAL|SAVED|INTERCEPTED|SHOT MISSED|BALL OUT OF PLAY|DELIVERY COMPLETED|INCONCLUSIVE/,
  );
  await expect(page.locator("#tactical-import-comparison")).not.toContainText(
    "optimized: not played",
  );
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("#tactical-import-replay").click();
  await importPayload(page, payload);
  await expect(page.locator("#tactical-import-description")).toContainText(
    "Original",
  );
  const missingCurve = structuredClone(payload);
  delete missingCurve.analysis.delivery.points;
  delete missingCurve.analysis.delivery.flight_time;
  await importPayload(page, missingCurve);
  await page.locator("#play").click();
  await expect(page.locator("#tactical-import-source")).toContainText(
    "Simulation-generated curve",
    { timeout: 30000 },
  );
  await page.locator("#tactical-import-reset").click();
  await page.locator("#tactical-import-exit").click();
  await expect(page.locator("#tactical-import-summary")).toBeHidden();
  await expect(page.locator("#play")).toBeEnabled();
  await page.locator("#play").click();
  await page.waitForTimeout(1000);
  expect(errors).toEqual([]);
});
test("existing camera fallback retains imported playback and playback survives XR exit", async ({
  page,
  request,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "xr", {
      configurable: true,
      value: {
        isSessionSupported: async () => false,
        addEventListener: () => {},
      },
    }),
  );
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const payload = await realPayload(request);
  await page.goto("http://localhost:8000");
  await expect(page.locator("#status")).toContainText("Drag any player", {
    timeout: 20000,
  });
  await importPayload(page, payload);
  await page.locator("#startar").click();
  await expect(page.locator("#xrexit")).toBeVisible();
  await page.locator("#play").click();
  await expect(page.locator("#tactical-import-stage")).not.toHaveText("READY");
  await page.locator("#tactical-import-pause").click();
  await expect(page.locator("#tactical-import-stage")).toContainText("PAUSED");
  const ball = await page.locator("#tactical-import-ball").textContent();
  await page.locator("#xrexit").click();
  await expect(page.locator("#xrexit")).toBeHidden();
  expect(await page.locator("#tactical-import-ball").textContent()).toBe(ball);
  await page.locator("#tactical-import-pause").click();
  await expect(page.locator("#tactical-import-stage")).toHaveText("COMPLETED", {
    timeout: 60000,
  });
  expect(errors).toEqual([]);
});

import { test, expect } from "@playwright/test";
test("original application routes and manual tactical API remain available", async ({
  request,
}) => {
  for (const path of [
    "/",
    "/health",
    "/static/app.js",
    "/static/style.css",
    "/static/vendor/three.module.js",
    "/static/vendor/addons/webxr/ARButton.js",
    "/static/vendor/addons/webxr/VRButton.js",
  ]) {
    const response = await request.get("http://localhost:8000" + path);
    expect(response.ok()).toBe(true);
  }
  const response = await request.post("http://localhost:8000/analyze", {
    data: {
      attackers: [{ id: "A1", x: 3, z: 8 }],
      defenders: [{ id: "D1", x: 0, z: 2, role: "GK" }],
    },
  });
  expect(response.ok()).toBe(true);
  expect((await response.json()).scenario_b).toBeDefined();
  expect((await request.get("http://localhost:8001/health")).ok()).toBe(true);
});
const extraction = {
  status: "success",
  scenario: "attacking_corner",
  coordinate_system: { type: "normalized", origin: "top_left" },
  attacking_direction: "top",
  attacking_team_color: "blue",
  defending_team_color: "red",
  players: [
    {
      id: "A1",
      team: "attack",
      role: "corner_taker",
      detected_color: "blue",
      x: 0.004,
      y: -0.034,
    },
    {
      id: "A2",
      team: "attack",
      role: "outfield",
      detected_color: "blue",
      x: 0.55,
      y: 0.2,
    },
    {
      id: "D1",
      team: "defense",
      role: "outfield",
      detected_color: "red",
      x: 0.5,
      y: 0.02,
    },
  ],
  ball: { x: 0.01, y: 0.01 },
  warnings: ["No goalkeeper detected", "No metric calibration available"],
  requires_review: true,
  analysis_ready: false,
};
test("coach imports, corrects, calibrates and analyzes via the real engine", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/api/board-vision/extract", (route) =>
    route.fulfill({ json: { original: extraction, extraction } }),
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Every move/ })).toBeVisible();
  await page
    .getByRole("button", { name: "Import tactical board", exact: true })
    .first()
    .click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "test-board.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
        "base64",
      ),
    });
  await page
    .getByRole("button", { name: "Extract tactic", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Review the shape." }),
  ).toBeVisible();
  const analyze = page.getByRole("button", {
    name: "Analyze confirmed tactic",
  });
  await expect(analyze).toBeDisabled();
  await page.getByLabel("Player list").selectOption("2");
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption("goalkeeper");
  await page.getByLabel("I confirm this rectangle").check();
  await page.getByLabel("I reviewed player positions").check();
  await expect(analyze).toBeEnabled();
  await analyze.click();
  await expect(
    page.getByRole("heading", { name: "Delivery lane detail" }),
  ).toBeVisible({ timeout: 20000 });
  await expect(
    page.getByText(
      "Heuristic tactical assessment using approximate calibration.",
    ),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/results-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Tactical Workspace", exact: true })
    .click();
  await page.getByLabel("Player list").selectOption("1");
  await page.getByLabel("Identifier", { exact: true }).fill("Runner9");
  await expect(
    page.getByLabel("I reviewed player positions"),
  ).not.toBeChecked();
  await expect(analyze).toBeDisabled();
  await page
    .getByRole("button", { name: "Reset to original extraction" })
    .click();
  await page.getByLabel("Player list").selectOption("2");
  await expect(
    page.getByRole("combobox", { name: "Role", exact: true }),
  ).toHaveValue("outfield");
  const marker = page.getByRole("button", {
    name: "A2, attack, outfield",
    exact: true,
  });
  await marker.scrollIntoViewIfNeeded();
  const box = await marker.boundingBox();
  if (!box) throw new Error("Player marker is missing");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    box.x + box.width / 2 + 20,
    box.y + box.height / 2 + 10,
    { steps: 5 },
  );
  await page.mouse.up();
  await expect(
    page.getByRole("spinbutton", { name: "X (normalized)", exact: true }),
  ).not.toHaveValue("0.55");
  await page.getByRole("button", { name: "Add player", exact: true }).click();
  await expect(
    page.getByRole("combobox", { name: "Team", exact: true }),
  ).toHaveValue("unassigned");
  await page
    .getByRole("button", { name: "Remove detection", exact: true })
    .click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: "test-results/workspace-mobile.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
});
test("extraction error preserves retry and no future features pretend to work", async ({
  page,
}) => {
  await page.route("**/api/board-vision/extract", (route) =>
    route.fulfill({
      status: 503,
      json: { detail: "Board extraction is not configured." },
    }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "AI Insights" }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "XR Simulation" }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Import tactical board", exact: true })
    .first()
    .click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "board.png",
      mimeType: "image/png",
      buffer: Buffer.from("image"),
    });
  await page
    .getByRole("button", { name: "Extract tactic", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Board extraction is not configured.",
  );
  await expect(
    page.getByRole("button", { name: "Retry extraction" }),
  ).toBeEnabled();
});

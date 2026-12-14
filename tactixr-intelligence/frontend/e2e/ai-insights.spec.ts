import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

test.setTimeout(90000);
const extraction = {
  status: "success",
  scenario: "attacking_corner",
  coordinate_system: { type: "normalized", origin: "top_left" },
  attacking_direction: "top",
  attacking_team_color: "yellow",
  defending_team_color: "purple",
  players: [
    {
      id: "T",
      team: "attack",
      role: "corner_taker",
      detected_color: "yellow",
      x: 0,
      y: 0,
    },
    {
      id: "A2",
      team: "attack",
      role: "outfield",
      detected_color: "yellow",
      x: 0.55,
      y: 0.2,
    },
    {
      id: "GK",
      team: "defense",
      role: "goalkeeper",
      detected_color: "purple",
      x: 0.5,
      y: 0.02,
    },
  ],
  ball: { x: 0, y: 0 },
  warnings: [],
  requires_review: true,
  analysis_ready: false,
};
const nav = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).first().click();
async function prepare(page: Page) {
  await page.route("**/api/board-vision/extract", (route) =>
    route.fulfill({ json: { original: extraction, extraction } }),
  );
  await page.goto("/");
  await page
    .getByRole("button", { name: "Import tactical board", exact: true })
    .first()
    .click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "board.png",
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
  await page.getByLabel("I confirm this rectangle").check();
  await page.getByLabel("I reviewed player positions").check();
  await page.getByRole("button", { name: "Analyze confirmed tactic" }).click();
  await expect(
    page.getByRole("heading", { name: "Delivery lane detail" }),
  ).toBeVisible({ timeout: 25000 });
  await nav(page, "AI Insights");
}
function report(body: any, empty = false) {
  const evidence = [
    {
      metric: "Threat",
      value: body.analysis.threat_score,
      source_path: "analysis.threat_score",
    },
    {
      metric: "Receiver",
      value: body.engine_request.attackers[1],
      source_path: "engine_request.attackers[1]",
    },
    {
      metric: "Positions",
      value: body.engine_request.attackers,
      source_path: "engine_request.attackers",
    },
  ];
  return {
    status: "success",
    analysis_id: body.analysis_id,
    language: body.language,
    insights: {
      tactical_summary: `Report ${body.language} <img src=x onerror=alert(1)>`,
      strengths: empty
        ? []
        : [
            {
              title: "Shape evidence",
              explanation: "Confirmed geometry.",
              evidence,
            },
          ],
      weaknesses: [],
      optimization_comparison: {
        available: !!body.analysis.scenario_b,
        summary: "Engine comparison.",
        improvements: [],
        trade_offs: [],
      },
      recommendations: empty
        ? []
        : [
            {
              priority: "high",
              title: "Delivery rehearsal",
              action: "Repeat the delivery.",
              reason: "Check timing.",
              player_ids: ["A2"],
              evidence,
              type: "ai_coaching_suggestion",
            },
          ],
      player_instructions: empty
        ? []
        : [
            {
              player_id: "A2",
              instruction: "Hold the receiving space.",
              tactical_purpose: "Preserve separation.",
            },
          ],
      training_plan: empty
        ? []
        : [
            {
              title: "Corner drill",
              objective: "Timing",
              instructions: "Repeat in pairs.",
            },
          ],
      limitations: ["Approximate calibration."],
    },
    metadata: {
      generated_by: "TactiXR AI",
      source: "existing_tactical_engine",
      score_type: "heuristic",
      generated_at: "2026-12-14T10:00:00Z",
    },
  };
}

test("empty state never generates sample insights", async ({ page }) => {
  await page.goto("/");
  await nav(page, "AI Insights");
  await expect(
    page.getByRole("heading", { name: "AI Tactical Insights" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Generate AI Insights", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText(
      "Analyze your tactic first to unlock AI-powered coaching insights.",
    ),
  ).toBeVisible();
});

test("loading, deduplication, all sections, evidence, export and navigation persistence", async ({
  page,
}) => {
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => (finish = resolve));
  let calls = 0;
  let generated: any;
  await page.route("**/api/ai-insights", async (route) => {
    calls++;
    generated = report(route.request().postDataJSON());
    await gate;
    await route.fulfill({ json: generated });
  });
  await prepare(page);
  await page
    .getByRole("button", { name: "Generate AI Insights", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Generating Tactical Insights" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Generating/ })).toBeDisabled();
  await nav(page, "Analysis Results");
  await nav(page, "AI Insights");
  expect(calls).toBe(1);
  finish();
  await expect(
    page.getByText(generated.insights.tactical_summary, { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".ai-summary img")).toHaveCount(0);
  for (const name of [
    "Tactical Strengths",
    "Tactical Weaknesses",
    "Optimization comparison",
    "Coaching recommendations",
    "Player Instructions",
    "On-field training plan",
  ]) {
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
  }
  await page.locator(".ai-evidence > summary").first().click();
  await expect(page.locator(".ai-evidence table").first()).toBeVisible();
  await page.locator(".ai-source > summary").first().click();
  await expect(
    page.getByText("analysis.threat_score", { exact: true }).first(),
  ).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export AI Report JSON" }).click();
  const download = await downloadPromise;
  expect(JSON.parse(await readFile((await download.path())!, "utf8"))).toEqual(
    generated,
  );
  await page.getByRole("button", { name: "Copy Tactical Summary" }).click();
  await expect(
    page.getByText(/Summary copied|Clipboard access is unavailable/),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Open XR Simulation", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Export Simulation JSON", exact: true }),
  ).toBeVisible();
  await nav(page, "AI Insights");
  await expect(
    page.getByText(generated.insights.tactical_summary, { exact: true }),
  ).toBeVisible();
  await nav(page, "Tactical Workspace");
  await page.getByLabel("Player list").selectOption("1");
  await page.getByLabel("Identifier", { exact: true }).fill("Runner9");
  await nav(page, "AI Insights");
  await expect(page.locator(".ai-summary")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Generate AI Insights", exact: true }),
  ).toBeDisabled();
});

test("French selection, safe error and manual retry, empty report sections", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/ai-insights", (route) => {
    calls++;
    if (calls === 1)
      return route.fulfill({
        status: 504,
        json: {
          detail: {
            code: "ai_timeout",
            message: "AI generation timed out. Retry manually.",
          },
        },
      });
    const body = route.request().postDataJSON();
    expect(body.language).toBe("fr");
    return route.fulfill({ json: report(body, true) });
  });
  await prepare(page);
  await page.getByLabel("Report language").selectOption("fr");
  await page
    .getByRole("button", { name: "Generate AI Insights", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "AI generation timed out",
  );
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "Retry generation" }).click();
  await expect(
    page.getByText("No coaching recommendations supplied."),
  ).toBeVisible();
  await expect(
    page.getByText("No individual instructions supplied."),
  ).toBeVisible();
  await expect(
    page.getByText("No strengths supplied by the workflow."),
  ).toBeVisible();
  expect(calls).toBe(2);
  await page.getByLabel("Report language").selectOption("en");
  await expect(page.locator(".ai-summary")).toHaveCount(0);
});

test("late report is discarded after a tactical edit", async ({ page }) => {
  let finish!: () => void;
  const gate = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/api/ai-insights", async (route) => {
    const generated = report(route.request().postDataJSON());
    await gate;
    await route.fulfill({ json: generated });
  });
  await prepare(page);
  await page
    .getByRole("button", { name: "Generate AI Insights", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Generating Tactical Insights" }),
  ).toBeVisible();
  await nav(page, "Tactical Workspace");
  await page.getByLabel("Player list").selectOption("1");
  await page.getByLabel("Identifier", { exact: true }).fill("Runner9");
  await nav(page, "AI Insights");
  await expect(
    page.getByRole("heading", { name: "Finishing an older request" }),
  ).toBeVisible();
  finish();
  await expect(page.getByText(/older report was discarded/)).toBeVisible();
  await expect(page.locator(".ai-summary")).toHaveCount(0);
});

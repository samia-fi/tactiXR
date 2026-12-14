import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: "http://localhost:5174",
    browserName: "chromium",
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    headless: true,
  },
  reporter: "list",
});

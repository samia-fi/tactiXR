import { describe, it, expect } from "vitest";
import { simulationPayload, simulatorUrl } from "./export";
import type { AnalysisResult } from "../../types";
describe("simulation export", () => {
  it("requires a current reviewed calibration rather than emitting a placeholder payload", () => {
    const invalid = {
      validation: { analysis_ready: false },
      calibration: { confirmed: false },
    } as AnalysisResult;
    expect(() => simulationPayload(invalid, "original")).toThrow("Analyze");
  });
  it("accepts HTTPS and local development simulator URLs without embedding data", () => {
    expect(simulatorUrl("https://example.com/")).toBe("https://example.com/");
    expect(simulatorUrl("http://localhost:8000")).toBe(
      "http://localhost:8000/",
    );
  });
  it.each([
    "javascript:alert(1)",
    "http://example.com/",
    "https://user:secret@example.com/",
    "https://example.com/?payload=abc",
    "https://example.com/#session",
  ])("rejects unsafe or misleading simulator URLs: %s", (url) => {
    expect(() => simulatorUrl(url)).toThrow();
  });
});

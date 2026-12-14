import { BASE } from "../../api";
import type { AiReport, AiRequest } from "./types";

export async function generateReport(payload: AiRequest): Promise<AiReport> {
  const controller = new AbortController();
  // Backend permits up to 180 s; this also allows a response/network margin.
  const timer = setTimeout(() => controller.abort(), 210000);
  try {
    let response: Response;
    try {
      response = await fetch(BASE + "/api/ai-insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } catch {
      throw new Error(
        controller.signal.aborted
          ? "AI generation timed out in the browser. No automatic retry was made; check the workflow before retrying manually."
          : "Cannot reach the Intelligence backend. Your tactical analysis and XR export are unchanged.",
      );
    }
    const body = await response.json().catch(() => null);
    if (!response.ok)
      throw new Error(
        typeof body?.detail?.message === "string"
          ? body.detail.message
          : typeof body?.detail === "string"
            ? body.detail
            : `AI Insights request failed (${response.status}). Check configuration or retry manually.`,
      );
    if (
      body?.status !== "success" ||
      body.analysis_id !== payload.analysis_id ||
      body.language !== payload.language ||
      !body.insights ||
      !body.metadata
    )
      throw new Error(
        "The report does not match this analysis and language. It was discarded.",
      );
    return body as AiReport;
  } finally {
    clearTimeout(timer);
  }
}

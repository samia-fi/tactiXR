import { useState } from "react";
import { Download, ExternalLink, Info, Smartphone, View } from "lucide-react";
import type { AnalysisResult, Player, SimulationPayload } from "../../types";
import Pitch from "../../components/Pitch";
import { simulationPayload, simulatorUrl } from "./export";

export default function SimulationPage({
  result,
}: {
  result: AnalysisResult | null;
}) {
  const [scenario, setScenario] =
    useState<SimulationPayload["initial_scenario"]>("original");
  const [url, setUrl] = useState(
    import.meta.env.VITE_TACTIXR_SIMULATOR_URL || "http://localhost:8000",
  );
  const [error, setError] = useState(""),
    [exported, setExported] = useState(false);
  const optimized = result?.analysis.scenario_b;
  const ready = !!(
    result?.validation.analysis_ready && result.calibration?.confirmed
  );
  function exportJson() {
    if (!result || !ready) return;
    try {
      const payload = simulationPayload(result, scenario);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = `tactixr-${scenario}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(href), 1000);
      setExported(true);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  function open() {
    try {
      window.open(simulatorUrl(url), "_blank", "noopener,noreferrer");
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const metricPlayers = result
    ? scenario === "optimized" && optimized
      ? optimized.attackers
      : result.engine_request.attackers.filter((p) => p.role !== "TAKER")
    : [];
  const players: Player[] = result
    ? [
        ...metricPlayers.map((p) => ({ ...p, team: "attack" as const })),
        ...result.engine_request.defenders.map((p) => ({
          ...p,
          team: "defense" as const,
        })),
        ...result.engine_request.attackers
          .filter((p) => p.role === "TAKER")
          .map((p) => ({ ...p, team: "attack" as const })),
      ].map((p) => ({
        id: p.id,
        team: p.team,
        role:
          p.role === "GK"
            ? "goalkeeper"
            : p.role === "TAKER"
              ? "corner_taker"
              : "outfield",
        detected_color:
          p.role === "GK"
            ? "#e9b800"
            : p.team === "attack"
              ? "#438bf5"
              : "#e85c5c",
        x: (p.x + 34) / 68,
        y: p.z / 52.5,
      }))
    : [];
  return (
    <>
      <div className="notice">
        <Info size={20} />
        <div>
          JSON file transfer · tactical playback in the existing simulator.
          <p>
            The simulator remains independent. Export the file, open the
            simulator and select Import Tactic. No tactic is transferred
            automatically by opening the link.
          </p>
        </div>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {!ready && (
        <section className="panel">
          <h2>Analyze your tactic first.</h2>
          <p className="muted">
            A current, confirmed and calibrated analysis is required for export.
            Editing your tactic invalidates the previous export data; return to
            the workspace and analyze again.
          </p>
        </section>
      )}
      <div className="two-col">
        <section className="panel">
          <div className="section-title">
            <div>
              <span className="eyebrow">METRIC TACTICAL PREVIEW</span>
              <h2>
                {scenario === "optimized" ? "Optimized" : "Original"}{" "}
                positioning
              </h2>
            </div>
            <View size={22} />
          </div>
          <div className="toolbar">
            <button
              className={scenario === "original" ? "primary" : "secondary"}
              onClick={() => {
                setScenario("original");
                setExported(false);
              }}
              aria-pressed={scenario === "original"}
            >
              Original
            </button>
            <button
              className={scenario === "optimized" ? "primary" : "secondary"}
              disabled={!optimized}
              onClick={() => {
                setScenario("optimized");
                setExported(false);
              }}
              aria-pressed={scenario === "optimized"}
            >
              Optimized
            </button>
          </div>
          {!optimized && (
            <p className="muted fine">
              Optimized positioning is unavailable until the engine returns
              scenario B.
            </p>
          )}
          {ready ? (
            <Pitch
              metricHalf
              players={players}
              ball={{
                x: result!.engine_request.corner === "left" ? 0 : 1,
                y: 0,
              }}
              direction="top"
            />
          ) : (
            <div className="empty">
              <View size={40} />
              <p>No current tactical simulation data.</p>
            </div>
          )}
          <p className="muted fine">
            Goal-centred metres mapped to a half-pitch preview. Defenders and
            corner side stay the same between scenarios. This is not an
            animation or goal prediction.
          </p>
        </section>
        <section className="panel">
          <span className="eyebrow">EXTERNAL SIMULATION HANDOFF</span>
          <h2>Your tactic. Samia’s AR experience.</h2>
          {ready && result && (
            <>
              <div className="two-inputs">
                <div className="stat">
                  <span>Original threat</span>
                  <strong>
                    {result.analysis.threat_score}
                    <small>/100</small>
                  </strong>
                </div>
                <div className="stat">
                  <span>Optimized threat</span>
                  <strong>
                    {optimized?.threat_score ?? "—"}
                    <small>/100</small>
                  </strong>
                </div>
              </div>
              <p className="muted">
                {metricPlayers.length} receiving attackers ·{" "}
                {result.engine_request.defenders.length} defenders ·{" "}
                {
                  result.engine_request.attackers.filter(
                    (p) => p.role === "TAKER",
                  ).length
                }{" "}
                corner taker. Heuristic scores, not goal probabilities.
              </p>
            </>
          )}
          <button
            className="primary full"
            disabled={!ready}
            onClick={exportJson}
          >
            <Download size={17} />
            Export Simulation JSON
          </button>
          {exported && (
            <p className="positive fine" role="status">
              Simulation JSON exported. Import this file in TactiXR and confirm
              the roster.
            </p>
          )}
          <label>
            Existing TactiXR simulator URL
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://your-simulator.onrender.com"
            />
          </label>
          <button className="secondary full" onClick={open}>
            <ExternalLink size={17} />
            Open TactiXR Simulator
          </button>
          <p className="muted fine">
            Use the deployed simulator URL on a phone. Localhost refers to the
            device opening the page. This link is not a live service-health
            check.
          </p>
        </section>
      </div>
      <section className="panel">
        <span className="eyebrow">MOBILE AR CHECKLIST</span>
        <h2>
          <Smartphone size={21} /> From the board to the room.
        </h2>
        <ol className="findings">
          <li>
            Export the current original or optimized tactic and transfer the
            JSON file to the phone.
          </li>
          <li>
            Open the existing simulator’s HTTPS URL in a compatible browser.
            Choose Import Tactic, select the file and confirm.
          </li>
          <li>
            Switch Original / Optimized in the imported panel. Player IDs and
            metric positions come from your confirmed analysis.
          </li>
          <li>
            Press Start AR, grant permissions, move the phone slowly and tap
            when the surface reticle appears. Then press Play Kick to execute
            the selected scenario. Pause, replay or reset in the imported panel.
          </li>
          <li>
            Use Re-place stadium when needed. Exit AR before returning to
            original mode.
          </li>
        </ol>
        <div className="notice">
          Native surface placement needs a compatible WebXR device/browser.
          Camera fallback overlays the pitch but does not track a real surface.
          Imported playback uses supplied runs and delivery with simplified
          geometric contacts. Optional follow-up passes/shots and their outcomes
          are deterministic simulations, not real-match predictions. Automatic
          QR session transfer is not enabled.
        </div>
      </section>
    </>
  );
}

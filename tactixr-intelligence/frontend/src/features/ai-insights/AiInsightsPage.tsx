import { useEffect, useState } from "react";
import {
  ArrowRight,
  Clipboard,
  Download,
  Flag,
  LoaderCircle,
  ShieldCheck,
  Sparkles,
  Target,
  TriangleAlert,
  Users,
} from "lucide-react";
import type { AnalysisResult, Player, Tactic } from "../../types";
import Pitch, { teamColor } from "../../components/Pitch";
import SupportingEvidence from "./Evidence";
import type { AiInsightsState } from "./useAiInsights";
import type { AiReport, Finding } from "./types";
import "./insights.css";

export default function AiInsightsPage({
  ai,
  result,
  tactic,
  configured,
  onWorkspace,
  onResults,
  onXr,
  onExport,
}: {
  ai: AiInsightsState;
  result: AnalysisResult | null;
  tactic: Tactic | null;
  configured?: string;
  onWorkspace: () => void;
  onResults: () => void;
  onXr: () => void;
  onExport: (report: AiReport) => void;
}) {
  const [elapsed, setElapsed] = useState(0),
    [selected, setSelected] = useState<string | null>(null),
    [copyStatus, setCopyStatus] = useState("");
  useEffect(() => {
    if (!ai.startedAt) {
      setElapsed(0);
      return;
    }
    const update = () =>
      setElapsed(Math.floor((Date.now() - ai.startedAt!) / 1000));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [ai.startedAt]);
  useEffect(() => {
    setSelected(null);
    setCopyStatus("");
  }, [ai.analysisId]);
  const report = ai.report,
    b = result?.analysis.scenario_b;
  const date = report
    ? new Date(report.metadata.generated_at).toLocaleString(
        ai.language === "fr" ? "fr-FR" : "en-GB",
      )
    : "";
  const players = (optimized: boolean): Player[] => {
    if (!result) return [];
    const attack =
      optimized && b
        ? [
            ...b.attackers,
            ...result.engine_request.attackers.filter(
              (p) => p.role === "TAKER",
            ),
          ]
        : result.engine_request.attackers;
    return [
      ...attack.map((p) => ({ ...p, team: "attack" as const })),
      ...result.engine_request.defenders.map((p) => ({
        ...p,
        team: "defense" as const,
      })),
    ].map((p) => ({
      id: p.id,
      team: p.team,
      role:
        p.role === "TAKER"
          ? "corner_taker"
          : p.role === "GK"
            ? "goalkeeper"
            : "outfield",
      detected_color:
        tactic?.players.find((t) => t.id === p.id)?.detected_color || "#83998b",
      x: (p.x + 34) / 68,
      y: p.z / 52.5,
    }));
  };
  const findings = (title: string, items: Finding[], weak = false) => (
    <section
      className={`panel ai-findings ${weak ? "ai-weakness" : "ai-strength"}`}
    >
      <span className="eyebrow">
        {weak ? "WHERE THE PLAN IS EXPOSED" : "WHAT THE SHAPE DOES WELL"}
      </span>
      <h2>
        {weak ? <TriangleAlert size={19} /> : <ShieldCheck size={19} />} {title}
      </h2>
      {items.length ? (
        items.map((item, i) => (
          <article key={i}>
            <h3>{item.title}</h3>
            <p>{item.explanation}</p>
            <SupportingEvidence items={item.evidence} />
          </article>
        ))
      ) : (
        <p className="muted">
          No {weak ? "weaknesses" : "strengths"} supplied by the workflow.
        </p>
      )}
    </section>
  );
  async function copySummary() {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(report.insights.tactical_summary);
      setCopyStatus("Summary copied.");
    } catch {
      setCopyStatus(
        "Clipboard access is unavailable. Select and copy the summary text directly.",
      );
    }
  }
  return (
    <div className="ai-insights">
      <section className="panel ai-header">
        <div>
          <span className="eyebrow">
            AI-GENERATED COACHING · ENGINE-GROUNDED EVIDENCE
          </span>
          <h2>
            <Sparkles size={23} /> AI Tactical Insights
          </h2>
          <p className="muted">Intelligence beyond the numbers.</p>
          <span className="badge">
            {ai.ready ? "Current confirmed analysis" : "Analysis required"}
          </span>
          {report && <span className="muted fine"> Generated {date}</span>}
        </div>
        <div className="ai-generate">
          <label>
            Report language
            <select
              aria-label="Report language"
              value={ai.language}
              disabled={ai.generating}
              onChange={(e) => ai.setLanguage(e.target.value as "en" | "fr")}
            >
              <option value="en">English</option>
              <option value="fr">Français</option>
            </select>
          </label>
          <button
            className="primary"
            disabled={!ai.ready || ai.generating}
            onClick={ai.generate}
          >
            {ai.generating ? (
              <LoaderCircle size={17} className="spin" />
            ) : (
              <Sparkles size={17} />
            )}{" "}
            {ai.generating
              ? "Generating…"
              : report
                ? "Regenerate Insights"
                : "Generate AI Insights"}
          </button>
        </div>
      </section>
      {configured === "not_configured" && (
        <div className="notice">
          AI Insights is not configured. Add the separate AI workflow key to the
          backend .env and restart it. The Computer Vision credential is not
          reused automatically.
        </div>
      )}
      {ai.error && (
        <div className="error" role="alert">
          <TriangleAlert size={18} />
          <span>{ai.error}</span>
          <button
            className="secondary"
            disabled={!ai.ready || ai.generating}
            onClick={ai.generate}
          >
            Retry generation
          </button>
        </div>
      )}
      {ai.notice && (
        <div className="notice" role="status">
          {ai.notice}
        </div>
      )}
      {!ai.ready && (
        <section className="panel empty">
          <Target size={42} />
          <h2>
            Analyze your tactic first to unlock AI-powered coaching insights.
          </h2>
          <p>
            Review the current board, confirm calibration and run analysis. Old
            reports are invalidated when the tactical snapshot changes.
          </p>
          <button className="primary" onClick={onWorkspace}>
            Open Tactical Workspace
            <ArrowRight size={17} />
          </button>
        </section>
      )}
      {ai.generating && (
        <section className="panel ai-loading" role="status">
          <LoaderCircle className="spin" size={27} />
          <h2>
            {ai.generatingCurrent
              ? "Generating Tactical Insights"
              : "Finishing an older request"}
          </h2>
          <p>
            TactiXR AI is interpreting your tactical analysis and preparing
            personalized coaching recommendations.
          </p>
          <p className="muted">
            Elapsed: {elapsed}s · Generation can take longer than 30 seconds.
          </p>
          <p className="muted fine">
            You can navigate to other pages. No automatic retry or progress
            percentage is used. A report for an older tactic will be discarded.
          </p>
          <div className="ai-skeleton">
            <span />
            <span />
            <span />
          </div>
        </section>
      )}
      {ai.ready && !report && !ai.generating && !ai.error && (
        <section className="panel ai-ready">
          <Flag size={25} />
          <h2>Your analysis is ready for a coaching perspective.</h2>
          <p className="muted">
            Generate a report grounded in the confirmed positions, engine
            metrics and calibration limitations. No example report is
            substituted for live output.
          </p>
        </section>
      )}
      {report && result && (
        <>
          <section className="panel ai-summary">
            <span className="eyebrow">
              EXECUTIVE TACTICAL SUMMARY · AI INTERPRETATION
            </span>
            <h2>A coaching view of your attacking corner</h2>
            <p>{report.insights.tactical_summary}</p>
            <div className="ai-reference">
              <span>Analysis reference: {report.analysis_id}</span>
              <span>
                {date} · {report.language.toUpperCase()} ·{" "}
                {report.metadata.generated_by}
              </span>
            </div>
            <div className="toolbar">
              <button className="secondary" onClick={copySummary}>
                <Clipboard size={15} />
                Copy Tactical Summary
              </button>
              <button className="secondary" onClick={() => onExport(report)}>
                <Download size={15} />
                Export AI Report JSON
              </button>
              <button className="secondary" onClick={onResults}>
                View Analysis Results
              </button>
              <button className="secondary" onClick={onXr}>
                Open XR Simulation
              </button>
            </div>
            {copyStatus && (
              <p className="muted fine" role="status">
                {copyStatus}
              </p>
            )}
          </section>
          <section className="panel">
            <span className="eyebrow">
              TACTICAL ENGINE DATA · NOT GENERATED PROSE
            </span>
            <h2>Original versus optimized performance</h2>
            <div className="ai-metric-bars">
              {[
                { name: "Original", value: result.analysis.threat_score },
                { name: "Optimized", value: b?.threat_score },
              ].map((m) => (
                <div key={m.name}>
                  <span>{m.name}</span>
                  <div className="ai-score-track">
                    <i
                      style={{
                        width: m.value === undefined ? "0%" : `${m.value}%`,
                      }}
                    />
                  </div>
                  <strong>
                    {m.value === undefined ? "Unavailable" : `${m.value}/100`}
                  </strong>
                </div>
              ))}
            </div>
            <p className="muted">
              Threat Score: heuristic scale 0–100, not a scoring probability.
            </p>
            {b ? (
              <div className="ai-metric-detail">
                <span>
                  Engine threat change: {b.threat_delta > 0 ? "+" : ""}
                  {b.threat_delta} points
                </span>
                <span>
                  Open lanes: {result.analysis.open_lanes} → {b.open_lanes}
                </span>
                <span>
                  Weighted box free space: {result.analysis.free_space_score}
                  /100 → {b.free_space_score}/100
                </span>
              </div>
            ) : (
              <p className="muted">
                The engine supplied no optimized scenario. No comparison values
                have been invented.
              </p>
            )}
          </section>
          <div className="two-col">
            {findings("Tactical Strengths", report.insights.strengths)}
            {findings("Tactical Weaknesses", report.insights.weaknesses, true)}
          </div>
          <section className="panel">
            <span className="eyebrow">
              AI INTERPRETATION OF ENGINE SCENARIO B
            </span>
            <h2>Optimization comparison</h2>
            <p>{report.insights.optimization_comparison.summary}</p>
            {report.insights.optimization_comparison.available && b ? (
              <>
                <div className="two-col">
                  <div>
                    <h3>Improvements</h3>
                    {report.insights.optimization_comparison.improvements
                      .length ? (
                      <ul className="findings positive">
                        {report.insights.optimization_comparison.improvements.map(
                          (v, i) => (
                            <li key={i}>{v}</li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p className="muted">No improvements supplied.</p>
                    )}
                  </div>
                  <div>
                    <h3>Trade-offs</h3>
                    {report.insights.optimization_comparison.trade_offs
                      .length ? (
                      <ul className="findings">
                        {report.insights.optimization_comparison.trade_offs.map(
                          (v, i) => (
                            <li key={i}>{v}</li>
                          ),
                        )}
                      </ul>
                    ) : (
                      <p className="muted">No trade-offs supplied.</p>
                    )}
                  </div>
                </div>
                <div className="two-col">
                  {[false, true].map((opt) => {
                    const roster = players(opt);
                    return (
                      <div key={String(opt)} className="ai-pitch">
                        <h3>
                          {opt
                            ? "Optimized starting positions"
                            : "Original confirmed positions"}
                        </h3>
                        <Pitch
                          metricHalf
                          players={roster}
                          ball={null}
                          direction="top"
                          selected={roster.findIndex((p) => p.id === selected)}
                          onSelect={(i) => setSelected(roster[i].id)}
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="muted fine">
                  These are starting-position comparisons from the engine, not
                  player-run trajectories. Selecting a player only highlights
                  it.
                </p>
              </>
            ) : (
              <p className="muted">
                An optimization comparison is unavailable for this report.
              </p>
            )}
          </section>
          <section className="panel">
            <span className="eyebrow">ADVISORY ACTIONS</span>
            <h2>Coaching recommendations</h2>
            {report.insights.recommendations.length ? (
              <div className="ai-recommendations">
                {report.insights.recommendations.map((r, i) => (
                  <article className="ai-recommendation" key={i}>
                    <div className="section-title">
                      <span className={`ai-priority ${r.priority}`}>
                        {r.priority.toUpperCase()} PRIORITY
                      </span>
                      <span className="eyebrow">AI Coaching Suggestion</span>
                    </div>
                    <h3>{r.title}</h3>
                    <p>
                      <b>Action:</b> {r.action}
                    </p>
                    <p className="muted">
                      <b>Reason:</b> {r.reason}
                    </p>
                    <div className="toolbar">
                      {r.player_ids.map((id) => (
                        <button
                          key={id}
                          className="secondary"
                          aria-pressed={selected === id}
                          onClick={() => setSelected(id)}
                        >
                          <Users size={13} />
                          {id}
                        </button>
                      ))}
                    </div>
                    <SupportingEvidence items={r.evidence} />
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">No coaching recommendations supplied.</p>
            )}
          </section>
          <section className="panel">
            <span className="eyebrow">INDIVIDUAL RESPONSIBILITIES</span>
            <h2>Player Instructions</h2>
            {report.insights.player_instructions.length ? (
              <div className="ai-player-grid">
                {report.insights.player_instructions.map((p, i) => {
                  const confirmed = tactic?.players.find(
                    (v) => v.id === p.player_id,
                  );
                  const metric = [
                    ...result.engine_request.attackers,
                    ...result.engine_request.defenders,
                  ].find((v) => v.id === p.player_id);
                  return (
                    <article key={i}>
                      <div className="ai-player-heading">
                        <span
                          className="ai-player-dot"
                          style={{
                            backgroundColor: teamColor(
                              confirmed?.detected_color || "",
                              "#83998b",
                            ),
                          }}
                        />
                        <b>{p.player_id}</b>
                        <small>
                          {confirmed?.team || ""} · {metric?.role || "Outfield"}
                        </small>
                      </div>
                      <p>{p.instruction}</p>
                      <p className="muted">
                        <b>Tactical purpose:</b> {p.tactical_purpose}
                      </p>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="muted">No individual instructions supplied.</p>
            )}
          </section>
          <section className="panel">
            <span className="eyebrow">
              TAKE THE PLAN TO THE TRAINING GROUND
            </span>
            <h2>On-field training plan</h2>
            {report.insights.training_plan.length ? (
              <div className="ai-training">
                {report.insights.training_plan.map((p, i) => (
                  <article key={i}>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    <div>
                      <h3>{p.title}</h3>
                      <p className="muted">
                        <b>Objective:</b> {p.objective}
                      </p>
                      <p>{p.instructions}</p>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted">No training exercises supplied.</p>
            )}
          </section>
          <section className="panel ai-limitations">
            <h2>
              <TriangleAlert size={19} /> Analysis limitations
            </h2>
            {report.insights.limitations.length ? (
              <ul>
                {report.insights.limitations.map((v, i) => (
                  <li key={i}>{v}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                No additional limitations supplied by the workflow.
              </p>
            )}
            <p>
              AI-generated coaching insights are based on the supplied tactical
              analysis. They do not guarantee real-world match outcomes.
            </p>
          </section>
        </>
      )}
    </div>
  );
}

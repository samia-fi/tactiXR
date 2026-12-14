import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  Check,
  ChevronRight,
  ClipboardCheck,
  Download,
  ExternalLink,
  Focus,
  LayoutDashboard,
  LoaderCircle,
  Plus,
  RotateCcw,
  ScanLine,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  UploadCloud,
  Users,
  View,
  Waypoints,
} from "lucide-react";
import { BASE, post, request } from "./api";
import { fromExtraction, nextId, updatePlayer } from "./state";
import { useAiInsights } from "./features/ai-insights/useAiInsights";
import type {
  AnalysisResult,
  Direction,
  ImportResult,
  Player,
  ServiceStatus,
  Tactic,
  Validation,
} from "./types";
import Pitch from "./components/Pitch";
const Results = lazy(() => import("./components/Results"));
const SimulationPage = lazy(
  () => import("./features/xr-simulation/SimulationPage"),
);
const AiInsightsPage = lazy(
  () => import("./features/ai-insights/AiInsightsPage"),
);

type Page =
  | "Overview"
  | "Import Tactical Board"
  | "Tactical Workspace"
  | "Analysis Results"
  | "XR Simulation"
  | "AI Insights"
  | "Settings";
const pages: { name: Page; icon: typeof LayoutDashboard; future?: boolean }[] =
  [
    { name: "Overview", icon: LayoutDashboard },
    { name: "Import Tactical Board", icon: ScanLine },
    { name: "Tactical Workspace", icon: Waypoints },
    { name: "Analysis Results", icon: Activity },
    { name: "AI Insights", icon: Sparkles },
    { name: "XR Simulation", icon: View },
    { name: "Settings", icon: Settings },
  ];
const descriptions: Record<Page, string> = {
  Overview: "Your next tactical advantage starts here.",
  "Import Tactical Board":
    "From the coaching board to a structured tactical plan.",
  "Tactical Workspace":
    "Review every player. Confirm the geometry. Make it yours.",
  "Analysis Results": "Real geometry. Measurable space. A clearer next move.",
  "AI Insights": "Intelligence beyond the numbers.",
  "XR Simulation":
    "Export a confirmed tactic to the existing TactiXR AR scene.",
  Settings: "Independent services, connected through secure APIs.",
};

function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function App() {
  const [page, setPage] = useState<Page>("Overview");
  const [status, setStatus] = useState<ServiceStatus | null>(null),
    [statusChecking, setStatusChecking] = useState(false);
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState("");
  const [color, setColor] = useState("blue"),
    [direction, setDirection] = useState<Direction>("top");
  const [imported, setImported] = useState<ImportResult | null>(null),
    [state, setState] = useState<Tactic | null>(null);
  const [validation, setValidation] = useState<Validation | null>(null),
    [validationError, setValidationError] = useState("");
  const [selected, setSelected] = useState<number | null>(null),
    [busy, setBusy] = useState<"extract" | "analyze" | null>(null),
    [error, setError] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const ai = useAiInsights(result);
  const input = useRef<HTMLInputElement>(null);
  async function refreshStatus() {
    setStatusChecking(true);
    try {
      setStatus(await request<ServiceStatus>("/api/status"));
    } catch {
      setStatus(null);
    } finally {
      setStatusChecking(false);
    }
  }
  useEffect(() => {
    refreshStatus();
    const timer = setInterval(refreshStatus, 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    setValidation(null);
    setValidationError("");
    if (!state) return;
    let active = true;
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        post<Validation>("/api/board-vision/validate", state, controller.signal)
          .then((v) => {
            if (active) setValidation(v);
          })
          .catch((e) => {
            if (active) setValidationError(e.message);
          }),
      160,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [state]);
  function edit(next: Tactic) {
    setState(next);
    setValidation(null);
    setResult(null);
    setError("");
  }
  function chooseFile(next: File | undefined) {
    if (!next || busy) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(next.type)) {
      setError("Choose a PNG, JPEG or WebP image.");
      return;
    }
    if (next.size > 10 * 1024 * 1024) {
      setError("Choose an image smaller than 10 MB.");
      return;
    }
    setFile(next);
    setError("");
    setImported(null);
    setState(null);
    setValidation(null);
    setResult(null);
    setSelected(null);
  }
  async function extract() {
    if (!file || busy) return;
    setBusy("extract");
    setError("");
    const form = new FormData();
    form.append("image", file);
    form.append("attacking_team_color", color);
    form.append("attacking_direction", direction);
    try {
      const data = await request<ImportResult>("/api/board-vision/extract", {
        method: "POST",
        body: form,
      });
      setImported(structuredClone(data));
      edit(fromExtraction(data.extraction));
      setSelected(null);
      setPage("Tactical Workspace");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      refreshStatus();
    }
  }
  async function analyze() {
    if (!state || !validation?.analysis_ready || busy) return;
    setBusy("analyze");
    setError("");
    try {
      setResult(await post<AnalysisResult>("/api/board-vision/analyze", state));
      setPage("Analysis Results");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      refreshStatus();
    }
  }
  const counts = {
    attack: state?.players.filter((p) => p.team === "attack").length ?? 0,
    defense: state?.players.filter((p) => p.team === "defense").length ?? 0,
  };
  const player = selected === null ? null : state?.players[selected];
  function patchPlayer(patch: Partial<Player>) {
    if (state && selected !== null) edit(updatePlayer(state, selected, patch));
  }
  function newAnalysis() {
    if (busy) return;
    setFile(null);
    if (input.current) input.current.value = "";
    setImported(null);
    setState(null);
    setValidation(null);
    setValidationError("");
    setSelected(null);
    setResult(null);
    setError("");
    setPage("Import Tactical Board");
  }
  function reset() {
    if (imported) {
      edit(fromExtraction(imported.extraction));
      setSelected(null);
    }
  }
  const empty = (title: string, body: string) => (
    <div className="panel empty">
      <Focus size={42} />
      <h2>{title}</h2>
      <p>{body}</p>
      <button
        className="primary"
        onClick={() =>
          setPage(state ? "Tactical Workspace" : "Import Tactical Board")
        }
      >
        {state ? "Open workspace" : "Import tactical board"}
        <ArrowRight size={16} />
      </button>
    </div>
  );
  const kpis = (
    <div className="kpis">
      <div className="panel stat">
        <span>
          Players in review <Users size={16} />
        </span>
        <strong>{state ? state.players.length : "—"}</strong>
        <em>
          {state
            ? "Editable detected positions"
            : "Waiting for your first board"}
        </em>
      </div>
      <div className="panel stat">
        <span>
          Attacking players <Target size={16} />
        </span>
        <strong>{state ? counts.attack : "—"}</strong>
        <em>{state ? "Includes corner taker" : "No tactic imported"}</em>
      </div>
      <div className="panel stat">
        <span>
          Defending players <ShieldCheck size={16} />
        </span>
        <strong>{state ? counts.defense : "—"}</strong>
        <em>{state ? "Current reviewed team" : "No tactic imported"}</em>
      </div>
      <div className="panel stat">
        <span>
          Analysis readiness <ClipboardCheck size={16} />
        </span>
        <strong className="word-stat">
          {!state
            ? "Awaiting board"
            : validation?.analysis_ready
              ? "Ready"
              : validation
                ? "Needs review"
                : "Checking"}
        </strong>
        <em>
          {state
            ? state.scenario.replaceAll("_", " ")
            : "Confirm positions and calibration"}
        </em>
      </div>
    </div>
  );
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            setPage("Overview");
          }}
        >
          <span className="brand-icon">
            <ScanLine size={24} />
          </span>
          <span>
            TactiXR<span className="brand-sub">INTELLIGENCE</span>
          </span>
        </a>
        <span className="nav-caption">COACHING WORKSPACE</span>
        <nav>
          {pages.map(({ name, icon: Icon, future }) => (
            <button
              key={name}
              disabled={future || !!busy}
              className={`nav-item ${page === name ? "active" : ""}`}
              onClick={() => setPage(name as Page)}
            >
              <Icon size={18} />
              <span>{name}</span>
              {future ? (
                <small>Soon</small>
              ) : page === name ? (
                <ChevronRight size={14} />
              ) : null}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="session-icon">
            <Target size={22} />
          </div>
          <b>Built for the touchline.</b>
          <p>
            Your board. Your decisions.
            <br />A clearer view of the game.
          </p>
          <span className="badge">PHASE 02 · BOARD VISION</span>
        </div>
        <div className="sidebar-footer">
          <span className={`dot ${status ? "online" : ""}`} />
          Intelligence service {status ? "online" : "offline"}
        </div>
      </aside>
      <main>
        <header className="topbar">
          <div>
            <span className="eyebrow">
              TACTICAL INTELLIGENCE / {page.toUpperCase()}
            </span>
            <h1>{page}</h1>
            <p>{descriptions[page]}</p>
          </div>
          <div className="toolbar">
            <a className="secondary" href="https://tactixr.onrender.com/legacy"
              target="_blank" rel="noopener noreferrer"
              style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}>
              <ExternalLink size={17} /> TactiXR Classic
            </a>
          <button className="primary" onClick={newAnalysis} disabled={!!busy}>
            <Plus size={17} />
            New analysis
          </button>
          </div>
        </header>
        <div className="content">
          <div className="service-strip">
            <span>
              <span className={`dot ${status ? "online" : ""}`} />
              Backend {status ? "connected" : "unreachable"}
            </span>
            <span>
              <span
                className={`dot ${status?.engine === "reachable" ? "online" : ""}`}
              />
              Tactical engine {status?.engine || "unchecked"}
            </span>
            <span>
              Extraction{" "}
              {status?.extraction === "configured"
                ? "credential configured · not live verified"
                : "not configured"}
            </span>
            <button
              className="text-button"
              onClick={refreshStatus}
              disabled={statusChecking}
            >
              {statusChecking ? "Checking…" : "Refresh"}
            </button>
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
              <button onClick={() => setError("")} aria-label="Dismiss error">
                ×
              </button>
            </div>
          )}
          {page === "Overview" && (
            <>
              <section className="hero panel">
                <div>
                  <span className="eyebrow">
                    FROM BOARD TO BETTER DECISIONS
                  </span>
                  <h2>
                    Every move
                    <br />
                    <span>matters.</span>
                  </h2>
                  <p>
                    Transform tactical board images into
                    <br />
                    actionable football intelligence.
                  </p>
                  <button
                    className="primary"
                    onClick={() => setPage("Import Tactical Board")}
                  >
                    Import tactical board
                    <ArrowRight size={17} />
                  </button>
                </div>
                <div className="hero-field" aria-hidden="true">
                  <div className="hero-half" />
                  <div className="hero-center" />
                  <div className="hero-box" />
                  <i style={{ left: "25%", top: "35%" }}>7</i>
                  <i style={{ left: "58%", top: "60%" }}>9</i>
                  <i style={{ left: "68%", top: "25%" }}>11</i>
                  <i className="opponent" style={{ left: "45%", top: "45%" }}>
                    4
                  </i>
                  <i className="opponent" style={{ left: "80%", top: "45%" }}>
                    5
                  </i>
                  <svg viewBox="0 0 300 200">
                    <path
                      d="M75 70Q155 55 174 120"
                      fill="none"
                      stroke="#75e89b"
                      strokeWidth="2"
                      strokeDasharray="5 5"
                    />
                  </svg>
                  <span>READ THE SPACE. SHAPE THE PLAY.</span>
                </div>
              </section>
              {kpis}
              <div className="two-col">
                <section className="panel">
                  <span className="eyebrow">YOUR TACTICAL SESSION</span>
                  <h2>
                    {state
                      ? "Your board is in play."
                      : "A fresh perspective on your next corner."}
                  </h2>
                  <p className="muted">
                    {state
                      ? "Continue reviewing the extracted tactic. Original detections remain available separately."
                      : "Upload a clear tactics-board image. Review the extracted positions, calibrate the pitch, then compare your plan with the existing engine’s suggestions."}
                  </p>
                  <button
                    className="secondary"
                    onClick={() =>
                      setPage(
                        state ? "Tactical Workspace" : "Import Tactical Board",
                      )
                    }
                  >
                    {state ? "Continue review" : "Start your first analysis"}
                    <ArrowRight size={16} />
                  </button>
                </section>
                <section className="panel">
                  <span className="eyebrow">THE WORKFLOW</span>
                  <div className="journey">
                    {[
                      "Upload your board",
                      "Review extracted players",
                      "Calibrate and analyze",
                    ].map((s, i) => (
                      <div key={s}>
                        <span>{String(i + 1).padStart(2, "0")}</span>
                        <p>{s}</p>
                        <Check size={16} />
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              {result && (
                <section className="panel">
                  <h2>
                    Latest tactical assessment: {result.analysis.threat_score}
                    /100
                  </h2>
                  <p className="muted">
                    Heuristic score from the existing TactiXR engine.
                  </p>
                  <button
                    className="secondary"
                    onClick={() => setPage("Analysis Results")}
                  >
                    View results
                    <ArrowRight size={16} />
                  </button>
                </section>
              )}
            </>
          )}
          {page === "Import Tactical Board" && (
            <>
              <div className="workflow">
                {["Upload", "Extract", "Review", "Calibrate", "Analyze"].map(
                  (s, i) => (
                    <span key={s} className={i < 2 ? "current" : ""}>
                      <b>{i + 1}</b>
                      {s}
                    </span>
                  ),
                )}
              </div>
              <div className="two-col">
                <section className="panel">
                  <span className="eyebrow">01 / BOARD CAPTURE</span>
                  <h2>Bring your tactic into focus.</h2>
                  <p className="muted">
                    Use a clear, straight-on board photo with distinct team
                    colours. Attacking corners are supported for analysis.
                  </p>
                  <div
                    className={`dropzone ${preview ? "has-image" : ""}`}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      chooseFile(e.dataTransfer.files[0]);
                    }}
                  >
                    {preview ? (
                      <img src={preview} alt="Selected tactical board" />
                    ) : (
                      <>
                        <UploadCloud size={38} />
                        <h3>Drop your tactical board here</h3>
                        <p>PNG, JPEG or WebP · up to 10 MB</p>
                      </>
                    )}
                    <button
                      className="secondary"
                      disabled={!!busy}
                      onClick={() => input.current?.click()}
                    >
                      {file ? "Change image" : "Browse files"}
                    </button>
                    <input
                      ref={input}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      hidden
                      onChange={(e) => chooseFile(e.target.files?.[0])}
                    />
                  </div>
                  {file && (
                    <p className="muted file-name">
                      {file.name} · {(file.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  )}
                </section>
                <section className="panel">
                  <span className="eyebrow">02 / TACTICAL CONTEXT</span>
                  <h2>Set the direction of play.</h2>
                  <label>
                    Attacking team colour
                    <select
                      value={color}
                      disabled={!!busy}
                      onChange={(e) => setColor(e.target.value)}
                    >
                      {[
                        "blue",
                        "red",
                        "yellow",
                        "white",
                        "black",
                        "green",
                        "orange",
                        "purple",
                      ].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Attacking direction
                    <select
                      value={direction}
                      disabled={!!busy}
                      onChange={(e) =>
                        setDirection(e.target.value as Direction)
                      }
                    >
                      {["top", "bottom", "left", "right"].map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  </label>
                  <div className="notice">
                    <ShieldCheck size={19} />
                    <div>
                      Human review stays in the loop.
                      <p>
                        Extraction may miss or misidentify markers. Correct the
                        reconstructed tactic before requesting analysis.
                      </p>
                    </div>
                  </div>
                  <button
                    className="primary full"
                    disabled={!file || !!busy}
                    onClick={extract}
                  >
                    {busy === "extract" ? (
                      <>
                        <LoaderCircle className="spin" size={18} />
                        Extracting tactic…
                      </>
                    ) : (
                      <>
                        <ScanLine size={18} />
                        {error ? "Retry extraction" : "Extract tactic"}
                      </>
                    )}
                  </button>
                  <p className="muted fine">
                    Extraction can take up to 90 seconds. No duplicate requests
                    are sent while it is running. Original data is preserved for
                    comparison.
                  </p>
                </section>
              </div>
            </>
          )}
          {page === "Tactical Workspace" &&
            (!state ? (
              empty(
                "Your pitch is ready.",
                "Import a board to start reviewing real extracted player positions.",
              )
            ) : (
              <>
                <div className="workflow">
                  {["Upload", "Extract", "Review", "Calibrate", "Analyze"].map(
                    (s, i) => (
                      <span
                        key={s}
                        className={
                          i < 2 ||
                          i === 2 ||
                          (i === 3 && state.calibration.confirmed) ||
                          (i === 4 && !!result)
                            ? "current"
                            : ""
                        }
                      >
                        <b>{i + 1}</b>
                        {s}
                      </span>
                    ),
                  )}
                </div>
                {kpis}
                <div className="workspace">
                  <section className="panel pitch-panel">
                    <div className="section-title">
                      <div>
                        <span className="eyebrow">THE TACTICAL CANVAS</span>
                        <h2>Review the shape.</h2>
                      </div>
                      <button
                        className="icon-button"
                        aria-label="Reset to original extraction"
                        onClick={reset}
                        disabled={!!busy}
                      >
                        <RotateCcw size={17} />
                      </button>
                    </div>
                    <fieldset disabled={!!busy} className="editor-fieldset">
                      <Pitch
                        players={state.players}
                        ball={state.ball}
                        direction={state.attacking_direction}
                        selected={selected}
                        onSelect={setSelected}
                        onMove={
                          busy
                            ? undefined
                            : (index, point) => {
                                if (index === "ball")
                                  edit({
                                    ...state,
                                    ball: point,
                                    reviewed: false,
                                  });
                                else edit(updatePlayer(state, index, point));
                              }
                        }
                      />
                      <div className="pitch-legend">
                        <span>
                          <i className="blue" />
                          Attack
                        </span>
                        <span>
                          <i className="red" />
                          Defense
                        </span>
                        <span>Gold ring: goalkeeper</span>
                        <span>Drag to correct · select to inspect</span>
                      </div>
                      <div className="toolbar">
                        <button
                          className="secondary"
                          onClick={() => {
                            const id = nextId(state.players);
                            setSelected(state.players.length);
                            edit({
                              ...state,
                              reviewed: false,
                              players: [
                                ...state.players,
                                {
                                  id,
                                  team: "unassigned",
                                  role: "outfield",
                                  detected_color: "",
                                  x: 0.5,
                                  y: 0.5,
                                },
                              ],
                            });
                          }}
                          disabled={state.players.length >= 50}
                        >
                          <Plus size={15} />
                          Add player
                        </button>
                        <button
                          className="secondary"
                          onClick={() =>
                            edit({
                              ...state,
                              ball: { x: 0.02, y: 0.02 },
                              reviewed: false,
                            })
                          }
                        >
                          Place ball
                        </button>
                        <button
                          className="text-button"
                          onClick={() =>
                            download("tactic-reviewed.json", {
                              state,
                              analysis: result,
                            })
                          }
                        >
                          <Download size={15} />
                          Export review
                        </button>
                      </div>
                    </fieldset>
                  </section>
                  <section className="panel inspector">
                    <span className="eyebrow">PLAYER INSPECTOR</span>
                    <h2>{player ? player.id : "Select a player"}</h2>
                    <fieldset disabled={!!busy} className="editor-fieldset">
                      {player ? (
                        <>
                          <label>
                            Identifier
                            <input
                              maxLength={40}
                              value={player.id}
                              onChange={(e) =>
                                patchPlayer({ id: e.target.value })
                              }
                            />
                          </label>
                          <label>
                            Team
                            <select
                              value={player.team}
                              onChange={(e) =>
                                patchPlayer({
                                  team: e.target.value as Player["team"],
                                  detected_color:
                                    e.target.value === "attack"
                                      ? imported?.extraction
                                          .attacking_team_color || "blue"
                                      : e.target.value === "defense"
                                        ? imported?.extraction
                                            .defending_team_color || "red"
                                        : "",
                                })
                              }
                            >
                              <option value="attack">Attack</option>
                              <option value="defense">Defense</option>
                              <option value="unassigned">Unassigned</option>
                            </select>
                          </label>
                          <label>
                            Role
                            <select
                              value={player.role}
                              onChange={(e) =>
                                patchPlayer({
                                  role: e.target.value as Player["role"],
                                })
                              }
                            >
                              <option value="outfield">Outfield</option>
                              <option value="goalkeeper">Goalkeeper</option>
                              <option value="corner_taker">Corner taker</option>
                              <option value="unknown">Unknown</option>
                            </select>
                          </label>
                          <div className="two-inputs">
                            {(["x", "y"] as const).map((axis) => (
                              <label key={axis}>
                                {axis.toUpperCase()} (normalized)
                                <input
                                  type="number"
                                  step=".001"
                                  value={player[axis]}
                                  onChange={(e) => {
                                    if (
                                      e.target.value !== "" &&
                                      Number.isFinite(e.target.valueAsNumber)
                                    )
                                      patchPlayer({
                                        [axis]: e.target.valueAsNumber,
                                      });
                                  }}
                                />
                              </label>
                            ))}
                          </div>
                          <button
                            className="danger"
                            onClick={() => {
                              edit({
                                ...state,
                                reviewed: false,
                                players: state.players.filter(
                                  (_, i) => i !== selected,
                                ),
                              });
                              setSelected(null);
                            }}
                          >
                            <Trash2 size={15} />
                            Remove detection
                          </button>
                        </>
                      ) : (
                        <p className="muted">
                          Select a marker or choose a player below. You can
                          change teams, identify the goalkeeper, and correct the
                          corner taker.
                        </p>
                      )}
                      <label>
                        Player list
                        <select
                          value={selected ?? ""}
                          onChange={(e) =>
                            setSelected(
                              e.target.value === ""
                                ? null
                                : Number(e.target.value),
                            )
                          }
                        >
                          <option value="">Select a player</option>
                          {state.players.map((p, i) => (
                            <option key={i} value={i}>
                              {p.id} · {p.team} · {p.role}
                            </option>
                          ))}
                        </select>
                      </label>
                    </fieldset>
                  </section>
                </div>
                <div className="two-col">
                  <section className="panel">
                    <span className="eyebrow">SOURCE OF TRUTH</span>
                    <h2>Original board</h2>
                    {preview && (
                      <img
                        className="source-image"
                        src={preview}
                        alt="Original uploaded board for comparison"
                      />
                    )}
                    <details>
                      <summary>Extraction notes & original JSON</summary>
                      <ul>
                        {imported?.extraction.warnings.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                      <p className="muted">
                        Original extraction warnings are historical; current
                        validation is recalculated separately.
                      </p>
                      <button
                        className="secondary"
                        onClick={() =>
                          download(
                            "original-extraction.json",
                            imported?.original,
                          )
                        }
                      >
                        <Download size={15} />
                        Export original JSON
                      </button>
                      <pre>{JSON.stringify(imported?.original, null, 2)}</pre>
                    </details>
                  </section>
                  <section className="panel">
                    <span className="eyebrow">APPROXIMATE METRIC MAPPING</span>
                    <h2>Calibrate before you calculate.</h2>
                    <p className="muted">
                      The normalized rectangle below must span a known,
                      symmetric pitch section with the attacked goal centred on
                      its near edge. Bounds refer to the original image.
                      Straight-on diagrams only; tilted photos need
                      rectification outside this MVP.
                    </p>
                    <fieldset disabled={!!busy} className="editor-fieldset">
                      <label>
                        Attacking direction
                        <select
                          value={state.attacking_direction}
                          onChange={(e) =>
                            edit({
                              ...state,
                              attacking_direction: e.target.value as Direction,
                              reviewed: false,
                              calibration: {
                                ...state.calibration,
                                confirmed: false,
                              },
                            })
                          }
                        >
                          {["top", "bottom", "left", "right"].map((d) => (
                            <option key={d}>{d}</option>
                          ))}
                        </select>
                      </label>
                      <div className="toolbar">
                        <button
                          className="secondary"
                          onClick={() =>
                            edit({
                              ...state,
                              calibration: {
                                ...state.calibration,
                                width_m: 68,
                                depth_m: 52.5,
                                confirmed: false,
                              },
                              reviewed: false,
                            })
                          }
                        >
                          Half pitch: 68 × 52.5 m
                        </button>
                        <button
                          className="secondary"
                          onClick={() =>
                            edit({
                              ...state,
                              calibration: {
                                ...state.calibration,
                                width_m: 40.32,
                                depth_m: 16.5,
                                confirmed: false,
                              },
                              reviewed: false,
                            })
                          }
                        >
                          Penalty area: 40.32 × 16.5 m
                        </button>
                      </div>
                      <div className="calibration-grid">
                        {(
                          [
                            "x_min",
                            "y_min",
                            "x_max",
                            "y_max",
                            "width_m",
                            "depth_m",
                          ] as const
                        ).map((key) => (
                          <label key={key}>
                            {
                              {
                                x_min: "Image left (0–1)",
                                y_min: "Image top (0–1)",
                                x_max: "Image right (0–1)",
                                y_max: "Image bottom (0–1)",
                                width_m: "Real width (m)",
                                depth_m: "Real depth (m)",
                              }[key]
                            }
                            <input
                              type="number"
                              step=".001"
                              value={state.calibration[key]}
                              onChange={(e) => {
                                if (
                                  e.target.value !== "" &&
                                  Number.isFinite(e.target.valueAsNumber)
                                )
                                  edit({
                                    ...state,
                                    reviewed: false,
                                    calibration: {
                                      ...state.calibration,
                                      [key]: e.target.valueAsNumber,
                                      confirmed: false,
                                    },
                                  });
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={state.calibration.confirmed}
                          onChange={(e) =>
                            edit({
                              ...state,
                              reviewed: false,
                              calibration: {
                                ...state.calibration,
                                confirmed: e.target.checked,
                              },
                            })
                          }
                        />
                        I confirm this rectangle represents these dimensions
                        approximately.
                      </label>
                      <label className="checkbox">
                        <input
                          type="checkbox"
                          checked={state.reviewed}
                          onChange={(e) =>
                            edit({ ...state, reviewed: e.target.checked })
                          }
                        />
                        I reviewed player positions, team assignments, roles and
                        ball.
                      </label>
                    </fieldset>
                  </section>
                </div>
                <section className="panel">
                  <div className="section-title">
                    <div>
                      <span className="eyebrow">PRE-MATCH CHECK</span>
                      <h2>
                        {validation?.analysis_ready
                          ? "Ready for tactical analysis"
                          : "Review checklist"}
                      </h2>
                    </div>
                    <button
                      className="primary"
                      disabled={!validation?.analysis_ready || !!busy}
                      onClick={analyze}
                    >
                      {busy === "analyze" ? (
                        <LoaderCircle className="spin" size={17} />
                      ) : (
                        <Activity size={17} />
                      )}
                      Analyze confirmed tactic
                    </button>
                  </div>
                  <div aria-live="polite">
                    {validationError && (
                      <p className="error">{validationError}</p>
                    )}
                    {!validation && !validationError && (
                      <p className="muted">Checking current tactic…</p>
                    )}
                    {validation?.issues.map((issue, i) => (
                      <div
                        key={i}
                        className={`validation-item ${issue.severity}`}
                      >
                        <span>
                          {issue.severity === "error"
                            ? "!"
                            : issue.severity === "warning"
                              ? "△"
                              : "i"}
                        </span>
                        <p>{issue.message}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </>
            ))}
          {page === "Analysis Results" &&
            (result ? (
              <Suspense
                fallback={
                  <div className="panel muted">Loading tactical results…</div>
                }
              >
                <Results result={result} />
              </Suspense>
            ) : (
              empty(
                "Decisions start with real data.",
                "Review and calibrate your imported tactic, then run the existing tactical engine. Results appear here.",
              )
            ))}
          {page === "XR Simulation" && (
            <Suspense
              fallback={
                <div className="panel muted">Loading simulation workspace…</div>
              }
            >
              <SimulationPage
                key={result ? JSON.stringify(result.engine_request) : "empty"}
                result={result}
              />
            </Suspense>
          )}
          {page === "AI Insights" && (
            <Suspense
              fallback={<div className="panel muted">Loading AI Insights…</div>}
            >
              <AiInsightsPage
                ai={ai}
                result={result}
                tactic={state}
                configured={status?.ai_insights}
                onWorkspace={() => setPage("Tactical Workspace")}
                onResults={() => setPage("Analysis Results")}
                onXr={() => setPage("XR Simulation")}
                onExport={(report) =>
                  download(
                    `tactixr-ai-report-${report.analysis_id}.json`,
                    report,
                  )
                }
              />
            </Suspense>
          )}
          {page === "Settings" && (
            <section className="panel settings">
              <span className="eyebrow">SERVICE CONFIGURATION</span>
              <h2>Separate apps. One tactical workflow.</h2>
              <dl>
                <dt>Intelligence API</dt>
                <dd>{BASE}</dd>
                <dt>Backend health</dt>
                <dd>{status ? "Reachable" : "Unreachable"}</dd>
                <dt>Existing tactical engine</dt>
                <dd>{status?.engine || "Unchecked"}</dd>
                <dt>Board extraction</dt>
                <dd>
                  {status?.extraction || "Unchecked"} — configuration status
                  only; extraction verifies the live connection.
                </dd>
                <dt>AI Insights</dt>
                <dd>
                  {status?.ai_insights || "Unchecked"} — credential
                  configuration only, not live verification.
                </dd>
                <dt>AI report status</dt>
                <dd>
                  {ai.generating
                    ? "Generation in progress"
                    : ai.error
                      ? "Last generation failed"
                      : ai.report
                        ? `Generated ${new Date(ai.report.metadata.generated_at).toLocaleString()}`
                        : "No current report"}
                </dd>
              </dl>
              <p className="muted">
                Set the n8n API key and engine URL in the backend .env file. Set
                VITE_INTELLIGENCE_API_URL in the frontend .env file and restart
                Vite. Credentials never belong in frontend configuration.
              </p>
              <div className="notice">
                This session is held in memory. Export your reviewed tactic and
                original extraction before refreshing or closing the page.
              </div>
              <h3>Connected workflows</h3>
              <p className="muted">
                AI Insights provides advisory coaching reports through the
                independent n8n workflow. XR Simulation supports validated JSON
                export and manual file import in the independent original
                simulator. Automatic session transfer is not enabled.
              </p>
            </section>
          )}
          <footer>
            TACTIXR INTELLIGENCE <span>Every move matters.</span>
            <span>Human judgment. Informed by geometry.</span>
          </footer>
        </div>
      </main>
    </div>
  );
}

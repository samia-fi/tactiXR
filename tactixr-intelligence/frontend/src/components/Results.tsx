import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import type { AnalysisResult } from "../types";

export default function Results({ result }: { result: AnalysisResult }) {
  const a = result.analysis;
  const plot = (optimized: boolean) => {
    const players = optimized
      ? a.scenario_b.attackers
      : result.engine_request.attackers.filter((p) => p.role !== "TAKER");
    const px = (x: number) => 50 + ((x + 34) / 68) * 500,
      py = (z: number) => 42 + (z / 52.5) * 345;
    return (
      <svg
        viewBox="0 0 600 420"
        className="result-pitch"
        role="img"
        aria-label={
          optimized
            ? "Optimized positioning"
            : "Original positioning and free-space heatmap"
        }
      >
        <rect
          x="50"
          y="42"
          width="500"
          height="345"
          fill="#123b29"
          stroke="#b1c7b9"
        />
        <path
          d="M152 42V151H448V42 M223 42V78H377V42 M275 42V30H325V42"
          fill="none"
          stroke="#b1c7b9"
          opacity=".6"
        />
        {!optimized &&
          a.heatmap.values.flatMap((row, r) =>
            row.map((v, c) => {
              const h = a.heatmap;
              const x =
                  h.x_min + (c * (h.x_max - h.x_min)) / Math.max(1, h.cols - 1),
                z =
                  h.z_min + (r * (h.z_max - h.z_min)) / Math.max(1, h.rows - 1);
              return (
                <rect
                  key={`${r}-${c}`}
                  x={px(x) - 3}
                  y={py(z)}
                  width="7"
                  height="7"
                  fill="#4ade80"
                  opacity={v * 0.65}
                />
              );
            }),
          )}
        {!optimized &&
          a.runs.map((run) => (
            <path
              key={run.id}
              d={`M${px(run.from.x)} ${py(run.from.z)}L${px(run.to.x)} ${py(run.to.z)}`}
              stroke="#f4cc75"
              strokeDasharray="4 3"
            />
          ))}
        {result.engine_request.defenders.map((p) => (
          <circle
            key={p.id}
            cx={px(p.x)}
            cy={py(p.z)}
            r="7"
            fill="#e85c5c"
            stroke={p.role === "GK" ? "#f4cc75" : "white"}
          />
        ))}
        {players.map((p) => (
          <g key={p.id}>
            <circle
              cx={px(p.x)}
              cy={py(p.z)}
              r="9"
              fill="#438bf5"
              stroke="white"
            />
            <text
              x={px(p.x)}
              y={py(p.z) - 14}
              textAnchor="middle"
              fill="white"
              fontSize="10"
            >
              {p.id}
            </text>
          </g>
        ))}
        <text x="50" y="411" className="svg-caption">
          {optimized
            ? "ENGINE SCENARIO B"
            : "FREE SPACE HEATMAP · SUGGESTED RUNS"}{" "}
          · GOAL AT TOP
        </text>
      </svg>
    );
  };
  return (
    <>
      <div className="notice">
        Heuristic tactical assessment using approximate calibration. Scores are
        not goal probabilities or expected goals.
      </div>
      <div className="kpis">
        <div className="panel stat">
          <span>Tactical threat</span>
          <strong>
            {a.threat_score}
            <small>/100</small>
          </strong>
          <em>Existing engine heuristic</em>
        </div>
        <div className="panel stat">
          <span>Available space</span>
          <strong>
            {a.free_space_score}
            <small>/100</small>
          </strong>
          <em>Weighted box free space</em>
        </div>
        <div className="panel stat">
          <span>Open delivery lanes</span>
          <strong>
            {a.open_lanes}
            <small>/{a.lanes.length}</small>
          </strong>
          <em>Current configuration</em>
        </div>
        <div className="panel stat">
          <span>Scenario B change</span>
          <strong>
            {a.scenario_b.threat_delta > 0 ? "+" : ""}
            {a.scenario_b.threat_delta}
          </strong>
          <em>Heuristic score points</em>
        </div>
      </div>
      <div className="two-col">
        <section className="panel">
          <div className="section-title">
            <h2>Original tactic</h2>
            <span className="badge">{a.threat_score}/100</span>
          </div>
          {plot(false)}
        </section>
        <section className="panel">
          <div className="section-title">
            <h2>Engine scenario B</h2>
            <span className="badge">{a.scenario_b.threat_score}/100</span>
          </div>
          {plot(true)}
          <p className="muted">
            {a.scenario_b.improved
              ? "The engine found a higher-scoring configuration."
              : "The engine did not find a higher-scoring configuration."}
          </p>
        </section>
      </div>
      <div className="two-col">
        <section className="panel">
          <h2>Attacker separation</h2>
          <p className="muted">Distance to nearest defender, metres</p>
          <div className="chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={a.lanes}
                layout="vertical"
                margin={{ left: 0, right: 25, top: 10, bottom: 10 }}
              >
                <CartesianGrid stroke="#294638" horizontal={false} />
                <XAxis type="number" stroke="#b1c7b9" />
                <YAxis
                  type="category"
                  dataKey="attacker_id"
                  width={55}
                  stroke="#b1c7b9"
                />
                <Tooltip
                  contentStyle={{
                    background: "#142a20",
                    border: "1px solid #294638",
                    color: "white",
                  }}
                />
                <Bar
                  dataKey="separation"
                  name="Separation (m)"
                  fill="#35c875"
                  radius={[0, 5, 5, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="panel">
          <span className="eyebrow">ENGINE RECOMMENDATION · RULE BASED</span>
          <h2>{a.recommendation.headline}</h2>
          <ul className="findings">
            {a.recommendation.pros.map((s, i) => (
              <li key={`p${i}`} className="positive">
                {s}
              </li>
            ))}
            {a.recommendation.cons.map((s, i) => (
              <li key={`c${i}`}>{s}</li>
            ))}
          </ul>
        </section>
      </div>
      <section className="panel table-wrap">
        <h2>Delivery lane detail</h2>
        <table>
          <thead>
            <tr>
              <th>Attacker</th>
              <th>Lane</th>
              <th>Separation</th>
              <th>Delivery distance</th>
              <th>Blocker</th>
            </tr>
          </thead>
          <tbody>
            {a.lanes.map((l) => (
              <tr key={l.attacker_id}>
                <td>{l.attacker_id}</td>
                <td className={l.open ? "positive" : "warning"}>
                  {l.open ? "Open" : "Blocked"}
                </td>
                <td>{l.separation} m</td>
                <td>{l.distance} m</td>
                <td>{l.blocker_id || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

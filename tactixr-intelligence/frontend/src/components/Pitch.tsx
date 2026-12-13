import { useRef } from "react";
import type { PointerEvent } from "react";
import type { Direction, Point, Player } from "../types";

export function teamColor(color: string, fallback: string) {
  // Restrict paints to CSS colors, never SVG URL paint servers.
  return color && !/[();]/.test(color) && CSS.supports("color", color)
    ? color
    : fallback;
}
export default function Pitch({
  players,
  ball,
  direction,
  selected,
  onSelect,
  onMove,
}: {
  players: Player[];
  ball: Point | null;
  direction: Direction;
  selected?: number | null;
  onSelect?: (index: number) => void;
  onMove?: (index: number | "ball", point: Point) => void;
}) {
  const drag = useRef<number | "ball" | null>(null);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (drag.current === null || !onMove) return;
    const matrix = e.currentTarget.getScreenCTM();
    if (!matrix) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      matrix.inverse(),
    );
    const target = drag.current,
      margin =
        target === "ball" || players[target]?.role === "corner_taker"
          ? 0.15
          : 0;
    onMove(target, {
      x: Math.max(-margin, Math.min(1 + margin, (p.x - 80) / 640)),
      y: Math.max(-margin, Math.min(1 + margin, (p.y - 65) / 440)),
    });
  };
  const start = (e: PointerEvent<SVGGElement>, index: number | "ball") => {
    if (!onMove) return;
    e.stopPropagation();
    drag.current = index;
    e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId);
    if (index !== "ball") onSelect?.(index);
  };
  return (
    <svg
      className="pitch"
      viewBox="0 0 800 570"
      role="img"
      aria-label="Interactive tactical pitch. Select a player to edit; drag markers to move them."
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <defs>
        <pattern
          id="grass"
          width="640"
          height="88"
          patternUnits="userSpaceOnUse"
        >
          <rect width="640" height="88" fill="#143c2a" />
          <rect width="640" height="44" fill="#17442f" />
        </pattern>
      </defs>
      <rect x="80" y="65" width="640" height="440" rx="2" fill="url(#grass)" />
      <g fill="none" stroke="#c2e1cc" strokeWidth="2" opacity=".58">
        <rect x="80" y="65" width="640" height="440" />
        <path d="M80 285H720" />
        <circle cx="400" cy="285" r="61" />
        <circle cx="400" cy="285" r="3" fill="#c2e1cc" />
        <path d="M210 65V173H590V65 M310 65V105H490V65 M210 505V397H590V505 M310 505V465H490V505" />
        <path d="M365 65V51H435V65 M365 505V519H435V505" />
        <circle cx="400" cy="138" r="3" />
        <circle cx="400" cy="432" r="3" />
        <path d="M348 173 Q400 225 452 173 M348 397 Q400 345 452 397" />
      </g>
      <text x="80" y="30" className="svg-caption">
        NORMALIZED IMAGE COORDINATES · SCHEMATIC PITCH
      </text>
      <text x="80" y="550" className="svg-caption">
        ATTACKING {direction.toUpperCase()}{" "}
        {{ top: "↑", bottom: "↓", left: "←", right: "→" }[direction]}
      </text>
      {players.map((p, i) => (
        <g
          key={i}
          transform={`translate(${80 + p.x * 640},${65 + p.y * 440})`}
          className={onMove ? "marker draggable" : "marker"}
          onPointerDown={(e) => start(e, i)}
          onClick={() => onSelect?.(i)}
          role={onSelect ? "button" : undefined}
          tabIndex={onSelect ? 0 : undefined}
          aria-label={`${p.id}, ${p.team}, ${p.role}`}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onSelect?.(i);
            }
          }}
        >
          {selected === i && (
            <circle r="25" fill="none" stroke="#fff" strokeWidth="2" />
          )}
          <circle
            r="19"
            fill={teamColor(
              p.detected_color,
              p.team === "attack"
                ? "#3182f6"
                : p.team === "defense"
                  ? "#e85c5c"
                  : "#88968c",
            )}
            stroke={p.role === "goalkeeper" ? "#f4cc75" : "#ecfff2"}
            strokeWidth={p.role === "goalkeeper" ? 4 : 1.5}
          />
          <text
            textAnchor="middle"
            dy="4"
            fill="white"
            stroke="#09130f"
            strokeWidth=".6"
            paintOrder="stroke"
            fontSize="11"
            fontWeight="800"
          >
            {p.id.slice(0, 8)}
          </text>
          {p.role === "corner_taker" && (
            <text y="-27" textAnchor="middle" fill="#f4cc75" fontSize="10">
              TAKER
            </text>
          )}
          {p.role === "goalkeeper" && (
            <text y="-27" textAnchor="middle" fill="#f4cc75" fontSize="10">
              GK
            </text>
          )}
        </g>
      ))}
      {ball && (
        <g
          transform={`translate(${80 + ball.x * 640},${65 + ball.y * 440})`}
          onPointerDown={(e) => start(e, "ball")}
          className={onMove ? "draggable" : ""}
        >
          <circle r="9" fill="white" stroke="#09130f" strokeWidth="2" />
          <path d="M-3 -3H3L5 2 0 5 -5 2Z" fill="#09130f" />
          <title>Ball — drag to move</title>
        </g>
      )}
    </svg>
  );
}

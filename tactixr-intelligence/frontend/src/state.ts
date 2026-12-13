import type { Extraction, Player, Tactic } from "./types";
export const calibration = () => ({
  confirmed: false,
  x_min: 0,
  y_min: 0,
  x_max: 1,
  y_max: 1,
  width_m: 68,
  depth_m: 52.5,
  method: "approximate_reference" as const,
});
export function fromExtraction(extraction: Extraction): Tactic {
  return {
    scenario: extraction.scenario,
    attacking_direction: extraction.attacking_direction,
    players: structuredClone(extraction.players),
    ball: structuredClone(extraction.ball),
    reviewed: false,
    calibration: calibration(),
  };
}
export function updatePlayer(
  state: Tactic,
  index: number,
  patch: Partial<Player>,
): Tactic {
  return {
    ...state,
    reviewed: false,
    players: state.players.map((p, i) =>
      i === index ? { ...p, ...patch } : p,
    ),
  };
}
export function nextId(players: Player[]): string {
  let n = 1;
  while (players.some((p) => p.id === `P${n}`)) n++;
  return `P${n}`;
}

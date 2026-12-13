import { describe, it, expect } from "vitest";
import { fromExtraction, nextId, updatePlayer } from "./state";
import type { Extraction } from "./types";
const extraction: Extraction = {
  status: "success",
  scenario: "attacking_corner",
  attacking_direction: "top",
  players: [
    {
      id: "P1",
      team: "attack",
      role: "corner_taker",
      detected_color: "blue",
      x: 0.004,
      y: -0.034,
    },
  ],
  ball: { x: 0.01, y: 0.01 },
  warnings: [],
  attacking_team_color: "blue",
  defending_team_color: "red",
  requires_review: true,
  analysis_ready: false,
};
describe("review state", () => {
  it("preserves original detections while editing and resets review", () => {
    const state = fromExtraction(extraction);
    state.reviewed = true;
    const edited = updatePlayer(state, 0, {
      x: 0.2,
      team: "defense",
      role: "goalkeeper",
    });
    expect(edited.players[0].x).toBe(0.2);
    expect(edited.reviewed).toBe(false);
    expect(extraction.players[0].x).toBe(0.004);
    expect(extraction.players[0].y).toBe(-0.034);
    expect(state.players[0].team).toBe("attack");
  });
  it("does not infer metric calibration from an extraction", () => {
    const state = fromExtraction(extraction);
    expect(state.calibration.confirmed).toBe(false);
    expect(state.reviewed).toBe(false);
  });
  it("resets to a fresh extraction copy and chooses unused ids", () => {
    const first = fromExtraction(extraction);
    first.ball!.x = 0.8;
    expect(fromExtraction(extraction).ball!.x).toBe(0.01);
    expect(nextId(first.players)).toBe("P2");
  });
});

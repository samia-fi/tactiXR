"""TactiXR backend. Run: python main.py  ->  http://localhost:8000

Pitch frame (metres): goal line z=0, goal centre x=0, +z toward halfway, y up.
"""
import mimetypes
import os
import urllib.request
from pathlib import Path
from typing import Literal

import numpy as np
import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

STATIC = Path(__file__).resolve().parent / "static"
STATIC.mkdir(exist_ok=True)
mimetypes.add_type("text/javascript", ".js")  # some Windows setups get this wrong

HALF_W, BOX_HALF_W, BOX_DEPTH = 34.0, 20.16, 16.5

THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/"
VENDOR = {
    "three.module.js": "build/three.module.js",
    "addons/controls/OrbitControls.js": "examples/jsm/controls/OrbitControls.js",
    "addons/webxr/ARButton.js": "examples/jsm/webxr/ARButton.js",
    "addons/webxr/VRButton.js": "examples/jsm/webxr/VRButton.js",
}


def vendor_three() -> None:
    """Download Three.js once; every later run works fully offline."""
    for local, remote in VENDOR.items():
        path = STATIC / "vendor" / local
        if path.exists():
            continue
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            with urllib.request.urlopen(THREE_CDN + remote, timeout=20) as res:
                data = res.read()
            path.write_bytes(data)
            print(f"[vendor] saved {local}")
        except OSError as exc:
            print(f"[vendor] could not fetch {local}: {exc}. Connect once and restart.")


class Player(BaseModel):
    id: str
    x: float = Field(ge=-HALF_W, le=HALF_W)
    z: float = Field(ge=0, le=52.5)
    role: str = ""  # "GK" for the keeper, "TAKER" for the corner taker


class AnalyzeRequest(BaseModel):
    attackers: list[Player] = Field(min_length=1, max_length=11)
    defenders: list[Player] = Field(default_factory=list, max_length=11)
    corner: Literal["left", "right"] = "right"


def evaluate(points: np.ndarray, defs: np.ndarray, gk: np.ndarray, corner: np.ndarray) -> dict:
    """Vectorised tactical metrics for m candidate receiving points (m, 2)."""
    m = len(points)
    x, z = points[:, 0], points[:, 1]
    zone = np.exp(-((x / 8.0) ** 2 + ((z - 8.0) / 6.5) ** 2))
    sep = np.full(m, 10.0)
    clearance = np.full(m, 3.0)
    angle = np.full(m, 90.0)
    blocker = np.full(m, -1)
    gk_factor = np.ones(m)

    if len(defs):
        dist = np.linalg.norm(points[:, None] - defs[None], axis=2)
        sep = dist.min(axis=1)

        v = points - corner
        length = np.maximum(np.linalg.norm(v, axis=1), 1e-6)
        u = v / length[:, None]
        w = defs - corner
        along = u @ w.T
        perp = np.abs(u[:, :1] * w[:, 1] - u[:, 1:] * w[:, 0])
        between = (along > 1.0) & (along < length[:, None] - 0.5)

        reach = np.where(gk, 2.5, np.clip(0.5 + 0.03 * along, 0.5, 1.5))
        gaps = np.where(between, perp - reach, np.inf)
        clearance = np.minimum(gaps.min(axis=1), 3.0)
        blocker = np.where(clearance <= 0, gaps.argmin(axis=1), -1)
        angles = np.degrees(np.arctan2(perp, np.maximum(along, 1e-6)))
        angle = np.minimum(np.where(between, angles, 90.0).min(axis=1), 90.0)

        if gk.any():
            gk_factor = np.where(dist[:, gk].min(axis=1) < 3.0, 0.5, 1.0)

    openness = np.clip((clearance + 0.5) / 2.0, 0, 1)
    quality = zone * (0.55 * np.clip(sep / 4.0, 0, 1) + 0.45 * openness) * gk_factor
    return {"sep": sep, "open": clearance > 0, "openness": openness, "angle": angle,
            "blocker": blocker, "quality": quality, "length": np.linalg.norm(points - corner, axis=1)}


def heatmap(defs: np.ndarray) -> tuple[dict, float]:
    xs = np.linspace(-BOX_HALF_W, BOX_HALF_W, 41)
    zs = np.linspace(0, BOX_DEPTH, 17)
    gx, gz = np.meshgrid(xs, zs)
    if len(defs):
        cells = np.stack([gx, gz], axis=-1)
        nearest = np.linalg.norm(cells[:, :, None] - defs[None, None], axis=3).min(axis=2)
    else:
        nearest = np.full(gx.shape, 6.0)
    free = np.clip(nearest / 6.0, 0, 1)
    weight = np.exp(-((gx / 11.0) ** 2 + ((gz - 8.0) / 7.0) ** 2))  # danger-zone weighting
    score = float((free * weight).sum() / weight.sum() * 100)
    grid = {"x_min": -BOX_HALF_W, "x_max": BOX_HALF_W, "z_min": 0.0, "z_max": BOX_DEPTH,
            "cols": len(xs), "rows": len(zs), "values": np.round(free, 3).tolist()}
    return grid, round(score, 1)


def plan_runs(ids: list[str], pos: np.ndarray, defs, gk, corner) -> np.ndarray:
    """Best reachable spot (<=4.5 m) for each runner, keeping runners apart."""
    angles = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    offsets = np.array([[0.0, 0.0]] + [[r * np.cos(a), r * np.sin(a)]
                                       for r in (1.5, 3.0, 4.5) for a in angles])
    targets = pos.copy()
    taken: list[np.ndarray] = []
    for i in range(len(ids)):
        cand = pos[i] + offsets
        cand[:, 0] = np.clip(cand[:, 0], -HALF_W + 1, HALF_W - 1)
        cand[:, 1] = np.clip(cand[:, 1], 1.5, 52.0)
        ev = evaluate(cand, defs, gk, corner)
        value = ev["quality"] - 0.01 * np.linalg.norm(cand - pos[i], axis=1)
        for t in taken:
            value = np.where(np.linalg.norm(cand - t, axis=1) < 2.0, value - 1.0, value)
        targets[i] = cand[int(value.argmax())]
        taken.append(targets[i])
    return targets


def recommend(lanes: list[dict], free_score: float, pos: np.ndarray, corner_x: float) -> dict:
    best = max(lanes, key=lambda l: l["quality"])
    open_count = sum(l["open"] for l in lanes)
    near_sign = np.sign(corner_x)
    in_box = (np.abs(pos[:, 0]) <= BOX_HALF_W) & (pos[:, 1] <= BOX_DEPTH)
    near = int((in_box & (pos[:, 0] * near_sign > 3)).sum())
    far = int((in_box & (pos[:, 0] * near_sign < -3)).sum())
    edge = int(((pos[:, 1] > BOX_DEPTH) & (pos[:, 1] < 24)).sum())
    pros, cons = [], []

    if best["open"] and best["separation"] >= 2:
        pros.append(f"{best['attacker_id']} has an open lane and {best['separation']} m of space.")
    else:
        cons.append("The best target is marked tightly or has a blocked delivery lane.")
    (pros if open_count >= len(lanes) / 2 else cons).append(
        f"{open_count} of {len(lanes)} passing lanes are open.")
    (pros if free_score >= 45 else cons).append(
        f"Weighted free space in the box is {free_score}/100.")
    (pros if far else cons).append(
        "Far-post presence stretches the defence." if far else "No runner threatens the far post.")
    (pros if near else cons).append(
        "Near-post runner offers a flick-on." if near else "No near-post option for a flick-on.")
    (pros if edge else cons).append(
        "Edge-of-box player covers second balls." if edge else "Nobody covers the edge of the box.")

    tip = (f"Deliver to {best['attacker_id']}." if best["open"]
           else "Move a runner out of the blocked lane or play it short.")
    return {"headline": tip, "target_id": best["attacker_id"], "pros": pros, "cons": cons}


def score_layout(ids, pos, defs, gk, def_ids, corner, free_score) -> dict:
    ev = evaluate(pos, defs, gk, corner)
    lanes = []
    for i, pid in enumerate(ids):
        b = int(ev["blocker"][i])
        lanes.append({
            "attacker_id": pid, "open": bool(ev["open"][i]),
            "openness": round(float(ev["openness"][i]), 2),
            "interception_angle_deg": round(float(ev["angle"][i]), 1),
            "blocker_id": def_ids[b] if b >= 0 else None,
            "distance": round(float(ev["length"][i]), 1),
            "separation": round(float(ev["sep"][i]), 1),
            "quality": round(float(ev["quality"][i]), 3),
        })

    targets = plan_runs(ids, pos, defs, gk, corner)
    after = evaluate(targets, defs, gk, corner)
    q = np.sort(np.maximum(ev["quality"], after["quality"]))[::-1]
    threat = 100 * (0.5 * q[0] + 0.2 * q[:3].mean() + 0.2 * free_score / 100
                    + 0.1 * ev["open"].mean())

    r = int(after["quality"].argmax())
    start = np.array([corner[0], 0.11, corner[1]])
    end = np.array([targets[r, 0], 2.1, targets[r, 1]])
    curve = []
    for f in (1 / 3, 2 / 3):
        p = start + (end - start) * f
        p[1], p[2] = 5.8, max(p[2] + 1.5, 0.3)
        curve.append(p)

    return {
        "threat_score": int(round(float(np.clip(threat, 0, 100)))),
        "free_space_score": free_score,
        "open_lanes": int(ev["open"].sum()),
        "lanes": lanes,
        "runs": [{"id": pid, "from": {"x": round(float(a[0]), 2), "z": round(float(a[1]), 2)},
                  "to": {"x": round(float(b[0]), 2), "z": round(float(b[1]), 2)}}
                 for pid, a, b in zip(ids, pos, targets)],
        "delivery": {"target_id": ids[r],
                     "points": np.round([start, *curve, end], 2).tolist(),  # cubic Bezier
                     "flight_time": round(float(np.linalg.norm(end - start) / 22.0), 2)},
        "recommendation": recommend(lanes, free_score, pos, corner[0]),
    }


def optimise(pos: np.ndarray, defs, gk, corner) -> np.ndarray:
    """Greedy Scenario B: best spaced receiving spots, plus one rebound player."""
    gx, gz = np.meshgrid(np.arange(-14, 14.1, 0.75), np.arange(3, 16.1, 0.75))
    cand = np.column_stack([gx.ravel(), gz.ravel()])
    ev = evaluate(cand, defs, gk, corner)
    value = ev["quality"] + 0.1 * np.clip(ev["sep"] / 4, 0, 1)
    n = len(pos)
    spots: list[np.ndarray] = []
    if n >= 4:
        edge = np.column_stack([np.linspace(-8, 8, 33), np.full(33, 18.0)])
        spots.append(edge[int(evaluate(edge, defs, gk, corner)["sep"].argmax())])
    while len(spots) < n:
        masked = value.copy()
        for s in spots:
            masked[np.linalg.norm(cand - s, axis=1) < 3.5] = -1
        spots.append(cand[int(masked.argmax())])

    # Assign spots to players, shortest moves first.
    dist = np.linalg.norm(pos[:, None] - np.array(spots)[None], axis=2)
    out = pos.copy()
    for _ in range(n):
        i, j = np.unravel_index(dist.argmin(), dist.shape)
        out[i] = spots[j]
        dist[i, :] = np.inf
        dist[:, j] = np.inf
    return out


app = FastAPI(title="TactiXR")


@app.get("/health", include_in_schema=False)
def health():
    return {"status": "ok"}


@app.post("/analyze")
def analyze(req: AnalyzeRequest):
    attackers = [p for p in req.attackers if p.role.upper() != "TAKER"] or req.attackers
    ids = [p.id for p in attackers]
    pos = np.array([[p.x, p.z] for p in attackers], dtype=float)
    defs = np.array([[p.x, p.z] for p in req.defenders], dtype=float).reshape(-1, 2)
    gk = np.array([p.role.upper() == "GK" for p in req.defenders], dtype=bool)
    def_ids = [p.id for p in req.defenders]
    corner = np.array([HALF_W if req.corner == "right" else -HALF_W, 0.0])

    grid, free_score = heatmap(defs)
    current = score_layout(ids, pos, defs, gk, def_ids, corner, free_score)

    better = optimise(pos, defs, gk, corner)
    alt = score_layout(ids, better, defs, gk, def_ids, corner, free_score)
    improved = alt["threat_score"] > current["threat_score"]
    if not improved:
        better, alt = pos, current

    return {
        **current,
        "heatmap": grid,
        "scenario_b": {
            **alt,
            "improved": improved,
            "threat_delta": alt["threat_score"] - current["threat_score"],
            "attackers": [{"id": p.id, "role": p.role, "x": round(float(a[0]), 2),
                           "z": round(float(a[1]), 2)} for p, a in zip(attackers, better)],
        },
    }


@app.get("/")
def index():
    target = os.getenv("TACTIXR_REDIRECT_URL", "").strip()
    if target:
        return RedirectResponse(target, status_code=302, headers={"Cache-Control": "no-store"})
    return legacy()


@app.get("/legacy", include_in_schema=False)
def legacy():
    page = STATIC / "index.html"
    if page.exists():
        return FileResponse(page)
    return HTMLResponse("<h1>TactiXR API is running</h1><p>Add the frontend files to "
                        "/static, or try the API at <a href='/docs'>/docs</a>.</p>")


app.mount("/static", StaticFiles(directory=STATIC), name="static")

if __name__ == "__main__":
    vendor_three()
    uvicorn.run(app, host=os.getenv("HOST", "0.0.0.0"), port=int(os.getenv("PORT", "8000")))

# Phase 4 — safe static AR integration

The subsequent [dynamic imported playback extension](DYNAMIC.md) now enables Play Kick, run/delivery execution, geometric contacts, playback controls and optional simplified follow-ups. The report below records the original static integration; use the dynamic report for current playback behavior and tests.

Two independent applications exchange a validated JSON file. Intelligence does not render XR. The original simulator does not call or require Intelligence for startup, normal play, JSON import, or AR. No production n8n workflow, tactical engine, backend dependencies, backend routes or deployment configuration changed.

## Baseline and safety

Branch: `feature/tactixr-ar-integration`. Pre-edit baseline: `5a1516e877e9fb8c58b556e03b7d36be8b26088d`. See [BASELINE.md](BASELINE.md) for the initial staged/user state and baseline checks. The user's previously staged application was committed before implementation; it was preserved. No destructive Git command, staging, commit, push, merge or deployment was performed by this integration.

## Demo: desktop first

1. Run the original simulator and the independent Intelligence frontend/backend (commands below).
2. In Intelligence, extract a board, correct positions/teams/roles, calibrate and confirm it, then analyze. The engine response must be current. The normal editing flow clears prior results.
3. Open **XR Simulation**. Choose Original or Optimized. Review actual player counts, pitch positions, threat scores and approximate-calibration notes.
4. Click **Export Simulation JSON**. The downloaded `tactixr-original.json` or `tactixr-optimized.json` contains the real analysis, request, validation and calibration. Export is disabled without current confirmed analysis.
5. Set the existing simulator URL if needed, then **Open TactiXR Simulator**. Opening the link does not transfer data automatically.
6. In the simulator, finish any animation, exit Coach Challenge/XR, wait for original analysis, and click **Import Tactic**. Choose the downloaded file.
7. Review the detected roster summary and click **Confirm import**. Cancel leaves the original/current imported scene unchanged. Validation failures display a dismissible message without altering the valid scene.
8. Switch **Original / Optimized** in the imported panel. Expand **Player positions (metres)** to verify IDs, teams, roles and actual scene coordinates. Click a visible player for inspection. Imported positioning is static and read-only; make edits in Intelligence, analyze again and re-export.
9. **Return to original mode** restores the original roster, scenario, controls and analytics. Imports do not overwrite the original player arrays/layouts or results. A new import replaces only the isolated imported group.

## Demo: mobile AR

1. Deploy the updated original simulator using its existing deployment process, separately from Intelligence. No deployment has been performed here.
2. Transfer the downloaded JSON file to the phone through the user's preferred file-sharing method.
3. Open the simulator's public **HTTPS** URL in a compatible browser. `localhost` on the phone refers to the phone, not the laptop. The Render Blueprint dashboard URL is not the simulator URL.
4. Import the JSON and explicitly confirm. Choose the original or optimized layout.
5. Press **Start AR**, grant permissions, move the phone slowly, and tap when the existing hit-test reticle appears. The imported group is a child of the original `world`, so the original placement transform and scale apply to its metric positions.
6. Use **Re-place stadium** as before. Exit AR before returning to original mode or choosing another file.

Native surface placement requires compatible WebXR hardware/browser and HTTPS. ARCore-capable Android/Chrome is the intended competition target. The existing camera fallback is preserved, but it is an overlay with orientation support, not surface-tracked placement. If native hit testing is unavailable, the existing native fallback places the scene in front of the viewer. Hardware testing on the intended phone remains required.

## Versioned contract

```text
{
  schema_version: "tactixr-simulation/1",
  coordinate_system: "goal_center_metres_xz",
  initial_scenario: "original" | "optimized",
  engine_request: complete original metric request,
  analysis: complete original/scenario B engine response,
  calibration: confirmed approximate metric reference,
  validation: actual Intelligence validation result
}
```

The export deep-copies the actual successful Intelligence response. Source data and results are not mutated. `engine_request` retains original attackers, defenders, roles, IDs and corner. `analysis` retains original/scenario B scores, lanes, run starts/destinations, cubic delivery control points, flight times, heatmap and rule-based recommendations. `validation` is included by Intelligence and optional for the original importer; if present it must report ready. A missing/null `scenario_b` is allowed by the original importer, with optimized switching disabled. Intelligence's current engine normally supplies scenario B, even when no improvement was found.

Coordinates: metres; goal centre `(x=0,z=0)`; `x=-34..34`, `z=0..52.5`; Three.js `y` is height. No normalized image coordinates are forwarded as metres. The importer allows at most 11 attackers including exactly one `TAKER` (therefore up to 10 receivers), and up to 11 defenders. IDs are unique across teams. A missing keeper or zero defenders remains valid for static display. No player is invented or truncated.

The receiving positions in `engine_request` define Original; `analysis.scenario_b.attackers` define Optimized. Defender/taker positions are retained. The ball is shown near the corresponding corner flag, reflecting the existing engine's corner-delivery assumption; the engine request has no arbitrary image-ball coordinate. Original extracted ball coordinates are not silently reinterpreted.

`static/tactical-contract.js` performs dependency-free validation before scene creation, including version, coordinate system, required fields, bounded finite numbers, unique IDs/roles, roster limits, goalkeeper counts, corner/taker agreement, matching original/optimized IDs and roles, run start/scenario consistency, target/blocker IDs, delivery shape/origin/endpoints, heatmap dimensions/values, calibration bounds and score consistency. Maximum JSON file size: 1 MB. Imported strings use `textContent` or canvas text; they are never executed or interpolated into HTML. No remote URL/session payload loading, API keys or server storage is introduced.

## Implementation and original-file justifications

| Existing file modified | Why necessary |
| --- | --- |
| `static/app.js` | Import/initialize the isolated adapter; supply the existing player factory/world/camera; prevent original refresh, dragging, kick and VR interactions from touching hidden original players in imported mode; restore original controls/layout views on exit; keep original meshes hidden across AR/camera transitions. Original-mode behavior remains the default. |
| `static/index.html` | Add Import Tactic action, hidden JSON input, explicit confirmation dialog, imported-mode scenario/status/position panel, return action, error UI and isolated stylesheet link. No existing controls removed. |

The native AR placement/session blocks are unchanged from baseline, as checked by automated source comparison with normalized line endings. Original default counts, manual editing, algorithms, `/analyze` contract, original styles, dependencies and deployment files are unchanged. Imported geometry uses the existing footballer factory but lives in its own group, Map of IDs and selection raycaster. Original roster arrays, ghost arrays and hitboxes are never resized or replaced. New meshes/materials/textures are disposed on replacement/exit while shared original textures are retained.

Import is transactional: parse/validate first, confirm explicitly, build a candidate roster before committing, then replace the prior imported group. Imports are blocked during original analysis/play generation, animations, dragging, Coach Challenge or native XR sessions. Original roster objects remain in memory, hidden during import mode, and regain their original references on exit. Static imported mode deliberately pauses kick, generated play, coach, ghost, side flip, view-specific cameras and original VR panel/grabbing controls. Start AR, camera fallback, broadcast/orbit, normal QR, scaling and re-placement use the existing implementation. Original mode restores its controls. No imported motion or simulated goal outcome is claimed.

Intelligence-only modifications:

- `frontend/src/App.tsx`: activate independent XR navigation/page, pass current results, update the settings explanation.
- `frontend/src/types.ts`: include actual delivery, lane, full scenario B and calibration fields needed by the exchange contract.
- `frontend/src/components/Pitch.tsx`: optional metric half-pitch preview; existing editor default is unchanged.
- `frontend/.env.example`: optional public simulator URL, no secret.
- `frontend/package.json`: add `test:ar`; no dependency changes.
- `frontend/playwright.config.ts`: serialize GPU-heavy browser checks.
- `frontend/e2e/workflow.spec.ts`: expect the now-implemented XR entry to be enabled.
- `README.md`: link this Phase 4 report without erasing Phase 2 history.

New implementation files:

```text
static/tactical-contract.js
static/tactical-import.js
static/tactical-import.css
tactixr-intelligence/frontend/src/features/xr-simulation/export.ts
tactixr-intelligence/frontend/src/features/xr-simulation/export.test.ts
tactixr-intelligence/frontend/src/features/xr-simulation/SimulationPage.tsx
tactixr-intelligence/frontend/e2e/simulation.spec.ts
tactixr-intelligence/integration/BASELINE.md
tactixr-intelligence/integration/ar-lifecycle.test.mjs
tactixr-intelligence/integration/README.md
```

## Independent Windows PowerShell startup

Use three separate terminals. Do not replace existing environments or overwrite configured `.env` files. If ports are already occupied by these applications, reuse them or stop their corresponding terminal with Ctrl+C first.

Original simulator, from the repository root using its existing Python environment:

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR'
python main.py
```

Intelligence backend, using its existing isolated environment:

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload
```

Intelligence frontend:

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\frontend'
npm.cmd run dev
```

Open Intelligence at http://localhost:5174 and the original simulator at http://localhost:8000. The JSON importer needs only the original app; Intelligence may be stopped after exporting. No original Python/Node dependency installation is introduced by Phase 4.

Optional frontend `.env` setting:

```env
VITE_TACTIXR_SIMULATOR_URL=http://localhost:8000
```

In production set it to the actual simulator HTTPS URL, then rebuild/restart the frontend. The page also permits editing the launcher URL for the current session. This config is public and contains no API key. Existing Intelligence backend/n8n/engine configuration remains unchanged. No CORS change is necessary for file transfer.

## Tests

```powershell
# From Intelligence frontend/, with all local services running for browser checks:
npm.cmd run build
npm.cmd test
npm.cmd run test:ar
$env:E2E_BROWSER_CHANNEL = 'msedge'
npm.cmd run test:e2e
# From Intelligence backend/:
.\.venv\Scripts\python.exe -m pytest -q
```

`test:ar` executes the original AR handlers in a mocked XR harness with real Three.js transforms and checks their preservation against the baseline. It covers hit/no-hit reticles, placement, replacement, session cleanup, retained imported local positions and native/camera fallback paths. It is not hardware validation.

Browser tests exercise the actual original app and real Intelligence/engine HTTP calls, with synthetic board extraction only. Cases include real JSON download/import, empty/stale export gating, original startup while Intelligence is blocked, default roster, manual drag and analysis, A/B scenarios, kick controls, cameras and QR; explicit confirmation/cancellation, repeated imports, variable counts including 22 players, missing keeper, missing optimized scenario, invalid-file state preservation, reset, validation failures, VR capability gating and camera fallback entry/exit. Desktop screenshots are stored in ignored `frontend/test-results/`.

## Deferred / unverified

Final verification results:

| Check | Result |
| --- | --- |
| Intelligence production TypeScript/Vite build | Passed |
| Existing backend regression suite | 33 passed |
| Frontend unit tests, including export gating and URL validation | 10 passed |
| Mocked AR lifecycle / source preservation | 4 passed |
| Browser scenarios | All 8 cases passed across final verification runs |
| Original startup without Intelligence and normal manual analysis | Passed |
| Hardware AR/VR testing | Not performed |
| Whitespace / untouched backend, vendor, dependency and deployment checks | Passed |

The final full browser run passed 7 cases and hit a 5-second wait limit while Vite compiled the lazily loaded results module. That test wait was raised to 20 seconds; its focused rerun passed the complete real export/download/import and stale-export checks. An earlier complete 8-case run also passed. No production code was bypassed to make these checks pass. Headless 3D tests use software rendering and run serially to limit resource contention. These timings are not measurements of phone AR performance.

Diff at delivery: 10 tracked files modified and 10 isolated files added (listed above). Of Samia's pre-existing files, only `static/app.js` and `static/index.html` changed; their hooks/UI are justified above. `main.py`, `requirements.txt`, root `render.yaml`, `static/style.css`, all original vendor modules, the Intelligence backend and the Intelligence Blueprint compare unchanged to the baseline. No files were staged or committed by the integration.

- Real phone/headset AR/VR tracking, permissions, physical surface quality and performance have not been verified here. Run the competition phone demonstration before presenting.
- Imported movement/shot animation is not implemented; no predicted scoring or celebrations are shown. Original-mode animations remain available.
- Temporary sessions and automatic QR transfer are not implemented. The pre-existing QR button is unchanged and opens the current simulator URL.
- Imported native VR viewing may use the existing scene/session, but imported VR-specific controls and animation are not enabled. Original-mode VR is preserved.
- Surface orientation/anchor/occlusion behavior is the existing implementation; Phase 4 does not add another AR engine or claim new tracking capabilities.
- Live n8n extraction is not exercised by integration tests. The existing configured workflow is unchanged.
- No deployment was triggered. Browser tests use localhost; mobile surface AR requires a suitable HTTPS deployment.

## Safe rollback

First inspect `git status --short` and `git diff`. Do not restore files containing unrelated new work wholesale. Review and restore only integration hunks interactively:

```powershell
git restore -p --source=5a1516e877e9fb8c58b556e03b7d36be8b26088d --worktree -- static/app.js static/index.html
git restore -p --source=5a1516e877e9fb8c58b556e03b7d36be8b26088d --worktree -- tactixr-intelligence/frontend/src/App.tsx tactixr-intelligence/frontend/src/types.ts tactixr-intelligence/frontend/src/components/Pitch.tsx tactixr-intelligence/frontend/.env.example tactixr-intelligence/frontend/package.json tactixr-intelligence/frontend/playwright.config.ts tactixr-intelligence/frontend/e2e/workflow.spec.ts tactixr-intelligence/README.md
```

Select only the Phase 4 integration hunks. This does not reset the branch, remove commits, or overwrite `.env` files. For a complete Intelligence rollback, also move the newly added `frontend/src/features/xr-simulation/` folder and `frontend/e2e/simulation.spec.ts` into a backup folder under `tactixr-intelligence/integration/rollback-archive/`, outside TypeScript's source and Playwright's test directories. Preserve their contents; do not delete unrelated files. This prevents new feature files from referencing types removed by rollback. New static modules can remain unreferenced after reverting the simulator hooks. No recursive deletion or `git clean` is needed. Restart/reload the frontend after rollback and verify original mode. Keep this branch for reviewing or reapplying the integration.

# Dynamic imported tactical playback

Current extension on `feature/tactixr-ar-integration`. This supersedes the static-only playback limitations in the Phase 4 report. Existing static JSON transfer, human confirmation, calibration and independent applications remain intact.

## Start and demonstrate

Use the same three independent processes as before:

```powershell
# Terminal 1: original app, existing Python environment
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR'
python main.py

# Terminal 2: Intelligence backend
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8001 --reload

# Terminal 3: Intelligence frontend
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\frontend'
npm.cmd run dev
```

1. Analyze the confirmed tactic in Intelligence, open XR Simulation and export Original or Optimized JSON.
2. Open http://localhost:8000, click Import Tactic, choose the JSON and confirm.
3. Select Original or Optimized. Press **Play Kick**. Observe player runs, the visible ball/trail, simulation stage and possession.
4. **Pause / Resume**, **Replay** and **Reset playback** affect only the imported controller. Switching scenarios cancels playback and restores that scenario's actual starting positions. Replay uses the same deterministic rules.
5. By default, playback stops after resolving the corner delivery. The engine provides no follow-up instructions. To simulate a subsequent pass/shot, reset if needed and check **Enable simplified follow-up pass/shot rules**. This is an explicit assumption-based simulation, not an engine result or match prediction.
6. The panel reports the outcome, source of the current trajectory and each scenario's last completed outcome. A reset clears the current execution but retains the last completed comparison; a new import clears both comparison records.
7. For mobile AR: open the deployed original simulator over HTTPS, import and confirm the file, press Start AR, place the pitch using the existing reticle, then press Play Kick. The controller pauses while native AR is awaiting placement. Re-place/AR exit use the existing implementation. Camera fallback is an overlay, not surface tracking.
8. Returning to original mode cancels/disposes imported playback and restores original controls. Exit native AR/VR first if prompted. Samia's original Play Kick then follows its original execution path.

No additional dependency install or backend/deployment change is required. Intelligence is not needed after exporting the file. Refresh the simulator page to load the updated static modules; do not rely on a previously open cached module instance.

When deploying later, include the new `static/imported-tactical-simulation.js` together with the updated importer and app files. Deploying only `app.js` without its local imported modules will fail module loading. No deployment has been performed by this task.

## Architecture / reuse

`static/imported-tactical-simulation.js` is a deterministic, scene-independent controller. It owns a copied payload, ID-keyed actors, ball state, fixed-step simulation clock, state machine, possession and outcome. It does not import Three.js, calculate threat scores, contact external AI, start timers or create a renderer.

`static/tactical-import.js` binds that controller to the isolated imported roster. It reuses the existing footballer factory and procedural `animate` function through explicit hooks, plus the original ball texture. It updates only imported mesh positions/poses, the imported ball/trail, and the imported UI. No original roster arrays are resized or repurposed.

The existing **single** `renderer.setAnimationLoop` calls the adapter's update. Imported elapsed time comes from the existing Three.js clock, independently of the original mode's per-frame clamp. Simulation integrates at 120 Hz, with at most one second of catch-up per rendered frame to bound inactive-tab gaps. Pause, replay and scenario changes reset frame bookkeeping. No second requestAnimationFrame/interval/render loop exists.

All animated objects remain children of the imported group under Samia's existing `world`. Playback, pause, reset and replay do not change the world position, rotation, scale, native reference space, hit-test source or placement anchor. Existing native AR session/placement handlers remain unchanged. A small additional DOM-overlay event guard prevents imported panel controls from selecting an AR surface accidentally.

Original Play Kick remains intact. The shared button dispatches to `tacticalImport.play()` only when imported mode is active; otherwise it invokes the original `play()`. Original follow-up shots, goal celebrations, coach logic, defenders, camera and VR behavior are not replaced.

## Engine-derived vs generated behavior

| Engine / confirmed data | Imported controller rules |
| --- | --- |
| Original receivers, defenders, keeper/taker roles and IDs | How long players prepare before delivery |
| Scenario B receiving positions | Synchronization/interpolation between supplied run endpoints |
| Scenario-specific `runs[].from/to` | Procedural kicking/running pose timing |
| Four cubic delivery control points | Geometric control/interception reach limits |
| Supplied delivery flight duration | Explicit goalkeeper reaction/movement for generated shots |
| Corner side, calibration and limitations | Optional generated pass/shot curve and duration |
| Heuristic tactical scores for display only | Simulated possession and geometric outcome |

Threat scores, lane quality and probabilities never decide an outcome. There is no random goal generation. Original mode still contains its pre-existing scripted shot logic; imported mode does not call it.

## Lifecycle and movement

```text
READY → PLAYER_RUNS → CORNER_DELIVERY → BALL_IN_FLIGHT
                                      ↓
                         RECEPTION_OR_INTERCEPTION
                            ↙                  ↘
                   OUTCOME              FOLLOW_UP_ACTION
                      ↓                  (optional pass/shot)
                  COMPLETED                 ↓
                               contact / goal / miss / no conclusion
```

The model starts receivers at the selected scenario's actual coordinates. Supplied runs are joined by ID and interpolated with smoothstep over `0.6 s run lead + 0.35 s corner kick + delivery duration`. Players without a run remain at their starting positions. An early contact stops the delivery and remaining runs at that moment; no player is teleported to force reception. The taker's compatible articulated model performs a local kick pose. Defenders stay at supplied positions except the explicit keeper rule below.

Original uses `engine_request.attackers` excluding `TAKER`, `analysis.runs` and `analysis.delivery`. Optimized uses `analysis.scenario_b.attackers`, its own runs and its own delivery. Scenario B runs are not treated as an Original-to-Optimized transition.

## Delivery, contacts and possession

- The ball launches at the supplied curve's first point and samples all four original cubic control points with the supplied duration. A yellow trail and textured, lightly emissive ball improve visibility.
- If control points are absent/null but the target exists, a labelled **simulation-generated** aerial cubic uses the existing target's supplied run destination (or its initial position), a 5.8 m control height and the selected corner origin. Missing duration is estimated from planar distance / 22 m/s, minimum 0.6 s. Payload data is not overwritten with these generated values.
- Version 1 remains backward compatible: complete previous exports still work. The importer additionally permits absent curve/duration and a subset/absence of run instructions. Supplied instructions must still use unique valid receiving IDs, finite legal coordinates and matching scenario starts. Malformed supplied curves are rejected, not silently repaired.
- Swept ball segments are checked against upright player reach cylinders every 1/120 s. Receiver reach: radius 0.85 m, height 2.35 m. Outfield defender: 0.75 m / 2.35 m. Defending keeper: 1.0 m / 2.5 m. No extra player or keeper is created.
- Candidates resolve by segment contact parameter, distance, defensive preference on an exact tie, then identifier. Contact is geometric rather than guaranteed for the named target. Target blockers do not automatically intercept just because the tactical metric names them.
- A 0.45 s control stage settles the ball toward the possessing player's feet. Defender control terminates the attack as Intercepted; keeper control of a generated shot is Saved. With no receiving contact, delivery ends without assuming possession or a goal.

These are declared generic reach assumptions, not measurements of particular players. The model does not implement full body collision, ball spin, gravity/bounce dynamics, occlusion or learned player ability.

## Optional generated follow-ups

The checkbox starts unchecked on a fresh simulator page. Its selection is retained across scenario switches/imports until changed or the page is reloaded. No follow-up is generated without enabling it. Generated trajectories are labelled in the panel and outcome comparisons.

After attacking reception:

1. If the receiver is within 24 m of goal and more than 0.25 m from the goal line, prepare a shot.
2. Otherwise, permit at most one forward pass to an existing teammate. The candidate must be at least 4 m closer to goal, 3–22 m away, and have no supplied defender within a 1.2 m corridor. Choose the closest-to-goal valid teammate, using ID to resolve ties. No new tactical destination is invented.
3. A generated pass uses 12 m/s and a shallow cubic. Receipt can transfer possession; defenders can intercept. A receiving teammate may then shoot if the same shot rule permits it. No endless pass chain is generated.
4. With no supported pass/shot, outcome is Inconclusive. Missing ability, pressure and match context are not converted into a successful scoring assertion.

Shots use 23 m/s, a 0.3 s windup and a shallow cubic. Nominal aim is toward the side opposite the existing goalkeeper; without one, it is toward the far side relative to the shooter, or centre for a centred shooter. The received ball's lateral velocity contributes `clamp(vx × 0.12, ±3.5 m)` carry-over, and vertical arrival speed contributes a bounded height adjustment. These transparent deterministic execution assumptions can produce misses. Aim is defined at the goal-line crossing and extended into the net; it is not sampled randomly.

An explicitly supplied defending `GK` starting within 6 m of its goal line can move laterally toward the ball after 0.18 s reaction, at 3 m/s, aiming within x ±3.4 m. Its original depth stays fixed. A keeper outside that zone is not teleported back; no keeper is inferred from defender order. Ordinary defenders do not chase invented optimized positions, but their geometric reach can block/intercept the ball.

## Goal and outcome rules

Ball radius is 0.2 m. A Goal is registered only for a generated shot whose **whole ball** crosses toward goal at centre plane `z = -0.2`, within `x = ±(3.66−0.2)` and `y = 0.2…(2.44−0.2)`. Crossing is interpolated between substeps. A player contact before that crossing can prevent it; a later collision cannot undo an already crossed goal. A shot crossing outside the opening is Shot missed. No replay can count the same segment twice.

Other outcomes: Saved, Intercepted, Shot missed, Ball out of play, Delivery completed, Inconclusive. The out-of-play check uses the half-pitch bounds plus ball radius; normal engine delivery curves are already confined to the valid half-pitch. Outcomes are held visibly for 0.65 s, then the controller enters COMPLETED. The current outcome remains displayed until reset/replay/new import. No scripted goal celebration or threat-score threshold is used for imported play.

This is an executable simplified model, not a real-match forecast or calibrated goal probability. There are no player skill inputs, realistic pressure response, rebounds, fouls, post/net collision physics, full-team defensive movement or direct-corner-goal analysis. Delivery-only mode is the conservative default when the engine provides no follow-up.

## Files for this dynamic extension

New:

- `static/imported-tactical-simulation.js` — isolated deterministic controller and geometry helpers.
- `tactixr-intelligence/integration/imported-simulation.test.mjs` — controlled geometry/state/regression tests.
- `tactixr-intelligence/frontend/e2e/imported-playback.spec.ts` — real renderer controls and camera fallback checks.
- `tactixr-intelligence/integration/DYNAMIC-BASELINE.json` — pre-dynamic hashes and worktree state.
- `tactixr-intelligence/integration/DYNAMIC.md` — this report.

Modified existing static integration files:

- `static/app.js`: Play-button dispatch, one imported update call using the existing clock, and existing animation/ball texture hooks. The original `play()` and scripted follow-up implementation are preserved.
- `static/index.html`: pause/replay/reset controls, optional follow-up toggle, stage/possession/ball/source/outcome/comparison UI and updated limitations.
- `static/tactical-import.js`: controller ownership, model painting, trail, playback UI/events, cancellation and scenario comparison; reuses the isolated imported roster and disposal.
- `static/tactical-contract.js`: backward-compatible missing-trajectory/duration and sparse-run acceptance, retaining validation of every supplied instruction.
- `static/tactical-import.css`: scoped playback layout and disabled Play styling.
- `frontend/src/features/xr-simulation/SimulationPage.tsx`: accurate dynamic playback instructions; no export schema change.
- `frontend/package.json`: add `test:simulation`; no dependency change.
- `frontend/e2e/simulation.spec.ts`: expect imported Play Kick to be enabled.
- Intelligence README / integration README: links to this current extension; previous Phase 4 report remains historical.

No backend, tactical algorithm, original dependency, original stylesheet, vendor asset, production n8n workflow, existing API contract, AR placement/session handler or deployment configuration is changed by this dynamic phase. The pre-existing uncommitted static integration work was preserved on the same branch. No merge, push or deployment is performed.

## Tests and verification commands

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\frontend'
npm.cmd run build
npm.cmd test
npm.cmd run test:ar
npm.cmd run test:simulation
$env:E2E_BROWSER_CHANNEL = 'msedge'
npm.cmd run test:e2e
```

Keep the three local services running for browser checks. Engine calls use the real local API; board extraction is mocked and does not call production n8n. Pure model fixtures are synthetic controlled scenarios, never presented as real engine statistics.

The new deterministic tests cover exact supplied trajectory/time, ID-based movement, reception, interception, optional goals/saves/misses/passes, missing keeper, missing trajectory/duration, absent runs/no forced reception, insufficient context, goal opening/full-ball geometry, pause/resume, single execution, replay/reset, scenario switching, 22-player rosters, score independence, frame-size determinism, slow-frame catch-up, preserved original Play Kick/shot code, one render loop and unchanged parent transform.

Desktop browser checks exercise actual moving imported meshes/ball, pause freezing, resume/replay/reset, scenario cancellation, real engine payloads, repeated import while playing, generated-curve labelling, outcome display, original Play Kick after import exit, camera fallback playback and XR exit. Existing regressions retain original startup with Intelligence blocked, default roster, manual movement/analysis, camera/scenario/QR/VR entry behavior and absence of uncaught console errors.

Native AR lifecycle/source preservation is software-tested with the existing mocked-session harness. Actual physical surface tracking and AR/VR hardware performance/permissions are not verified; validate them on the competition phone over HTTPS. Reset/playback do not move the anchor, but tracking quality remains the existing XR implementation's responsibility.

## Completed verification

| Check | Result |
| --- | --- |
| Pre-change original Play Kick / original static integration baseline | Passed |
| Intelligence TypeScript + Vite production build | Passed |
| Existing backend tests | 33 passed |
| Existing frontend unit tests | 10 passed |
| Native AR lifecycle mocks and source preservation | 4 passed |
| New deterministic playback/geometry/regression tests | 19 passed |
| Browser cases, original + imported + Intelligence | All 10 cases passed across final verification runs |
| Unchanged backend, vendor, original dependency/deployment files | Confirmed by Git comparison |
| `git diff --check` | Passed |
| Real native AR / VR hardware | Not tested |

The first rendered playback check exposed use of the original frame clamp, which made imported virtual time too slow under headless software rendering. Imported playback now uses elapsed time from the same existing clock and fixed substeps; the original timing remains unchanged. Both dynamic desktop/camera cases passed again, and passed in the full regression run.

The final full browser run passed seven cases, including both dynamic cases, original mode and JSON transfer. Its last three Intelligence checks received connection-refused errors because local services on 8001/5174 had gone offline. Both services were restarted using their existing environments; all three affected checks passed on rerun. No product check was disabled and no service failure was reported as a pass. These are separate verification runs, not a claim that the interrupted full invocation exited successfully.

The original simulator remained running on port 8000. At delivery the Intelligence frontend/backend were restarted on 5174/8001. No production n8n request, merge, push or deployment was made. Existing environment files and secrets were not changed.

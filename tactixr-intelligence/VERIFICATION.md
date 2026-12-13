# Phase 2 delivery and verification

Verified locally on 13 December 2026. Branch: `feature/tactixr-intelligence`.

## Delivered

- Standalone React 19 / TypeScript / Vite application, Tailwind CSS, Lucide icons and Recharts. Dark football dashboard, responsive sidebar, overview empty states and real session KPIs. Results charts are lazy-loaded.
- Independent FastAPI / Pydantic / HTTPX backend. No imports from, or source changes to, the original application.
- Authenticated n8n multipart integration using the supplied production webhook and backend-only API key. No workflow modification. Image decoding, upload limits, timeouts, authentication/rate-limit/service failures and invalid response handling.
- Original extraction JSON retained separately from the editable board. Manual review flags do not cause successful extraction to be rejected.
- SVG player/ball editing, selection, team/role/ID correction, optional defending keeper identification, corner taker identification, add/remove, reset and JSON exports.
- Backend recalculated validation, four-direction coordinate adapter and manually confirmed approximate crop reference mapping. Out-of-image corner taker positions remain intact in source data and use the engine's flag representation only when adapted.
- Real HTTP client for the unchanged original `POST /analyze` contract. Offline engine errors leave extraction/editor usable. No analysis algorithm duplication.
- Results dashboard with actual engine threat/free-space/open-lane metrics, attacker separation, original/scenario B positioning, suggested runs, engine heatmap, lane table and existing rule-based recommendation. Scores explicitly labeled heuristic.
- Independent frontend/backend configuration examples, startup commands, dependency manifests/lockfile and nested Render Blueprint. No deployment performed.
- AI Insights and XR Simulation marked Soon and disabled. No fake reports, probability estimates, historical statistics or XR transfer.

## Tests and build

| Check | Result |
| --- | --- |
| Original application baseline | Passed before implementation: homepage, health, app/CSS/Three.js/XR assets, manual `/analyze` request |
| Existing test/build discovery | No original automated suite or frontend build manifest found |
| Intelligence backend Pytest | **33 passed** |
| Frontend Vitest | **3 passed** |
| Production TypeScript + Vite build | **Passed**, no chunk-size warning after lazy-loading results |
| Playwright / headless Microsoft Edge | **3 passed** |
| npm dependency audit | **0 vulnerabilities** reported after patched test-runner installation |
| Tracked original-file diff against HEAD | **Empty** |
| `git diff --check` | Passed |

Backend cases cover image extraction, missing/invalid/mismatched/oversized images, multipart size limit, invalid colour/direction, n8n authentication and rate-limit failures, timeout, invalid JSON/provider failure, missing credentials, review-required extraction, source preservation, player assignments/counts/IDs, negative corner-taker coordinate, optional keeper, absent ball, unsupported scenario, crop calibration, all four direction mappings, edited validation, engine request contract, unavailable engine and origin-specific CORS.

Frontend unit tests verify that source detections remain unchanged, review resets after corrections, calibration is never automatically inferred and new IDs do not collide.

Browser checks use mocked extraction data with the production response shape; they do not call the production n8n workflow. Validation and analysis requests use the actual running Intelligence backend, and analysis calls the actual original TactiXR backend over HTTP. They exercise:

1. Original homepage/health/static/XR assets and manual tactical API regression checks.
2. Image upload, extraction, workspace rendering, goalkeeper correction, confirmation/calibration gating, real analysis results, review invalidation after edits, reset, marker dragging, adding/removing a player, mobile width and absence of uncaught browser errors.
3. Actionable extraction error, retry availability and disabled future features.

Desktop and 390 px mobile screenshots were generated and visually inspected. Screenshots use synthetic test data, not a production extraction. Local artifacts live in ignored `frontend/test-results/`.

One backend test dependency emits a non-failing AnyIO `BlockingPortal` deprecation warning. Browser tools emit a non-failing colour-environment warning. Neither prevented checks from passing.

## Separation / Git evidence

The following command returned exit code 0 with no output:

```powershell
git diff --exit-code HEAD -- . ':!tactixr-intelligence'
```

All **41 new deliverable files** are inside `tactixr-intelligence/`; the source tree is listed in `README.md`. Existing source files modified: **zero**. Existing dependency files modified: **zero**. Existing deployment files modified: **zero**. Therefore no existing-file modification required approval.

`git status --short` shows the new directory as untracked. An unrelated untracked `.vscode/` directory appeared during the session and was left untouched. No files were staged, committed, pushed, merged or deployed.

Backend `.env`, frontend `.env`, virtual environments, dependencies, build outputs, caches, browser artifacts and logs are ignored. The local `.env` files were copied from the independent examples; no real API key was written.

## Running services at delivery

| Service | Local address |
| --- | --- |
| Intelligence frontend | http://localhost:5174 |
| Intelligence backend / docs | http://localhost:8001/docs |
| Original tactical API used for verification | http://localhost:8000 |

These are development processes, not deployed services. Separate Windows PowerShell install/start/restart commands and configuration variables are documented in `README.md`.

## Remaining limitations and required setup

- **Live n8n extraction is not verified.** Add the actual `N8N_BOARD_VISION_API_KEY` to `backend/.env`, restart the backend, then upload a real board. No production request was made without a credential. Credential presence in the status bar is configuration status, not proof of a successful live extraction.
- The editor/analysis path has been tested with synthetic extracted positions and the real tactical engine. Production extraction accuracy and the complete workflow's response compatibility require the credential-enabled test above.
- Approximate reference calibration assumes a straight-on rectangular, goal-centred pitch section. No automatic landmark detection or perspective rectification. Do not interpret approximate distances as verified metric measurements.
- The original engine is limited to attacking corners and a half-pitch. It ignores arbitrary ball origins and uses a corner flag. Imported full-pitch/open-play tactics cannot be analyzed by this integration.
- A goalkeeper is optional in the original contract; absence is warned about rather than blocked. No attacker goalkeeper is invented.
- Browser-memory sessions are not persistent; export JSON before refreshing. No authentication/database/admin system is added in this MVP.
- Original 3D/XR source and assets are unchanged and served successfully. Actual immersive rendering, phone camera behavior, XR hardware and AR surface placement were not tested or extended.
- Original XR frontend has no supported external tactic-import mechanism. XR transfer needs a separately authorized integration contract. AI coaching reports need a separate future implementation.
- Render deployment is prepared, not executed. The nested Blueprint needs the deployed backend/frontend origins, original engine URL and n8n key entered in Render.

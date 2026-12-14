# TactiXR Intelligence

**Every move matters.** Independent tactical-board import, human correction and football analytics.

Deployment: [current monorepo Render setup, independent XR preview, exact dashboard steps and verification](DEPLOY_RENDER.md). This supersedes historical deployment instructions below; keep Samia's existing production service unchanged.

AI Insights is now implemented: [configuration, API contracts, verification, startup and demonstration](AI_INSIGHTS.md). This supersedes the historical reserved AI entry below. Production AI verification remains pending local credential confirmation.

Phase 4 now adds a working **XR Simulation** JSON export page and a confirmed file importer in the original simulator. See [AR integration setup, demo, testing and rollback](integration/README.md). Historical Phase 2 limitations below describe the original delivery; the Phase 4 report supersedes the statements that XR transfer is unavailable. QR sessions and imported animations remain deferred.

Dynamic imported Play Kick is now implemented: [current playback instructions, deterministic rules, tests and limitations](integration/DYNAMIC.md). This supersedes the historical static-only animation limitation above. Automatic QR sessions remain deferred.

This application lives entirely in `tactixr-intelligence/`. The original TactiXR source, dependencies, UI, analysis algorithms and Render Blueprint are untouched. Branch: `feature/tactixr-intelligence`. Nothing is pushed or deployed automatically.

## Architecture

```text
React / TypeScript / Vite frontend :5174
                   |
                   v
FastAPI Intelligence backend :8001
     |                            |
     v                            v
n8n authenticated webhook    Original TactiXR POST /analyze :8000
```

No Python imports from the original app, copied analysis algorithms, shared dependency environments or new XR engine. No database. Session data lives in browser memory and is lost on refresh; export original and reviewed JSON before closing.

## Windows PowerShell startup

Run these commands from the repository root. Python 3.12 and Node 22.12+ are recommended. Avoid selecting Python's Microsoft Store stub if it cannot launch; the `uv` alternative below selects the installed interpreter.

### 1. Intelligence backend — terminal 1

```powershell
Set-Location .\tactixr-intelligence\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
Copy-Item .env.example .env
notepad .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8001
```

Only copy `.env.example` once; preserve your existing `.env` on later starts. Set `N8N_BOARD_VISION_API_KEY` to the actual webhook Header Authentication credential in this local file. Do not put it in chat, frontend files, or Git.

If using `uv`, replace the environment/install steps with:

```powershell
uv venv --python 3.12 .venv
uv pip install --python .venv/Scripts/python.exe -r requirements-dev.txt
```

Backend docs: http://localhost:8001/docs. Health: http://localhost:8001/health.

### 2. Intelligence frontend — terminal 2

```powershell
Set-Location .\tactixr-intelligence\frontend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Open **http://localhost:5174**. Use this exact origin; CORS deliberately permits only the configured frontend origin. Frontend reads `VITE_INTELLIGENCE_API_URL` at startup/build time. Restart Vite after changing it.

### 3. Original analysis service — terminal 3 (optional until analysis)

From the repository root, use the original app's existing environment and startup command:

```powershell
python main.py
```

This service remains at http://localhost:8000. It is not required for extraction, editor or validation. Alternatively set the backend engine URL to an existing deployed TactiXR service. No public engine deployment URL is assumed.

## Configuration

Backend `.env` (loaded relative to the backend directory, independent of shell cwd):

| Variable | Default / meaning |
| --- | --- |
| `N8N_BOARD_VISION_URL` | Supplied production webhook in `.env.example` |
| `N8N_BOARD_VISION_API_KEY` | Required for live extraction; secret, backend only |
| `N8N_BOARD_VISION_TIMEOUT_SECONDS` | 90 |
| `TACTIXR_ENGINE_BASE_URL` | `http://localhost:8000`, without `/analyze` |
| `TACTIXR_ENGINE_TIMEOUT_SECONDS` | 60 |
| `FRONTEND_ORIGIN` | `http://localhost:5174`, exact origin without trailing slash |

Frontend `.env`: `VITE_INTELLIGENCE_API_URL=http://localhost:8001`. This is public build configuration; never add secrets to a `VITE_` variable.

## Local walkthrough

1. Open Overview, then Import Tactical Board. Choose a PNG, JPEG or WebP (10 MB / 30 megapixels maximum), attacking colour, and direction. Server decodes the image before forwarding; filenames are replaced with a safe generic filename.
2. Extract Tactic forwards multipart `image`, `attacking_team_color`, `attacking_direction` through the backend with the server-only `X-API-Key`. The workflow is not modified.
3. Review the original image alongside the pitch. A successful extraction with `requires_review=true` and `analysis_ready=false` opens normally. Original JSON and extraction warnings remain separate from the editable state.
4. Drag markers, move the ball, select players, change IDs/teams/roles, identify the goalkeeper and corner taker, or add/remove detections. An unassigned new player requires manual assignment. Reset restores a fresh extraction copy.
5. Calibrate: select direction, specify a normalized image rectangle and real width/depth. The selected rectangle must represent a symmetric section centred on the attacked goal; the goal line is its top/bottom/left/right edge according to attacking direction. A half-pitch preset is 68 × 52.5 m; a penalty-area preset is 40.32 × 16.5 m. Presets set dimensions only; they do NOT infer what a cropped photo contains. Enter rectangle bounds using visible landmarks in your image.
6. Confirm the approximate calibration and reviewed tactic. The backend revalidates independently; a checkbox cannot bypass errors. Editing invalidates prior results and human confirmation; calibration edits also invalidate calibration confirmation.
7. Analyze Confirmed Tactic calls the original engine over HTTP. Inspect threat, box free space, open lanes, separation chart, suggested runs, heatmap and scenario B. These are real engine metrics, not goal probabilities. Missing/unavailable engine errors preserve the editor state.
8. Export original JSON and reviewed JSON before leaving. AI Insights and XR Simulation are disabled and marked Soon.

## Coordinate contract and limitations

The supplied extraction coordinates are normalized to the image (top-left origin). The editor schematic keeps that convention; its decorative pitch lines are not automatic image calibration. For perspective photographs, use a straightened/cropped source externally: no perspective rectification or OpenCV pipeline is implemented.

For a calibrated rectangle, let `u=(x-x_min)/(x_max-x_min)` and `v=(y-y_min)/(y_max-y_min)`. Mapping to the original engine is:

| Attacking direction | Engine x | Engine z |
| --- | --- | --- |
| Top | `(u-0.5)*width_m` | `v*depth_m` |
| Bottom | `(0.5-u)*width_m` | `(1-v)*depth_m` |
| Left | `(0.5-v)*width_m` | `u*depth_m` |
| Right | `(v-0.5)*width_m` | `(1-u)*depth_m` |

The engine accepts `x ∈ [-34,34]`, `z ∈ [0,52.5]`, 1–11 attackers and up to 11 defenders. `TAKER` is excluded from receiving attackers; `GK` activates keeper effects. The adapter requires at least one receiver, exactly one attacking taker, unique IDs, assigned teams, valid coordinates, ball confirmation and calibration. The original engine does not require a keeper, so missing defending keeper is an explicit warning. No attacking keeper is required. No missing players are invented.

A taker up to 0.15 normalized units outside the image is preserved in original/edited data, then represented at `(±34,0)` in the engine request. The side is derived from the taker's calibrated lateral position. The engine assumes delivery starts at that flag and does not accept arbitrary ball origins; this limitation is shown before analysis. Ball marker edits are retained but not forwarded as a fictitious engine field.

Only attacking corners are supported by the engine integration. Unknown scenarios can be reviewed but cannot be analyzed. Approximate calibration is never described as verified measurement. Results show the original engine's heuristic recommendation, not a new generative AI report.

## API

| Endpoint | Purpose |
| --- | --- |
| `GET /health` | Independent backend liveness |
| `GET /api/status` | Engine health probe; extraction credential configuration (not live verification) |
| `POST /api/board-vision/extract` | Multipart image extraction; returns `original` plus validated `extraction` |
| `POST /api/board-vision/validate` | Recalculate current state counts and blocking/warning/information issues |
| `POST /api/board-vision/analyze` | Revalidate, adapt and call the existing engine; return engine request, response and calibration |

Upload requests are bounded to 12 MB before multipart parsing; individual images are limited to 10 MB. Redirects are not followed when sending credentials. Upstream authentication, timeouts, rate limiting, invalid JSON and service errors become actionable errors without raw upstream bodies or secrets. This MVP has no user authentication, persistent image storage or administrative layer.

## Checks

```powershell
# In backend/
.\.venv\Scripts\python.exe -m pytest -q
# In frontend/
npm.cmd test
npm.cmd run build
# Start the three local services first; browser tests mock extraction only.
$env:E2E_BROWSER_CHANNEL = "msedge"
npm.cmd run test:e2e
```

Backend tests use mocked HTTP responses and exercise extraction, image validation, credential errors, timeouts, invalid JSON, manual review, team assignments, negative taker coordinates, optional keeper, crop calibration, four rotations, edited validation, request conversion, unsupported scenarios and offline engine behavior. Frontend tests exercise immutable extraction copies and review invalidation.

Live n8n verification requires your credential and a real board image; mocked tests do not establish production extraction quality. XR hardware is not tested by these checks. See `VERIFICATION.md` for the completed verification report.

## Independent Render deployment

Do not select the repository-root Blueprint, which belongs to the original app. Create a new Blueprint with path **`tactixr-intelligence/render.yaml`**, or create the two services manually:

| Setting | Backend web service | Frontend static site |
| --- | --- | --- |
| Root directory | `tactixr-intelligence/backend` | `tactixr-intelligence/frontend` |
| Build | `python -m pip install -r requirements.txt` | `npm ci && npm run build` |
| Start | `python -m uvicorn app.main:app --host 0.0.0.0 --port $PORT` | Static publish directory: `dist` |
| Health check | `/health` | Not applicable |

Set the backend API key and existing deployed engine base URL in Render. Set frontend `VITE_INTELLIGENCE_API_URL` to the new backend HTTPS URL and rebuild. Set backend `FRONTEND_ORIGIN` to the new frontend HTTPS origin and restart. Both URLs must be HTTPS in production. The frontend uses internal views rather than browser history routes, so no SPA rewrite is required. The nested Blueprint contains no changes to the original service.

No deployment has been performed. Deploying Intelligence does not rebuild the original frontend.

## Future integration

AI Insights is reserved for a separate coaching report service consuming confirmed positions and engine metrics. XR Simulation needs a supported import endpoint or documented state-transfer contract in the original app. Inspection found no external tactic-import mechanism in the original XR frontend; no automatic XR transfer is claimed.

## Source layout

```text
tactixr-intelligence/
  .gitignore
  README.md
  VERIFICATION.md
  render.yaml
  backend/
    .env.example
    .python-version
    requirements.txt
    requirements-dev.txt
    pytest.ini
    app/
      __init__.py
      config.py
      schemas.py
      main.py
      services/
        __init__.py
        n8n_client.py
        coordinate_adapter.py
        tactical_engine_client.py
        validation.py
        upload_limits.py
      tests/
        __init__.py
        conftest.py
        test_board_vision.py
        test_upload_limits.py
  frontend/
    .env.example
    package.json
    package-lock.json
    tsconfig.json
    vite.config.ts
    index.html
    playwright.config.ts
    vitest.config.ts
    e2e/
      workflow.spec.ts
    src/
      main.tsx
      App.tsx
      api.ts
      types.ts
      state.ts
      state.test.ts
      styles.css
      components/
        Pitch.tsx
        Results.tsx
```

Technology setup references: [Vite](https://vite.dev/guide/), [Tailwind Vite integration](https://tailwindcss.com/docs/installation/using-vite), [FastAPI file uploads](https://fastapi.tiangolo.com/tutorial/request-files/).

# Render deployment — same repository, independent services

## Readiness and protection

Prepared locally on `feature/tactixr-ar-integration` in `https://github.com/samia-fi/tactiXR.git`. No repository was created and no files were moved. No commit, push, remote configuration change or deployment was performed. Only this agent is active. The existing AI Insights and Dynamic Play Kick work remains in the working tree and must be included in the deployment commit.

Samia's root `render.yaml`, engine, requirements, simulator sources and existing production service were not changed by this deployment-preparation task. Earlier integration changes in `static/` were preserved. Do **not** apply the root Blueprint or reconnect the existing production service to the integration branch.

Public service checked: `https://tactixr.onrender.com`. `/health` returned 200 and the page returned 200, but the page has no tactic-import marker; `/static/tactical-import.js` and `/static/imported-tactical-simulation.js` returned 404. The current deployed build does **not** contain this integration. Use the separate XR preview below for imported tactics and Dynamic Play Kick. This check made only read-only HTTP requests.

## Exact service settings

All three services use the **same repository**, branch **feature/tactixr-ar-integration**. Choose the **Free** instance type for web services. Do not provision paid resources. Keep automatic deployment **Off** during competition preparation; deploy the reviewed commit manually. The filters below are ready if automatic deployments are enabled later.

| Setting | XR + engine integration preview | Intelligence backend | Intelligence frontend |
|---|---|---|---|
| New service name | `tactixr-xr-integration-preview` | `tactixr-intelligence-api` | `tactixr-intelligence` |
| Service type | Web Service | Web Service | Static Site |
| Runtime | Python | Python | Static |
| Root Directory | leave blank (repository root) | `tactixr-intelligence/backend` | `tactixr-intelligence/frontend` |
| Build | `python -m pip install -r requirements.txt` | `pip install -r requirements.txt` | `npm ci && npm run build` |
| Start | `python -m uvicorn main:app --host 0.0.0.0 --port $PORT` | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` | none |
| Publish Directory | none | none | `dist` |
| Health Check Path | `/health` | `/health` | none |
| Blueprint | `tactixr-intelligence/render-xr-preview.yaml` | `tactixr-intelligence/render.yaml` | same nested Blueprint |

Python 3.12 is declared by existing `.python-version` files. Frontend `NODE_VERSION=22` uses the latest Node 22 release, satisfying the package's >=22.12 requirement. Use the existing npm lockfile; do not omit dev dependencies because TypeScript/Vite build tools are needed.

The frontend uses internal React views, **not history URL routes**. It serves `/`; navigation and refresh at `/` work without a wildcard rewrite. A refresh resets the in-memory tactic/report. There are no supported `/ai-insights` or `/xr-simulation` routes to configure.

## Backend environment — Render only, never frontend

| Key | Value |
|---|---|
| `N8N_BOARD_VISION_URL` | `https://bakkalifirdaous.app.n8n.cloud/webhook/tactixr/analyze-board` |
| `N8N_BOARD_VISION_API_KEY` | enter the vision workflow's actual secret directly in Render |
| `N8N_BOARD_VISION_TIMEOUT_SECONDS` | `90` |
| `N8N_AI_INSIGHTS_URL` | `https://bakkalifirdaous.app.n8n.cloud/webhook/tactixr/ai-insights` |
| `N8N_AI_INSIGHTS_API_KEY` | enter the AI workflow's actual secret directly in Render |
| `N8N_AI_INSIGHTS_TIMEOUT_SECONDS` | `90` |
| `TACTIXR_ENGINE_BASE_URL` | actual public HTTPS **preview** URL, without `/analyze` or `/api` |
| `TACTIXR_ENGINE_TIMEOUT_SECONDS` | `60` |
| `FRONTEND_ORIGIN` | actual public HTTPS frontend origin, **no trailing slash or path** |
| `PYTHONUNBUFFERED` | `1` |

The two workflow credentials are independent; configure each manually. Local `.env` files are ignored by Git and are not uploaded by Render. Do not paste them into source. `PORT` is supplied by Render; do not fix it to 8000/8001.

## Frontend environment — public build inputs

```env
NODE_VERSION=22
VITE_INTELLIGENCE_API_URL=<actual backend HTTPS origin, with no /api suffix>
VITE_TACTIXR_SIMULATOR_URL=<actual XR integration preview HTTPS URL>
```

The API client already appends `/api/...`. Both values are embedded in `dist` at build time; after changing either variable, **rebuild/redeploy the static site**. Never put an API key in a `VITE_` variable. On Render, the build now rejects missing/non-HTTPS/local service URLs and an API URL with a path/query/fragment or embedded credentials. Local development keeps its existing localhost defaults.

## Fastest dashboard procedure: create services manually in order

1. Before any push, open Samia's existing production service **Settings** read-only and check its linked branch and automatic deployment setting. A push must not trigger her production. If it watches the integration branch, pause and obtain her approval before changing that setting or pushing; the prepared files do not change it.
2. Review and publish the complete integration commit using the commands below, only after remote-push approval. Render cannot deploy uncommitted local changes.
3. In Render click **New → Web Service**, connect `samia-fi/tactiXR`, and select `feature/tactixr-ar-integration`. Use the XR preview column above, a distinct new name, Free, and Auto-Deploy Off. Add `PYTHONUNBUFFERED=1`. Create this **new** service. Copy its actual HTTPS URL after deployment; verify `/health` and Import Tactic. Do not use Samia's old service for imported playback.
4. Click **New → Web Service** again, same repo/branch, and use the backend column. Add all backend variables above. Set `TACTIXR_ENGINE_BASE_URL` to the actual preview URL. If the frontend URL is not yet assigned, temporarily use `FRONTEND_ORIGIN=https://example.invalid`; this deliberately allows no real frontend and is replaced in step 6. Create the backend, then copy its actual HTTPS URL. Check `/health`.
5. Click **New → Static Site**, same repo/branch, and use the frontend column. Set the three frontend variables using the actual backend and preview URLs. Choose Auto-Deploy Off. Create the site and copy its actual HTTPS URL.
6. In **backend → Environment**, replace `FRONTEND_ORIGIN` with the exact assigned frontend origin, without a trailing slash. Save and redeploy/restart the **Intelligence backend only** so settings/CORS reload. Refresh the frontend. Settings should show the configured API and backend connectivity.
7. Under each **new** service's **Settings → Build Filters**, add the included and ignored paths from its prepared YAML. These are repository-relative, even when Root Directory is set. Leave Samia's production filters unchanged.
8. Complete the production smoke checklist below before the demonstration. When deploying later commits, select **Manual Deploy → Deploy latest commit** on the affected new service; retain the known-good commit for rollback.

### Blueprint alternative

Render supports custom Blueprint paths. For the preview: **New → Blueprint**, same repo, integration branch, **Blueprint Path** `tactixr-intelligence/render-xr-preview.yaml`. For Intelligence, use a separate **New → Blueprint** with path `tactixr-intelligence/render.yaml`. Never accept the default root `render.yaml` for this task. Review that only the intended new services are listed and all web plans are Free before deploying. Do not attach/update any existing production service.

Use the actual assigned URLs for the `sync: false` values. If URLs are not known before creation, prefer the manual ordered procedure above; it avoids cross-service URL setup ambiguity. If service names already exist, inspect ownership/purpose before creating a Blueprint that could manage them. For an **existing** Intelligence Blueprint, new `sync: false` variables must be added manually in each service's Environment tab; Blueprint updates do not prompt for them again. In particular add the AI key and simulator URL.

Blueprint auto-sync is separate from per-service automatic deployment. Leave Blueprint auto-sync disabled during the demonstration if offered. The prepared service filters isolate backend/frontend/root preview changes, but do not prevent Blueprint configuration syncs from applying changes.

## Git snapshot and push — prepared, not executed

No local commit was made. All completed integration files must be staged, including the currently untracked AI and XR files. No other agent is active. Review the entire diff before staging and verify the branch:

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR'
git branch --show-current
git status --short
git diff --check
git diff --stat
git diff -- static/app.js static/index.html
# Only after reviewing all completed work:
git add -- tactixr-intelligence static/app.js static/index.html static/imported-tactical-simulation.js static/tactical-contract.js static/tactical-import.css static/tactical-import.js
git diff --cached --stat
git diff --cached
git diff --cached --name-only -- '*.env' '*.env.*'
# The previous command must show examples only, never real .env files.
git commit -m "Prepare independent TactiXR Intelligence and XR preview deployment"
# Only after remote-push approval and confirming Samia's service will not auto-deploy:
git push -u origin feature/tactixr-ar-integration
```

Do not push `main`, force-push, merge, reset or discard existing changes. No secret values are supplied by the Blueprint.

## Verification results

- Both nested Blueprints passed `check-jsonschema` against `https://render.com/schema/render.yaml.json` using temporary validation tools; no dependency was added to the application.
- Clean `npm ci --no-audit --no-fund` completed using the existing lockfile. Windows initially held a native module through the running Vite server; stopping only that verified process released the lock, and the local dev server was restored. Render runs in a clean Linux environment.
- TypeScript and Vite production build passed using HTTPS **example test domains**. No test domain is a deployed service. Headless Edge verified that the built bundle requests `https://intelligence-api.example.com/api/status`, embeds the HTTPS simulator URL, navigates across views and refreshes at `/` successfully. The remaining localhost text in the simulator chunk is a local-development help message, not the configured request target.
- Negative Render build checks passed: localhost API and an erroneous `/api` suffix are rejected before generating assets.
- Backend: **81 tests passed**. Frontend: **10 unit tests passed**. Existing AR lifecycle: **4 passed**; imported simulation controller: **19 passed**. Browser workflow/AI/XR regression suites: **12 passed**, plus **2 Dynamic Play Kick browser tests passed** (14 browser tests total). AI requests were mocked.
- Fresh FastAPI imports/health returned 200. Production-origin OPTIONS preflight returned 200 for extraction, analysis and AI endpoints; unrelated origins returned 400 with no allow-origin header. No wildcard CORS was introduced; set the current frontend origin per environment.
- The production Uvicorn command started successfully on a temporary dynamic port and served `/health` and the HTTPS-origin AI preflight with HTTP 200. Temporary verification servers were removed; existing local services on 8000, 8001 and 5174 remain available. A credential scan of all tracked and untracked nonignored files passed without printing secrets; real `.env` files remain ignored.
- Live AI verification, live production image extraction, newly deployed service connectivity, and physical-device AR remain **not performed**. No new production URLs exist yet. The old public simulator was inspected read-only, as recorded above.

## Production smoke test and competition demo

Use the **actual** three public URLs copied from Render. Do not substitute guessed service names/domains.

1. Open preview `/health`, then backend `/health` and `/api/status`. Status can show credential configuration; that alone does not prove a successful n8n call. Check the browser has no CORS or mixed-content errors.
2. Open the frontend; import a real tactical board image and execute vision extraction once. Review player identifiers, teams and roles, confirm calibration and review, then Analyze.
3. Verify real Original/Optimized results, then generate AI Insights once. Allow more than 30 seconds; verify all returned sections and export the actual report. If it fails, retain results/XR access and use only a deliberate manual retry after checking n8n executions.
4. Open XR Simulation, export the tactical JSON, and open the **new preview simulator**. Import the file, inspect/confirm the roster, switch Original/Optimized, and test imported Play Kick, pause, reset and replay. This remains a JSON download/import flow, not automatic transfer or QR-based tactic sessions.
5. Open the preview HTTPS URL on a compatible physical Android/Chrome device with WebXR support, grant camera permission, start AR, find a surface and place the pitch. If unavailable, demonstrate the existing 3D/camera fallback and label it accurately. iOS/browser/device support must be tested on the actual device; do not claim WebXR or surface placement passed from desktop tests.

Free Render web services sleep after 15 idle minutes and can take about a minute to wake. Shortly before the demo, manually visit the preview `/health`, wait for 200, then visit backend `/health` and `/api/status`, wait for readiness, and open the frontend. Do not add artificial keep-alive traffic. Cold starts can exceed the engine's 60-second timeout; warm the engine first and manually retry after it is ready.

AI Insights keeps its backend 90-second total deadline and frontend 210-second allowance, without automatic retries. Render documents long HTTP response support, so no 30-second application timeout was added. n8n, device connectivity or additional proxies can still fail; production testing remains required. No paid plan is provisioned or required by these files, and no hosting entitlement/quota is assumed.

## Changed files in this deployment task

Modified: `tactixr-intelligence/render.yaml`, `tactixr-intelligence/frontend/vite.config.ts`, `tactixr-intelligence/frontend/.env.example`, `tactixr-intelligence/README.md`. Created: `tactixr-intelligence/render-xr-preview.yaml` and this report. All other AI/XR working-tree changes predate this task and were preserved. Root production files and configuration remain unchanged.

## Render references checked

- [Blueprint setup and custom paths](https://render.com/docs/infrastructure-as-code)
- [Blueprint schema, variables and deployment controls](https://render.com/docs/blueprint-spec)
- [Monorepo root directories and repository-relative filters](https://render.com/docs/monorepo-support)
- [Default environment variables, including RENDER](https://render.com/docs/environment-variables)
- [Node version selection](https://render.com/docs/node-version) and [Python version selection](https://render.com/docs/python-version)
- [Free-service idle behavior](https://render.com/docs/free)
- [Render HTTP timeout explanation](https://render.com/articles/why-does-my-render-app-time-out-after-30-seconds)

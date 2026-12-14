# AI Insights integration delivery

All changes in this phase are inside `tactixr-intelligence/`. The existing engine, original application, XR implementation, deployment configuration and n8n workflows are unchanged. No push, merge or deployment was performed.

## Configuration and startup

Add these settings to **backend/.env**, preserving its existing values:

```env
N8N_AI_INSIGHTS_URL=https://bakkalifirdaous.app.n8n.cloud/webhook/tactixr/ai-insights
N8N_AI_INSIGHTS_API_KEY=<configure locally>
N8N_AI_INSIGHTS_TIMEOUT_SECONDS=90
```

The AI key is separate from the vision key. It is read only on the backend. Restart the backend after changing `.env`; Vite does not load backend secrets. Configuration status means credential presence, not verified reachability. Health/status calls never invoke AI.

From the repository root, use three separate PowerShell terminals. Stop an existing foreground service with **Ctrl+C** before restarting it on the same port. These commands assume the existing Python environments and frontend dependencies are installed.

```powershell
# Terminal 1: original external engine (only if it is not already running)
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR'
python -m uvicorn main:app --host 0.0.0.0 --port 8000
```

```powershell
# Terminal 2: Intelligence backend
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\backend'
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8001
```

```powershell
# Terminal 3: Intelligence frontend
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\frontend'
npm.cmd run dev
```

Open `http://localhost:5174`. Existing frontend API URL and backend engine URL/CORS configuration remain applicable.

## API and exact contracts

`POST /api/ai-insights` forwards JSON asynchronously to the configured HTTPS webhook with `X-API-Key`. The browser receives no webhook credential. The complete successful `/api/board-vision/analyze` response is captured, without rebuilding metrics from UI values, and extended with:

```typescript
type Request = {
  analysis_id: string; // UUID for this exact confirmed snapshot
  language: 'en' | 'fr'; // defaults to en
  engine_request: { attackers: EnginePlayer[]; defenders: EnginePlayer[]; corner: 'left' | 'right' };
  analysis: Record<string, Json>; // full original engine response, including scenario_b, runs, delivery and heatmap when supplied
  validation: { analysis_ready: boolean; counts: Record<string, number>; issues: Issue[] };
  calibration: { confirmed: boolean; x_min: number; y_min: number; x_max: number; y_max: number; width_m: number; depth_m: number; method: 'approximate_reference' };
};
type EnginePlayer = { id: string; x: number; z: number; role: string };
type Issue = { severity: 'info' | 'warning' | 'error'; code: string; message: string };
type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type Evidence = { metric: string; value: Json; source_path: string };
type Finding = { title: string; explanation: string; evidence: Evidence[] };
type Report = {
  status: 'success'; analysis_id: string; language: 'en' | 'fr';
  insights: {
    tactical_summary: string;
    strengths: Finding[]; weaknesses: Finding[];
    optimization_comparison: { available: boolean; summary: string; improvements: string[]; trade_offs: string[] };
    recommendations: { priority: 'high' | 'medium' | 'low'; title: string; action: string; reason: string; player_ids: string[]; evidence: Evidence[]; type: 'ai_coaching_suggestion' }[];
    player_instructions: { player_id: string; instruction: string; tactical_purpose: string }[];
    training_plan: { title: string; objective: string; instructions: string }[];
    limitations: string[];
  };
  metadata: { generated_by: string; source: 'existing_tactical_engine'; score_type: 'heuristic'; generated_at: string };
};
```

The authoritative machine-readable schemas, including lengths and bounds, are exposed in backend `/docs` and `/openapi.json`; source: `backend/app/ai_insights/schemas.py`. All report sections are required; empty arrays are supported. A missing optimized scenario is supported with comparison unavailable. Timestamps require a timezone. Nonfinite numbers, extra report fields, invalid priorities, unknown players, mismatched IDs/languages, or evidence that does not resolve to the supplied snapshot are rejected. Evidence paths accept dotted names, numeric brackets, `$.` prefixes and JSON Pointers; paths are data lookups and are never evaluated as code.

Engine coordinates remain metres, x in [-34,34], z in [0,52.5], with the attacking goal at z=0 and corner flags at x=±34,z=0. Roles are `TAKER`, `GK` or the existing empty outfield role. No generated recommendation changes these coordinates or simulates a goal probability.

Errors use `{ "detail": { "code": "ai_...", "message": "safe description" } }`. Invalid requests/snapshots return 422; snapshot reuse or duplicate generation 409; request size limit 413; missing configuration, unavailable configuration or rate limits 503; upstream/authentication/output errors 502; generation timeout 504. No upstream credential-bearing body or traceback is forwarded.

## Dashboard and state

The activated sidebar entry uses `useAiInsights` in the existing App. Each valid analysis gets a UUID and a cloned complete snapshot. Tactical edits already clear App analysis; reports are immediately hidden when the ID/language no longer matches. A late result is discarded. Navigating between views preserves a valid report and in-flight request; page refresh does not persist it. Language changes require explicit generation. A failed regeneration can leave the previous valid report visible with its original timestamp and an error notice.

The page contains the summary, actual engine metric comparison, strengths/weaknesses, expandable scalar/object/array evidence, original/optimized pitch previews with selection highlighting, prioritized coaching suggestions, actual roster colors, player instructions, training exercises and limitations. Empty sections stay empty. Generated prose is React text, never raw HTML. Actions copy the summary, export the validated report, and navigate to existing results/XR views without altering simulation data.

Backend and frontend both prevent overlapping duplicate requests. Backend protection is worker-local, with at most 256 snapshot fingerprints retained for 30 minutes; it is not distributed rate limiting or proof that submitted metrics originated on the server. Evidence checking establishes consistency against submitted data, not real-world predictive accuracy. There is no database or automatic retry.

The backend enforces a total asynchronous generation deadline (default 90 seconds, configurable up to 180). The frontend allows 210 seconds. Request/report size is limited to 1 MiB. Production hosting, reverse proxies and client connectivity must permit the selected duration; a shorter infrastructure timeout can still interrupt the response. This phase does not alter deployment configuration or verify provider timeout guarantees. Retrying manually after a connection timeout may incur another workflow execution.

## Changed files

Created: `backend/app/ai_insights/{__init__,schemas,validation,client,router}.py`, `backend/app/tests/test_ai_insights.py`, `backend/scripts/smoke_ai_insights.py`, `frontend/src/features/ai-insights/{types.ts,api.ts,useAiInsights.ts,Evidence.tsx,AiInsightsPage.tsx,insights.css}`, `frontend/e2e/ai-insights.spec.ts`, and this document.

Updated: `backend/.env.example`, `backend/app/config.py`, `backend/app/main.py`, `backend/app/services/upload_limits.py`, `frontend/src/App.tsx`, `frontend/src/types.ts`, `frontend/e2e/workflow.spec.ts`, and the Intelligence README. Preexisting uncommitted XR work was preserved.

## Verification and demonstration

Mocked backend tests: **81 passed**, including existing endpoints and 48 new AI cases. AI browser tests: **4 passed**, covering empty state, disabled generation, loading, duplicate prevention, all sections, complex evidence, language, errors/manual retry, export, copy handling, XR navigation, navigation persistence, edit invalidation and late-response rejection. Existing workflow/simulation browser regressions: **8 passed**. Frontend unit tests: **10 passed**. AR lifecycle tests: **4 passed**; imported simulation controller tests: **19 passed**. TypeScript and Vite production build passed. AR checks use mocked capabilities; physical mobile surface placement was not tested in this phase.

Live AI smoke test: **not run; awaiting local credential setup confirmation**. Automated tests mock AI and do not spend AI credits. A dedicated one-attempt command is ready, using manually defined positions and fresh real engine analysis through the Intelligence API:

```powershell
Set-Location 'C:\Users\pc dell\Documents\GitHub\tactiXR\tactixr-intelligence\backend'
.\.venv\Scripts\python.exe scripts/smoke_ai_insights.py
```

Do not run this routinely: it makes one paid production workflow request, with no retries, and prints only validated status/counts. It exits before the AI call when the credential or engine analysis is unavailable.

Demo: import a board, extract it, review player IDs/teams/roles, confirm the calibration rectangle and review checkbox, then analyze. Open **AI Insights**, choose English/French and generate once. Navigate away while it loads and return. Expand evidence, select a player reference, copy/export the report, and open XR Simulation to use the existing simulation/export controls. Finally edit a player in Tactical Workspace: the old report must disappear until another confirmed analysis and explicit generation.

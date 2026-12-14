# AR integration baseline

- Integration branch: `feature/tactixr-ar-integration`.
- Original simulator commit at initial inspection: `9b9eec044d6a3011cb6c79b277db6600af0325b5`.
- Before source edits, the user committed the previously staged Intelligence application and `.vscode/settings.json` as `5a1516e877e9fb8c58b556e03b7d36be8b26088d`. This is the implementation/rollback baseline. Working tree was clean. No staged or user changes were discarded or rewritten.
- Original backend: HTTP service on port 8000. Intelligence backend/frontend: ports 8001/5174.
- Baseline: 33 backend tests, 3 frontend unit tests, 3 existing browser tests passed. TypeScript/Vite production build passed.
- Additional headless Edge baseline: original app starts while Intelligence requests are blocked; original 7-receiver/8-defender roster; manual canvas drag triggers real analysis; A/B switching; kick-animation startup; existing QR URL; no uncaught browser errors.
- Actual AR/VR hardware baseline was not tested. Source confirms existing native hit testing, reticle, placement/replacement, camera fallback, VR and controller handling.

Scope: isolated JSON interchange and static imported roster inside the existing scene. No backend/dependency/deployment changes to the original app. Imported animation and QR sessions are deferred.

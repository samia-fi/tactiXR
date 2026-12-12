# TactiXR

Football tactics app with a FastAPI backend and a Three.js frontend.

## Run locally

Use Python 3.12, preferably in a virtual environment:

```sh
python -m pip install -r requirements.txt
python main.py
```

Open http://localhost:8000. `HOST` defaults to `0.0.0.0` and `PORT`
defaults to `8000`. The app requires no secrets or database.

## Deploy to Render

1. Push this repository to GitHub.
2. In Render, create a **Blueprint**, connect the repository, and deploy.
   Render reads `render.yaml` from the repository root.
3. Open the service's HTTPS `onrender.com` URL.

For an existing service or manual setup, use these settings:

| Setting | Value |
| --- | --- |
| Service type | Web Service |
| Runtime | Python |
| Root directory | Repository root (leave blank) |
| Build command | `python -m pip install -r requirements.txt` |
| Start command | `python -m uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Health check path | `/health` |

`.python-version` selects Python 3.12 with its latest patch release. Remove any
existing `PYTHON_VERSION` override in Render if it selects a different version.
Render supplies `PORT`; no environment file is needed.

The same service serves `/`, `/static/*`, and `/analyze`. Three.js assets are
committed under `static/vendor`, so deployment does not need a frontend build
or runtime asset downloads. API documentation is available at `/docs`.

Use the public HTTPS URL for phone access and camera/XR features, subject to
browser and device support. The QR dialog shares the current page URL.

Deployment settings follow the [Render FastAPI guide](https://render.com/docs/deploy-fastapi)
and [Python version documentation](https://render.com/docs/python-version).

from typing import Annotated

import httpx
from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .config import Settings, get_settings
from .schemas import Direction, TacticalState
from .services import n8n_client, tactical_engine_client
from .services.coordinate_adapter import to_engine_request
from .services.validation import validate_state
from .services.upload_limits import UploadLimitMiddleware
from .ai_insights.router import router as ai_insights_router

app = FastAPI(title='TactiXR Intelligence', version='0.1.0')
app.add_middleware(UploadLimitMiddleware)
app.add_middleware(CORSMiddleware, allow_origins=[get_settings().frontend_origin], allow_methods=['GET', 'POST'], allow_headers=['Content-Type'])
app.include_router(ai_insights_router)
Config = Annotated[Settings, Depends(get_settings)]


@app.get('/health')
def health():
    return {'status': 'ok', 'service': 'TactiXR Intelligence'}


@app.get('/api/status')
async def status(settings: Config):
    engine = 'not_configured'
    if settings.tactixr_engine_base_url:
        try:
            async with httpx.AsyncClient(timeout=3) as client:
                response = await client.get(settings.tactixr_engine_base_url.rstrip('/') + '/health')
                engine = 'reachable' if response.is_success and response.json().get('status') == 'ok' else 'unavailable'
        except (httpx.RequestError, ValueError, AttributeError):
            engine = 'unavailable'
    return {'backend': 'reachable', 'engine': engine, 'extraction': 'configured' if settings.n8n_board_vision_api_key.get_secret_value() else 'not_configured', 'ai_insights': 'configured' if settings.n8n_ai_insights_api_key.get_secret_value() else 'not_configured'}


@app.post('/api/board-vision/extract')
async def extract(
    settings: Config,
    image: Annotated[UploadFile, File()],
    attacking_team_color: Annotated[str, Form(min_length=1, max_length=30)],
    attacking_direction: Annotated[Direction, Form()],
):
    color = attacking_team_color.strip().lower()
    if not color or not all(c.isalpha() or c in ' -#0123456789' for c in color):
        raise HTTPException(422, 'Choose a team color such as blue, red, yellow or white.')
    try:
        data = await image.read(n8n_client.MAX_IMAGE_BYTES + 1)
        mime = n8n_client.check_image(data, image.content_type)
    finally:
        await image.close()
    return await n8n_client.extract_board(data, mime, color, attacking_direction, settings)


@app.post('/api/board-vision/validate')
def validate(state: TacticalState):
    return validate_state(state)


@app.post('/api/board-vision/analyze')
async def analyze(state: TacticalState, settings: Config):
    validation = validate_state(state)
    if not validation.analysis_ready:
        raise HTTPException(422, detail=validation.model_dump())
    payload = to_engine_request(state)
    result = await tactical_engine_client.analyze_tactic(payload, settings)
    return {'engine_request': payload.model_dump(), 'analysis': result, 'validation': validation.model_dump(), 'calibration': state.calibration.model_dump()}

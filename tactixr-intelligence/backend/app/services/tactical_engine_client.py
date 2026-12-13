import httpx
from fastapi import HTTPException

from ..config import Settings
from ..schemas import EngineRequest


async def analyze_tactic(payload: EngineRequest, settings: Settings) -> dict:
    if not settings.tactixr_engine_base_url:
        raise HTTPException(503, 'Configure TACTIXR_ENGINE_BASE_URL. Your edited board remains available.')
    try:
        async with httpx.AsyncClient(timeout=settings.tactixr_engine_timeout_seconds, follow_redirects=False) as client:
            response = await client.post(settings.tactixr_engine_base_url.rstrip('/') + '/analyze', json=payload.model_dump())
    except httpx.TimeoutException:
        raise HTTPException(504, 'The tactical engine timed out. Your edited board remains available.') from None
    except httpx.RequestError:
        raise HTTPException(503, 'The tactical engine is unavailable. Start TactiXR on port 8000 or check its configured URL. Your edited board remains available.') from None
    if not response.is_success:
        raise HTTPException(502, f'The tactical engine rejected the request (HTTP {response.status_code}). Your edited board remains available.')
    try:
        result = response.json()
        for key in ('threat_score', 'free_space_score', 'open_lanes', 'lanes', 'heatmap', 'scenario_b', 'recommendation'):
            if key not in result:
                raise ValueError('Missing analysis field')
        return result
    except (ValueError, TypeError):
        raise HTTPException(502, 'The tactical engine returned an invalid analysis response.') from None

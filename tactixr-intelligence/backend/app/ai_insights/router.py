import hashlib
import json
import time
from collections import OrderedDict
from typing import Annotated

from fastapi import APIRouter, Depends
from fastapi.routing import APIRoute
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError

from ..config import Settings, get_settings
from .client import fail, generate
from .schemas import InsightsReport, InsightsRequest
from .validation import validate_snapshot

class InsightsRoute(APIRoute):
    def get_route_handler(self):
        original = super().get_route_handler()
        async def handle(request):
            try:
                return await original(request)
            except (RequestValidationError, RecursionError):
                fail(422, 'ai_invalid_request', 'Provide analysis_id, en/fr language, engine_request, analysis, validation and calibration for the current confirmed tactic.')
        return handle


router = APIRouter(prefix='/api', tags=['AI Insights'], route_class=InsightsRoute)
# Only IDs/fingerprints, never reports or tactical data. Worker-local protection.
bindings = OrderedDict()
active = set()


@router.post('/ai-insights', response_model=InsightsReport)
async def ai_insights(request: InsightsRequest, settings: Annotated[Settings, Depends(get_settings)]):
    try:
        ids = validate_snapshot(request)
    except (ValueError, ValidationError, TypeError, KeyError, IndexError, AttributeError):
        fail(422, 'ai_invalid_snapshot', 'Submit the complete current confirmed tactical analysis with matching players, metrics, validation and calibration.')
    snapshot = request.model_dump(exclude={'analysis_id', 'language'})
    fingerprint = hashlib.sha256(json.dumps(snapshot, sort_keys=True, separators=(',', ':'), allow_nan=False).encode()).hexdigest()
    now = time.monotonic()
    for key, (_, created) in list(bindings.items()):
        if now - created > 1800:
            bindings.pop(key, None)
    previous = bindings.get(request.analysis_id)
    if previous and previous[0] != fingerprint:
        fail(409, 'ai_snapshot_mismatch', 'This analysis reference belongs to another snapshot. Run analysis again to obtain a fresh reference.')
    key = (request.analysis_id, request.language)
    if key in active:
        fail(409, 'ai_generation_in_progress', 'Generation for this analysis and language is already in progress.')
    bindings[request.analysis_id] = (fingerprint, now)
    bindings.move_to_end(request.analysis_id)
    while len(bindings) > 256:
        bindings.popitem(last=False)
    active.add(key)
    try:
        return await generate(request, ids, settings)
    finally:
        active.discard(key)

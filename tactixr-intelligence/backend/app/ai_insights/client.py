import asyncio
import json
from urllib.parse import urlsplit

import httpx
from fastapi import HTTPException
from pydantic import ValidationError

from ..config import Settings
from .schemas import InsightsReport, InsightsRequest
from .validation import validate_report


def fail(status, code, message):
    raise HTTPException(status, detail={'code': code, 'message': message})


async def generate(request: InsightsRequest, ids: set[str], settings: Settings) -> InsightsReport:
    key = settings.n8n_ai_insights_api_key.get_secret_value()
    if not key:
        fail(503, 'ai_not_configured', 'Set N8N_AI_INSIGHTS_API_KEY in the Intelligence backend .env file and restart the backend.')
    try:
        url = urlsplit(settings.n8n_ai_insights_url)
        _ = url.port
        if url.scheme != 'https' or not url.hostname or any(c.isspace() for c in url.hostname) or url.username or url.password or url.query or url.fragment:
            raise ValueError()
    except ValueError:
        fail(503, 'ai_invalid_url', 'Configure a valid HTTPS AI Insights webhook URL without credentials, query parameters or fragments.')
    try:
        async with asyncio.timeout(settings.n8n_ai_insights_timeout_seconds):
            async with httpx.AsyncClient(timeout=settings.n8n_ai_insights_timeout_seconds, follow_redirects=False) as client:
                async with client.stream('POST', settings.n8n_ai_insights_url, headers={'X-API-Key': key}, json=request.model_dump()) as response:
                    if response.status_code in (401, 403):
                        fail(502, 'ai_authentication_failed', 'AI Insights authentication failed. Check the backend AI webhook credential.')
                    if response.status_code == 429:
                        fail(503, 'ai_rate_limited', 'AI Insights is rate limited. Retry manually later.')
                    if not response.is_success:
                        fail(502, 'ai_upstream_error', f'AI Insights returned HTTP {response.status_code}. Check the n8n execution and retry manually.')
                    data = bytearray()
                    async for chunk in response.aiter_bytes():
                        data.extend(chunk)
                        if len(data) > 1024 * 1024:
                            fail(502, 'ai_report_too_large', 'The AI report exceeded the supported response size.')
    except (TimeoutError, httpx.TimeoutException):
        fail(504, 'ai_timeout', 'AI generation exceeded the backend time limit. Your tactical analysis is unchanged. Retry manually; no automatic retry was made.')
    except httpx.RequestError:
        fail(502, 'ai_unavailable', 'Cannot reach the AI Insights workflow. Your tactical analysis is unchanged. Please retry manually.')
    except httpx.InvalidURL:
        fail(503, 'ai_invalid_url', 'Configure a valid HTTPS AI Insights webhook URL.')
    try:
        raw = json.loads(data)
        if key in json.dumps(raw, ensure_ascii=False):
            fail(502, 'ai_report_invalid', 'The workflow returned unsafe credential-bearing output. No report was accepted.')
        if isinstance(raw, dict) and raw.get('status') != 'success':
            fail(502, 'ai_generation_failed', 'The AI workflow reported a generation failure. Check its n8n execution; no replacement report was generated.')
        report = InsightsReport.model_validate(raw)
        validate_report(report, request, ids)
        return report
    except (ValueError, ValidationError, TypeError, KeyError, IndexError, RecursionError):
        fail(502, 'ai_report_invalid', 'AI output failed report, analysis/language, player or evidence validation. Your analysis remains available; inspect the workflow and retry manually.')

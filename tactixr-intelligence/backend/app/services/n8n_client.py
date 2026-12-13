import io
import warnings

import httpx
from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError
from pydantic import ValidationError

from ..config import Settings
from ..schemas import Extraction

MAX_IMAGE_BYTES = 10 * 1024 * 1024
FORMATS = {'PNG': 'image/png', 'JPEG': 'image/jpeg', 'WEBP': 'image/webp'}


def check_image(data: bytes, content_type: str | None) -> str:
    if len(data) > MAX_IMAGE_BYTES:
        raise HTTPException(413, 'Image exceeds the 10 MB limit.')
    if not data or content_type not in FORMATS.values():
        raise HTTPException(415, 'Upload a PNG, JPEG or WebP image.')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(data)) as image:
                if image.width * image.height > 30_000_000:
                    raise HTTPException(413, 'Image exceeds the 30 megapixel limit.')
                actual = FORMATS.get(image.format)
                image.verify()
        if actual is None or actual != content_type:
            raise HTTPException(415, 'Image format does not match its content type.')
        return actual
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(415, 'The image is invalid or cannot be safely decoded.') from None


async def extract_board(data: bytes, mime: str, color: str, direction: str, settings: Settings) -> dict:
    secret = settings.n8n_board_vision_api_key.get_secret_value()
    if not secret:
        raise HTTPException(503, 'Board extraction is not configured. Set N8N_BOARD_VISION_API_KEY on the backend.')
    try:
        async with httpx.AsyncClient(timeout=settings.n8n_board_vision_timeout_seconds, follow_redirects=False) as client:
            response = await client.post(
                settings.n8n_board_vision_url,
                headers={'X-API-Key': secret},
                files={'image': ('tactical-board.' + {'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp'}[mime], data, mime)},
                data={'attacking_team_color': color, 'attacking_direction': direction},
            )
    except httpx.TimeoutException:
        raise HTTPException(504, 'Board extraction timed out. Retry with a clearer or smaller image.') from None
    except httpx.RequestError:
        raise HTTPException(502, 'Cannot reach the board extraction service. Please retry.') from None
    if response.status_code in (401, 403):
        raise HTTPException(502, 'Board extraction authentication failed. Check the backend n8n credential.')
    if response.status_code == 429:
        raise HTTPException(503, 'Board extraction is rate limited. Please try again later.')
    if not response.is_success:
        raise HTTPException(502, f'Board extraction service returned HTTP {response.status_code}. Please retry.')
    try:
        if len(response.content) > 2 * 1024 * 1024:
            raise ValueError('Response too large')
        raw = response.json()
        extraction = Extraction.model_validate(raw)
        if extraction.coordinate_system.get('type') != 'normalized' or extraction.coordinate_system.get('origin') != 'top_left':
            raise ValueError('Unsupported coordinate system')
    except (ValueError, ValidationError):
        # Never forward raw upstream bodies: they can include credentials or provider diagnostics.
        raise HTTPException(502, 'Extraction did not return a valid normalized tactical board. Check the workflow execution and retry.') from None
    return {'original': raw, 'extraction': extraction.model_dump()}

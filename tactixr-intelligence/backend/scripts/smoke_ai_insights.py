"""One paid AI request using fresh real engine output. Run from backend/."""
import asyncio
import sys
import uuid
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.config import get_settings
from app.main import app


async def main():
    if not get_settings().n8n_ai_insights_api_key.get_secret_value():
        print('NOT RUN: AI Insights key is not configured. No AI request sent.')
        return 2
    # Deliberate manual test formation; all metrics/optimization come from the engine.
    state = {
        'scenario': 'attacking_corner', 'attacking_direction': 'top',
        'reviewed': True, 'calibration': {'confirmed': True}, 'ball': {'x': 0, 'y': 0},
        'players': [
            {'id': 'T', 'team': 'attack', 'role': 'corner_taker', 'x': 0, 'y': 0},
            {'id': 'A1', 'team': 'attack', 'role': 'outfield', 'x': .55, 'y': .2},
            {'id': 'A2', 'team': 'attack', 'role': 'outfield', 'x': .42, 'y': .25},
            {'id': 'GK', 'team': 'defense', 'role': 'goalkeeper', 'x': .5, 'y': .02},
            {'id': 'D1', 'team': 'defense', 'role': 'outfield', 'x': .52, 'y': .15},
        ],
    }
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://intelligence.local', timeout=210) as client:
        analyzed = await client.post('/api/board-vision/analyze', json=state)
        if not analyzed.is_success:
            print(f'NOT RUN: tactical engine analysis failed (HTTP {analyzed.status_code}). No AI request sent.')
            return 1
        payload = {**analyzed.json(), 'analysis_id': str(uuid.uuid4()), 'language': 'en'}
        response = await client.post('/api/ai-insights', json=payload)  # Exactly one attempt, no retry.
        if not response.is_success:
            body = response.json()
            detail = body.get('detail', {})
            print(f'FAILED: HTTP {response.status_code}; code={detail.get("code", "unknown")}. No retry made.')
            return 1
        report = response.json()
        print(f'PASSED: HTTP 200; id={report["analysis_id"]}; language={report["language"]}; validated report, roster and evidence.')
        print('Section counts: ' + ', '.join(f'{k}={len(report["insights"][k])}' for k in ('strengths', 'weaknesses', 'recommendations', 'player_instructions', 'training_plan', 'limitations')))
        return 0


if __name__ == '__main__':
    raise SystemExit(asyncio.run(main()))

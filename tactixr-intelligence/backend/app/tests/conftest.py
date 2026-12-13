import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings, get_settings
from app.main import app


@pytest.fixture
def client():
    app.dependency_overrides[get_settings] = lambda: Settings(
        _env_file=None, n8n_board_vision_api_key='unit-test-secret',
        tactixr_engine_base_url='http://engine.test',
    )
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()


@pytest.fixture
def image():
    buffer = io.BytesIO()
    Image.new('RGB', (40, 30), 'green').save(buffer, format='PNG')
    return buffer.getvalue()


@pytest.fixture
def extraction():
    return {
        'status': 'success', 'scenario': 'attacking_corner',
        'coordinate_system': {'type': 'normalized', 'origin': 'top_left'},
        'attacking_direction': 'top', 'attacking_team_color': 'blue',
        'defending_team_color': 'red', 'view_type': 'half_pitch',
        'players': [
            {'id': 'A1', 'team': 'attack', 'role': 'corner_taker', 'x': .004, 'y': -.034, 'detected_color': 'blue'},
            {'id': 'A2', 'team': 'attack', 'role': 'outfield', 'x': .55, 'y': .2, 'detected_color': 'blue'},
            {'id': 'D1', 'team': 'defense', 'role': 'goalkeeper', 'x': .5, 'y': .02, 'detected_color': 'red'},
        ], 'ball': {'x': .014, 'y': .011}, 'warnings': ['No metric calibration available'],
        'requires_review': True, 'analysis_ready': False,
    }

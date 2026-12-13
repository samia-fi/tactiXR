import copy

import httpx
import pytest

from app.config import Settings, get_settings
from app.main import app
from app.schemas import Calibration, Point, TacticalState
from app.services.coordinate_adapter import to_engine_request, to_metric
from app.services.validation import validate_state


def mock_http(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, 'AsyncClient', lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs))


def upload(client, image, **fields):
    return client.post('/api/board-vision/extract', files={'image': ('board.png', image, 'image/png')}, data={
        'attacking_team_color': 'blue', 'attacking_direction': 'top', **fields,
    })


def confirmed(extraction):
    return TacticalState(players=extraction['players'], ball=extraction['ball'], reviewed=True, calibration=Calibration(confirmed=True))


def test_extraction_preserves_original_and_review_flags(client, image, extraction, monkeypatch):
    def handler(request):
        assert request.headers['X-API-Key'] == 'unit-test-secret'
        body = request.read()
        assert b'name="image"' in body and b'name="attacking_team_color"' in body
        assert b'blue' in body and b'top' in body
        return httpx.Response(200, json=extraction)
    mock_http(monkeypatch, handler)
    response = upload(client, image)
    assert response.status_code == 200
    data = response.json()
    assert data['original'] == extraction
    assert data['extraction']['requires_review'] is True
    assert data['extraction']['analysis_ready'] is False
    assert data['extraction']['players'][0]['y'] == -.034


def test_missing_image(client):
    assert client.post('/api/board-vision/extract', data={'attacking_team_color': 'blue', 'attacking_direction': 'top'}).status_code == 422


def test_invalid_image(client):
    assert upload(client, b'not an image').status_code == 415


def test_mismatched_mime(client, image):
    assert client.post('/api/board-vision/extract', files={'image': ('fake.jpg', image, 'image/jpeg')}, data={'attacking_team_color': 'blue', 'attacking_direction': 'top'}).status_code == 415


def test_image_too_large(client):
    assert upload(client, b'x' * (10 * 1024 * 1024 + 1)).status_code == 413


@pytest.mark.parametrize('fields', [{'attacking_direction': 'diagonal'}, {'attacking_team_color': '  '}, {'attacking_team_color': '<script>'}])
def test_invalid_context(client, image, fields):
    assert upload(client, image, **fields).status_code == 422


@pytest.mark.parametrize('status,expected', [(401,502),(403,502),(429,503),(500,502)])
def test_upstream_errors_redact_body(client, image, monkeypatch, status, expected):
    mock_http(monkeypatch, lambda request: httpx.Response(status, text='unit-test-secret provider stack trace'))
    response = upload(client, image)
    assert response.status_code == expected
    assert 'unit-test-secret' not in response.text
    assert 'stack trace' not in response.text


def test_timeout(client, image, monkeypatch):
    def handler(request):
        raise httpx.ReadTimeout('secret', request=request)
    mock_http(monkeypatch, handler)
    assert upload(client, image).status_code == 504


@pytest.mark.parametrize('payload', ['not json', '{"status":"error","message":"OpenAI failure"}', '{"status":"success"}'])
def test_invalid_upstream(client, image, monkeypatch, payload):
    mock_http(monkeypatch, lambda request: httpx.Response(200, text=payload))
    assert upload(client, image).status_code == 502


def test_missing_secret(client, image):
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, n8n_board_vision_api_key='')
    assert upload(client, image).status_code == 503


def test_calibration_and_review_are_required(extraction):
    state = confirmed(extraction)
    state.calibration.confirmed = False
    state.reviewed = False
    codes = {i.code for i in validate_state(state).issues if i.severity == 'error'}
    assert {'calibration', 'review'} <= codes


def test_missing_goalkeeper_is_warning_not_engine_requirement(extraction):
    state = confirmed(extraction)
    state.players[2].role = 'outfield'
    result = validate_state(state)
    assert result.analysis_ready
    assert any(i.code == 'goalkeeper' and i.severity == 'warning' for i in result.issues)


def test_taker_exception_and_schema_conversion(extraction):
    state = confirmed(extraction)
    assert validate_state(state).analysis_ready
    payload = to_engine_request(state)
    assert payload.corner == 'left'
    assert payload.attackers[0].role == 'TAKER'
    assert payload.attackers[0].x == -34 and payload.attackers[0].z == 0
    assert payload.attackers[1].x == pytest.approx(3.4)
    assert payload.attackers[1].z == pytest.approx(10.5)
    assert payload.defenders[0].role == 'GK'
    assert state.players[0].y == -.034  # Never mutate the source position.


@pytest.mark.parametrize('direction,point', [('top',(.75,.2)),('bottom',(.25,.8)),('left',(.2,.25)),('right',(.8,.75))])
def test_all_directions(extraction, direction, point):
    state = confirmed(extraction)
    state.attacking_direction = direction
    assert to_metric(Point(x=point[0],y=point[1]), state) == pytest.approx((17,10.5))


def test_crop_calibration(extraction):
    state = confirmed(extraction)
    state.calibration = Calibration(confirmed=True,x_min=.2,x_max=.8,y_min=.1,y_max=.9,width_m=40.32,depth_m=16.5)
    assert to_metric(Point(x=.5,y=.5),state) == pytest.approx((0,8.25))
    state.calibration.y_max = .1
    assert not validate_state(state).analysis_ready


def test_edits_recalculate_counts_teams_ids_and_bounds(client, extraction):
    state = confirmed(extraction)
    original = copy.deepcopy(extraction)
    state.players[1].team = 'unassigned'
    state.players[1].id = 'A1'
    state.players[1].x = 1.2
    response = client.post('/api/board-vision/validate', json=state.model_dump())
    codes = {issue['code'] for issue in response.json()['issues']}
    assert {'team','identifiers','coordinates'} <= codes
    assert response.json()['counts']['unassigned'] == 1
    assert extraction == original


def test_more_than_11_and_no_taker_block(extraction):
    state = confirmed(extraction)
    state.players = [state.players[1].model_copy(update={'id':f'A{i}'}) for i in range(12)]
    codes = {i.code for i in validate_state(state).issues}
    assert {'count','taker'} <= codes


def test_unsupported_scenario_and_ball(extraction):
    state = confirmed(extraction)
    state.scenario = 'open_play'
    state.ball = None
    codes = {i.code for i in validate_state(state).issues}
    assert {'scenario','ball'} <= codes


def test_no_analysis_before_validation(client, extraction):
    state = confirmed(extraction)
    state.calibration.confirmed = False
    assert client.post('/api/board-vision/analyze', json=state.model_dump()).status_code == 422


def test_analysis_calls_existing_http_api(client, extraction, monkeypatch):
    def handler(request):
        assert str(request.url) == 'http://engine.test/analyze'
        import json
        payload = json.loads(request.content)
        assert payload['defenders'][0]['role'] == 'GK'
        assert payload['attackers'][0]['role'] == 'TAKER'
        return httpx.Response(200, json={'threat_score':43,'free_space_score':51,'open_lanes':1,'lanes':[],'heatmap':{},'scenario_b':{},'recommendation':{}})
    mock_http(monkeypatch, handler)
    response = client.post('/api/board-vision/analyze', json=confirmed(extraction).model_dump())
    assert response.status_code == 200
    assert response.json()['analysis']['threat_score'] == 43


def test_engine_unavailable_does_not_block_editing(client, extraction, monkeypatch):
    def handler(request):
        raise httpx.ConnectError('offline',request=request)
    mock_http(monkeypatch, handler)
    state = confirmed(extraction).model_dump()
    assert client.post('/api/board-vision/analyze',json=state).status_code == 503
    assert client.post('/api/board-vision/validate',json=state).json()['analysis_ready']


def test_cors(client):
    good=client.options('/api/board-vision/validate',headers={'Origin':'http://localhost:5174','Access-Control-Request-Method':'POST'})
    assert good.headers['access-control-allow-origin']=='http://localhost:5174'
    bad=client.options('/api/board-vision/validate',headers={'Origin':'https://unknown.test','Access-Control-Request-Method':'POST'})
    assert 'access-control-allow-origin' not in bad.headers

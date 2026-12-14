import asyncio
import copy
import json
import uuid

import httpx
import pytest

from app.ai_insights.router import active, bindings
from app.ai_insights.schemas import InsightsRequest
from app.ai_insights.validation import json_equal, resolve_path
from app.config import Settings, get_settings
from app.main import app


@pytest.fixture(autouse=True)
def reset_registry():
    active.clear()
    bindings.clear()
    yield
    active.clear()
    bindings.clear()


@pytest.fixture
def ai_client(client):
    app.dependency_overrides[get_settings] = lambda: Settings(_env_file=None, n8n_ai_insights_api_key='ai-unit-secret', tactixr_engine_base_url='')
    return client


@pytest.fixture
def snapshot():
    # Synthetic complete contract fixture; not a report shown to users.
    attacker = {'id':'A1','x':3.4,'z':10.5,'role':''}
    optimized = {'id':'A1','x':0.25,'z':8.25,'role':''}
    def scored(player, score):
        return {'threat_score':score,'free_space_score':51,'open_lanes':1,
                'lanes':[{'attacker_id':'A1','open':True,'openness':1,'interception_angle_deg':15,'blocker_id':None,'distance':35,'separation':4,'quality':.6}],
                'runs':[{'id':'A1','from':{'x':player['x'],'z':player['z']},'to':{'x':player['x'],'z':player['z']}}],
                'delivery':{'target_id':'A1','points':[[-34,.11,0],[-22,5.8,3],[-11,5.8,6],[player['x'],2.1,player['z']]],'flight_time':1.6},
                'recommendation':{'headline':'Synthetic test fixture','target_id':'A1','pros':[],'cons':[]}}
    original = scored(attacker, 64)
    original['heatmap'] = {'x_min':-20.16,'x_max':20.16,'z_min':0,'z_max':16.5,'rows':1,'cols':1,'values':[[.5]]}
    original['scenario_b'] = {**scored(optimized, 70),'attackers':[optimized],'improved':True,'threat_delta':6}
    return {'analysis_id':str(uuid.uuid4()),'language':'en','engine_request':{'attackers':[{'id':'T','x':-34,'z':0,'role':'TAKER'},attacker],'defenders':[{'id':'GK','x':0,'z':1.05,'role':'GK'}],'corner':'left'},'analysis':original,'validation':{'analysis_ready':True,'counts':{'attack':2,'defense':1,'unassigned':0},'issues':[{'severity':'info','code':'approximate','message':'Approximate manual calibration.'}]},'calibration':{'confirmed':True,'method':'approximate_reference','x_min':0,'x_max':1,'y_min':0,'y_max':1,'width_m':68,'depth_m':52.5}}


def report_for(body):
    evidence=[{'metric':'Threat','value':body['analysis']['threat_score'],'source_path':'analysis.threat_score'},
              {'metric':'Receiving player','value':body['engine_request']['attackers'][1],'source_path':'engine_request.attackers[1]'},
              {'metric':'Blocker','value':None,'source_path':'analysis.lanes[0].blocker_id'}]
    if body['analysis'].get('scenario_b'):
        evidence.append({'metric':'Optimized positions','value':body['analysis']['scenario_b']['attackers'],'source_path':'analysis.scenario_b.attackers'})
    return {'status':'success','analysis_id':body['analysis_id'],'language':body['language'],'insights':{'tactical_summary':'Synthetic validated report for tests.','strengths':[{'title':'Receiving space','explanation':'A test explanation.','evidence':evidence}],'weaknesses':[],'optimization_comparison':{'available':bool(body['analysis'].get('scenario_b')),'summary':'Synthetic comparison.','improvements':[],'trade_offs':[]},'recommendations':[{'priority':'high','title':'Review the delivery','action':'Rehearse the selected delivery.','reason':'Synthetic coaching suggestion.','player_ids':['A1'],'evidence':evidence[:1],'type':'ai_coaching_suggestion'}],'player_instructions':[{'player_id':'A1','instruction':'Rehearse the receiving run.','tactical_purpose':'Maintain spacing.'}],'training_plan':[{'title':'Delivery drill','objective':'Rehearse timing.','instructions':'Repeat the confirmed delivery.'}],'limitations':['Approximate calibration.']},'metadata':{'generated_by':'TactiXR AI','source':'existing_tactical_engine','score_type':'heuristic','generated_at':'2026-12-14T10:00:00Z'}}


def mock_http(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(httpx, 'AsyncClient', lambda **kw: original(transport=httpx.MockTransport(handler), **kw))


def success(monkeypatch, change=lambda r: None, requests=None):
    def handler(request):
        body = json.loads(request.content)
        if requests is not None:
            requests.append((request, body))
        assert request.headers['X-API-Key'] == 'ai-unit-secret'
        report = report_for(body)
        change(report)
        return httpx.Response(200, json=report)
    mock_http(monkeypatch, handler)


@pytest.mark.parametrize('language', ['en','fr'])
def test_success_preserves_full_snapshot_and_complex_evidence(ai_client, snapshot, monkeypatch, language):
    snapshot['language']=language
    calls=[]
    success(monkeypatch, requests=calls)
    response=ai_client.post('/api/ai-insights',json=snapshot)
    assert response.status_code==200,response.text
    assert calls[0][1]==snapshot
    data=response.json()
    assert data['analysis_id']==snapshot['analysis_id'] and data['language']==language
    evidence=data['insights']['strengths'][0]['evidence']
    assert evidence[0]['value']==64
    assert evidence[1]['value']==snapshot['engine_request']['attackers'][1]
    assert evidence[2]['value'] is None
    assert evidence[3]['value']==snapshot['analysis']['scenario_b']['attackers']
    assert 'ai-unit-secret' not in response.text


@pytest.mark.parametrize('missing', ['analysis','engine_request','calibration','validation','analysis_id'])
def test_missing_snapshot_field(ai_client, snapshot, missing):
    snapshot.pop(missing)
    r=ai_client.post('/api/ai-insights',json=snapshot)
    assert r.status_code==422 and r.json()['detail']['code']=='ai_invalid_request'


@pytest.mark.parametrize('change', [lambda s:s['validation'].update(analysis_ready=False),lambda s:s['calibration'].update(confirmed=False),lambda s:s['validation']['counts'].update(attack=9),lambda s:s['engine_request']['attackers'][1].update(id='T'),lambda s:s['analysis']['runs'][0]['from'].update(x=99),lambda s:s['analysis']['scenario_b']['attackers'][0].update(id='unknown')])
def test_invalid_snapshot(ai_client,snapshot,change):
    change(snapshot)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==422


def test_missing_config(ai_client,snapshot):
    app.dependency_overrides[get_settings]=lambda:Settings(_env_file=None,n8n_ai_insights_api_key='')
    r=ai_client.post('/api/ai-insights',json=snapshot)
    assert r.status_code==503 and r.json()['detail']['code']=='ai_not_configured'


@pytest.mark.parametrize('url',['not a url','http://example.com/','https://user:secret@example.com/','https://example.com/#key','https://example.com/?key=secret'])
def test_invalid_config_url(ai_client,snapshot,url):
    app.dependency_overrides[get_settings]=lambda:Settings(_env_file=None,n8n_ai_insights_api_key='ai-unit-secret',n8n_ai_insights_url=url)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==503


@pytest.mark.parametrize('status,expected',[(401,502),(403,502),(429,503),(500,502),(302,502)])
def test_upstream_status_redacts_errors(ai_client,snapshot,monkeypatch,status,expected):
    mock_http(monkeypatch,lambda r:httpx.Response(status,text='ai-unit-secret upstream stack trace'))
    response=ai_client.post('/api/ai-insights',json=snapshot)
    assert response.status_code==expected
    assert 'ai-unit-secret' not in response.text and 'stack trace' not in response.text


@pytest.mark.parametrize('error',[httpx.ConnectError,httpx.ReadTimeout])
def test_network_and_timeout(ai_client,snapshot,monkeypatch,error):
    def handler(request):raise error('ai-unit-secret',request=request)
    mock_http(monkeypatch,handler)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==(504 if error is httpx.ReadTimeout else 502)


def test_total_generation_timeout(ai_client,snapshot,monkeypatch):
    app.dependency_overrides[get_settings]=lambda:Settings(_env_file=None,n8n_ai_insights_api_key='ai-unit-secret',n8n_ai_insights_timeout_seconds=.01)
    async def handler(request):
        await asyncio.sleep(.05)
        return httpx.Response(200,json=report_for(json.loads(request.content)))
    mock_http(monkeypatch,handler)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==504


@pytest.mark.parametrize('body',['not JSON','{"status":"error","message":"ai-unit-secret OpenAI failed"}','{}'])
def test_invalid_provider_output(ai_client,snapshot,monkeypatch,body):
    mock_http(monkeypatch,lambda r:httpx.Response(200,text=body))
    response=ai_client.post('/api/ai-insights',json=snapshot)
    assert response.status_code==502 and 'ai-unit-secret' not in response.text


@pytest.mark.parametrize('change',[
    lambda r:r.update(analysis_id='wrong'),lambda r:r.update(language='fr'),
    lambda r:r['insights'].pop('training_plan'),lambda r:r['insights'].update(strengths={}),
    lambda r:r['insights']['recommendations'][0].update(priority='urgent'),
    lambda r:r['insights']['recommendations'][0].update(player_ids=['unknown']),
    lambda r:r['insights']['player_instructions'][0].update(player_id='unknown'),
    lambda r:r['insights']['strengths'][0]['evidence'][0].update(value=99),
    lambda r:r['insights']['strengths'][0]['evidence'][0].update(source_path='analysis.__class__'),
    lambda r:r['insights']['strengths'][0]['evidence'][0].update(source_path='analysis.threat_score()'),
    lambda r:r['metadata'].update(generated_at='invalid'),
    lambda r:r['insights'].update(tactical_summary='Leaked ai-unit-secret'),
])
def test_invalid_reports_rejected(ai_client,snapshot,monkeypatch,change):
    success(monkeypatch,change)
    response=ai_client.post('/api/ai-insights',json=snapshot)
    assert response.status_code==502,response.text
    assert 'ai-unit-secret' not in response.text


def test_missing_keeper_and_optimized_scenario(ai_client,snapshot,monkeypatch):
    snapshot['engine_request']['defenders']=[]
    snapshot['validation']['counts']['defense']=0
    snapshot['validation']['issues'].append({'severity':'warning','code':'goalkeeper','message':'No defending goalkeeper identified.'})
    snapshot['analysis'].pop('scenario_b')
    success(monkeypatch)
    r=ai_client.post('/api/ai-insights',json=snapshot)
    assert r.status_code==200,r.text
    assert not r.json()['insights']['optimization_comparison']['available']


def test_empty_optional_arrays(ai_client,snapshot,monkeypatch):
    def change(r):
        for key in ('strengths','weaknesses','recommendations','player_instructions','training_plan','limitations'):r['insights'][key]=[]
    success(monkeypatch,change)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==200


def test_snapshot_reference_reuse_and_duplicate_guard(ai_client,snapshot,monkeypatch):
    success(monkeypatch)
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==200
    active.add((snapshot['analysis_id'],'en'))
    assert ai_client.post('/api/ai-insights',json=snapshot).status_code==409
    active.clear()
    changed=copy.deepcopy(snapshot);changed['analysis']['threat_score']=65
    assert ai_client.post('/api/ai-insights',json=changed).json()['detail']['code']=='ai_snapshot_mismatch'


def test_paths_and_json_scalar_types(snapshot):
    assert resolve_path(snapshot,'$.engine_request.attackers[1]')==snapshot['engine_request']['attackers'][1]
    assert resolve_path(snapshot,'/analysis/scenario_b/attackers/0/x')==.25
    assert json_equal({'a':[True,None,1]}, {'a':[True,None,1.0]})
    assert not json_equal(False,0)
    assert not json_equal('64',64)


def test_oversized_request_and_malformed_json(ai_client):
    assert ai_client.post('/api/ai-insights',content=b'x'*(1024*1024+1),headers={'Content-Type':'application/json'}).status_code==413
    r=ai_client.post('/api/ai-insights',content='{',headers={'Content-Type':'application/json'})
    assert r.status_code==422 and r.json()['detail']['code']=='ai_invalid_request'


def test_status_is_configuration_only(ai_client):
    r=ai_client.get('/api/status')
    assert r.json()['ai_insights']=='configured'
    assert 'ai-unit-secret' not in r.text

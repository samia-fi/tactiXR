import json
import math
import re
from datetime import datetime

from ..schemas import Calibration, EnginePlayer, EngineRequest, ValidationResult
from .schemas import InsightsReport, InsightsRequest


def finite_json(value, depth=0):
    if depth > 24:
        raise ValueError('JSON nesting exceeds supported depth.')
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError('Only finite JSON numbers are supported.')
    if isinstance(value, dict):
        for child in value.values():
            finite_json(child, depth + 1)
    elif isinstance(value, list):
        for child in value:
            finite_json(child, depth + 1)


def validate_snapshot(request: InsightsRequest):
    body = request.model_dump()
    finite_json(body)
    if len(json.dumps(body, allow_nan=False).encode()) > 1024 * 1024:
        raise ValueError('Analysis snapshot exceeds 1 MB.')
    if not {'attackers', 'defenders', 'corner'} <= request.engine_request.keys():
        raise ValueError('Incomplete engine request.')
    engine = EngineRequest.model_validate(request.engine_request)
    validation = ValidationResult.model_validate(request.validation)
    calibration = Calibration.model_validate(request.calibration)
    players = [*engine.attackers, *engine.defenders]
    ids = {p.id for p in players}
    if len(ids) != len(players) or any(not p.id.strip() or len(p.id) > 40 or p.role not in ('', 'GK', 'TAKER') for p in players):
        raise ValueError('Invalid or duplicate player identifiers/roles.')
    if any(not all(key in raw for key in ('id', 'x', 'z', 'role')) for raw in request.engine_request['attackers'] + request.engine_request.get('defenders', [])):
        raise ValueError('Incomplete player positions.')
    if request.validation.get('analysis_ready') is not True or request.calibration.get('confirmed') is not True or any(i.severity == 'error' for i in validation.issues):
        raise ValueError('A current confirmed analysis and calibration are required.')
    if calibration.x_max <= calibration.x_min or calibration.y_max <= calibration.y_min:
        raise ValueError('Invalid calibration rectangle.')
    if validation.counts != {'attack': len(engine.attackers), 'defense': len(engine.defenders), 'unassigned': 0}:
        raise ValueError('Validation counts do not match the confirmed roster.')
    receivers = {p.id: p for p in engine.attackers if p.role != 'TAKER'}
    takers = [p for p in engine.attackers if p.role == 'TAKER']
    if not receivers or len(takers) != 1 or takers[0].x != (-34 if engine.corner == 'left' else 34) or takers[0].z != 0:
        raise ValueError('The snapshot needs receivers and the selected corner taker.')
    if any(p.role == 'TAKER' for p in engine.defenders):
        raise ValueError('A defender cannot be the corner taker.')
    for raw in request.engine_request['attackers'] + request.engine_request['defenders']:
        if any(isinstance(raw.get(k), bool) for k in ('x', 'z')):
            raise ValueError('Coordinates must be numeric.')

    def scored(layout, expected):
        if not isinstance(layout, dict):
            raise ValueError('Missing tactical analysis.')
        for key in ('threat_score', 'free_space_score', 'open_lanes'):
            v = layout.get(key)
            if isinstance(v, bool) or not isinstance(v, (int, float)) or not 0 <= v <= (len(expected) if key == 'open_lanes' else 100):
                raise ValueError('Invalid tactical metrics.')
        lanes = layout.get('lanes')
        if not isinstance(lanes, list) or len(lanes) != len(expected) or {p.get('attacker_id') for p in lanes if isinstance(p, dict)} != set(expected):
            raise ValueError('Lane references do not match receivers.')
        for lane in lanes:
            if not isinstance(lane.get('open'), bool) or lane.get('blocker_id') not in (None, *[p.id for p in engine.defenders]):
                raise ValueError('Invalid lane or blocker reference.')
        if layout['open_lanes'] != sum(lane['open'] for lane in lanes):
            raise ValueError('Open lane count is inconsistent.')
        runs = layout.get('runs', [])
        if not isinstance(runs, list) or len(runs) > len(expected):
            raise ValueError('Invalid movement instructions.')
        seen = set()
        for run in runs:
            if not isinstance(run, dict) or run.get('id') not in expected or run['id'] in seen:
                raise ValueError('Invalid movement player reference.')
            seen.add(run['id'])
            for point in ('from', 'to'):
                p = run.get(point)
                if not isinstance(p, dict) or not isinstance(p.get('x'), (int, float)) or not isinstance(p.get('z'), (int, float)) or not -34 <= p['x'] <= 34 or not 0 <= p['z'] <= 52.5:
                    raise ValueError('Invalid movement coordinates.')
            p = expected[run['id']]
            if abs(run['from']['x'] - p.x) > .011 or abs(run['from']['z'] - p.z) > .011:
                raise ValueError('Run start does not match the scenario.')
        delivery = layout.get('delivery')
        if delivery is not None and (not isinstance(delivery, dict) or delivery.get('target_id') not in expected):
            raise ValueError('Invalid delivery target.')

    scored(request.analysis, receivers)
    optimized = request.analysis.get('scenario_b')
    if optimized is not None:
        if not isinstance(optimized, dict) or not isinstance(optimized.get('attackers'), list):
            raise ValueError('Invalid optimized scenario.')
        opt = optimized['attackers']
        if len(opt) != len(receivers) or {p.get('id') for p in opt if isinstance(p, dict)} != set(receivers):
            raise ValueError('Optimized players do not match the original roster.')
        parsed = {p.id: p for p in [EnginePlayer.model_validate(p) for p in opt]}
        if any(p.role != receivers[pid].role for pid, p in parsed.items()):
            raise ValueError('Optimized roles differ from the confirmed roster.')
        scored(optimized, parsed)
    return ids


def resolve_path(snapshot, path):
    """Resolve a restricted data path. Never eval, execute, or traverse attributes."""
    if path.startswith('/'):
        tokens = [part.replace('~1', '/').replace('~0', '~') for part in path[1:].split('/')]
    else:
        normalized = path[2:] if path.startswith('$.') else path
        normalized = re.sub(r'\[(\d+)\]', r'.\1', normalized)
        if not re.fullmatch(r'[A-Za-z_][A-Za-z0-9_]*(?:\.(?:[A-Za-z_][A-Za-z0-9_]*|\d+))*', normalized):
            raise ValueError('Unsupported evidence path.')
        tokens = normalized.split('.')
    value = snapshot
    for token in tokens:
        if token in ('__proto__', 'prototype', 'constructor', '__class__'):
            raise ValueError('Unsupported evidence path.')
        if isinstance(value, dict) and token in value:
            value = value[token]
        elif isinstance(value, list) and token.isdigit() and int(token) < len(value):
            value = value[int(token)]
        else:
            raise ValueError('Evidence source is absent from the submitted snapshot.')
    return value


def json_equal(a, b):
    if isinstance(a, bool) or isinstance(b, bool):
        return type(a) is type(b) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return math.isclose(a, b, rel_tol=1e-9, abs_tol=1e-9)
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(json_equal(a[k], b[k]) for k in a)
    if isinstance(a, list):
        return len(a) == len(b) and all(json_equal(x, y) for x, y in zip(a, b))
    return a == b


def validate_report(report: InsightsReport, request: InsightsRequest, ids):
    finite_json(report.model_dump())
    if report.analysis_id != request.analysis_id or report.language != request.language:
        raise ValueError('Report does not match the requested analysis or language.')
    generated = datetime.fromisoformat(report.metadata.generated_at.replace('Z', '+00:00'))
    if generated.tzinfo is None:
        raise ValueError('Report timestamp must include its timezone.')
    findings = [*report.insights.strengths, *report.insights.weaknesses, *report.insights.recommendations]
    snapshot = request.model_dump()
    for finding in findings:
        for evidence in finding.evidence:
            if not json_equal(resolve_path(snapshot, evidence.source_path), evidence.value):
                raise ValueError('Report evidence does not match the submitted analysis.')
    for recommendation in report.insights.recommendations:
        if any(pid not in ids for pid in recommendation.player_ids):
            raise ValueError('Recommendation references an unknown player.')
    if any(p.player_id not in ids for p in report.insights.player_instructions):
        raise ValueError('Instructions reference an unknown player.')
    if report.insights.optimization_comparison.available and not request.analysis.get('scenario_b'):
        raise ValueError('Report compares an absent optimized scenario.')

from ..schemas import Issue, TacticalState, ValidationResult
from .coordinate_adapter import to_metric


def validate_state(state: TacticalState) -> ValidationResult:
    issues: list[Issue] = []

    def add(severity, code, message):
        issues.append(Issue(severity=severity, code=code, message=message))

    counts = {team: sum(p.team == team for p in state.players) for team in ('attack', 'defense', 'unassigned')}
    if state.scenario not in ('attacking_corner', 'corner_kick'):
        add('error', 'scenario', 'Only attacking-corner scenarios are supported by the existing engine.')
    if len({p.id.strip() for p in state.players}) != len(state.players) or any(not p.id.strip() for p in state.players):
        add('error', 'identifiers', 'Every player needs a unique, nonempty identifier.')
    if counts['unassigned']:
        add('error', 'team', 'Assign every player to attack or defense.')
    for team in ('attack', 'defense'):
        if counts[team] > 11:
            add('error', 'count', f'{team.title()} has more than 11 players.')
        if sum(p.team == team and p.role == 'goalkeeper' for p in state.players) > 1:
            add('error', 'goalkeepers', f'{team.title()} has more than one goalkeeper.')
    if not any(p.team == 'attack' and p.role != 'corner_taker' for p in state.players):
        add('error', 'receivers', 'At least one receiving attacker is required.')
    takers = [p for p in state.players if p.role == 'corner_taker']
    if len(takers) != 1 or takers[0].team != 'attack':
        add('error', 'taker', 'Identify exactly one attacking corner taker.')
    if not any(p.team == 'defense' and p.role == 'goalkeeper' for p in state.players):
        add('warning', 'goalkeeper', 'No defending goalkeeper identified. The engine allows this, but keeper effects will be omitted.')
    if not counts['defense']:
        add('warning', 'defenders', 'No defenders: results will not reflect defensive opposition.')
    for p in state.players:
        margin = .15 if p.role == 'corner_taker' else 0
        if not (-margin <= p.x <= 1 + margin and -margin <= p.y <= 1 + margin):
            add('error', 'coordinates', f'{p.id}: position is outside the permitted normalized image range.')
        if p.role == 'unknown':
            add('error', 'role', f'{p.id}: select an outfield, goalkeeper, or corner taker role.')
    if state.ball is None:
        add('error', 'ball', 'Place or confirm the ball marker.')
    elif not (-.15 <= state.ball.x <= 1.15 and -.15 <= state.ball.y <= 1.15):
        add('error', 'ball', 'Ball marker is outside the permitted image range.')
    c = state.calibration
    geometry_ok = c.x_max > c.x_min and c.y_max > c.y_min
    if not geometry_ok:
        add('error', 'calibration_rectangle', 'Calibration maximums must exceed minimums.')
    if not c.confirmed:
        add('error', 'calibration', 'Confirm the reference rectangle and its metric dimensions. Cropped images are not automatically half-pitches.')
    if geometry_ok:
        for p in state.players:
            x, z = to_metric(p, state)
            if p.role == 'corner_taker':
                if abs(x) < .5:
                    add('error', 'corner_side', 'Move the corner taker toward the intended corner side.')
            elif abs(x) > 34 + 1e-8 or not -1e-8 <= z <= 52.5 + 1e-8:
                add('error', 'metric_bounds', f'{p.id}: mapped position falls outside the engine half-pitch. Adjust calibration or position.')
    if not state.reviewed:
        add('error', 'review', 'Review player positions, teams, roles and ball, then confirm the tactic.')
    add('info', 'approximate', 'Metric mapping is an approximate, manually confirmed rectangular reference; perspective correction is not implemented.')
    add('info', 'corner_model', 'The engine places the taker and delivery origin at the selected corner flag; the original taker and ball positions remain in your edited state.')
    return ValidationResult(analysis_ready=not any(i.severity == 'error' for i in issues), counts=counts, issues=issues)

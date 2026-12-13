"""Image-to-engine geometry only. No tactical analysis algorithms live here."""
from ..schemas import EnginePlayer, EngineRequest, Point, TacticalState


def to_metric(point: Point, state: TacticalState) -> tuple[float, float]:
    c = state.calibration
    if c.x_max <= c.x_min or c.y_max <= c.y_min:
        raise ValueError('Calibration rectangle must have positive width and height.')
    u = (point.x - c.x_min) / (c.x_max - c.x_min)
    v = (point.y - c.y_min) / (c.y_max - c.y_min)
    # Rotate into the engine frame: goal centre (0,0), +z away from goal.
    match state.attacking_direction:
        case 'top':
            lateral, depth = u - .5, v
        case 'bottom':
            lateral, depth = .5 - u, 1 - v
        case 'left':
            lateral, depth = .5 - v, u
        case 'right':
            lateral, depth = v - .5, 1 - u
    return lateral * c.width_m, depth * c.depth_m


def to_engine_request(state: TacticalState) -> EngineRequest:
    attackers, defenders = [], []
    corner = None
    for player in state.players:
        x, z = to_metric(player, state)
        if player.role == 'corner_taker':
            # The engine represents the taker by the flag, not the image location.
            corner = 'right' if x > 0 else 'left'
            x, z = (34.0 if corner == 'right' else -34.0), 0.0
        role = {'corner_taker': 'TAKER', 'goalkeeper': 'GK'}.get(player.role, '')
        item = EnginePlayer(id=player.id, x=round(x, 8), z=round(z, 8), role=role)
        (attackers if player.team == 'attack' else defenders).append(item)
    if corner is None:
        raise ValueError('Identify a corner taker before analysis.')
    return EngineRequest(attackers=attackers, defenders=defenders, corner=corner)

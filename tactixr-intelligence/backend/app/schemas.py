from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Direction = Literal['top', 'bottom', 'left', 'right']


class Point(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    x: float
    y: float


class Player(Point):
    model_config = ConfigDict(extra='allow', allow_inf_nan=False)
    id: str = Field(min_length=1, max_length=40)
    team: Literal['attack', 'defense', 'unassigned'] = 'unassigned'
    role: Literal['outfield', 'goalkeeper', 'corner_taker', 'unknown'] = 'outfield'
    detected_color: str = Field(default='', max_length=40)


class Extraction(BaseModel):
    model_config = ConfigDict(extra='allow')
    status: Literal['success']
    scenario: str
    coordinate_system: dict
    attacking_direction: Direction
    attacking_team_color: str = ''
    defending_team_color: str = ''
    players: list[Player] = Field(max_length=50)
    ball: Point | None = None
    warnings: list[str] = Field(default_factory=list)
    requires_review: bool = True
    analysis_ready: bool = False


class Calibration(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)
    confirmed: bool = False
    # Rectangle in the normalized image, not necessarily the image's full extent.
    x_min: float = Field(default=0, ge=0, le=1)
    y_min: float = Field(default=0, ge=0, le=1)
    x_max: float = Field(default=1, ge=0, le=1)
    y_max: float = Field(default=1, ge=0, le=1)
    width_m: float = Field(default=68, gt=0, le=68)
    depth_m: float = Field(default=52.5, gt=0, le=52.5)
    method: Literal['approximate_reference'] = 'approximate_reference'


class TacticalState(BaseModel):
    scenario: str = 'attacking_corner'
    attacking_direction: Direction = 'top'
    players: list[Player] = Field(default_factory=list, max_length=50)
    ball: Point | None = None
    calibration: Calibration = Field(default_factory=Calibration)
    reviewed: bool = False


class Issue(BaseModel):
    severity: Literal['info', 'warning', 'error']
    code: str
    message: str


class ValidationResult(BaseModel):
    analysis_ready: bool
    counts: dict[str, int]
    issues: list[Issue]


class EnginePlayer(BaseModel):
    id: str
    x: float = Field(ge=-34, le=34)
    z: float = Field(ge=0, le=52.5)
    role: str = ''


class EngineRequest(BaseModel):
    attackers: list[EnginePlayer] = Field(min_length=1, max_length=11)
    defenders: list[EnginePlayer] = Field(default_factory=list, max_length=11)
    corner: Literal['left', 'right']

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, JsonValue

Text = Annotated[str, Field(min_length=1, max_length=6000)]
ShortText = Annotated[str, Field(min_length=1, max_length=160)]
Language = Literal['en', 'fr']


class StrictModel(BaseModel):
    model_config = ConfigDict(extra='forbid', strict=True, allow_inf_nan=False)


class InsightsRequest(StrictModel):
    analysis_id: Annotated[str, Field(min_length=1, max_length=120, pattern=r'^[A-Za-z0-9_-]+$')]
    language: Language = 'en'
    engine_request: dict[str, JsonValue]
    analysis: dict[str, JsonValue]
    validation: dict[str, JsonValue]
    calibration: dict[str, JsonValue]


class Evidence(StrictModel):
    metric: ShortText
    value: JsonValue
    source_path: Annotated[str, Field(min_length=1, max_length=512)]


class Finding(StrictModel):
    title: ShortText
    explanation: Text
    evidence: Annotated[list[Evidence], Field(max_length=30)]


class Comparison(StrictModel):
    available: bool
    summary: Annotated[str, Field(max_length=6000)]
    improvements: Annotated[list[Text], Field(max_length=30)]
    trade_offs: Annotated[list[Text], Field(max_length=30)]


class Recommendation(StrictModel):
    priority: Literal['high', 'medium', 'low']
    title: ShortText
    action: Text
    reason: Text
    player_ids: Annotated[list[Annotated[str, Field(min_length=1, max_length=40)]], Field(max_length=22)]
    evidence: Annotated[list[Evidence], Field(max_length=30)]
    type: Literal['ai_coaching_suggestion']


class PlayerInstruction(StrictModel):
    player_id: Annotated[str, Field(min_length=1, max_length=40)]
    instruction: Text
    tactical_purpose: Text


class TrainingExercise(StrictModel):
    title: ShortText
    objective: Text
    instructions: Text


class Insights(StrictModel):
    tactical_summary: Text
    strengths: Annotated[list[Finding], Field(max_length=30)]
    weaknesses: Annotated[list[Finding], Field(max_length=30)]
    optimization_comparison: Comparison
    recommendations: Annotated[list[Recommendation], Field(max_length=30)]
    player_instructions: Annotated[list[PlayerInstruction], Field(max_length=50)]
    training_plan: Annotated[list[TrainingExercise], Field(max_length=30)]
    limitations: Annotated[list[Text], Field(max_length=50)]


class Metadata(StrictModel):
    generated_by: ShortText
    source: Literal['existing_tactical_engine']
    score_type: Literal['heuristic']
    generated_at: Annotated[str, Field(min_length=1, max_length=80)]


class InsightsReport(StrictModel):
    status: Literal['success']
    analysis_id: Annotated[str, Field(min_length=1, max_length=120)]
    language: Language
    insights: Insights
    metadata: Metadata

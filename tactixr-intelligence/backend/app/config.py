from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).resolve().parents[1] / '.env',
        env_file_encoding='utf-8', extra='ignore',
    )
    n8n_board_vision_url: str = 'https://bakkalifirdaous.app.n8n.cloud/webhook/tactixr/analyze-board'
    n8n_board_vision_api_key: SecretStr = SecretStr('')
    n8n_board_vision_timeout_seconds: float = Field(default=90, gt=0, le=180)
    tactixr_engine_base_url: str = 'http://localhost:8000'
    tactixr_engine_timeout_seconds: float = Field(default=60, gt=0, le=180)
    frontend_origin: str = 'http://localhost:5174'
    n8n_ai_insights_url: str = 'https://bakkalifirdaous.app.n8n.cloud/webhook/tactixr/ai-insights'
    n8n_ai_insights_api_key: SecretStr = SecretStr('')
    n8n_ai_insights_timeout_seconds: float = Field(default=90, gt=0, le=180)


@lru_cache
def get_settings() -> Settings:
    return Settings()

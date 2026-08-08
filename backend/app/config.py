from pydantic import model_validator
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/ai_coach"
    sync_database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/ai_coach"
    openai_api_key: str = ""
    api_key: str = "dev-key-change-me"
    app_env: str = "development"
    realtime_model: str = "gpt-realtime-2.1"
    realtime_whisper_model: str = "gpt-realtime-whisper"
    realtime_base_url: str = "https://api.openai.com/v1/realtime"
    cost_per_minute_blended: float = 0.30
    session_max_minutes: int = 60
    session_warning_minutes: int = 30
    model_package_path: str = "app"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    @model_validator(mode="after")
    def _normalize_database_url(self) -> "Settings":
        # Heroku DATABASE_URL is postgres://... — derive driver-specific URLs.
        if self.database_url.startswith("postgres://"):
            self.sync_database_url = self.database_url.replace(
                "postgres://", "postgresql+psycopg2://", 1
            )
            self.database_url = self.database_url.replace(
                "postgres://", "postgresql+asyncpg://", 1
            )
        return self

    @model_validator(mode="after")
    def _enforce_production_api_key(self) -> "Settings":
        # The default value is public (it lives in the repo). Refuse to boot
        # in production with it — a leaked key = anyone can burn OpenAI spend.
        if self.app_env == "production" and self.api_key in ("", "dev-key-change-me"):
            raise ValueError(
                "API_KEY must be set to a non-default secret when APP_ENV=production"
            )
        return self


settings = Settings()

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/ai_coach"
    sync_database_url: str = "postgresql+psycopg2://postgres:postgres@localhost:5432/ai_coach"
    openai_api_key: str = ""
    api_key: str = "dev-key-change-me"
    realtime_model: str = "gpt-realtime-2"
    realtime_whisper_model: str = "gpt-realtime-whisper"
    realtime_base_url: str = "https://api.openai.com/v1/realtime"
    cost_per_minute_blended: float = 0.30
    session_max_minutes: int = 60
    session_warning_minutes: int = 30
    model_package_path: str = "app"

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}


settings = Settings()

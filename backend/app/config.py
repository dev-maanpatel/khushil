"""Environment configuration. Every value can be overridden with a RENALAI_* variable or backend/.env."""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RENALAI_", env_file=BACKEND / ".env", extra="ignore")

    data_dir: Path = BACKEND / "data"
    artifacts_dir: Path = BACKEND / "artifacts"
    database_url: str = f"sqlite:///{(BACKEND / 'artifacts' / 'renalai.db').as_posix()}"
    frontend_dist: Path = BACKEND.parent / "frontend" / "dist"
    cors_origins: list[str] = ["http://localhost:5173", "http://127.0.0.1:5173"]
    max_upload_bytes: int = 2_000_000
    max_upload_rows: int = 5_000
    seed: int = 42
    n_jobs: int = 4


settings = Settings()

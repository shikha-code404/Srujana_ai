import json
from datetime import date
from functools import lru_cache
from typing import Annotated

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration comes from environment variables (or a local .env file)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    EXHIBITION_MODE: bool = False
    PUBLIC_REGISTRATION_ENABLED: bool = True
    ENV: str = "dev"
    DATABASE_URL: str
    MIGRATION_DATABASE_URL: str | None = None
    REDIS_URL: str | None = None
    # NoDecode: otherwise pydantic-settings insists on JSON before the validator runs.
    CORS_ORIGINS: Annotated[list[str], NoDecode] = ["http://localhost:3000"]
    JWT_SECRET: SecretStr = Field(min_length=32)
    JWT_EXPIRE_MINUTES: int = 60
    SCHEDULER_ENABLED: bool = True
    EXHIBITION_DATE: date | None = None
    # Lets the simulator list chargers in dev or the private pilot.
    SIM_TOKEN: SecretStr | None = None
    # Razorpay TEST keys; the mock provider is used unless both are set.
    RAZORPAY_KEY_ID: str | None = None
    RAZORPAY_KEY_SECRET: SecretStr | None = None
    # TomTom traffic-aware routes; without a key, use the road-network estimate.
    TOMTOM_API_KEY: SecretStr | None = None
    TOMTOM_DAILY_SOFT_LIMIT: int = 2000
    GROQ_API_KEY: SecretStr | None = None
    GROQ_MODEL: str = "llama-3.1-8b-instant"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _split_origins(cls, v):
        # A plain comma-separated string, or a JSON list.
        if not isinstance(v, str):
            return v
        if v.strip().startswith("["):
            return json.loads(v)
        return [o.strip() for o in v.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()

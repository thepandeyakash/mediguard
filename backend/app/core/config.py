"""Application configuration loaded from environment variables.

Secrets are held as ``SecretStr`` values and are never serialized or logged.
A missing OCR key is a supported state: the app starts, ``/health`` works, and
OCR requests are rejected with HTTP 503.
"""

from functools import lru_cache
from pathlib import Path

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "mediguard-backend"
    ocr_space_api_key: SecretStr | None = None
    gemini_api_key: SecretStr | None = None
    gemini_model: str | None = None
    openfda_api_key: SecretStr | None = None
    allowed_origins: str = "http://localhost:5173"
    max_upload_size_mb: int = 1
    ocr_space_api_url: str = "https://api.ocr.space/parse/image"
    ocr_timeout_seconds: float = 30.0

    ddinter_data_dir: Path = BACKEND_DIR.parent / "data" / "ddinter"
    rxnorm_base_url: str = "https://rxnav.nlm.nih.gov/REST"
    rxnorm_timeout_seconds: float = 10.0
    rxnorm_max_attempts: int = 3
    max_analysis_medicines: int = 20
    openfda_base_url: str = "https://api.fda.gov"
    openfda_timeout_seconds: float = 4.0
    openfda_result_limit: int = 6

    @field_validator("ocr_space_api_key", "gemini_api_key", "openfda_api_key", mode="before")
    @classmethod
    def blank_secret_is_none(cls, value: object) -> object:
        if value is None or isinstance(value, SecretStr):
            return value
        text = str(value).strip()
        return text or None

    @field_validator("gemini_model", mode="before")
    @classmethod
    def blank_model_is_none(cls, value: object) -> object:
        if value is None:
            return None
        text = str(value).strip()
        return text or None

    @field_validator("max_upload_size_mb")
    @classmethod
    def positive_upload_limit(cls, value: int) -> int:
        if value < 1:
            raise ValueError("MAX_UPLOAD_SIZE_MB must be at least 1")
        return value

    @field_validator("rxnorm_max_attempts")
    @classmethod
    def positive_rxnorm_attempts(cls, value: int) -> int:
        if value < 1:
            raise ValueError("RXNORM_MAX_ATTEMPTS must be at least 1")
        return value

    @field_validator("rxnorm_timeout_seconds")
    @classmethod
    def positive_rxnorm_timeout(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("RXNORM_TIMEOUT_SECONDS must be greater than 0")
        return value

    @field_validator("max_analysis_medicines")
    @classmethod
    def positive_analysis_limit(cls, value: int) -> int:
        if value < 1:
            raise ValueError("MAX_ANALYSIS_MEDICINES must be at least 1")
        return value

    @field_validator("openfda_timeout_seconds")
    @classmethod
    def positive_openfda_timeout(cls, value: float) -> float:
        if value <= 0:
            raise ValueError("OPENFDA_TIMEOUT_SECONDS must be greater than 0")
        return value

    @field_validator("openfda_result_limit")
    @classmethod
    def valid_openfda_result_limit(cls, value: int) -> int:
        if not 1 <= value <= 10:
            raise ValueError("OPENFDA_RESULT_LIMIT must be between 1 and 10")
        return value

    @field_validator("rxnorm_base_url")
    @classmethod
    def clean_rxnorm_base_url(cls, value: str) -> str:
        cleaned = value.strip().rstrip("/")
        if not cleaned:
            raise ValueError("RXNORM_BASE_URL must not be blank")
        return cleaned

    @field_validator("openfda_base_url")
    @classmethod
    def clean_openfda_base_url(cls, value: str) -> str:
        cleaned = value.strip().rstrip("/")
        if not cleaned:
            raise ValueError("OPENFDA_BASE_URL must not be blank")
        return cleaned

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def cors_origins(self) -> list[str]:
        origins = [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]
        for origin in list(origins):
            if "localhost" in origin:
                alt = origin.replace("localhost", "127.0.0.1")
                if alt not in origins:
                    origins.append(alt)
            elif "127.0.0.1" in origin:
                alt = origin.replace("127.0.0.1", "localhost")
                if alt not in origins:
                    origins.append(alt)
        return origins

    @property
    def ocr_configured(self) -> bool:
        return self.ocr_space_api_key is not None

    @property
    def openfda_configured(self) -> bool:
        return self.openfda_api_key is not None

    @property
    def gemini_configured(self) -> bool:
        return self.gemini_api_key is not None and self.gemini_model is not None


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings instance (cached)."""
    return Settings()

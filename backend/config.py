"""Application configuration loaded from environment variables."""

from __future__ import annotations

import logging
import secrets
from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent


class Settings(BaseSettings):
    """Typed environment-based settings for the backend service."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    APP_NAME: str = "Secure Digital Evidence Preservation API"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    LOG_LEVEL: str = "INFO"

    # Database
    DATABASE_URL: str = "sqlite:///./evidence.db"

    # Blockchain simulation mode (centralized SQLite tamper-evident chain)
    BLOCKCHAIN_MODE: str = "python_simulation"

    # AI Chatbot (OpenAI or OpenAI-compatible provider like OpenRouter/Groq/Ollama)
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    OPENAI_BASE_URL: str = ""

    # Authentication & Security
    JWT_SECRET_KEY: str = Field(default="")
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30

    # Upload constraints
    MAX_UPLOAD_SIZE_MB: int = 100
    FRAGMENT_SIZE_BYTES: int = 1024 * 1024  # 1 MB fragments
    ALLOWED_EXTENSIONS: str = ".pdf,.jpg,.jpeg,.png,.docx,.txt,.csv,.zip,.mp3,.wav,.mp4"

    # CORS (React + Vite dev server)
    CORS_ORIGINS: str = "http://localhost:5173"

    # Storage directories (relative to backend/)
    UPLOAD_DIR: str = "uploads"
    REPORTS_DIR: str = "reports"
    LOGS_DIR: str = "logs"

    # Ephemeral secret generated only when JWT_SECRET_KEY is not set in env
    _ephemeral_jwt_secret: str = ""

    def get_jwt_secret_key(self) -> str:
        """Return configured JWT secret or an ephemeral CSPRNG secret for local dev."""
        if self.JWT_SECRET_KEY and len(self.JWT_SECRET_KEY.strip()) >= 16:
            return self.JWT_SECRET_KEY.strip()
        if not self._ephemeral_jwt_secret:
            self._ephemeral_jwt_secret = secrets.token_urlsafe(48)
            logging.getLogger("evidence.config").warning(
                "JWT_SECRET_KEY is missing or shorter than 16 characters. "
                "Using an ephemeral runtime secret; tokens will reset on restart. "
                "Set JWT_SECRET_KEY in backend/.env for persistent sessions."
            )
        return self._ephemeral_jwt_secret

    @property
    def is_jwt_secret_configured(self) -> bool:
        return bool(self.JWT_SECRET_KEY and len(self.JWT_SECRET_KEY.strip()) >= 16)

    @property
    def max_upload_size_bytes(self) -> int:
        return self.MAX_UPLOAD_SIZE_MB * 1024 * 1024

    @property
    def allowed_extensions_set(self) -> set[str]:
        exts = set()
        for raw in self.ALLOWED_EXTENSIONS.split(","):
            cleaned = raw.strip().lower()
            if not cleaned:
                continue
            if not cleaned.startswith("."):
                cleaned = f".{cleaned}"
            exts.add(cleaned)
        return exts

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        return [o for o in origins if o != "*"] or ["http://localhost:5173"]

    @property
    def upload_path(self) -> Path:
        path = Path(self.UPLOAD_DIR)
        return path if path.is_absolute() else (BASE_DIR / path).resolve()

    @property
    def reports_path(self) -> Path:
        path = Path(self.REPORTS_DIR)
        return path if path.is_absolute() else (BASE_DIR / path).resolve()

    @property
    def logs_path(self) -> Path:
        path = Path(self.LOGS_DIR)
        return path if path.is_absolute() else (BASE_DIR / path).resolve()

    def ensure_directories(self) -> None:
        self.upload_path.mkdir(parents=True, exist_ok=True)
        self.reports_path.mkdir(parents=True, exist_ok=True)
        self.logs_path.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    settings.ensure_directories()
    return settings

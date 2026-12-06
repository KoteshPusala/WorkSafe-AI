import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "sqlite:///./safevision.db"
    SECRET_KEY: str = "change-this-to-a-long-random-secret-key-minimum-32-chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    FRONTEND_ORIGINS: str = "http://localhost:5173,http://localhost:3000,http://127.0.0.1:5173,http://127.0.0.1:3000,http://localhost:8000,http://127.0.0.1:8000,http://localhost:4173,http://127.0.0.1:4173"

    UPLOAD_DIR: str = "./uploads"
    MEDIA_DIR: str = "./media"

    MODEL_WEIGHTS_PATH: str = "./models/yolov8n.pt"
    MODEL_CONFIDENCE: float = 0.25
    MODEL_IOU: float = 0.45

    MAX_IMAGE_SIZE_MB: int = 20
    MAX_VIDEO_SIZE_MB: int = 500
    MAX_VIDEO_DURATION_SECONDS: int = 300
    VIDEO_FRAME_INTERVAL: float = 1.0
    MAX_FRAMES_PER_VIDEO: int = 300

    DEMO_MODE: bool = True

    SEED_ADMIN_EMAIL: str = "admin@safevision.ai"
    SEED_ADMIN_PASSWORD: str = "AdminPass123!"
    SEED_ADMIN_NAME: str = "SafeVision Admin"
    SEED_ORG_NAME: str = "SafeVision Demo Org"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

    @property
    def resolved_upload_dir(self) -> Path:
        p = Path(self.UPLOAD_DIR)
        if not p.is_absolute():
            backend_dir = Path(__file__).resolve().parent.parent.parent
            sub = self.UPLOAD_DIR[2:] if self.UPLOAD_DIR.startswith("./") else self.UPLOAD_DIR
            return (backend_dir / sub).resolve()
        return p.resolve()

    @property
    def resolved_media_dir(self) -> Path:
        p = Path(self.MEDIA_DIR)
        if not p.is_absolute():
            backend_dir = Path(__file__).resolve().parent.parent.parent
            sub = self.MEDIA_DIR[2:] if self.MEDIA_DIR.startswith("./") else self.MEDIA_DIR
            return (backend_dir / sub).resolve()
        return p.resolve()

    @property
    def frontend_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.FRONTEND_ORIGINS.split(",") if origin.strip()]

    @property
    def resolved_database_url(self) -> str:
        url = self.DATABASE_URL
        if url.startswith("sqlite"):
            # Anchor relative SQLite URLs to the backend directory absolute path
            # so the exact same database file is used regardless of the calling process working directory
            if "///." in url or "//." in url or (not url.startswith("sqlite:////") and ":\\" not in url and ":/" not in url):
                backend_dir = Path(__file__).resolve().parent.parent.parent
                db_name = url.split("sqlite:///")[-1] if "sqlite:///" in url else url.split("sqlite://")[-1]
                if db_name.startswith("./"):
                    db_name = db_name[2:]
                db_path = (backend_dir / db_name).resolve()
                return f"sqlite:///{db_path.as_posix()}"
        return url


settings = Settings()

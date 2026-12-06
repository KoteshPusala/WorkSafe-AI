import os
import uuid
import shutil
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Union
from PIL import Image
from app.core.config import settings

logger = logging.getLogger(__name__)


@dataclass
class ValidationResult:
    is_valid: bool
    error_message: str = ""
    width: int = 0
    height: int = 0
    duration_seconds: float = 0.0


class StorageService:
    def __init__(self):
        self.upload_dir = Path(settings.UPLOAD_DIR).resolve()
        self.media_dir = Path(settings.MEDIA_DIR).resolve()
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.media_dir.mkdir(parents=True, exist_ok=True)

    def _sanitize_extension(self, filename: str) -> str:
        ext = os.path.splitext(filename)[1].lower()
        if ext in [".jpg", ".jpeg", ".png", ".webp", ".mp4", ".mov", ".avi", ".mkv"]:
            return ext
        return ".bin"

    def save_upload(self, file_obj: BinaryIO, original_filename: str) -> str:
        """
        Saves uploaded file using a UUID-generated filename to prevent path traversal
        and collision. Returns storage_key.
        """
        ext = self._sanitize_extension(original_filename)
        storage_key = f"{uuid.uuid4()}{ext}"
        target_path = self.upload_dir / storage_key

        with open(target_path, "wb") as buffer:
            shutil.copyfileobj(file_obj, buffer)

        logger.info(f"Saved upload to {target_path} (key: {storage_key})")
        return storage_key

    def save_media_image(self, image: Image.Image, extension: str = ".jpg") -> str:
        """
        Saves generated media (e.g., annotated image) to MEDIA_DIR.
        """
        if not extension.startswith("."):
            extension = f".{extension}"
        storage_key = f"annotated_{uuid.uuid4()}{extension}"
        target_path = self.media_dir / storage_key
        image.save(str(target_path), format="JPEG" if extension in [".jpg", ".jpeg"] else "PNG", quality=90)
        return storage_key

    def get_file_path(self, storage_key: str) -> Path:
        """
        Resolves file path securely, verifying no directory traversal.
        Checks MEDIA_DIR then UPLOAD_DIR.
        """
        clean_name = Path(storage_key).name
        if not clean_name or clean_name != storage_key:
            raise ValueError("Invalid storage key format")

        media_path = (self.media_dir / clean_name).resolve()
        if media_path.exists() and str(media_path).startswith(str(self.media_dir)):
            return media_path

        upload_path = (self.upload_dir / clean_name).resolve()
        if upload_path.exists() and str(upload_path).startswith(str(self.upload_dir)):
            return upload_path

        # If not found yet, default to upload_dir target
        return upload_path

    def validate_image(self, file_path: Union[str, Path]) -> ValidationResult:
        p = Path(file_path)
        if not p.exists():
            return ValidationResult(is_valid=False, error_message="File does not exist")

        size_mb = p.stat().st_size / (1024 * 1024)
        if size_mb > settings.MAX_IMAGE_SIZE_MB:
            return ValidationResult(
                is_valid=False,
                error_message=f"Image size {size_mb:.1f}MB exceeds limit of {settings.MAX_IMAGE_SIZE_MB}MB"
            )

        try:
            with Image.open(p) as img:
                img.verify()
            with Image.open(p) as img:
                w, h = img.size
                return ValidationResult(is_valid=True, width=w, height=h)
        except Exception as e:
            return ValidationResult(is_valid=False, error_message=f"Invalid image format: {e}")

    def validate_video(self, file_path: Union[str, Path]) -> ValidationResult:
        p = Path(file_path)
        if not p.exists():
            return ValidationResult(is_valid=False, error_message="File does not exist")

        size_mb = p.stat().st_size / (1024 * 1024)
        if size_mb > settings.MAX_VIDEO_SIZE_MB:
            return ValidationResult(
                is_valid=False,
                error_message=f"Video size {size_mb:.1f}MB exceeds maximum limit of {settings.MAX_VIDEO_SIZE_MB}MB"
            )

        from app.vision.frame_extractor import FrameExtractor
        try:
            meta = FrameExtractor.get_video_metadata(str(p))
            if meta.duration_seconds > settings.MAX_VIDEO_DURATION_SECONDS:
                return ValidationResult(
                    is_valid=False,
                    error_message=f"Video duration {meta.duration_seconds:.1f}s exceeds limit of {settings.MAX_VIDEO_DURATION_SECONDS}s"
                )
            return ValidationResult(
                is_valid=True,
                width=meta.width,
                height=meta.height,
                duration_seconds=meta.duration_seconds
            )
        except Exception as e:
            return ValidationResult(is_valid=False, error_message=f"Invalid video format: {e}")

    def delete_file(self, storage_key: str) -> bool:
        try:
            path = self.get_file_path(storage_key)
            if path.exists():
                os.remove(path)
                return True
        except Exception as e:
            logger.error(f"Failed to delete file {storage_key}: {e}")
        return False

import os
import logging
from pathlib import Path
from typing import List, Dict, Any, Optional
from app.core.config import settings

logger = logging.getLogger(__name__)


class ModelLoader:
    _instance: Optional["ModelLoader"] = None

    def __init__(self):
        self._model = None
        self._is_available = False
        self._demo_mode = settings.DEMO_MODE
        self._device = "cpu"
        self._model_name = os.path.basename(settings.MODEL_WEIGHTS_PATH)
        self._class_names: List[str] = []
        self._supports_ppe = False

        self._initialize()

    def _initialize(self):
        # Determine device
        try:
            import torch
            if torch.cuda.is_available():
                self._device = "cuda"
            else:
                self._device = "cpu"
        except ImportError:
            self._device = "cpu"

        weights_path = settings.MODEL_WEIGHTS_PATH
        if not os.path.exists(weights_path):
            backend_dir = Path(__file__).resolve().parent.parent.parent
            candidate = backend_dir / weights_path.replace("./", "")
            if candidate.exists():
                weights_path = str(candidate)

        if not os.path.exists(weights_path):
            logger.warning(
                f"Model weights file not found at {weights_path}. Enabling DEMO_MODE automatically."
            )
            self._demo_mode = True
            self._is_available = False
            self._class_names = [
                "person", "helmet", "safety_vest", "goggles", "gloves", "safety_boots"
            ]
            self._supports_ppe = True
            return

        # Attempt to load model with ultralytics
        try:
            from ultralytics import YOLO
            self._model = YOLO(weights_path)
            self._is_available = True
            if hasattr(self._model, "names") and self._model.names:
                self._class_names = list(self._model.names.values())
            else:
                self._class_names = ["person"]

            # Check if PPE classes exist in model
            ppe_keywords = ["helmet", "vest", "goggle", "glove", "boot", "mask"]
            self._supports_ppe = any(
                any(kw in name.lower() for kw in ppe_keywords)
                for name in self._class_names
            )
            logger.info(f"Model loaded successfully from {weights_path} on {self._device}.")
        except Exception as e:
            logger.warning(f"Failed to load YOLO model: {e}. Falling back to DEMO_MODE.")
            self._demo_mode = True
            self._is_available = False
            self._class_names = [
                "person", "helmet", "safety_vest", "goggles", "gloves", "safety_boots"
            ]
            self._supports_ppe = True

    @property
    def model(self):
        return self._model

    @property
    def is_available(self) -> bool:
        return self._is_available

    @property
    def demo_mode(self) -> bool:
        return self._demo_mode

    @property
    def model_name(self) -> str:
        return self._model_name

    @property
    def model_classes(self) -> List[str]:
        return self._class_names

    @property
    def device(self) -> str:
        return self._device

    @property
    def supports_ppe(self) -> bool:
        return self._supports_ppe

    def model_health(self) -> Dict[str, Any]:
        return {
            "status": "online" if self._is_available or self._demo_mode else "offline",
            "demo_mode": self._demo_mode,
            "supports_ppe": self._supports_ppe,
            "model_name": self._model_name,
            "device": self._device,
            "class_names": self._class_names,
        }

    @classmethod
    def get_instance(cls) -> "ModelLoader":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

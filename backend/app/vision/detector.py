import os
import logging
from dataclasses import dataclass
from typing import List, Optional
from PIL import Image
import numpy as np

from app.vision.model_loader import ModelLoader
from app.vision.class_mapping import map_to_canonical

logger = logging.getLogger(__name__)


@dataclass
class DetectionResult:
    class_name: str
    canonical_class: str
    confidence: float
    bbox: List[float]  # [x1, y1, x2, y2]
    frame_index: int = 0
    timestamp_seconds: float = 0.0
    associated_person_detection_id: Optional[str] = None


class Detector:
    def __init__(self, model_loader: Optional[ModelLoader] = None):
        self.loader = model_loader or ModelLoader.get_instance()

    def detect_image(
        self,
        image_path: str,
        confidence_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        frame_index: int = 0,
        timestamp_seconds: float = 0.0,
    ) -> List[DetectionResult]:
        if not os.path.exists(image_path):
            raise FileNotFoundError(f"Image not found at {image_path}")

        try:
            with Image.open(image_path) as img:
                width, height = img.size
        except Exception:
            width, height = 1280, 720

        if self.loader.demo_mode or not self.loader.is_available:
            return self._generate_demo_detections(
                width=width,
                height=height,
                confidence_threshold=confidence_threshold,
                frame_index=frame_index,
                timestamp_seconds=timestamp_seconds,
            )

        return self._detect_with_model(
            source=image_path,
            confidence_threshold=confidence_threshold,
            iou_threshold=iou_threshold,
            frame_index=frame_index,
            timestamp_seconds=timestamp_seconds,
        )

    def detect_frame(
        self,
        frame_array: np.ndarray,
        confidence_threshold: float = 0.25,
        iou_threshold: float = 0.45,
        frame_index: int = 0,
        timestamp_seconds: float = 0.0,
    ) -> List[DetectionResult]:
        height, width = frame_array.shape[:2]

        if self.loader.demo_mode or not self.loader.is_available:
            return self._generate_demo_detections(
                width=width,
                height=height,
                confidence_threshold=confidence_threshold,
                frame_index=frame_index,
                timestamp_seconds=timestamp_seconds,
            )

        return self._detect_with_model(
            source=frame_array,
            confidence_threshold=confidence_threshold,
            iou_threshold=iou_threshold,
            frame_index=frame_index,
            timestamp_seconds=timestamp_seconds,
        )

    def _detect_with_model(
        self,
        source,
        confidence_threshold: float,
        iou_threshold: float,
        frame_index: int,
        timestamp_seconds: float,
    ) -> List[DetectionResult]:
        results: List[DetectionResult] = []
        try:
            predictions = self.loader.model.predict(
                source=source,
                conf=confidence_threshold,
                iou=iou_threshold,
                device=self.loader.device,
                verbose=False,
            )

            for pred in predictions:
                boxes = pred.boxes
                if boxes is None:
                    continue

                for box in boxes:
                    conf = float(box.conf[0].item())
                    if conf < confidence_threshold:
                        continue

                    cls_id = int(box.cls[0].item())
                    class_name = self.loader.model.names.get(cls_id, str(cls_id))
                    canonical = map_to_canonical(class_name)

                    if not canonical:
                        continue

                    coords = [float(x.item()) for x in box.xyxy[0]]
                    results.append(
                        DetectionResult(
                            class_name=class_name,
                            canonical_class=canonical,
                            confidence=round(conf, 3),
                            bbox=[round(c, 2) for c in coords],
                            frame_index=frame_index,
                            timestamp_seconds=round(timestamp_seconds, 2),
                        )
                    )
        except Exception as e:
            logger.error(f"Inference error: {e}. Falling back to demo detections for this item.")
            return self._generate_demo_detections(
                width=1280,
                height=720,
                confidence_threshold=confidence_threshold,
                frame_index=frame_index,
                timestamp_seconds=timestamp_seconds,
            )

        return results

    def _generate_demo_detections(
        self,
        width: int,
        height: int,
        confidence_threshold: float,
        frame_index: int,
        timestamp_seconds: float,
    ) -> List[DetectionResult]:
        """
        Generates deterministic, realistic demo detections clearly flagged as simulated fixtures.

        Worker layout:
          WORKER-001 (left):   Fully compliant – helmet ON head, vest on torso, boots on feet
          WORKER-002 (center): Non-compliant  – explicit no_helmet in head zone, vest present
          WORKER-003 (right):  Helmet held in hand (torso zone) → NOT treated as worn,
                               no_safety_vest detected, review required for boots

        This demonstrates the strict spatial wearing check:
        a helmet in the hand/torso zone does NOT count as compliant head protection.
        """
        raw_fixtures = [
            # ── WORKER-001: Compliant worker ──────────────────────────────────
            {"cls": "person",        "conf": 0.94, "bbox": [0.05 * width, 0.18 * height, 0.30 * width, 0.93 * height]},
            # Helmet clearly on head zone (top 28% of person bbox = y: 0.18h → ~0.37h)
            {"cls": "helmet",        "conf": 0.91, "bbox": [0.09 * width, 0.18 * height, 0.26 * width, 0.34 * height]},
            {"cls": "safety_vest",   "conf": 0.88, "bbox": [0.08 * width, 0.37 * height, 0.29 * width, 0.65 * height]},
            {"cls": "safety_boots",  "conf": 0.84, "bbox": [0.09 * width, 0.78 * height, 0.28 * width, 0.93 * height]},

            # ── WORKER-002: Explicit no_helmet violation ───────────────────────
            {"cls": "person",        "conf": 0.92, "bbox": [0.37 * width, 0.20 * height, 0.63 * width, 0.91 * height]},
            # no_helmet detection in head zone → confirmed VIOLATION
            {"cls": "no_helmet",     "conf": 0.87, "bbox": [0.41 * width, 0.20 * height, 0.59 * width, 0.37 * height]},
            {"cls": "safety_vest",   "conf": 0.85, "bbox": [0.39 * width, 0.38 * height, 0.61 * width, 0.65 * height]},
            # No boots detected – will trigger REVIEW_REQUIRED via visual cue check

            # ── WORKER-003: Helmet held at hand level (non-compliant) ─────────
            {"cls": "person",        "conf": 0.88, "bbox": [0.68 * width, 0.22 * height, 0.95 * width, 0.94 * height]},
            # Helmet bbox is at TORSO/HAND level (60-75% of person height) → NOT in head zone
            # The strict zone check will NOT credit this as worn-on-head
            {"cls": "helmet",        "conf": 0.80, "bbox": [0.70 * width, 0.63 * height, 0.86 * width, 0.78 * height]},
            # Explicit no vest
            {"cls": "no_safety_vest","conf": 0.82, "bbox": [0.70 * width, 0.38 * height, 0.93 * width, 0.68 * height]},
        ]

        results: List[DetectionResult] = []
        for item in raw_fixtures:
            conf = item["conf"]
            if conf >= confidence_threshold:
                canonical = map_to_canonical(item["cls"]) or item["cls"]
                results.append(
                    DetectionResult(
                        class_name=f"[DEMO] {item['cls']}",
                        canonical_class=canonical,
                        confidence=conf,
                        bbox=[round(c, 2) for c in item["bbox"]],
                        frame_index=frame_index,
                        timestamp_seconds=round(timestamp_seconds, 2),
                    )
                )

        return results

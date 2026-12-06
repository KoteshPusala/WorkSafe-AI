import logging
from dataclasses import dataclass
from typing import List, Optional
import numpy as np

logger = logging.getLogger(__name__)


@dataclass
class VideoMetadata:
    duration_seconds: float
    fps: float
    width: int
    height: int
    total_frames: int


@dataclass
class FrameData:
    frame_index: int
    timestamp_seconds: float
    image_array: np.ndarray


class FrameExtractor:
    @staticmethod
    def get_video_metadata(video_path: str) -> VideoMetadata:
        try:
            import cv2
        except ImportError:
            logger.warning("OpenCV not installed, returning dummy video metadata")
            return VideoMetadata(duration_seconds=10.0, fps=30.0, width=1280, height=720, total_frames=300)

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            raise ValueError(f"Could not open video file: {video_path}")

        try:
            fps = float(cap.get(cv2.CAP_PROP_FPS)) or 30.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT)) or 0
            width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or 1280
            height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or 720
            duration = (total_frames / fps) if fps > 0 else 0.0

            return VideoMetadata(
                duration_seconds=round(duration, 2),
                fps=round(fps, 2),
                width=width,
                height=height,
                total_frames=total_frames,
            )
        finally:
            cap.release()

    @staticmethod
    def extract_frames(
        video_path: str,
        interval_seconds: float = 1.0,
        max_frames: int = 300
    ) -> List[FrameData]:
        try:
            import cv2
        except ImportError:
            logger.warning("OpenCV not installed, generating empty frames list")
            return []

        cap = cv2.VideoCapture(video_path)
        if not cap.isOpened():
            logger.error(f"Failed to open video at {video_path}")
            return []

        frames: List[FrameData] = []
        try:
            fps = float(cap.get(cv2.CAP_PROP_FPS))
            if fps <= 0:
                fps = 30.0

            frame_interval_count = max(1, int(round(fps * interval_seconds)))
            current_frame_idx = 0
            extracted_count = 0

            while cap.isOpened() and extracted_count < max_frames:
                ret, frame = cap.read()
                if not ret or frame is None:
                    break

                if current_frame_idx % frame_interval_count == 0:
                    timestamp = round(current_frame_idx / fps, 2)
                    # Convert BGR to RGB
                    rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    frames.append(
                        FrameData(
                            frame_index=current_frame_idx,
                            timestamp_seconds=timestamp,
                            image_array=rgb_frame,
                        )
                    )
                    extracted_count += 1

                current_frame_idx += 1

            logger.info(f"Extracted {len(frames)} frames from video: {video_path}")
            return frames
        except Exception as e:
            logger.error(f"Error extracting video frames: {e}")
            return frames
        finally:
            cap.release()

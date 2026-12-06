import os
import logging
from typing import List, Union, Optional, Any, Dict, Tuple
import numpy as np
import cv2
from PIL import Image

from app.vision.detector import DetectionResult

logger = logging.getLogger(__name__)

# BGR Color Definitions for OpenCV
# Green = Compliant
COLOR_COMPLIANT_BGR = (46, 204, 113)    # Bright Safety Green #2ECC71
# Red = Safety Violation
COLOR_VIOLATION_BGR = (41, 57, 235)     # Bright Safety Red #EB3929
# Yellow = Uncertain
COLOR_UNCERTAIN_BGR = (25, 195, 245)    # Safety Yellow / Amber #F5C319

COLOR_TEXT_WHITE = (255, 255, 255)
COLOR_TEXT_BLACK = (10, 15, 25)


class Annotator:
    @staticmethod
    def _is_in_head_zone(ppe_box: List[float], person_box: List[float]) -> bool:
        """Check if PPE box is in upper 30% of person bbox."""
        px1, py1, px2, py2 = person_box
        ph = py2 - py1
        pw = px2 - px1
        margin_x = pw * 0.20
        margin_y = ph * 0.10
        head_y2 = py1 + ph * 0.30

        hx1 = px1 - margin_x
        hy1 = py1 - margin_y
        hx2 = px2 + margin_x
        hy2 = head_y2

        ix1 = max(ppe_box[0], hx1)
        iy1 = max(ppe_box[1], hy1)
        ix2 = min(ppe_box[2], hx2)
        iy2 = min(ppe_box[3], hy2)

        if ix2 <= ix1 or iy2 <= iy1:
            return False
        inter = (ix2 - ix1) * (iy2 - iy1)
        ppe_area = max(1.0, (ppe_box[2] - ppe_box[0]) * (ppe_box[3] - ppe_box[1]))
        return (inter / ppe_area) >= 0.20

    @staticmethod
    def _is_in_person_body(ppe_box: List[float], person_box: List[float]) -> bool:
        """Check if PPE box overlaps person overall body."""
        px1, py1, px2, py2 = person_box
        pw = px2 - px1
        ph = py2 - py1
        margin_x = pw * 0.20
        margin_y = ph * 0.10

        ix1 = max(ppe_box[0], px1 - margin_x)
        iy1 = max(ppe_box[1], py1 - margin_y)
        ix2 = min(ppe_box[2], px2 + margin_x)
        iy2 = min(ppe_box[3], py2 + margin_y)

        if ix2 <= ix1 or iy2 <= iy1:
            return False
        inter = (ix2 - ix1) * (iy2 - iy1)
        ppe_area = max(1.0, (ppe_box[2] - ppe_box[0]) * (ppe_box[3] - ppe_box[1]))
        return (inter / ppe_area) >= 0.20

    @classmethod
    def draw_annotations_opencv(
        cls,
        image_input: Union[str, np.ndarray, Image.Image],
        detections: List[DetectionResult],
        findings: Optional[List[Any]] = None,
        eval_stats: Optional[dict] = None,
    ) -> np.ndarray:
        """
        Draws precise OpenCV bounding boxes directly over the original image.
        Preserves original image resolution and aspect ratio.

        Color Coding:
          - GREEN:  Worker wearing all required PPE correctly (Label: Worker X – COMPLIANT)
          - RED:    Worker missing required PPE (Label: Worker X – HELMET MISSING / HELMET NOT WORN)
          - YELLOW: Detection uncertain or PPE association inconclusive (Label: Worker X – UNCERTAIN)
        """
        # Load image into numpy BGR array
        if isinstance(image_input, str):
            img_bgr = cv2.imread(image_input)
            if img_bgr is None:
                raise ValueError(f"Could not load image from {image_input}")
        elif isinstance(image_input, np.ndarray):
            img_bgr = image_input.copy()
            if len(img_bgr.shape) == 3 and img_bgr.shape[2] == 4:
                img_bgr = cv2.cvtColor(img_bgr, cv2.COLOR_BGRA2BGR)
        elif isinstance(image_input, Image.Image):
            rgb = np.array(image_input.convert("RGB"))
            img_bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
        else:
            raise ValueError(f"Unsupported image type: {type(image_input)}")

        ih, iw = img_bgr.shape[:2]
        min_dim = min(ih, iw)

        # Base scales
        box_thickness = max(3, int(min_dim * 0.0040))
        base_font_scale = max(0.60, min_dim * 0.00095)

        # Separate persons from PPE detections
        persons = [(i, d) for i, d in enumerate(detections) if d.canonical_class == "person"]
        # Sort persons left-to-right by x1 coordinate for consistent numbering
        persons.sort(key=lambda item: item[1].bbox[0])

        ppe_items = [(i, d) for i, d in enumerate(detections) if d.canonical_class != "person"]

        # Map findings per person
        person_findings: Dict[int, List[Any]] = {}
        target_findings: Dict[int, List[Any]] = {}
        if findings:
            for f in findings:
                p_idx = getattr(f, "associated_person_index", None)
                if p_idx is not None:
                    person_findings.setdefault(p_idx, []).append(f)
                t_idx = getattr(f, "target_detection_index", None)
                if t_idx is not None:
                    target_findings.setdefault(t_idx, []).append(f)

        # Track occupied badge regions to prevent overlap
        occupied_badges: List[Tuple[int, int, int, int]] = []

        # -----------------------------------------------------------------
        # STEP 1: Draw Worker Bounding Boxes & Badges FIRST
        # -----------------------------------------------------------------
        for worker_num, (p_idx, person_det) in enumerate(persons, start=1):
            px1, py1, px2, py2 = [int(round(c)) for c in person_det.bbox]
            px1, py1 = max(0, min(px1, iw - 1)), max(0, min(py1, ih - 1))
            px2, py2 = max(px1 + 4, min(px2, iw)), max(py1 + 4, min(py2, ih))
            pw = px2 - px1

            p_findings = person_findings.get(p_idx, [])
            violations = [f for f in p_findings if getattr(f, "assessment_status", "") == "VIOLATION"]

            # Check helmet status specifically for this worker
            helmet_in_hand = False
            helmet_on_head = False
            for _, h_det in ppe_items:
                if h_det.canonical_class == "helmet":
                    if cls._is_in_head_zone(h_det.bbox, person_det.bbox):
                        helmet_on_head = True
                    elif cls._is_in_person_body(h_det.bbox, person_det.bbox):
                        helmet_in_hand = True

            # Determine Worker Color & Label according to strict instructions:
            # GREEN: Worker wearing all required PPE correctly -> "Worker 1 – COMPLIANT"
            # RED: Worker missing required PPE -> "Worker 2 – HELMET MISSING" / "Worker 2 - HELMET NOT WORN"
            # YELLOW: Detection uncertain or PPE association inconclusive -> "Worker 3 – UNCERTAIN"
            if violations or helmet_in_hand:
                worker_color = COLOR_VIOLATION_BGR
                if helmet_in_hand:
                    worker_label = f"Worker {worker_num} - HELMET NOT WORN"
                else:
                    # Identify the primary violation category
                    primary_v = violations[0] if violations else None
                    v_cat = getattr(primary_v, "category", "ppe").lower() if primary_v else "ppe"
                    if "helmet" in v_cat:
                        worker_label = f"Worker {worker_num} - HELMET MISSING"
                    elif "vest" in v_cat:
                        worker_label = f"Worker {worker_num} - VEST MISSING"
                    elif "goggle" in v_cat:
                        worker_label = f"Worker {worker_num} - GOGGLES MISSING"
                    elif "glove" in v_cat:
                        worker_label = f"Worker {worker_num} - GLOVES MISSING"
                    elif "boot" in v_cat:
                        worker_label = f"Worker {worker_num} - BOOTS MISSING"
                    else:
                        worker_label = f"Worker {worker_num} - {v_cat.upper()} MISSING"

            elif not helmet_on_head and any(getattr(f, "category", "") == "helmet" for f in p_findings):
                # Helmet missing
                worker_color = COLOR_VIOLATION_BGR
                worker_label = f"Worker {worker_num} - HELMET MISSING"

            elif person_det.confidence < 0.40:
                worker_color = COLOR_UNCERTAIN_BGR
                worker_label = f"Worker {worker_num} - UNCERTAIN"

            else:
                worker_color = COLOR_COMPLIANT_BGR
                worker_label = f"Worker {worker_num} - COMPLIANT"

            # Draw worker rectangle (thick prominent box)
            cv2.rectangle(img_bgr, (px1, py1), (px2, py2), worker_color, box_thickness)

            # Fit font scale so badge comfortably fits within worker width (or max allowable width)
            font_scale = cls._fit_font_scale(worker_label, base_font_scale, max_width=max(pw + 30, int(iw * 0.32)))
            thickness = max(2, int(font_scale * 2.0))

            # Draw badge above worker box (or inside if at top border or colliding)
            badge_rect = cls._draw_label_badge(
                img_bgr,
                label=worker_label,
                x=px1,
                y=py1,
                color_bgr=worker_color,
                font_scale=font_scale,
                thickness=thickness,
                occupied=occupied_badges,
                preferred_inside=(py1 < int(font_scale * 35)),
            )
            occupied_badges.append(badge_rect)

        # -----------------------------------------------------------------
        # STEP 2: Draw PPE Detections with Non-Colliding Badges
        # -----------------------------------------------------------------
        for idx, det in ppe_items:
            cat = det.canonical_class.lower()
            x1, y1, x2, y2 = [int(round(c)) for c in det.bbox]
            x1, y1 = max(0, min(x1, iw - 1)), max(0, min(y1, ih - 1))
            x2, y2 = max(x1 + 2, min(x2, iw)), max(y1 + 2, min(y2, ih))
            item_w = x2 - x1

            t_list = target_findings.get(idx, [])
            is_violation = cat.startswith("no_") or any(
                getattr(f, "assessment_status", "") == "VIOLATION" for f in t_list
            )
            is_review = any(
                getattr(f, "assessment_status", "") == "REVIEW_REQUIRED" for f in t_list
            )

            # Check if this is a helmet held in hand or not on head
            is_helmet_held_in_hand = False
            is_helmet_on_head = False
            if cat == "helmet":
                for _, p_det in persons:
                    if cls._is_in_head_zone(det.bbox, p_det.bbox):
                        is_helmet_on_head = True
                        break
                    elif cls._is_in_person_body(det.bbox, p_det.bbox):
                        is_helmet_held_in_hand = True

            if cat.startswith("no_"):
                box_color = COLOR_VIOLATION_BGR
                item_name = cat.replace("no_", "").replace("_", " ").title()
                label = f"No {item_name}"
            elif cat == "helmet":
                if is_helmet_on_head:
                    box_color = COLOR_COMPLIANT_BGR
                    label = f"Helmet (Worn) {int(det.confidence * 100)}%"
                elif is_helmet_held_in_hand:
                    box_color = COLOR_VIOLATION_BGR
                    label = f"Helmet (Not Worn) {int(det.confidence * 100)}%"
                else:
                    box_color = COLOR_UNCERTAIN_BGR
                    label = f"Helmet (Unassigned) {int(det.confidence * 100)}%"
            elif is_violation:
                box_color = COLOR_VIOLATION_BGR
                label = f"{cat.replace('_', ' ').title()} Violation"
            elif is_review or det.confidence < 0.35:
                box_color = COLOR_UNCERTAIN_BGR
                label = f"{cat.replace('_', ' ').title()} (Uncertain)"
            else:
                box_color = COLOR_COMPLIANT_BGR
                label = f"{cat.replace('_', ' ').title()} {int(det.confidence * 100)}%"

            # Draw PPE rectangle
            cv2.rectangle(img_bgr, (x1, y1), (x2, y2), box_color, max(2, box_thickness - 1))

            # Fit PPE font scale
            ppe_scale = cls._fit_font_scale(label, base_font_scale * 0.72, max_width=max(item_w + 20, int(iw * 0.25)))
            ppe_thickness = max(1, int(ppe_scale * 1.8))

            # Draw PPE badge: For head items like helmets, place badge at BOTTOM of PPE box (inside or below)
            # so it never collides with the worker badge placed at top of worker
            if cat in ("helmet", "no_helmet", "goggles", "respirator"):
                badge_rect = cls._draw_label_badge(
                    img_bgr,
                    label=label,
                    x=x1,
                    y=y2,  # Place at bottom of helmet box!
                    color_bgr=box_color,
                    font_scale=ppe_scale,
                    thickness=ppe_thickness,
                    occupied=occupied_badges,
                    preferred_inside=True,
                )
            else:
                badge_rect = cls._draw_label_badge(
                    img_bgr,
                    label=label,
                    x=x1,
                    y=y1,
                    color_bgr=box_color,
                    font_scale=ppe_scale,
                    thickness=ppe_thickness,
                    occupied=occupied_badges,
                    preferred_inside=False,
                )
            occupied_badges.append(badge_rect)

        return img_bgr

    @staticmethod
    def _fit_font_scale(text: str, initial_scale: float, max_width: int) -> float:
        """Gradually scales down font scale until text fits within max_width."""
        font = cv2.FONT_HERSHEY_SIMPLEX
        scale = initial_scale
        while scale > 0.40:
            (tw, _), _ = cv2.getTextSize(text, font, scale, max(1, int(scale * 1.8)))
            if tw + 16 <= max_width:
                break
            scale -= 0.05
        return round(scale, 2)

    @classmethod
    def _draw_label_badge(
        cls,
        img: np.ndarray,
        label: str,
        x: int,
        y: int,
        color_bgr: tuple,
        font_scale: float,
        thickness: int,
        occupied: Optional[List[Tuple[int, int, int, int]]] = None,
        preferred_inside: bool = False,
    ) -> Tuple[int, int, int, int]:
        """
        Draws an antialiased, bold label badge with solid background and crisp contrast.
        Intelligently resolves collisions so badges never overlap or get clipped.
        """
        font = cv2.FONT_HERSHEY_SIMPLEX
        (tw, th), baseline = cv2.getTextSize(label, font, font_scale, thickness)
        pad_x = max(6, int(font_scale * 8))
        pad_y = max(4, int(font_scale * 6))
        ih, iw = img.shape[:2]

        badge_h = th + pad_y * 2 + baseline
        badge_w = tw + pad_x * 2

        # Candidate 1: Above
        by1_above = max(0, y - badge_h)
        by2_above = by1_above + badge_h

        # Candidate 2: Inside (below y)
        by1_inside = min(ih - badge_h - 1, y)
        by2_inside = by1_inside + badge_h

        if preferred_inside or (y - badge_h < 4):
            by1, by2 = by1_inside, by2_inside
        else:
            by1, by2 = by1_above, by2_above

        # Clamp horizontal coordinates inside image bounds
        bx1 = max(2, min(x, iw - badge_w - 4))
        bx2 = bx1 + badge_w

        # Check collision with existing badges; if colliding, shift vertically
        if occupied:
            for ox1, oy1, ox2, oy2 in occupied:
                # If horizontal overlap
                if not (bx2 < ox1 or bx1 > ox2):
                    # And vertical overlap
                    if not (by2 < oy1 or by1 > oy2):
                        # Collision detected: shift below the existing badge
                        by1 = min(ih - badge_h - 2, oy2 + 2)
                        by2 = by1 + badge_h

        # Final boundary safety
        bx1 = max(0, min(bx1, iw - 1))
        bx2 = max(bx1 + 10, min(bx2, iw))
        by1 = max(0, min(by1, ih - 1))
        by2 = max(by1 + 10, min(by2, ih))

        # 1. Solid opaque background rectangle
        cv2.rectangle(img, (bx1, by1), (bx2, by2), color_bgr, -1)

        # 2. Crisp contrasting border around badge
        border_col = (0, 0, 0) if color_bgr == COLOR_UNCERTAIN_BGR else (255, 255, 255)
        cv2.rectangle(img, (bx1, by1), (bx2, by2), border_col, max(1, thickness // 2))

        # 3. Text positioning (OpenCV putText uses baseline origin at bottom-left)
        text_x = bx1 + pad_x
        text_y = by1 + pad_y + th

        # 4. Text color
        text_color = COLOR_TEXT_BLACK if color_bgr == COLOR_UNCERTAIN_BGR else COLOR_TEXT_WHITE

        # 5. Dual-pass contrast text: shadow outline + main text
        shadow_col = (0, 0, 0) if text_color == COLOR_TEXT_WHITE else (255, 255, 255)
        cv2.putText(
            img,
            label,
            (text_x + 1, text_y + 1),
            font,
            font_scale,
            shadow_col,
            thickness + 1,
            cv2.LINE_AA,
        )
        cv2.putText(
            img,
            label,
            (text_x, text_y),
            font,
            font_scale,
            text_color,
            thickness,
            cv2.LINE_AA,
        )

        return (bx1, by1, bx2, by2)

    @classmethod
    def draw_annotations(
        cls,
        image_input: Union[Image.Image, np.ndarray, str],
        detections: List[DetectionResult],
        findings: Optional[List[Any]] = None,
        eval_stats: Optional[dict] = None,
        worker_assessments: Optional[Dict[int, Any]] = None,
    ) -> Image.Image:
        """
        Backwards-compatible PIL interface that delegates to the OpenCV engine
        and returns a PIL Image.
        """
        cv_img = cls.draw_annotations_opencv(
            image_input=image_input,
            detections=detections,
            findings=findings,
            eval_stats=eval_stats,
        )
        rgb_img = cv2.cvtColor(cv_img, cv2.COLOR_BGR2RGB)
        return Image.fromarray(rgb_img)

    @staticmethod
    def save_annotated_image(image: Union[Image.Image, np.ndarray], output_path: str) -> str:
        """Saves annotated image using OpenCV or PIL."""
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        if isinstance(image, np.ndarray):
            cv2.imwrite(output_path, image, [cv2.IMWRITE_JPEG_QUALITY, 95])
        elif isinstance(image, Image.Image):
            image.save(output_path, format="JPEG", quality=95)
        return output_path

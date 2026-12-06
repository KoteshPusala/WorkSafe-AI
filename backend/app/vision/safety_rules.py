import logging
from dataclasses import dataclass, field
from typing import List, Optional, Dict, Any, Tuple, Union
from PIL import Image
import numpy as np
from app.vision.detector import DetectionResult
from app.vision.class_mapping import is_ppe_class, is_negative_ppe, get_ppe_category

logger = logging.getLogger(__name__)

# PPE status values
PPE_STATUS_WORN = "WORN"
PPE_STATUS_NOT_WORN = "NOT_WORN"
PPE_STATUS_UNCERTAIN = "UNCERTAIN"
PPE_STATUS_NOT_APPLICABLE = "NOT_APPLICABLE"


@dataclass
class WorkerPPEStatus:
    """Tracks PPE compliance status per individual worker."""
    worker_id: str                    # e.g. "WORKER-001"
    worker_index: int                 # index in detection list
    bbox: List[float]                 # worker bounding box
    confidence: float                 # person detection confidence
    overall_status: str               # "COMPLIANT", "VIOLATION", "REVIEW_REQUIRED"
    # Per-PPE status: maps category -> (status, confidence, reason)
    ppe_status: Dict[str, Tuple[str, float, str]] = field(default_factory=dict)


@dataclass
class FindingCandidate:
    safety_rule_id: Optional[str]
    category: str
    severity: str
    status: str  # "open"
    evidence_quality: str  # "high", "medium", "low", "insufficient"
    description: str
    recommended_action: str
    frame_index: int
    timestamp_seconds: float
    detection_bbox: List[float]
    assessment_status: str  # "VIOLATION" or "REVIEW_REQUIRED" or "COMPLIANT"
    associated_person_index: Optional[int] = None
    target_detection_index: Optional[int] = None
    worker_id: Optional[str] = None


class SafetyRulesEngine:
    @staticmethod
    def _calculate_iou(box1: List[float], box2: List[float]) -> float:
        x1 = max(box1[0], box2[0])
        y1 = max(box1[1], box2[1])
        x2 = min(box1[2], box2[2])
        y2 = min(box1[3], box2[3])

        intersection = max(0.0, x2 - x1) * max(0.0, y2 - y1)
        area1 = max(0.0, box1[2] - box1[0]) * max(0.0, box1[3] - box1[1])
        area2 = max(0.0, box2[2] - box2[0]) * max(0.0, box2[3] - box2[1])
        union = area1 + area2 - intersection

        if union <= 0:
            return 0.0
        return intersection / union

    @staticmethod
    def _get_body_zone_box(person_box: List[float], zone: str) -> List[float]:
        """
        Returns the sub-bounding-box for a named body zone.
        Uses strict zones to prevent mis-classifying held items as worn.
        """
        px1, py1, px2, py2 = person_box
        pw = px2 - px1
        ph = py2 - py1

        margin_x = pw * 0.18
        margin_y = ph * 0.10

        if zone == "head":
            # Strict: upper 28% of body height only
            return [px1 - margin_x, py1 - margin_y, px2 + margin_x, py1 + ph * 0.28]
        elif zone == "torso":
            # Middle body: 20%–75%
            return [px1 - margin_x, py1 + ph * 0.20, px2 + margin_x, py1 + ph * 0.75]
        elif zone == "feet":
            # Lower 25% of body
            return [px1 - margin_x, py1 + ph * 0.75, px2 + margin_x, py2 + margin_y]
        else:
            return [px1 - margin_x, py1 - margin_y, px2 + margin_x, py2 + margin_y]

    @classmethod
    def _is_within_zone(cls, ppe_box: List[float], zone_box: List[float]) -> bool:
        """Check if the PPE bounding box meaningfully overlaps the zone box."""
        ix1 = max(ppe_box[0], zone_box[0])
        iy1 = max(ppe_box[1], zone_box[1])
        ix2 = min(ppe_box[2], zone_box[2])
        iy2 = min(ppe_box[3], zone_box[3])

        if ix2 <= ix1 or iy2 <= iy1:
            return False

        # Require at least 20% of the PPE bbox to be within the zone
        intersection = (ix2 - ix1) * (iy2 - iy1)
        ppe_area = max(1, (ppe_box[2] - ppe_box[0]) * (ppe_box[3] - ppe_box[1]))
        return (intersection / ppe_area) >= 0.20

    @classmethod
    def _is_within_person_zone(
        cls,
        ppe_box: List[float],
        person_box: List[float],
        zone: str = "any"
    ) -> bool:
        """
        Determines if a PPE box is physically located in the correct zone of the person.
        STRICT: A helmet at hand/waist level is NOT treated as worn on the head.
        """
        zone_box = cls._get_body_zone_box(person_box, zone)
        return cls._is_within_zone(ppe_box, zone_box)

    @classmethod
    def _inspect_person_visual_cue(
        cls,
        image_input: Optional[Union[Image.Image, np.ndarray, str]],
        person_box: List[float],
        category: str,
    ) -> Tuple[str, float, str]:
        """
        Performs visual computer vision evaluation on worker crop when
        object detector returns person without explicit PPE classes.
        Returns (status, confidence, reason).
        """
        if image_input is None:
            return "UNKNOWN", 0.5, "No visual frame available"

        try:
            import cv2
            if isinstance(image_input, str):
                img = cv2.imread(image_input)
                if img is None:
                    return "UNKNOWN", 0.5, "Could not read image file"
            elif isinstance(image_input, np.ndarray):
                img = image_input.copy()
                if len(img.shape) == 3 and img.shape[2] == 3:
                    img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)
            elif isinstance(image_input, Image.Image):
                img = cv2.cvtColor(np.array(image_input), cv2.COLOR_RGB2BGR)
            else:
                return "UNKNOWN", 0.5, "Unknown image format"

            ih, iw = img.shape[:2]
            px1, py1, px2, py2 = [int(round(c)) for c in person_box]
            px1, py1 = max(0, min(px1, iw - 1)), max(0, min(py1, ih - 1))
            px2, py2 = max(px1 + 1, min(px2, iw)), max(py1 + 1, min(py2, ih))

            pw = px2 - px1
            ph = py2 - py1
            if pw < 15 or ph < 30:
                return "REVIEW_REQUIRED", 0.45, "Worker resolution too low for reliable assessment"

            hsv = cv2.cvtColor(img, cv2.COLOR_BGR2HSV)

            if category == "helmet":
                # Head region = strict top 25% of person height
                hy2 = py1 + max(8, int(ph * 0.25))
                head_crop = hsv[py1:hy2, px1:px2]
                if head_crop.size == 0:
                    return "REVIEW_REQUIRED", 0.5, "Head zone outside boundary"

                total_pixels = head_crop.shape[0] * head_crop.shape[1]

                # Hardhat color ranges in OpenCV HSV
                m_yellow = cv2.inRange(head_crop, np.array([18, 70, 90]), np.array([38, 255, 255]))
                m_orange = cv2.inRange(head_crop, np.array([6, 100, 90]), np.array([18, 255, 255]))
                m_white = cv2.inRange(head_crop, np.array([0, 0, 185]), np.array([180, 40, 255]))
                m_blue = cv2.inRange(head_crop, np.array([95, 90, 70]), np.array([125, 255, 255]))
                m_red1 = cv2.inRange(head_crop, np.array([0, 100, 70]), np.array([7, 255, 255]))
                m_red2 = cv2.inRange(head_crop, np.array([172, 100, 70]), np.array([180, 255, 255]))

                helmet_pixels = (
                    cv2.countNonZero(m_yellow)
                    + cv2.countNonZero(m_orange)
                    + cv2.countNonZero(m_white)
                    + cv2.countNonZero(m_blue)
                    + cv2.countNonZero(m_red1)
                    + cv2.countNonZero(m_red2)
                )
                helmet_ratio = helmet_pixels / float(total_pixels)

                # Bare head / hair check
                m_dark_hair = cv2.inRange(head_crop, np.array([0, 0, 0]), np.array([180, 255, 45]))
                m_skin_hair = cv2.inRange(head_crop, np.array([5, 35, 45]), np.array([25, 150, 150]))
                bare_pixels = cv2.countNonZero(m_dark_hair) + cv2.countNonZero(m_skin_hair)
                bare_ratio = bare_pixels / float(total_pixels)

                if helmet_ratio >= 0.10:
                    conf = min(0.95, round(0.75 + helmet_ratio, 2))
                    return "COMPLIANT", conf, "Protective hardhat verified on worker head"
                elif bare_ratio >= 0.15 and helmet_ratio < 0.04:
                    conf = min(0.92, round(0.70 + bare_ratio, 2))
                    return "VIOLATION", conf, "Worker detected without safety helmet – bare head exposed"
                else:
                    return "REVIEW_REQUIRED", 0.55, "Unclear hardhat visibility – verify via camera angle"

            elif category == "safety_vest":
                # Torso region = 20% to 65% of person height
                ty1 = py1 + int(ph * 0.20)
                ty2 = py1 + int(ph * 0.65)
                torso_crop = hsv[ty1:ty2, px1:px2]
                if torso_crop.size == 0:
                    return "REVIEW_REQUIRED", 0.5, "Torso zone outside boundary"

                total_pixels = torso_crop.shape[0] * torso_crop.shape[1]

                # High-vis fluorescent yellow/lime or orange
                m_hivis_yellow = cv2.inRange(torso_crop, np.array([20, 70, 100]), np.array([45, 255, 255]))
                m_hivis_orange = cv2.inRange(torso_crop, np.array([6, 100, 100]), np.array([18, 255, 255]))
                hivis_pixels = cv2.countNonZero(m_hivis_yellow) + cv2.countNonZero(m_hivis_orange)
                hivis_ratio = hivis_pixels / float(total_pixels)

                if hivis_ratio >= 0.08:
                    conf = min(0.95, round(0.78 + hivis_ratio, 2))
                    return "COMPLIANT", conf, "High-visibility reflective safety vest detected on torso"
                elif hivis_ratio < 0.02:
                    return "VIOLATION", 0.85, "Worker wearing non-high-visibility apparel without required safety vest"
                else:
                    return "REVIEW_REQUIRED", 0.55, "Uncertain vest coverage – possible partial occlusion"

            else:
                # Other PPE (goggles, gloves, boots, respirator, harness)
                return "REVIEW_REQUIRED", 0.50, f"PPE '{category}' requires detailed sensor or higher-resolution verification"

        except Exception as e:
            logger.warning(f"Visual cue evaluation error: {e}")
            return "UNKNOWN", 0.5, f"Visual inspection error: {e}"

    @classmethod
    def _build_worker_ppe_assessments(
        cls,
        detections: List[DetectionResult],
        active_rules: List[Any],
        image_input: Optional[Any],
    ) -> Dict[int, WorkerPPEStatus]:
        """
        Builds a per-worker PPE status table.
        Each worker gets an independent assessment for each relevant PPE category.
        """
        zone_map = {
            "helmet": "head",
            "no_helmet": "head",
            "goggles": "head",
            "no_goggles": "head",
            "respirator": "head",
            "no_respirator": "head",
            "safety_vest": "torso",
            "no_safety_vest": "torso",
            "gloves": "torso",
            "no_gloves": "torso",
            "safety_harness": "torso",
            "no_safety_harness": "torso",
            "safety_boots": "feet",
            "no_safety_boots": "feet",
        }

        # Separate persons from PPE detections
        persons = [(i, d) for i, d in enumerate(detections) if d.canonical_class == "person"]
        ppe_dets = [(i, d) for i, d in enumerate(detections) if d.canonical_class != "person"]

        rule_categories = [getattr(r, "ppe_category", "") for r in active_rules]

        worker_assessments: Dict[int, WorkerPPEStatus] = {}

        for person_num, (p_idx, person_det) in enumerate(persons):
            worker_id = f"WORKER-{person_num + 1:03d}"
            p_box = person_det.bbox
            ppe_status_map: Dict[str, Tuple[str, float, str]] = {}

            for rule in active_rules:
                rule_cat = getattr(rule, "ppe_category", "")
                if not rule_cat:
                    continue

                zone = zone_map.get(rule_cat, "any")

                # Find positive PPE detections for this category near this worker
                pos_matches = [
                    (i, d) for i, d in ppe_dets
                    if d.canonical_class == rule_cat
                    and cls._is_within_person_zone(d.bbox, p_box, zone)
                ]

                # Find negative PPE detections for this category near this worker
                neg_matches = [
                    (i, d) for i, d in ppe_dets
                    if d.canonical_class == f"no_{rule_cat}"
                    and cls._is_within_person_zone(d.bbox, p_box, zone)
                ]

                if neg_matches:
                    # Explicit "no_X" detection beats everything
                    best_neg = max(neg_matches, key=lambda x: x[1].confidence)
                    neg_conf = best_neg[1].confidence
                    if neg_conf >= 0.30:
                        ppe_status_map[rule_cat] = (
                            PPE_STATUS_NOT_WORN,
                            neg_conf,
                            f"Explicit non-compliance detected ({int(neg_conf*100)}% confidence)"
                        )
                    else:
                        ppe_status_map[rule_cat] = (
                            PPE_STATUS_UNCERTAIN,
                            neg_conf,
                            f"Possible non-compliance – low confidence ({int(neg_conf*100)}%)"
                        )

                elif pos_matches:
                    # Positive PPE detected AND is in the correct body zone (e.g., helmet in head region)
                    best_pos = max(pos_matches, key=lambda x: x[1].confidence)
                    pos_conf = best_pos[1].confidence
                    if pos_conf >= 0.30:
                        ppe_status_map[rule_cat] = (
                            PPE_STATUS_WORN,
                            pos_conf,
                            f"PPE detected in correct body zone ({int(pos_conf*100)}% confidence)"
                        )
                    else:
                        ppe_status_map[rule_cat] = (
                            PPE_STATUS_UNCERTAIN,
                            pos_conf,
                            f"Low-confidence PPE detection ({int(pos_conf*100)}%) – verify manually"
                        )

                else:
                    # No detector evidence – try visual cue analysis
                    v_status, v_conf, v_reason = cls._inspect_person_visual_cue(image_input, p_box, rule_cat)
                    if v_status == "COMPLIANT":
                        ppe_status_map[rule_cat] = (PPE_STATUS_WORN, v_conf, v_reason)
                    elif v_status == "VIOLATION":
                        ppe_status_map[rule_cat] = (PPE_STATUS_NOT_WORN, v_conf, v_reason)
                    else:
                        ppe_status_map[rule_cat] = (PPE_STATUS_UNCERTAIN, v_conf, v_reason)

            # Calculate overall worker compliance
            statuses = [s[0] for s in ppe_status_map.values()]
            if PPE_STATUS_NOT_WORN in statuses:
                overall = "VIOLATION"
            elif PPE_STATUS_UNCERTAIN in statuses:
                overall = "REVIEW_REQUIRED"
            elif all(s == PPE_STATUS_WORN for s in statuses):
                overall = "COMPLIANT"
            else:
                overall = "REVIEW_REQUIRED"

            worker_assessments[p_idx] = WorkerPPEStatus(
                worker_id=worker_id,
                worker_index=p_idx,
                bbox=p_box,
                confidence=person_det.confidence,
                overall_status=overall,
                ppe_status=ppe_status_map,
            )

        return worker_assessments

    @classmethod
    def evaluate(
        cls,
        detections: List[DetectionResult],
        rules: List[Any],  # SafetyRule models or dicts
        image_input: Optional[Union[Image.Image, np.ndarray, str]] = None,
    ) -> Tuple[List[FindingCandidate], Dict[str, int]]:
        """
        Evaluates detected items against active safety rules.
        Returns candidates for DB persistence along with assessment stats.
        Also populates per-worker PPE assessments accessible via the worker_assessments property.
        """
        findings: List[FindingCandidate] = []
        stats = {
            "evaluated_assessments": 0,
            "compliant_assessments": 0,
            "violations": 0,
            "review_required": 0,
        }

        # Filter active rules only
        active_rules = [r for r in rules if getattr(r, "enabled", True)]
        if not active_rules:
            return findings, stats

        # Group detections by frame
        frames_dict: Dict[int, List[Tuple[int, DetectionResult]]] = {}
        for idx, det in enumerate(detections):
            frames_dict.setdefault(det.frame_index, []).append((idx, det))

        zone_map = {
            "helmet": "head",
            "no_helmet": "head",
            "goggles": "head",
            "no_goggles": "head",
            "respirator": "head",
            "no_respirator": "head",
            "safety_vest": "torso",
            "no_safety_vest": "torso",
            "gloves": "torso",
            "no_gloves": "torso",
            "safety_harness": "torso",
            "no_safety_harness": "torso",
            "safety_boots": "feet",
            "no_safety_boots": "feet",
        }

        action_map = {
            "helmet": "Issue approved safety hardhat and ensure it is securely strapped on the head.",
            "safety_vest": "Supply high-visibility reflective safety vest before entering work zone.",
            "goggles": "Provide ANSI Z87.1 certified eye protection.",
            "gloves": "Equip with standard abrasion/chemical resistant gloves.",
            "safety_boots": "Mandate steel-toe safety footwear on active site.",
            "respirator": "Furnish NIOSH approved particulate respirator or mask.",
            "safety_harness": "Provide and correctly attach personal fall arrest system (PFAS) harness with lanyard tie-off.",
        }

        for frame_idx, frame_dets in frames_dict.items():
            persons = [(idx, det) for idx, det in frame_dets if det.canonical_class == "person"]
            other_dets = [(idx, det) for idx, det in frame_dets if det.canonical_class != "person"]

            for p_num, (p_idx, person) in enumerate(persons):
                worker_id = f"WORKER-{p_num + 1:03d}"
                p_box = person.bbox
                t_sec = person.timestamp_seconds

                for rule in active_rules:
                    rule_cat = getattr(rule, "ppe_category", "")
                    rule_id = getattr(rule, "id", None)
                    severity = getattr(rule, "severity", "high")
                    min_conf = getattr(rule, "minimum_confidence", 0.30)
                    zone = zone_map.get(rule_cat, "any")

                    stats["evaluated_assessments"] += 1

                    # Find positive PPE in correct body zone (strict spatial check)
                    associated_pos = [
                        (idx, det) for idx, det in other_dets
                        if det.canonical_class == rule_cat
                        and cls._is_within_person_zone(det.bbox, p_box, zone)
                    ]

                    # Find negative PPE in zone
                    associated_neg = [
                        (idx, det) for idx, det in other_dets
                        if det.canonical_class == f"no_{rule_cat}"
                        and cls._is_within_person_zone(det.bbox, p_box, zone)
                    ]

                    # --- RULE 1: Explicit negative detection → VIOLATION ---
                    if associated_neg:
                        best_neg = max(associated_neg, key=lambda item: item[1].confidence)
                        det_idx, neg_det = best_neg
                        if neg_det.confidence >= min_conf:
                            stats["violations"] += 1
                            findings.append(
                                FindingCandidate(
                                    safety_rule_id=rule_id,
                                    category=rule_cat,
                                    severity=severity,
                                    status="open",
                                    evidence_quality="high" if neg_det.confidence > 0.6 else "medium",
                                    description=f"Person {worker_id} detected without required {rule_cat.replace('_', ' ')} (explicit non-compliance detected with {int(neg_det.confidence*100)}% confidence).",
                                    recommended_action=action_map.get(rule_cat, "Equip appropriate PPE immediately."),
                                    frame_index=frame_idx,
                                    timestamp_seconds=t_sec,
                                    detection_bbox=neg_det.bbox,
                                    assessment_status="VIOLATION",
                                    associated_person_index=p_idx,
                                    target_detection_index=det_idx,
                                    worker_id=worker_id,
                                )
                            )
                        else:
                            stats["review_required"] += 1
                            findings.append(
                                FindingCandidate(
                                    safety_rule_id=rule_id,
                                    category=rule_cat,
                                    severity=severity,
                                    status="open",
                                    evidence_quality="low",
                                    description=f"{worker_id}: Potential missing {rule_cat.replace('_', ' ')} – low confidence ({int(neg_det.confidence*100)}%). Manual verification required.",
                                    recommended_action="Review high-resolution camera angle for verification.",
                                    frame_index=frame_idx,
                                    timestamp_seconds=t_sec,
                                    detection_bbox=neg_det.bbox,
                                    assessment_status="REVIEW_REQUIRED",
                                    associated_person_index=p_idx,
                                    target_detection_index=det_idx,
                                    worker_id=worker_id,
                                )
                            )

                    # --- RULE 2: Positive PPE in correct zone → COMPLIANT ---
                    elif associated_pos:
                        best_pos = max(associated_pos, key=lambda item: item[1].confidence)
                        det_idx, pos_det = best_pos
                        if pos_det.confidence >= min_conf:
                            stats["compliant_assessments"] += 1
                            pos_det.associated_person_detection_id = worker_id
                        else:
                            stats["review_required"] += 1
                            findings.append(
                                FindingCandidate(
                                    safety_rule_id=rule_id,
                                    category=rule_cat,
                                    severity="info",
                                    status="open",
                                    evidence_quality="low",
                                    description=f"{worker_id}: {rule_cat.replace('_', ' ')} detected but confidence is below minimum threshold ({int(pos_det.confidence*100)}% vs {int(min_conf*100)}%).",
                                    recommended_action="Inspect footage to verify standard compliance.",
                                    frame_index=frame_idx,
                                    timestamp_seconds=t_sec,
                                    detection_bbox=pos_det.bbox,
                                    assessment_status="REVIEW_REQUIRED",
                                    associated_person_index=p_idx,
                                    target_detection_index=det_idx,
                                    worker_id=worker_id,
                                )
                            )

                    # --- RULE 3: No detector evidence → visual cue analysis ---
                    else:
                        v_status, v_conf, v_desc = cls._inspect_person_visual_cue(image_input, p_box, rule_cat)

                        if v_status == "COMPLIANT":
                            stats["compliant_assessments"] += 1

                        elif v_status == "VIOLATION":
                            stats["violations"] += 1
                            findings.append(
                                FindingCandidate(
                                    safety_rule_id=rule_id,
                                    category=rule_cat,
                                    severity=severity,
                                    status="open",
                                    evidence_quality="high" if v_conf >= 0.8 else "medium",
                                    description=f"{worker_id}: Missing {rule_cat.replace('_', ' ')} – {v_desc}.",
                                    recommended_action=action_map.get(rule_cat, "Supply compliant equipment immediately."),
                                    frame_index=frame_idx,
                                    timestamp_seconds=t_sec,
                                    detection_bbox=p_box,
                                    assessment_status="VIOLATION",
                                    associated_person_index=p_idx,
                                    target_detection_index=None,
                                    worker_id=worker_id,
                                )
                            )

                        elif v_status == "REVIEW_REQUIRED":
                            stats["review_required"] += 1
                            findings.append(
                                FindingCandidate(
                                    safety_rule_id=rule_id,
                                    category=rule_cat,
                                    severity="low",
                                    status="open",
                                    evidence_quality="low",
                                    description=f"{worker_id}: {rule_cat.replace('_', ' ')} status uncertain – {v_desc}.",
                                    recommended_action="Confirm compliance via supervisor visual inspection.",
                                    frame_index=frame_idx,
                                    timestamp_seconds=t_sec,
                                    detection_bbox=p_box,
                                    assessment_status="REVIEW_REQUIRED",
                                    associated_person_index=p_idx,
                                    target_detection_index=None,
                                    worker_id=worker_id,
                                )
                            )

                        else:
                            # UNKNOWN (no image available) – fallback
                            if person.confidence >= 0.75:
                                stats["violations"] += 1
                                findings.append(
                                    FindingCandidate(
                                        safety_rule_id=rule_id,
                                        category=rule_cat,
                                        severity=severity,
                                        status="open",
                                        evidence_quality="medium",
                                        description=f"{worker_id}: Missing required {rule_cat.replace('_', ' ')} in active zone (no visual evidence available).",
                                        recommended_action=action_map.get(rule_cat, "Supply compliant equipment immediately."),
                                        frame_index=frame_idx,
                                        timestamp_seconds=t_sec,
                                        detection_bbox=p_box,
                                        assessment_status="VIOLATION",
                                        associated_person_index=p_idx,
                                        target_detection_index=None,
                                        worker_id=worker_id,
                                    )
                                )
                            else:
                                stats["review_required"] += 1
                                findings.append(
                                    FindingCandidate(
                                        safety_rule_id=rule_id,
                                        category=rule_cat,
                                        severity="low",
                                        status="open",
                                        evidence_quality="insufficient",
                                        description=f"{worker_id}: Uncertain {rule_cat.replace('_', ' ')} status – worker distance or partial occlusion.",
                                        recommended_action="Confirm compliance via supervisor inspection.",
                                        frame_index=frame_idx,
                                        timestamp_seconds=t_sec,
                                        detection_bbox=p_box,
                                        assessment_status="REVIEW_REQUIRED",
                                        associated_person_index=p_idx,
                                        target_detection_index=None,
                                        worker_id=worker_id,
                                    )
                                )

        return findings, stats

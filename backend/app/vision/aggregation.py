from dataclasses import dataclass
from typing import List, Dict, Any
from app.vision.detector import DetectionResult
from app.vision.safety_rules import FindingCandidate


@dataclass
class AnalysisSummary:
    people_detection_count: int
    evaluated_assessment_count: int
    compliant_assessment_count: int
    violation_count: int
    review_required_count: int
    compliance_rate: float
    deduplicated_findings: List[FindingCandidate]


def deduplicate_video_findings(
    findings: List[FindingCandidate],
    time_window_seconds: float = 2.0,
    spatial_tolerance: float = 80.0
) -> List[FindingCandidate]:
    """
    Suppresses rapid duplicate violation alerts across consecutive video frames
    for the same person and category within a short time window.
    """
    if not findings:
        return []

    deduped: List[FindingCandidate] = []
    # Sort findings by timestamp
    sorted_findings = sorted(findings, key=lambda f: f.timestamp_seconds)

    for cand in sorted_findings:
        is_duplicate = False
        for existing in deduped:
            if existing.category == cand.category:
                time_diff = abs(cand.timestamp_seconds - existing.timestamp_seconds)
                if time_diff <= time_window_seconds:
                    # Check spatial distance between centers
                    c1_x = (cand.detection_bbox[0] + cand.detection_bbox[2]) / 2.0
                    c1_y = (cand.detection_bbox[1] + cand.detection_bbox[3]) / 2.0
                    c2_x = (existing.detection_bbox[0] + existing.detection_bbox[2]) / 2.0
                    c2_y = (existing.detection_bbox[1] + existing.detection_bbox[3]) / 2.0

                    dist = ((c1_x - c2_x) ** 2 + (c1_y - c2_y) ** 2) ** 0.5
                    if dist <= spatial_tolerance:
                        is_duplicate = True
                        break

        if not is_duplicate:
            deduped.append(cand)

    return deduped


def aggregate_analysis_results(
    detections: List[DetectionResult],
    findings: List[FindingCandidate],
    eval_stats: Dict[str, int],
    is_video: bool = False
) -> AnalysisSummary:
    # Count unique persons
    if is_video:
        # Group detections by frame to find max concurrent workers in any single frame
        frames_person_count: Dict[int, int] = {}
        for d in detections:
            if d.canonical_class == "person":
                frames_person_count[d.frame_index] = frames_person_count.get(d.frame_index, 0) + 1
        people_count = max(frames_person_count.values()) if frames_person_count else 0
        final_findings = deduplicate_video_findings(findings)
    else:
        people_count = sum(1 for d in detections if d.canonical_class == "person")
        final_findings = findings

    violations = sum(1 for f in final_findings if f.assessment_status == "VIOLATION")
    reviews = sum(1 for f in final_findings if f.assessment_status == "REVIEW_REQUIRED")
    compliant = eval_stats.get("compliant_assessments", 0)

    total_assessed = compliant + violations
    if people_count == 0:
        compliance_rate = 0.0
    elif total_assessed > 0:
        compliance_rate = round((compliant / total_assessed) * 100.0, 1)
    else:
        compliance_rate = 100.0 if violations == 0 else 0.0

    return AnalysisSummary(
        people_detection_count=people_count,
        evaluated_assessment_count=eval_stats.get("evaluated_assessments", 0),
        compliant_assessment_count=compliant,
        violation_count=violations,
        review_required_count=reviews,
        compliance_rate=compliance_rate,
        deduplicated_findings=final_findings,
    )

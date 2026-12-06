from app.vision.detector import DetectionResult
from app.vision.safety_rules import SafetyRulesEngine
from app.models.safety_rule import SafetyRule


def make_rule(category="helmet", enabled=True, min_conf=0.35, severity="high"):
    return SafetyRule(
        id="rule-test-1",
        organization_id="org-test-1",
        rule_key=f"{category}_rule",
        name=f"{category.capitalize()} Rule",
        ppe_category=category,
        enabled=enabled,
        minimum_confidence=min_conf,
        severity=severity,
    )


def test_violation_detected_helmet():
    # Person + explicit no_helmet
    detections = [
        DetectionResult(
            class_name="person",
            canonical_class="person",
            confidence=0.92,
            bbox=[100.0, 100.0, 300.0, 600.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
        DetectionResult(
            class_name="no_helmet",
            canonical_class="no_helmet",
            confidence=0.88,
            bbox=[150.0, 100.0, 250.0, 200.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
    ]
    rule = make_rule("helmet")
    findings, stats = SafetyRulesEngine.evaluate(detections, [rule])

    assert stats["violations"] == 1
    assert len(findings) == 1
    assert findings[0].assessment_status == "VIOLATION"
    assert findings[0].category == "helmet"
    assert "without required" in findings[0].description


def test_review_required_ambiguous():
    # Person with low confidence positive detection below rule threshold
    detections = [
        DetectionResult(
            class_name="person",
            canonical_class="person",
            confidence=0.85,
            bbox=[100.0, 100.0, 300.0, 600.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
        DetectionResult(
            class_name="helmet",
            canonical_class="helmet",
            confidence=0.20,  # Below rule min_conf 0.35
            bbox=[150.0, 100.0, 250.0, 200.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
    ]
    rule = make_rule("helmet", min_conf=0.35)
    findings, stats = SafetyRulesEngine.evaluate(detections, [rule])

    assert stats["review_required"] == 1
    assert len(findings) == 1
    assert findings[0].assessment_status == "REVIEW_REQUIRED"
    assert "below minimum threshold" in findings[0].description


def test_compliant_helmet_present():
    # Person with clear high-confidence helmet
    detections = [
        DetectionResult(
            class_name="person",
            canonical_class="person",
            confidence=0.95,
            bbox=[100.0, 100.0, 300.0, 600.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
        DetectionResult(
            class_name="helmet",
            canonical_class="helmet",
            confidence=0.91,
            bbox=[150.0, 100.0, 250.0, 200.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
    ]
    rule = make_rule("helmet")
    findings, stats = SafetyRulesEngine.evaluate(detections, [rule])

    assert stats["compliant_assessments"] == 1
    assert stats["violations"] == 0
    assert len(findings) == 0  # No violation finding generated


def test_disabled_rule_skipped():
    detections = [
        DetectionResult(
            class_name="person",
            canonical_class="person",
            confidence=0.90,
            bbox=[100.0, 100.0, 300.0, 600.0],
            frame_index=0,
            timestamp_seconds=0.0
        ),
    ]
    disabled_rule = make_rule("helmet", enabled=False)
    findings, stats = SafetyRulesEngine.evaluate(detections, [disabled_rule])

    assert stats["evaluated_assessments"] == 0
    assert stats["violations"] == 0
    assert len(findings) == 0

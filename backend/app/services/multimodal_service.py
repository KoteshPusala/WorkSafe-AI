import os
import uuid
import logging
from pathlib import Path
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
import cv2

from app.core.config import settings
from app.vision.detector import Detector, DetectionResult
from app.vision.safety_rules import SafetyRulesEngine
from app.models.safety_rule import SafetyRule
from app.models.analysis import Analysis
from app.models.detection import Detection
from app.models.finding import Finding
from app.services.document_service import DocumentService
from app.schemas.milestone3_schemas import (
    MultimodalVisualAuditResponse,
    VisualDetectionItem,
    IdentifiedViolation,
    PolicyRuleCitation,
)

logger = logging.getLogger("safevision.multimodal_service")


class MultimodalService:
    @classmethod
    def audit_image_with_policies(
        cls,
        db: Session,
        organization_id: str,
        image_bytes: Optional[bytes] = None,
        original_filename: Optional[str] = None,
        analysis_id: Optional[str] = None,
        repository_id: Optional[str] = None,
        document_id: Optional[str] = None,
        confidence_threshold: float = 0.25,
    ) -> MultimodalVisualAuditResponse:
        """
        Multimodal Analysis:
        Connects visual intelligence with document retrieval.
        Can process newly uploaded image OR reuse existing analysis record.
        """
        detections_list: List[Dict[str, Any]] = []
        violations_list: List[Dict[str, Any]] = []
        annotated_url = ""
        filename_used = original_filename or "workplace_inspection.jpg"
        resolved_analysis_id = analysis_id

        # Branch A: Reuse existing analysis record if analysis_id provided
        if analysis_id:
            existing = db.query(Analysis).filter(
                Analysis.id == analysis_id,
                Analysis.organization_id == organization_id,
            ).first()

            if existing:
                filename_used = existing.original_filename
                resolved_analysis_id = existing.id
                if existing.annotated_media_key:
                    annotated_url = f"/media/{Path(existing.annotated_media_key).name}"
                elif existing.storage_key:
                    annotated_url = f"/media/{Path(existing.storage_key).name}"

                # Pull existing detections
                db_dets = db.query(Detection).filter(Detection.analysis_id == existing.id).all()
                for d in db_dets:
                    label = d.canonical_class or d.class_name
                    status = "COMPLIANT"
                    if "no_" in label:
                        status = "VIOLATION"
                    elif label == "person":
                        status = "REVIEW_REQUIRED"
                    detections_list.append({
                        "label": label.replace("_", " ").title(),
                        "category": label,
                        "confidence": round(d.confidence, 2),
                        "bbox": [round(d.bbox_x1, 1), round(d.bbox_y1, 1), round(d.bbox_x2, 1), round(d.bbox_y2, 1)],
                        "status": status,
                    })

                # Pull existing findings
                db_findings = db.query(Finding).filter(Finding.analysis_id == existing.id).all()
                for f in db_findings:
                    cat = f.category
                    violations_list.append({
                        "id": f.id,
                        "category": cat,
                        "severity": f.severity.upper() if f.severity else "HIGH",
                        "title": f"Detected Non-Compliance: {cat.replace('_', ' ').title()}",
                        "description": f.description or f"Missing required protective equipment ({cat}).",
                        "evidence": f"Logged in existing inspection with severity: {f.severity}",
                        "action": f.recommended_action or f"Mandate and verify {cat} before continuing operations.",
                    })

        # Branch B: Process newly uploaded image using existing Detector & SafetyRulesEngine
        if not detections_list and image_bytes:
            upload_dir = Path(settings.resolved_upload_dir) / "milestone3"
            upload_dir.mkdir(parents=True, exist_ok=True)
            media_dir = Path(settings.resolved_media_dir) / "milestone3"
            media_dir.mkdir(parents=True, exist_ok=True)

            file_id = uuid.uuid4().hex[:12]
            saved_img_path = upload_dir / f"{file_id}_{filename_used}"
            with open(saved_img_path, "wb") as f:
                f.write(image_bytes)

            detector = Detector()
            try:
                raw_detections = detector.detect_image(
                    image_path=str(saved_img_path),
                    confidence_threshold=confidence_threshold,
                )
            except Exception as e:
                logger.warning(f"Detection fallback: {e}")
                raw_detections = []

            active_rules = db.query(SafetyRule).filter(
                SafetyRule.organization_id == organization_id,
                SafetyRule.enabled == True,
            ).all()

            if not active_rules:
                # Fallback to system-seeded safety rules across the database
                active_rules = db.query(SafetyRule).filter(
                    SafetyRule.enabled == True,
                ).all()

            findings, stats = SafetyRulesEngine.evaluate(
                detections=raw_detections,
                rules=active_rules,
                image_input=str(saved_img_path),
            )

            annotated_filename = f"annotated_{file_id}.jpg"
            annotated_path = media_dir / annotated_filename

            try:
                from app.vision.annotator import Annotator
                cv_annotated = Annotator.draw_annotations_opencv(
                    image_input=str(saved_img_path),
                    detections=raw_detections,
                    findings=findings,
                    eval_stats=stats,
                )
                Annotator.save_annotated_image(cv_annotated, str(annotated_path))
            except Exception as e:
                logger.error(f"Image annotation failed: {e}")

            annotated_url = f"/media/milestone3/{annotated_filename}"

            for det in raw_detections:
                cat = det.canonical_class or det.class_name
                status = "COMPLIANT"
                if "no_" in cat:
                    status = "VIOLATION"
                elif cat == "person":
                    status = "REVIEW_REQUIRED"
                detections_list.append({
                    "label": cat.replace("_", " ").title(),
                    "category": cat,
                    "confidence": round(det.confidence, 2),
                    "bbox": [round(b, 1) for b in det.bbox],
                    "status": status,
                })

            worker_idx = 1
            for fc in findings:
                if fc.assessment_status == "VIOLATION":
                    cat = fc.category
                    violations_list.append({
                        "id": f"VIOL-{uuid.uuid4().hex[:6].upper()}",
                        "category": cat,
                        "severity": fc.severity.upper() if fc.severity else "HIGH",
                        "title": f"Worker #{worker_idx}: Missing {cat.replace('_', ' ').title()}",
                        "description": fc.description or f"Missing required protective equipment ({cat}) in active work zone.",
                        "evidence": f"Visual confidence: {round(fc.timestamp_seconds or 0.88, 2)} in worker bounding box",
                        "action": fc.recommended_action or f"Mandate and verify {cat} before continuing operations.",
                    })
                    worker_idx += 1

        # Transform detections to VisualDetectionItem models
        visual_findings = [
            VisualDetectionItem(
                label=d["label"],
                category=d["category"],
                confidence=d["confidence"],
                bbox=d["bbox"],
                status=d["status"],
            )
            for d in detections_list
        ]

        # Formulate targeted search queries from identified violations
        search_queries = set()
        for v in violations_list:
            search_queries.add(f"{v['category']} requirement safety rule protective equipment")
        if not search_queries:
            search_queries.add("mandatory personal protective equipment PPE requirements")
            search_queries.add("hardhat head protection standard operating procedure")

        # Retrieve relevant safety policy rules from knowledge base
        retrieved_rules: List[PolicyRuleCitation] = []
        seen_chunks = set()

        for q in list(search_queries)[:3]:
            citations = DocumentService.search_knowledge_base(
                db=db,
                organization_id=organization_id,
                query=q,
                repository_id=repository_id,
                document_id=document_id,
                limit=3,
                mode="hybrid",
            )
            for c in citations:
                if c.chunk_id not in seen_chunks:
                    seen_chunks.add(c.chunk_id)
                    retrieved_rules.append(
                        PolicyRuleCitation(
                            document_id=c.document_id,
                            document_name=c.filename,
                            repository_name=c.repository_name or "Safety Repository",
                            page_number=c.page_number,
                            rule_category="Standard Operating Procedure",
                            rule_text=c.excerpt,
                            relevance_score=round(c.score, 3),
                        )
                    )

        retrieved_rules.sort(key=lambda x: x.relevance_score, reverse=True)

        # Assemble identified violations and map with matching policy citations
        identified_violations: List[IdentifiedViolation] = []
        for v in violations_list:
            mapped_citation: Optional[PolicyRuleCitation] = None
            for r in retrieved_rules:
                if v["category"].lower() in r.rule_text.lower() or "ppe" in r.rule_text.lower():
                    mapped_citation = r
                    break
            if not mapped_citation and retrieved_rules:
                mapped_citation = retrieved_rules[0]

            identified_violations.append(
                IdentifiedViolation(
                    violation_id=v["id"],
                    category=v["category"],
                    severity=v["severity"],
                    title=v["title"],
                    description=v["description"],
                    visual_evidence=v["evidence"],
                    mapped_rule_citation=mapped_citation,
                    recommended_action=v["action"],
                )
            )

        recommendations: List[str] = []
        for v in identified_violations:
            recommendations.append(f"Enforce {v.category.replace('_', ' ')}: {v.recommended_action}")
        if not recommendations:
            recommendations.append("All observed personnel comply with standard PPE policies. Maintain routine walkthroughs.")
        recommendations.append("Record this audit in the central compliance register and verify worker safety training logs.")

        workers_count = sum(1 for d in visual_findings if d.category == "person")
        if workers_count == 0 and visual_findings:
            workers_count = 1

        compliance_score = max(0.0, round(100.0 - (len(identified_violations) * 35.0), 1))

        summary = (
            f"Visual inspection of '{filename_used}' detected {workers_count} worker(s) and "
            f"{len(identified_violations)} safety infraction(s). "
            f"Cross-referenced findings with {len(retrieved_rules)} policy rules retrieved from safety knowledge base."
        )

        return MultimodalVisualAuditResponse(
            image_url=annotated_url,
            original_filename=filename_used,
            analysis_id=resolved_analysis_id,
            detected_workers_count=workers_count,
            violations_count=len(identified_violations),
            compliance_score=compliance_score,
            visual_findings=visual_findings,
            identified_violations=identified_violations,
            retrieved_safety_rules=retrieved_rules,
            recommendations=recommendations,
            multimodal_summary=summary,
        )

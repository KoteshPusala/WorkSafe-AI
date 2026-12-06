import os
import logging
from datetime import datetime, timezone
from typing import Optional, List, Tuple
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.user import User
from app.models.analysis import Analysis
from app.models.detection import Detection
from app.models.safety_rule import SafetyRule
from app.models.finding import Finding
from app.models.audit_log import AuditLog
from app.schemas.analysis import AnalysisCreate
from app.services.storage_service import StorageService
from app.vision.detector import Detector
from app.vision.frame_extractor import FrameExtractor
from app.vision.annotator import Annotator
from app.vision.safety_rules import SafetyRulesEngine
from app.vision.aggregation import aggregate_analysis_results

logger = logging.getLogger(__name__)


class AnalysisService:
    def __init__(self):
        self.storage = StorageService()
        self.detector = Detector()

    def create_analysis(
        self,
        db: Session,
        user: User,
        file: UploadFile,
        config: AnalysisCreate
    ) -> Analysis:
        filename = file.filename or "upload.jpg"
        ext = os.path.splitext(filename)[1].lower()

        if ext in [".jpg", ".jpeg", ".png", ".webp"]:
            media_type = "image"
        elif ext in [".mp4", ".mov", ".avi", ".mkv"]:
            media_type = "video"
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file type '{ext}'. Allowed: images (jpg, png, webp) or videos (mp4, mov, avi, mkv)."
            )

        storage_key = self.storage.save_upload(file.file, filename)
        file_path = self.storage.get_file_path(storage_key)

        if media_type == "image":
            val = self.storage.validate_image(file_path)
            duration = 0.0
        else:
            val = self.storage.validate_video(file_path)
            duration = val.duration_seconds

        if not val.is_valid:
            self.storage.delete_file(storage_key)
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=val.error_message
            )

        analysis = Analysis(
            organization_id=user.organization_id,
            submitted_by=user.id,
            site_id=config.site_id,
            original_filename=filename,
            media_type=media_type,
            storage_key=storage_key,
            status="pending",
            model_identifier="yolov8n-safety",
            confidence_threshold=config.confidence_threshold or 0.25,
            iou_threshold=config.iou_threshold or 0.45,
            video_sampling_interval=config.video_sampling_interval or 1.0,
            duration_seconds=duration,
            notes=config.notes,
        )

        db.add(analysis)
        db.commit()
        db.refresh(analysis)

        # Audit log
        db.add(
            AuditLog(
                organization_id=user.organization_id,
                actor_id=user.id,
                action="CREATE_ANALYSIS",
                resource_type="analysis",
                resource_id=analysis.id,
                metadata_json={"media_type": media_type, "filename": filename},
            )
        )
        db.commit()

        return analysis

    def run_image_analysis(self, db: Session, analysis_id: str) -> Analysis:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            raise ValueError(f"Analysis {analysis_id} not found")

        analysis.status = "processing"
        analysis.started_at = datetime.now(timezone.utc)
        db.commit()

        try:
            image_path = str(self.storage.get_file_path(analysis.storage_key))

            # Run detection
            detections = self.detector.detect_image(
                image_path=image_path,
                confidence_threshold=analysis.confidence_threshold,
                iou_threshold=analysis.iou_threshold,
                frame_index=0,
                timestamp_seconds=0.0,
            )

            # Retrieve active safety rules for org
            rules = db.query(SafetyRule).filter(
                SafetyRule.organization_id == analysis.organization_id,
                SafetyRule.enabled == True
            ).all()

            # Evaluate safety rules
            finding_candidates, eval_stats = SafetyRulesEngine.evaluate(
                detections=detections,
                rules=rules,
                image_input=image_path
            )

            # Persist detections in DB
            db_detections: List[Detection] = []
            detection_id_map: dict = {}
            for idx, det in enumerate(detections):
                db_det = Detection(
                    analysis_id=analysis.id,
                    frame_index=det.frame_index,
                    timestamp_seconds=det.timestamp_seconds,
                    class_name=det.class_name,
                    canonical_class=det.canonical_class,
                    confidence=det.confidence,
                    bbox_x1=det.bbox[0],
                    bbox_y1=det.bbox[1],
                    bbox_x2=det.bbox[2],
                    bbox_y2=det.bbox[3],
                )
                db.add(db_det)
                db_detections.append(db_det)

            db.flush()  # assign IDs
            for idx, db_det in enumerate(db_detections):
                detection_id_map[idx] = db_det.id

            # Save findings
            for cand in finding_candidates:
                det_id = detection_id_map.get(cand.target_detection_index) if cand.target_detection_index is not None else None
                finding = Finding(
                    analysis_id=analysis.id,
                    safety_rule_id=cand.safety_rule_id,
                    detection_id=det_id,
                    frame_index=cand.frame_index,
                    timestamp_seconds=cand.timestamp_seconds,
                    category=cand.category,
                    severity=cand.severity,
                    status=cand.status,
                    evidence_quality=cand.evidence_quality,
                    description=cand.description,
                    recommended_action=cand.recommended_action,
                )
                db.add(finding)

            # Summarize metrics
            summary = aggregate_analysis_results(detections, finding_candidates, eval_stats, is_video=False)

            # Draw annotations with color coding and findings labels
            annotated_img = Annotator.draw_annotations(
                image_input=image_path,
                detections=detections,
                findings=finding_candidates,
                eval_stats=eval_stats
            )
            annotated_key = self.storage.save_media_image(annotated_img, extension=".jpg")

            # Update analysis record
            analysis.annotated_media_key = annotated_key
            analysis.frames_processed = 1
            analysis.people_detection_count = summary.people_detection_count
            analysis.evaluated_assessment_count = summary.evaluated_assessment_count
            analysis.compliant_assessment_count = summary.compliant_assessment_count
            analysis.violation_count = summary.violation_count
            analysis.review_required_count = summary.review_required_count
            analysis.compliance_rate = summary.compliance_rate
            analysis.status = "completed" if summary.review_required_count == 0 else "completed_with_warnings"
            analysis.completed_at = datetime.now(timezone.utc)

            db.commit()
            db.refresh(analysis)
            return analysis

        except Exception as e:
            logger.exception(f"Error executing image analysis for {analysis_id}: {e}")
            analysis.status = "failed"
            analysis.error_message = str(e)
            analysis.completed_at = datetime.now(timezone.utc)
            db.commit()
            return analysis

    def run_video_analysis(self, db: Session, analysis_id: str) -> Analysis:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            raise ValueError(f"Analysis {analysis_id} not found")

        analysis.status = "processing"
        analysis.started_at = datetime.now(timezone.utc)
        db.commit()

        try:
            video_path = str(self.storage.get_file_path(analysis.storage_key))
            frames = FrameExtractor.extract_frames(
                video_path=video_path,
                interval_seconds=analysis.video_sampling_interval,
            )

            rules = db.query(SafetyRule).filter(
                SafetyRule.organization_id == analysis.organization_id,
                SafetyRule.enabled == True
            ).all()

            all_detections = []
            all_findings = []
            combined_stats = {
                "evaluated_assessments": 0,
                "compliant_assessments": 0,
                "violations": 0,
                "review_required": 0,
            }

            representative_frame = None
            representative_detections = []

            for frame in frames:
                frame_dets = self.detector.detect_frame(
                    frame_array=frame.image_array,
                    confidence_threshold=analysis.confidence_threshold,
                    iou_threshold=analysis.iou_threshold,
                    frame_index=frame.frame_index,
                    timestamp_seconds=frame.timestamp_seconds,
                )
                all_detections.extend(frame_dets)

                frame_cands, f_stats = SafetyRulesEngine.evaluate(
                    detections=frame_dets,
                    rules=rules,
                    image_input=frame.image_array
                )
                all_findings.extend(frame_cands)

                for k in combined_stats:
                    combined_stats[k] += f_stats[k]

                # Select representative frame for annotation (prefer one with violations)
                if representative_frame is None or f_stats["violations"] > 0:
                    representative_frame = frame.image_array
                    representative_detections = frame_dets
                    representative_findings = frame_cands

            # Summarize and deduplicate
            summary = aggregate_analysis_results(all_detections, all_findings, combined_stats, is_video=True)

            # Persist sampled detections (limit DB footprint to representative / active frames)
            for det in all_detections[:500]:
                db_det = Detection(
                    analysis_id=analysis.id,
                    frame_index=det.frame_index,
                    timestamp_seconds=det.timestamp_seconds,
                    class_name=det.class_name,
                    canonical_class=det.canonical_class,
                    confidence=det.confidence,
                    bbox_x1=det.bbox[0],
                    bbox_y1=det.bbox[1],
                    bbox_x2=det.bbox[2],
                    bbox_y2=det.bbox[3],
                )
                db.add(db_det)

            # Persist deduplicated findings
            for cand in summary.deduplicated_findings:
                finding = Finding(
                    analysis_id=analysis.id,
                    safety_rule_id=cand.safety_rule_id,
                    frame_index=cand.frame_index,
                    timestamp_seconds=cand.timestamp_seconds,
                    category=cand.category,
                    severity=cand.severity,
                    status=cand.status,
                    evidence_quality=cand.evidence_quality,
                    description=cand.description,
                    recommended_action=cand.recommended_action,
                )
                db.add(finding)

            # Save representative annotated image
            if representative_frame is not None:
                rep_f = representative_findings if 'representative_findings' in locals() else all_findings
                annotated_img = Annotator.draw_annotations(
                    image_input=representative_frame,
                    detections=representative_detections,
                    findings=rep_f,
                    eval_stats=combined_stats
                )
                annotated_key = self.storage.save_media_image(annotated_img, extension=".jpg")
                analysis.annotated_media_key = annotated_key

            analysis.frames_processed = len(frames)
            analysis.people_detection_count = summary.people_detection_count
            analysis.evaluated_assessment_count = summary.evaluated_assessment_count
            analysis.compliant_assessment_count = summary.compliant_assessment_count
            analysis.violation_count = summary.violation_count
            analysis.review_required_count = summary.review_required_count
            analysis.compliance_rate = summary.compliance_rate
            analysis.status = "completed" if summary.review_required_count == 0 else "completed_with_warnings"
            analysis.completed_at = datetime.now(timezone.utc)

            db.commit()
            db.refresh(analysis)
            return analysis

        except Exception as e:
            logger.exception(f"Error executing video analysis for {analysis_id}: {e}")
            analysis.status = "failed"
            analysis.error_message = str(e)
            analysis.completed_at = datetime.now(timezone.utc)
            db.commit()
            return analysis

    def get_analysis(self, db: Session, analysis_id: str, user: User) -> Analysis:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found")
        if analysis.organization_id != user.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")
        return analysis

    def list_analyses(
        self,
        db: Session,
        user: User,
        skip: int = 0,
        limit: int = 20,
        status_filter: Optional[str] = None,
        media_type: Optional[str] = None,
    ) -> Tuple[List[Analysis], int]:
        query = db.query(Analysis).filter(Analysis.organization_id == user.organization_id)

        if status_filter:
            query = query.filter(Analysis.status == status_filter)
        if media_type:
            query = query.filter(Analysis.media_type == media_type)

        total = query.count()
        items = query.order_by(desc(Analysis.created_at)).offset(skip).limit(limit).all()
        return items, total

    def retry_analysis(self, db: Session, analysis_id: str, user: User) -> Analysis:
        analysis = self.get_analysis(db, analysis_id, user)
        # Clear previous detections and findings
        db.query(Detection).filter(Detection.analysis_id == analysis_id).delete()
        db.query(Finding).filter(Finding.analysis_id == analysis_id).delete()

        analysis.status = "queued"
        analysis.error_message = None
        db.commit()
        db.refresh(analysis)

        # Trigger run
        if analysis.media_type == "image":
            return self.run_image_analysis(db, analysis.id)
        else:
            return self.run_video_analysis(db, analysis.id)

    def delete_analysis(self, db: Session, analysis_id: str, user: User) -> bool:
        analysis = self.get_analysis(db, analysis_id, user)
        if analysis.storage_key:
            self.storage.delete_file(analysis.storage_key)
        if analysis.annotated_media_key:
            self.storage.delete_file(analysis.annotated_media_key)

        db.delete(analysis)
        db.commit()
        return True

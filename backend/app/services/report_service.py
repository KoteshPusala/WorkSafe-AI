import io
import csv
import os
import logging
from datetime import datetime, timezone
from typing import Optional
from fastapi import HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.models.user import User
from app.models.analysis import Analysis
from app.models.detection import Detection
from app.models.finding import Finding
from app.services.storage_service import StorageService

logger = logging.getLogger(__name__)


class ReportService:
    def __init__(self):
        self.storage = StorageService()

    def generate_csv_detections(self, db: Session, analysis_id: str, user: User) -> StreamingResponse:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found")
        if analysis.organization_id != user.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

        detections = db.query(Detection).filter(Detection.analysis_id == analysis_id).order_by(
            Detection.frame_index, Detection.confidence.desc()
        ).all()

        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

        # Header
        writer.writerow([
            "Detection ID",
            "Analysis ID",
            "Frame Index",
            "Timestamp (s)",
            "Class Name",
            "Canonical Class",
            "Confidence",
            "BBox X1",
            "BBox Y1",
            "BBox X2",
            "BBox Y2",
            "Created At",
        ])

        for d in detections:
            writer.writerow([
                d.id,
                d.analysis_id,
                d.frame_index,
                d.timestamp_seconds,
                d.class_name,
                d.canonical_class,
                f"{d.confidence:.3f}",
                f"{d.bbox_x1:.2f}",
                f"{d.bbox_y1:.2f}",
                f"{d.bbox_x2:.2f}",
                f"{d.bbox_y2:.2f}",
                d.created_at.isoformat() if d.created_at else "",
            ])

        output.seek(0)
        filename = f"safetysight_detections_{analysis_id[:8]}.csv"
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    def generate_csv_violations(
        self,
        db: Session,
        user: User,
        severity: Optional[str] = None,
        status_filter: Optional[str] = None,
        category: Optional[str] = None,
    ) -> StreamingResponse:
        query = db.query(Finding).join(
            Analysis, Finding.analysis_id == Analysis.id
        ).filter(
            Analysis.organization_id == user.organization_id
        )

        if severity:
            query = query.filter(Finding.severity == severity)
        if status_filter:
            query = query.filter(Finding.status == status_filter)
        if category:
            query = query.filter(Finding.category == category)

        findings = query.order_by(desc(Finding.created_at)).all()

        output = io.StringIO()
        writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)

        writer.writerow([
            "Finding ID",
            "Analysis ID",
            "Timestamp (s)",
            "Category",
            "Severity",
            "Status",
            "Evidence Quality",
            "Description",
            "Recommended Action",
            "Created At",
        ])

        for f in findings:
            writer.writerow([
                f.id,
                f.analysis_id,
                f.timestamp_seconds,
                f.category,
                f.severity,
                f.status,
                f.evidence_quality,
                f.description,
                f.recommended_action or "",
                f.created_at.isoformat() if f.created_at else "",
            ])

        output.seek(0)
        timestamp_str = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        filename = f"safetysight_violations_{timestamp_str}.csv"
        return StreamingResponse(
            iter([output.getvalue()]),
            media_type="text/csv",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )

    def generate_pdf_report(self, db: Session, analysis_id: str, user: User) -> StreamingResponse:
        analysis = db.query(Analysis).filter(Analysis.id == analysis_id).first()
        if not analysis:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found")
        if analysis.organization_id != user.organization_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

        findings = db.query(Finding).filter(Finding.analysis_id == analysis_id).all()
        detections = db.query(Detection).filter(Detection.analysis_id == analysis_id).all()

        try:
            from reportlab.lib.pagesizes import letter
            from reportlab.lib import colors
            from reportlab.platypus import (
                SimpleDocTemplate,
                Paragraph,
                Spacer,
                Table,
                TableStyle,
                Image as RLImage,
            )
            from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
        except ImportError:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="ReportLab is not installed on this server"
            )

        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=letter,
            rightMargin=40,
            leftMargin=40,
            topMargin=40,
            bottomMargin=40,
        )

        styles = getSampleStyleSheet()
        title_style = ParagraphStyle(
            "DocTitle",
            parent=styles["Heading1"],
            fontSize=22,
            leading=26,
            textColor=colors.HexColor("#0F172A"),
        )
        subtitle_style = ParagraphStyle(
            "DocSubTitle",
            parent=styles["Normal"],
            fontSize=10,
            textColor=colors.HexColor("#64748B"),
        )
        h2_style = ParagraphStyle(
            "Heading2Custom",
            parent=styles["Heading2"],
            fontSize=14,
            leading=18,
            textColor=colors.HexColor("#1E293B"),
            spaceBefore=14,
            spaceAfter=6,
        )
        body_style = styles["Normal"]

        story = []

        # Header Title
        story.append(Paragraph("SafetySight AI &mdash; Safety Inspection Report", title_style))
        story.append(Paragraph(f"Generated on {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} | Document ID: {analysis.id}", subtitle_style))
        story.append(Spacer(1, 15))

        # Executive Summary Box
        summary_data = [
            ["File Name", analysis.original_filename, "Media Type", analysis.media_type.capitalize()],
            ["Status", analysis.status.upper(), "Duration", f"{analysis.duration_seconds:.1f}s"],
            ["Workers Detected", str(analysis.people_detection_count), "Compliance Rate", f"{analysis.compliance_rate:.1f}%"],
            ["Total Violations", str(analysis.violation_count), "Review Required", str(analysis.review_required_count)],
        ]
        summary_table = Table(summary_data, colWidths=[120, 140, 120, 150])
        summary_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
            ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
            ("FONTNAME", (0, 0), (0, -1), "Helvetica-Bold"),
            ("FONTNAME", (2, 0), (2, -1), "Helvetica-Bold"),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 6),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ]))
        story.append(summary_table)
        story.append(Spacer(1, 15))

        # Annotated Evidence Section
        if analysis.annotated_media_key:
            try:
                annotated_path = self.storage.get_file_path(analysis.annotated_media_key)
                if annotated_path.exists():
                    story.append(Paragraph("Visual Evidence & Bounding Annotations", h2_style))
                    rl_img = RLImage(str(annotated_path), width=500, height=280)
                    story.append(rl_img)
                    story.append(Spacer(1, 15))
            except Exception as e:
                logger.warning(f"Could not attach image to PDF: {e}")

        # Findings Detail Table
        story.append(Paragraph(f"Identified Safety Findings ({len(findings)})", h2_style))
        if findings:
            findings_data = [["Category", "Severity", "Status", "Description", "Action"]]
            for f in findings[:25]:  # limit to top 25 in PDF
                findings_data.append([
                    f.category.replace("_", " ").capitalize(),
                    f.severity.upper(),
                    f.status.upper(),
                    Paragraph(f.description, body_style),
                    Paragraph(f.recommended_action or "None specified", body_style),
                ])
            findings_table = Table(findings_data, colWidths=[70, 60, 60, 180, 160])
            findings_table.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
            ]))
            story.append(findings_table)
        else:
            story.append(Paragraph("No safety infractions detected in this inspection.", body_style))

        story.append(Spacer(1, 20))

        # Methodology & Disclaimer
        story.append(Paragraph("Methodology & Disclaimer", h2_style))
        disclaimer_text = (
            "SafetySight AI employs deep learning object detection (YOLO architecture) and spatial reasoning "
            "to identify personal protective equipment compliance on industrial sites. Automated detections "
            "provide situational awareness and should be verified by designated site safety supervisors in accordance with "
            "OSHA/regulatory safety standards."
        )
        story.append(Paragraph(disclaimer_text, subtitle_style))

        doc.build(story)
        buffer.seek(0)

        filename = f"safetysight_report_{analysis_id[:8]}.pdf"
        return StreamingResponse(
            buffer,
            media_type="application/pdf",
            headers={"Content-Disposition": f'inline; filename="{filename}"'}
        )

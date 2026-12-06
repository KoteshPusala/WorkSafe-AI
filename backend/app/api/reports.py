import io
import csv
from typing import Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.db.session import get_db
from app.core.permissions import get_current_user
from app.models.user import User
from app.models.analysis import Analysis
from app.models.finding import Finding
from app.services.report_service import ReportService
from app.schemas.report import AnalyticsSummaryResponse

router = APIRouter(prefix="/reports", tags=["Reports & Exports"])
report_service = ReportService()


@router.get("/analyses/{analysis_id}/csv")
def export_analysis_csv(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return report_service.generate_csv_detections(db=db, analysis_id=analysis_id, user=current_user)


@router.get("/analyses/{analysis_id}/pdf")
def export_analysis_pdf(
    analysis_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return report_service.generate_pdf_report(db=db, analysis_id=analysis_id, user=current_user)


@router.get("/violations/csv")
def export_violations_csv(
    severity: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    category: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return report_service.generate_csv_violations(
        db=db,
        user=current_user,
        severity=severity,
        status_filter=status_filter,
        category=category,
    )


@router.get("/summary/csv")
def export_summary_csv(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analyses = db.query(Analysis).filter(
        Analysis.organization_id == current_user.organization_id
    ).order_by(desc(Analysis.created_at)).all()

    output = io.StringIO()
    writer = csv.writer(output, quoting=csv.QUOTE_MINIMAL)
    writer.writerow([
        "Analysis ID",
        "Original Filename",
        "Media Type",
        "Status",
        "People Detected",
        "Violations",
        "Compliance Rate (%)",
        "Created At",
        "Completed At",
    ])

    for a in analyses:
        writer.writerow([
            a.id,
            a.original_filename,
            a.media_type,
            a.status,
            a.people_detection_count,
            a.violation_count,
            f"{a.compliance_rate:.1f}",
            a.created_at.isoformat() if a.created_at else "",
            a.completed_at.isoformat() if a.completed_at else "",
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="safetysight_inspections_summary.csv"'}
    )


@router.get("/analytics")
def get_analytics_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    analyses = db.query(Analysis).filter(Analysis.organization_id == current_user.organization_id).all()
    findings = db.query(Finding).join(
        Analysis, Finding.analysis_id == Analysis.id
    ).filter(
        Analysis.organization_id == current_user.organization_id
    ).all()

    total_analyses = len(analyses)
    completed = sum(1 for a in analyses if a.status in ["completed", "completed_with_warnings"])
    total_findings = len(findings)
    resolved = sum(1 for f in findings if f.status in ["resolved", "dismissed"])

    comp_rates = [a.compliance_rate for a in analyses if a.status in ["completed", "completed_with_warnings"]]
    avg_comp = round(sum(comp_rates) / len(comp_rates), 1) if comp_rates else 100.0

    critical_count = sum(1 for f in findings if f.severity == "critical")
    high_risk_rate = round((critical_count / total_findings * 100), 1) if total_findings > 0 else 0.0

    return {
        "data": AnalyticsSummaryResponse(
            total_analyses=total_analyses,
            completed_analyses=completed,
            total_findings=total_findings,
            resolved_findings=resolved,
            avg_compliance=avg_comp,
            high_risk_rate=high_risk_rate,
        )
    }


@router.get("/safety-summary/pdf")
def export_safety_summary_pdf(
    days: int = Query(default=30),
    site_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Find latest completed analysis or any analysis to generate report from
    query = db.query(Analysis).filter(
        Analysis.organization_id == current_user.organization_id,
        Analysis.status.in_(["completed", "completed_with_warnings"])
    )
    if site_id:
        query = query.filter(Analysis.site_id == site_id)
    latest = query.order_by(desc(Analysis.created_at)).first()

    if not latest:
        # Fallback to any latest analysis
        latest = db.query(Analysis).filter(
            Analysis.organization_id == current_user.organization_id
        ).order_by(desc(Analysis.created_at)).first()

    if not latest:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "No analyses found to compile report from", "code": "NO_ANALYSES"}
        )

    return report_service.generate_pdf_report(db=db, analysis_id=latest.id, user=current_user)

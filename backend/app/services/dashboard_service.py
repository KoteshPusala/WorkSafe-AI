from datetime import datetime, timedelta, timezone
from typing import List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from app.models.analysis import Analysis
from app.models.finding import Finding
from app.models.finding_review import FindingReview
from app.schemas.dashboard import (
    DashboardSummary,
    TrendsPoint,
    TrendsResponse,
    ViolationsByCategoryResponse,
    RecentActivityItem,
    RecentActivityResponse,
)


class DashboardService:
    @staticmethod
    def get_summary(db: Session, org_id: str, days: int = 30) -> DashboardSummary:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        analyses_query = db.query(Analysis).filter(
            Analysis.organization_id == org_id,
            Analysis.created_at >= cutoff
        )

        total_analyses = analyses_query.count()
        images_analyzed = analyses_query.filter(Analysis.media_type == "image").count()
        videos_analyzed = analyses_query.filter(Analysis.media_type == "video").count()

        people_screened = analyses_query.with_entities(
            func.coalesce(func.sum(Analysis.people_detection_count), 0)
        ).scalar() or 0

        compliant_assessments = analyses_query.with_entities(
            func.coalesce(func.sum(Analysis.compliant_assessment_count), 0)
        ).scalar() or 0

        valid_comp = analyses_query.filter(
            Analysis.status.in_(["completed", "completed_with_warnings"]),
            Analysis.people_detection_count > 0
        ).with_entities(
            func.avg(Analysis.compliance_rate)
        ).scalar()
        avg_comp = float(valid_comp) if valid_comp is not None else 0.0

        findings_query = db.query(Finding).join(
            Analysis, Finding.analysis_id == Analysis.id
        ).filter(
            Analysis.organization_id == org_id,
            Finding.created_at >= cutoff
        )

        total_violations = findings_query.count()
        open_violations = findings_query.filter(Finding.status.in_(["open", "under_review"])).count()
        critical_violations = findings_query.filter(Finding.severity == "critical").count()

        review_required_count = analyses_query.with_entities(
            func.coalesce(func.sum(Analysis.review_required_count), 0)
        ).scalar() or 0

        analyses_requiring_review = analyses_query.filter(
            Analysis.review_required_count > 0
        ).count()

        return DashboardSummary(
            total_analyses=total_analyses,
            images_analyzed=images_analyzed,
            videos_analyzed=videos_analyzed,
            total_people_detected=int(people_screened),
            compliant_assessments=int(compliant_assessments),
            violation_count=total_violations,
            review_required_count=int(review_required_count),
            compliance_rate=round(float(avg_comp), 1),
            analyses_requiring_review=analyses_requiring_review,
            # Compat
            total_inspections=total_analyses,
            total_violations=total_violations,
            open_violations=open_violations,
            avg_compliance_rate=round(float(avg_comp), 1),
            people_screened=int(people_screened),
            critical_violations=critical_violations,
        )

    @staticmethod
    def get_trends(db: Session, org_id: str, days: int = 30) -> TrendsResponse:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        analyses = db.query(Analysis).filter(
            Analysis.organization_id == org_id,
            Analysis.created_at >= cutoff
        ).all()

        # Build day map for the last N days
        day_map: Dict[str, Dict[str, Any]] = {}
        for i in range(days):
            d = (cutoff + timedelta(days=i + 1)).strftime("%Y-%m-%d")
            day_map[d] = {"inspections": 0, "violations": 0, "comp_rates": []}

        for an in analyses:
            d_str = an.created_at.strftime("%Y-%m-%d")
            if d_str in day_map:
                day_map[d_str]["inspections"] += 1
                day_map[d_str]["violations"] += an.violation_count
                if an.status in ["completed", "completed_with_warnings"]:
                    day_map[d_str]["comp_rates"].append(an.compliance_rate)

        result: List[TrendsPoint] = []
        for d_str, v in sorted(day_map.items()):
            rates = v["comp_rates"]
            avg_rate = round(sum(rates) / len(rates), 1) if rates else 100.0
            result.append(
                TrendsPoint(
                    date=d_str,
                    inspections_count=v["inspections"],
                    violations_count=v["violations"],
                    compliance_rate=avg_rate,
                )
            )

        return TrendsResponse(trends=result)

    @staticmethod
    def get_violations_by_category(db: Session, org_id: str, days: int = 30) -> ViolationsByCategoryResponse:
        cutoff = datetime.now(timezone.utc) - timedelta(days=days)

        rows = db.query(
            Finding.category,
            func.count(Finding.id)
        ).join(
            Analysis, Finding.analysis_id == Analysis.id
        ).filter(
            Analysis.organization_id == org_id,
            Finding.created_at >= cutoff
        ).group_by(Finding.category).all()

        cats = {row[0]: row[1] for row in rows}
        # Ensure standard categories exist even if 0
        standard_categories = ["helmet", "safety_vest", "goggles", "gloves", "safety_boots", "respirator"]
        for sc in standard_categories:
            if sc not in cats:
                cats[sc] = 0

        return ViolationsByCategoryResponse(categories=cats)

    @staticmethod
    def get_recent_activity(db: Session, org_id: str, limit: int = 10) -> RecentActivityResponse:
        items: List[RecentActivityItem] = []

        # Recent analyses
        recent_analyses = db.query(Analysis).filter(
            Analysis.organization_id == org_id
        ).order_by(desc(Analysis.created_at)).limit(limit).all()

        for a in recent_analyses:
            items.append(
                RecentActivityItem(
                    id=a.id,
                    type="analysis",
                    title=f"Inspection: {a.original_filename}",
                    description=f"{a.media_type.capitalize()} inspection {a.status} with {a.violation_count} violations.",
                    timestamp=a.created_at,
                    severity=None,
                    status=a.status,
                )
            )

        # Recent findings
        recent_findings = db.query(Finding).join(
            Analysis, Finding.analysis_id == Analysis.id
        ).filter(
            Analysis.organization_id == org_id
        ).order_by(desc(Finding.created_at)).limit(limit).all()

        for f in recent_findings:
            items.append(
                RecentActivityItem(
                    id=f.id,
                    type="finding",
                    title=f"Violation: Missing {f.category.replace('_', ' ').capitalize()}",
                    description=f.description,
                    timestamp=f.created_at,
                    severity=f.severity,
                    status=f.status,
                )
            )

        # Sort combined activity by timestamp descending
        items.sort(key=lambda x: x.timestamp, reverse=True)
        return RecentActivityResponse(activities=items[:limit])

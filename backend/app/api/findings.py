from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.db.session import get_db
from app.core.permissions import get_current_user
from app.models.user import User
from app.models.analysis import Analysis
from app.models.finding import Finding
from app.models.finding_review import FindingReview
from app.models.audit_log import AuditLog
from app.schemas.finding import (
    FindingResponse,
    FindingStatusUpdate,
    FindingReviewCreate,
    FindingReviewResponse,
)

router = APIRouter(prefix="/findings", tags=["Findings"])


@router.get("")
def list_findings(
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    severity: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    category: Optional[str] = Query(None),
    analysis_id: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    query = db.query(Finding).join(
        Analysis, Finding.analysis_id == Analysis.id
    ).filter(
        Analysis.organization_id == current_user.organization_id
    )

    if severity:
        query = query.filter(Finding.severity == severity)
    if status_filter:
        query = query.filter(Finding.status == status_filter)
    if category:
        query = query.filter(Finding.category == category)
    if analysis_id:
        query = query.filter(Finding.analysis_id == analysis_id)

    total = query.count()
    findings = query.order_by(desc(Finding.created_at)).offset(skip).limit(limit).all()

    return {
        "data": [FindingResponse.model_validate(f) for f in findings],
        "meta": {
            "total": total,
            "skip": skip,
            "limit": limit
        }
    }


@router.get("/{finding_id}")
def get_finding(
    finding_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    finding = db.query(Finding).join(
        Analysis, Finding.analysis_id == Analysis.id
    ).filter(
        Finding.id == finding_id,
        Analysis.organization_id == current_user.organization_id
    ).first()

    if not finding:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Finding not found", "code": "FINDING_NOT_FOUND"}
        )

    return {"data": FindingResponse.model_validate(finding)}


@router.patch("/{finding_id}/status")
def update_finding_status(
    finding_id: str,
    payload: FindingStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    finding = db.query(Finding).join(
        Analysis, Finding.analysis_id == Analysis.id
    ).filter(
        Finding.id == finding_id,
        Analysis.organization_id == current_user.organization_id
    ).first()

    if not finding:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Finding not found", "code": "FINDING_NOT_FOUND"}
        )

    allowed_statuses = ["open", "under_review", "confirmed", "dismissed", "resolved"]
    if payload.status not in allowed_statuses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": f"Invalid status '{payload.status}'. Allowed: {allowed_statuses}", "code": "INVALID_STATUS"}
        )

    prev_status = finding.status
    finding.status = payload.status

    review = FindingReview(
        finding_id=finding.id,
        reviewer_id=current_user.id,
        previous_status=prev_status,
        new_status=payload.status,
        notes=payload.notes,
    )
    db.add(review)

    db.add(
        AuditLog(
            organization_id=current_user.organization_id,
            actor_id=current_user.id,
            action="UPDATE_FINDING_STATUS",
            resource_type="finding",
            resource_id=finding.id,
            metadata_json={"previous_status": prev_status, "new_status": payload.status, "notes": payload.notes},
        )
    )

    db.commit()
    db.refresh(finding)

    return {"data": FindingResponse.model_validate(finding)}


@router.post("/{finding_id}/reviews", status_code=status.HTTP_201_CREATED)
def add_finding_review(
    finding_id: str,
    payload: FindingReviewCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    finding = db.query(Finding).join(
        Analysis, Finding.analysis_id == Analysis.id
    ).filter(
        Finding.id == finding_id,
        Analysis.organization_id == current_user.organization_id
    ).first()

    if not finding:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Finding not found", "code": "FINDING_NOT_FOUND"}
        )

    prev_status = finding.status
    finding.status = payload.status

    review = FindingReview(
        finding_id=finding.id,
        reviewer_id=current_user.id,
        previous_status=prev_status,
        new_status=payload.status,
        notes=payload.notes,
    )
    db.add(review)
    db.commit()
    db.refresh(review)

    return {"data": FindingReviewResponse.model_validate(review)}

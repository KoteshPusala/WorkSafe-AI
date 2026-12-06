from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.core.permissions import get_current_user
from app.models.user import User
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary")
def get_summary(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    summary = DashboardService.get_summary(db=db, org_id=current_user.organization_id, days=days)
    return {"data": summary}


@router.get("/trends")
def get_trends(
    days: int = Query(default=30, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    trends = DashboardService.get_trends(db=db, org_id=current_user.organization_id, days=days)
    return {"data": trends}


@router.get("/violations-by-category")
def get_violations_by_category(
    days: int = Query(default=30, ge=1, le=365),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    cats = DashboardService.get_violations_by_category(db=db, org_id=current_user.organization_id, days=days)
    return {"data": cats}


@router.get("/recent-activity")
def get_recent_activity(
    limit: int = Query(default=10, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    activity = DashboardService.get_recent_activity(db=db, org_id=current_user.organization_id, limit=limit)
    return {"data": activity}

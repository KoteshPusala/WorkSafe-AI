from datetime import datetime
from typing import List, Dict, Optional
from pydantic import BaseModel


class DashboardSummary(BaseModel):
    total_analyses: int
    images_analyzed: int
    videos_analyzed: int
    total_people_detected: int
    compliant_assessments: int
    violation_count: int
    review_required_count: int
    compliance_rate: float
    analyses_requiring_review: int
    # Compatibility aliases
    total_inspections: int = 0
    total_violations: int = 0
    open_violations: int = 0
    avg_compliance_rate: float = 0.0
    people_screened: int = 0
    critical_violations: int = 0


class TrendsPoint(BaseModel):
    date: str
    inspections_count: int
    violations_count: int
    compliance_rate: float


class TrendsResponse(BaseModel):
    trends: List[TrendsPoint]


class ViolationsByCategoryResponse(BaseModel):
    categories: Dict[str, int]


class RecentActivityItem(BaseModel):
    id: str
    type: str  # analysis, finding, review
    title: str
    description: str
    timestamp: datetime
    severity: Optional[str] = None
    status: Optional[str] = None


class RecentActivityResponse(BaseModel):
    activities: List[RecentActivityItem]

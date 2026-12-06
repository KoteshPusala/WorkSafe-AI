from typing import Optional
from pydantic import BaseModel


class ReportFilterParams(BaseModel):
    analysis_id: Optional[str] = None
    site_id: Optional[str] = None
    severity: Optional[str] = None
    status: Optional[str] = None
    category: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None


class AnalyticsSummaryResponse(BaseModel):
    total_analyses: int
    completed_analyses: int
    total_findings: int
    resolved_findings: int
    avg_compliance: float
    high_risk_rate: float

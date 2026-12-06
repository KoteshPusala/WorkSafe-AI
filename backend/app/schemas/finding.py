from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, ConfigDict


class FindingReviewResponse(BaseModel):
    id: str
    finding_id: str
    reviewer_id: str
    previous_status: str
    new_status: str
    notes: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FindingReviewCreate(BaseModel):
    status: str  # confirmed, dismissed, resolved, under_review
    notes: Optional[str] = None


class FindingStatusUpdate(BaseModel):
    status: str
    notes: Optional[str] = None


class FindingResponse(BaseModel):
    id: str
    analysis_id: str
    safety_rule_id: Optional[str] = None
    detection_id: Optional[str] = None
    frame_index: int
    timestamp_seconds: float
    category: str
    severity: str
    status: str
    evidence_quality: str
    description: str
    recommended_action: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    reviews: Optional[List[FindingReviewResponse]] = None

    model_config = ConfigDict(from_attributes=True)

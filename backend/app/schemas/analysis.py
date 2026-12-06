from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.finding import FindingResponse


class DetectionResponse(BaseModel):
    id: str
    analysis_id: str
    frame_index: int
    timestamp_seconds: float
    class_name: str
    canonical_class: str
    confidence: float
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    associated_person_detection_id: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AnalysisCreate(BaseModel):
    site_id: Optional[str] = None
    confidence_threshold: Optional[float] = Field(default=0.25, ge=0.01, le=1.0)
    iou_threshold: Optional[float] = Field(default=0.45, ge=0.01, le=1.0)
    video_sampling_interval: Optional[float] = Field(default=1.0, ge=0.1, le=60.0)
    notes: Optional[str] = None


class AnalysisStatus(BaseModel):
    id: str
    status: str
    frames_processed: int
    violation_count: int
    compliance_rate: float
    error_message: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class AnalysisResponse(BaseModel):
    id: str
    organization_id: str
    submitted_by: str
    site_id: Optional[str] = None
    original_filename: str
    media_type: str
    storage_key: str
    annotated_media_key: Optional[str] = None
    status: str
    model_identifier: str
    confidence_threshold: float
    iou_threshold: float
    video_sampling_interval: float
    frames_processed: int
    duration_seconds: float
    people_detection_count: int
    evaluated_assessment_count: int
    compliant_assessment_count: int
    violation_count: int
    review_required_count: int
    compliance_rate: float
    error_message: Optional[str] = None
    notes: Optional[str] = None
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    detections: Optional[List[DetectionResponse]] = None
    findings: Optional[List[FindingResponse]] = None

    model_config = ConfigDict(from_attributes=True, protected_namespaces=())

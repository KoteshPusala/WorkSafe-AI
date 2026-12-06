from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field, ConfigDict


class SafetyRuleResponse(BaseModel):
    id: str
    organization_id: str
    rule_key: str
    name: str
    description: Optional[str] = None
    ppe_category: str
    enabled: bool
    minimum_confidence: float
    severity: str
    applicability_config: Optional[Dict[str, Any]] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SafetyRuleUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    enabled: Optional[bool] = None
    minimum_confidence: Optional[float] = Field(default=None, ge=0.01, le=1.0)
    severity: Optional[str] = None
    applicability_config: Optional[Dict[str, Any]] = None


class ModelHealthResponse(BaseModel):
    status: str
    demo_mode: bool
    supports_ppe: bool
    model_name: str
    device: str
    class_names: List[str]

    model_config = ConfigDict(protected_namespaces=())

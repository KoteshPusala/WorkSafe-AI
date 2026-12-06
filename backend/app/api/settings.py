from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.permissions import get_current_user, require_supervisor_or_admin
from app.models.user import User
from app.models.safety_rule import SafetyRule
from app.models.audit_log import AuditLog
from app.schemas.settings import SafetyRuleResponse, SafetyRuleUpdate, ModelHealthResponse
from app.vision.model_loader import ModelLoader

router = APIRouter(tags=["Settings & Health"])


@router.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "SafetySight AI Backend",
        "version": "1.0.0"
    }


@router.get("/health/model")
def model_health_check():
    loader = ModelLoader.get_instance()
    return loader.model_health()


@router.get("/settings/model")
def get_model_settings(current_user: User = Depends(get_current_user)):
    loader = ModelLoader.get_instance()
    health_dict = loader.model_health()
    return {
        "data": ModelHealthResponse.model_validate(health_dict)
    }


@router.get("/settings/rules")
def get_safety_rules(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    rules = db.query(SafetyRule).filter(
        SafetyRule.organization_id == current_user.organization_id
    ).order_by(SafetyRule.name).all()

    return {
        "data": [SafetyRuleResponse.model_validate(r) for r in rules]
    }


@router.patch("/settings/rules/{rule_id}")
def update_safety_rule(
    rule_id: str,
    payload: SafetyRuleUpdate,
    current_user: User = Depends(require_supervisor_or_admin),
    db: Session = Depends(get_db)
):
    rule = db.query(SafetyRule).filter(
        SafetyRule.id == rule_id,
        SafetyRule.organization_id == current_user.organization_id
    ).first()

    if not rule:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"error": "Safety rule not found", "code": "RULE_NOT_FOUND"}
        )

    if payload.name is not None:
        rule.name = payload.name
    if payload.description is not None:
        rule.description = payload.description
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    if payload.minimum_confidence is not None:
        rule.minimum_confidence = payload.minimum_confidence
    if payload.severity is not None:
        allowed_severities = ["critical", "high", "medium", "low", "info"]
        if payload.severity not in allowed_severities:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail={"error": f"Invalid severity. Allowed: {allowed_severities}", "code": "INVALID_SEVERITY"}
            )
        rule.severity = payload.severity
    if payload.applicability_config is not None:
        rule.applicability_config = payload.applicability_config

    db.add(
        AuditLog(
            organization_id=current_user.organization_id,
            actor_id=current_user.id,
            action="UPDATE_SAFETY_RULE",
            resource_type="safety_rule",
            resource_id=rule.id,
            metadata_json={"rule_key": rule.rule_key, "updated_fields": payload.model_dump(exclude_unset=True)},
        )
    )

    db.commit()
    db.refresh(rule)

    return {
        "data": SafetyRuleResponse.model_validate(rule)
    }

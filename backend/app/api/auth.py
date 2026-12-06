import logging
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError, OperationalError

from app.db.session import get_db
from app.core.config import settings
from app.core.security import verify_password, get_password_hash, create_access_token
from app.core.permissions import get_current_user
from app.core.limiter import limiter
from app.models.user import User
from app.models.organization import Organization
from app.models.safety_rule import SafetyRule
from app.models.audit_log import AuditLog
from app.schemas.auth import SignupRequest, LoginRequest, TokenResponse, UserResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["Authentication"])

DEFAULT_SAFETY_RULES = [
    {
        "rule_key": "helmet_compliance",
        "name": "Hardhat / Helmet Compliance",
        "description": "Requires industrial safety helmet in designated work areas.",
        "ppe_category": "helmet",
        "severity": "high",
        "minimum_confidence": 0.35,
    },
    {
        "rule_key": "vest_compliance",
        "name": "High-Visibility Safety Vest",
        "description": "Requires reflective hi-vis vest for personnel in operational zones.",
        "ppe_category": "safety_vest",
        "severity": "high",
        "minimum_confidence": 0.35,
    },
    {
        "rule_key": "goggles_compliance",
        "name": "Eye Protection (Goggles/Glasses)",
        "description": "Mandates ANSI-rated safety goggles or glasses in hazardous zones.",
        "ppe_category": "goggles",
        "severity": "medium",
        "minimum_confidence": 0.30,
    },
    {
        "rule_key": "gloves_compliance",
        "name": "Protective Handwear (Gloves)",
        "description": "Requires protective gloves when operating equipment or handling materials.",
        "ppe_category": "gloves",
        "severity": "medium",
        "minimum_confidence": 0.30,
    },
    {
        "rule_key": "footwear_compliance",
        "name": "Safety Boots / Footwear",
        "description": "Steel-toed or protective boots required on site.",
        "ppe_category": "safety_boots",
        "severity": "low",
        "minimum_confidence": 0.30,
    },
    {
        "rule_key": "respiratory_compliance",
        "name": "Respiratory Protection / Mask",
        "description": "Mandatory particulate respirator or dust mask in restricted air zones.",
        "ppe_category": "respirator",
        "severity": "critical",
        "minimum_confidence": 0.40,
    },
]


def seed_org_rules(db: Session, org_id: str):
    for r_def in DEFAULT_SAFETY_RULES:
        existing = db.query(SafetyRule).filter(
            SafetyRule.organization_id == org_id,
            SafetyRule.rule_key == r_def["rule_key"]
        ).first()
        if not existing:
            rule = SafetyRule(
                organization_id=org_id,
                rule_key=r_def["rule_key"],
                name=r_def["name"],
                description=r_def["description"],
                ppe_category=r_def["ppe_category"],
                severity=r_def["severity"],
                minimum_confidence=r_def["minimum_confidence"],
                enabled=True,
            )
            db.add(rule)
    db.commit()


@router.post("/signup", status_code=status.HTTP_201_CREATED)
def signup(req: SignupRequest, db: Session = Depends(get_db)):
    email_clean = req.email.lower().strip()
    name_clean = req.full_name.strip()

    # Pre-check if database is reachable and if user already exists
    try:
        existing_user = db.query(User).filter(User.email == email_clean).first()
    except Exception as e:
        logger.error(f"Database query error during signup: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "Database service is currently unavailable. Please try again later.", "code": "DATABASE_ERROR"}
        )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "A user with this email address already exists. Please sign in instead.", "code": "EMAIL_ALREADY_EXISTS"}
        )

    try:
        # Resolve or create organization
        org_name = req.organization_name.strip() if req.organization_name else settings.SEED_ORG_NAME
        org = db.query(Organization).filter(Organization.name == org_name).first()
        is_new_org = False
        if not org:
            org = Organization(name=org_name)
            db.add(org)
            db.commit()
            db.refresh(org)
            is_new_org = True

        # First user in an org becomes admin, subsequent become supervisor
        user_count = db.query(User).filter(User.organization_id == org.id).count()
        role = "admin" if user_count == 0 else "supervisor"

        new_user = User(
            full_name=name_clean,
            email=email_clean,
            password_hash=get_password_hash(req.password),
            role=role,
            organization_id=org.id,
            is_active=True,
        )
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        # Seed safety rules if new org
        if is_new_org:
            seed_org_rules(db, org.id)

        # Audit log
        db.add(
            AuditLog(
                organization_id=org.id,
                actor_id=new_user.id,
                action="SIGNUP_USER",
                resource_type="user",
                resource_id=new_user.id,
                metadata_json={"email": new_user.email, "role": new_user.role},
            )
        )
        db.commit()
    except IntegrityError as e:
        db.rollback()
        logger.warning(f"Integrity error during registration for {email_clean}: {e}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"error": "A user with this email address already exists. Please sign in instead.", "code": "EMAIL_ALREADY_EXISTS"}
        )
    except Exception as e:
        db.rollback()
        logger.error(f"Error persisting user to database: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"error": "Failed to create account due to a database error. Please try again.", "code": "REGISTRATION_FAILED"}
        )

    token = create_access_token(data={"sub": new_user.id, "email": new_user.email, "role": new_user.role})

    user_validated = UserResponse.model_validate(new_user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user_validated,
        "data": {
            "token": TokenResponse(
                access_token=token,
                token_type="bearer",
                user=user_validated,
            )
        }
    }


@router.post("/login")
@limiter.limit("60/minute")
def login(
    request: Request,
    login_payload: LoginRequest,
    db: Session = Depends(get_db)
):
    email = login_payload.email.lower().strip()
    password = login_payload.password

    try:
        user = db.query(User).filter(User.email == email).first()
    except Exception as e:
        logger.error(f"Database query error during login: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"error": "Database service is currently unavailable. Please try again later.", "code": "DATABASE_ERROR"}
        )

    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"error": "Incorrect email or password. Please verify your credentials and try again.", "code": "AUTH_FAILED"}
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={"error": "User account has been deactivated. Please contact your administrator.", "code": "USER_INACTIVE"}
        )

    token = create_access_token(data={"sub": user.id, "email": user.email, "role": user.role})

    # Audit login
    try:
        db.add(
            AuditLog(
                organization_id=user.organization_id,
                actor_id=user.id,
                action="USER_LOGIN",
                resource_type="user",
                resource_id=user.id,
                metadata_json={"email": user.email},
            )
        )
        db.commit()
    except Exception as e:
        logger.warning(f"Could not record audit log: {e}")
        db.rollback()

    user_validated = UserResponse.model_validate(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": user_validated,
        "data": {
            "token": TokenResponse(
                access_token=token,
                token_type="bearer",
                user=user_validated,
            )
        }
    }


@router.post("/logout")
def logout(current_user: User = Depends(get_current_user)):
    return {
        "data": {
            "message": "Successfully logged out"
        }
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user)):
    return {
        "data": UserResponse.model_validate(current_user)
    }

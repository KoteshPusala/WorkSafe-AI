import os
import sys

# Ensure backend root is on sys.path
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.config import settings
from app.core.security import get_password_hash
from app.db.base import Base
from app.db.session import engine, SessionLocal
from app.models.organization import Organization
from app.models.user import User
from app.models.safety_rule import SafetyRule

DEFAULT_RULES = [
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


def seed():
    # Ensure tables exist
    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        # 1. Organization
        org = db.query(Organization).filter(Organization.name == settings.SEED_ORG_NAME).first()
        if not org:
            org = Organization(name=settings.SEED_ORG_NAME)
            db.add(org)
            db.commit()
            db.refresh(org)
            print(f"Created organization: {org.name} (id: {org.id})")
        else:
            print(f"Organization already exists: {org.name}")

        # 2. Safety Rules
        for r_def in DEFAULT_RULES:
            existing_rule = db.query(SafetyRule).filter(
                SafetyRule.organization_id == org.id,
                SafetyRule.rule_key == r_def["rule_key"]
            ).first()
            if not existing_rule:
                rule = SafetyRule(
                    organization_id=org.id,
                    rule_key=r_def["rule_key"],
                    name=r_def["name"],
                    description=r_def["description"],
                    ppe_category=r_def["ppe_category"],
                    severity=r_def["severity"],
                    minimum_confidence=r_def["minimum_confidence"],
                    enabled=True,
                )
                db.add(rule)
                print(f"Seeded rule: {rule.name}")
            else:
                print(f"Rule already exists: {existing_rule.name}")
        db.commit()

        # 3. Admin User
        admin_email = settings.SEED_ADMIN_EMAIL.lower()
        admin = db.query(User).filter(User.email == admin_email).first()
        if not admin:
            admin = User(
                full_name=settings.SEED_ADMIN_NAME,
                email=admin_email,
                password_hash=get_password_hash(settings.SEED_ADMIN_PASSWORD),
                role="admin",
                organization_id=org.id,
                is_active=True,
            )
            db.add(admin)
            db.commit()
            print(f"Seeded admin user: {admin.email} (password: {settings.SEED_ADMIN_PASSWORD})")
        else:
            print(f"Admin user already exists: {admin.email}")

        print("Seeding completed successfully.")

    except Exception as e:
        db.rollback()
        print(f"Error during seeding: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()

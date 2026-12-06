import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy import String, Boolean, Float, Text, DateTime, ForeignKey, JSON, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class SafetyRule(Base):
    __tablename__ = "safety_rules"
    __table_args__ = (
        UniqueConstraint("organization_id", "rule_key", name="uq_org_rule_key"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    organization_id: Mapped[str] = mapped_column(String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False)
    rule_key: Mapped[str] = mapped_column(String(100), nullable=False)
    name: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    ppe_category: Mapped[str] = mapped_column(String(100), nullable=False)  # helmet, safety_vest, goggles, gloves, safety_boots, respirator
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    minimum_confidence: Mapped[float] = mapped_column(Float, default=0.30, nullable=False)
    severity: Mapped[str] = mapped_column(String(50), default="high", nullable=False)  # critical, high, medium, low, info
    applicability_config: Mapped[Optional[Dict[str, Any]]] = mapped_column(JSON, nullable=True, default=dict)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    organization = relationship("Organization", back_populates="safety_rules")
    findings = relationship("Finding", back_populates="safety_rule")

import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import String, Integer, Float, Text, DateTime, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class Finding(Base):
    __tablename__ = "findings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    analysis_id: Mapped[str] = mapped_column(String(36), ForeignKey("analyses.id", ondelete="CASCADE"), nullable=False)
    safety_rule_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("safety_rules.id", ondelete="SET NULL"), nullable=True)
    detection_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("detections.id", ondelete="SET NULL"), nullable=True)

    frame_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    timestamp_seconds: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    severity: Mapped[str] = mapped_column(String(50), nullable=False)  # critical, high, medium, low, info
    status: Mapped[str] = mapped_column(String(50), default="open", nullable=False)  # open, under_review, confirmed, dismissed, resolved
    evidence_quality: Mapped[str] = mapped_column(String(50), default="high", nullable=False)  # high, medium, low, insufficient

    description: Mapped[str] = mapped_column(Text, nullable=False)
    recommended_action: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False
    )

    analysis = relationship("Analysis", back_populates="findings")
    safety_rule = relationship("SafetyRule", back_populates="findings")
    detection = relationship("Detection", back_populates="findings")
    reviews = relationship("FindingReview", back_populates="finding", cascade="all, delete-orphan")

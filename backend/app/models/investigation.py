import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy import String, Integer, Float, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


class Investigation(Base):
    __tablename__ = "investigations"

    id: Mapped[str] = mapped_column(String(50), primary_key=True)  # e.g. "INV-A1B2C3D4"
    organization_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    submitted_by: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    analysis_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("analyses.id", ondelete="SET NULL"), nullable=True
    )
    repository_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)

    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    original_image_path: Mapped[str] = mapped_column(String(500), nullable=False)
    annotated_image_path: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    original_image_url: Mapped[str] = mapped_column(String(500), nullable=False)
    annotated_image_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

    incident_description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="completed", nullable=False)
    risk_level: Mapped[str] = mapped_column(String(20), default="MEDIUM", nullable=False)  # LOW, MEDIUM, HIGH, CRITICAL
    risk_score: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    compliance_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    detected_workers_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    violations_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Full structured investigation dossier & execution timeline stored as JSON
    data: Mapped[Dict[str, Any]] = mapped_column(JSON, default=dict, nullable=False)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )

    organization = relationship("Organization")
    submitted_by_user = relationship("User")
    analysis = relationship("Analysis")

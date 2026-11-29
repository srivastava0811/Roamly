from typing import List, Optional
from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin


class InspirationSource(Base, TimestampMixin):
    __tablename__ = "inspiration_sources"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    trip_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("trips.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    source_type: Mapped[str] = mapped_column(String(30), nullable=False)
    source_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)
    content_hash: Mapped[str] = mapped_column(String(64), index=True, nullable=False)

    title: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    author_or_publisher: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    thumbnail_url: Mapped[Optional[str]] = mapped_column(String(2048), nullable=True)

    extraction_status: Mapped[str] = mapped_column(String(40), nullable=False)
    extraction_mode: Mapped[str] = mapped_column(String(40), nullable=False)
    extracted_summary: Mapped[Optional[str]] = mapped_column(String(2000), nullable=True)
    uncertainty_notes: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)

    model_identifier: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    completion_tokens: Mapped[int] = mapped_column(Integer, default=0, server_default="0", nullable=False)
    estimated_cost_usd: Mapped[float] = mapped_column(Float, default=0.0, server_default="0", nullable=False)

    findings: Mapped[List["InspirationFinding"]] = relationship(
        "InspirationFinding",
        back_populates="source",
        cascade="all, delete-orphan",
    )


class InspirationFinding(Base, TimestampMixin):
    __tablename__ = "inspiration_findings"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    source_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("inspiration_sources.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    trip_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("trips.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )

    category: Mapped[str] = mapped_column(String(40), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    city_hint: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    country_hint: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    source_evidence: Mapped[str] = mapped_column(String(500), nullable=False)
    confidence_score: Mapped[float] = mapped_column(Float, default=0.75, server_default="0.75", nullable=False)
    estimated_cost_tier: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)

    geo_verified: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=false(),
        nullable=False,
    )
    verification_status: Mapped[str] = mapped_column(
        String(40),
        default="unverified",
        server_default="unverified",
        nullable=False,
    )
    verified_address: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    latitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    longitude: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    approval_status: Mapped[str] = mapped_column(
        String(30),
        default="pending",
        server_default="pending",
        nullable=False,
    )
    pinned_activity_id: Mapped[Optional[str]] = mapped_column(
        String(36),
        ForeignKey("activities.id", ondelete="SET NULL"),
        nullable=True,
    )

    source: Mapped["InspirationSource"] = relationship(
        "InspirationSource",
        back_populates="findings",
    )

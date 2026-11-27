from typing import Optional
from sqlalchemy import (
    Boolean,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    UniqueConstraint,
    true,
)
from sqlalchemy.orm import Mapped, mapped_column
from app.db.base import Base, TimestampMixin


class CuratedDestination(Base, TimestampMixin):
    __tablename__ = "curated_destinations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, index=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    country: Mapped[str] = mapped_column(String(100), nullable=False)
    region: Mapped[str] = mapped_column(String(100), nullable=False)
    tagline: Mapped[str] = mapped_column(String(255), nullable=False)
    description: Mapped[str] = mapped_column(String(2000), nullable=False)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    timezone: Mapped[str] = mapped_column(String(50), default="UTC", nullable=False)

    collection_tags: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    interest_tags: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    budget_tier: Mapped[str] = mapped_column(String(30), nullable=False)  # budget | moderate | upscale
    estimated_daily_cost_usd: Mapped[int] = mapped_column(Integer, nullable=False)
    daily_cost_breakdown: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    best_months: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    kid_friendly: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        server_default=true(),
        nullable=False,
    )
    suggested_days: Mapped[int] = mapped_column(Integer, default=5, nullable=False)
    hero_image_url: Mapped[str] = mapped_column(String(1024), nullable=False)
    image_attribution: Mapped[str] = mapped_column(String(255), nullable=False)


class SavedDestination(Base, TimestampMixin):
    __tablename__ = "saved_destinations"
    __table_args__ = (
        UniqueConstraint("user_id", "destination_slug", name="uq_saved_destinations_user_slug"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    destination_slug: Mapped[str] = mapped_column(
        String(120),
        ForeignKey("curated_destinations.slug", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    notes: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)

from typing import List, Optional, TYPE_CHECKING
from sqlalchemy import Boolean, ForeignKey, JSON, String, false
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.models.trip import Trip


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)  # Supabase Auth UUID
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    avatar_url: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)
    preferred_currency: Mapped[str] = mapped_column(String(3), default="USD", nullable=False)
    locale: Mapped[str] = mapped_column(String(10), default="en-US", nullable=False)
    onboarding_completed: Mapped[bool] = mapped_column(
        Boolean,
        default=False,
        server_default=false(),
        nullable=False,
    )

    trips: Mapped[List["Trip"]] = relationship(
        "Trip",
        back_populates="creator",
        cascade="all, delete-orphan",
    )
    preference: Mapped[Optional["UserPreference"]] = relationship(
        "UserPreference",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )


class UserPreference(Base, TimestampMixin):
    __tablename__ = "user_preferences"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )
    travel_styles: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    interests: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    preferred_activities: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    accommodation_preferences: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    transportation_preferences: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    dietary_preferences: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    travel_pace: Mapped[str] = mapped_column(String(30), default="balanced", nullable=False)
    budget_tier: Mapped[str] = mapped_column(String(30), default="moderate", nullable=False)
    accessibility_needs: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    this_or_that_choices: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)

    user: Mapped["User"] = relationship("User", back_populates="preference")

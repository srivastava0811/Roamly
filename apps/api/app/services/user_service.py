import uuid
from typing import Dict, List, Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.user import User, UserPreference
from app.schemas.user import (
    UserPreferenceResponse,
    UserPreferenceUpdateRequest,
    UserProfileResponse,
)


class UserService:
    """Handles user profile retrieval and 'This or That' onboarding preference persistence."""

    def __init__(self, session: AsyncSession):
        self.session = session

    @staticmethod
    def _clean_str_list(values: List[str]) -> List[str]:
        cleaned: List[str] = []
        seen: set[str] = set()
        for item in values:
            text = str(item).strip()
            if text and text not in seen:
                seen.add(text)
                cleaned.append(text[:100])
        return cleaned

    @staticmethod
    def _format_preference(pref: UserPreference) -> UserPreferenceResponse:
        return UserPreferenceResponse(
            id=pref.id,
            user_id=pref.user_id,
            travel_styles=list(pref.travel_styles or []),
            interests=list(pref.interests or []),
            preferred_activities=list(pref.preferred_activities or []),
            accommodation_preferences=list(pref.accommodation_preferences or []),
            transportation_preferences=list(pref.transportation_preferences or []),
            dietary_preferences=list(pref.dietary_preferences or []),
            travel_pace=pref.travel_pace,
            budget_tier=pref.budget_tier,
            accessibility_needs=list(pref.accessibility_needs or []),
            this_or_that_choices=dict(pref.this_or_that_choices or {}),
            notes=pref.notes,
            created_at=pref.created_at,
            updated_at=pref.updated_at,
        )

    @classmethod
    def _format_profile(
        cls,
        user: User,
        pref: Optional[UserPreference],
    ) -> UserProfileResponse:
        return UserProfileResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            avatar_url=user.avatar_url,
            preferred_currency=user.preferred_currency,
            locale=user.locale,
            onboarding_completed=bool(user.onboarding_completed),
            preferences=cls._format_preference(pref) if pref else None,
            created_at=user.created_at,
            updated_at=user.updated_at,
        )

    async def _get_preference_model(self, user_id: str) -> Optional[UserPreference]:
        result = await self.session.execute(
            select(UserPreference).where(UserPreference.user_id == user_id)
        )
        return result.scalars().first()

    async def get_profile(self, user: User) -> UserProfileResponse:
        pref = await self._get_preference_model(user.id)
        return self._format_profile(user, pref)

    async def get_preferences(self, user_id: str) -> Optional[UserPreferenceResponse]:
        pref = await self._get_preference_model(user_id)
        return self._format_preference(pref) if pref else None

    async def upsert_preferences(
        self,
        user: User,
        req: UserPreferenceUpdateRequest,
    ) -> UserProfileResponse:
        pref = await self._get_preference_model(user.id)

        cleaned_choices: Dict[str, str] = {
            str(k).strip()[:64]: str(v).strip()[:120]
            for k, v in (req.this_or_that_choices or {}).items()
            if str(k).strip() and str(v).strip()
        }

        if pref is None:
            pref = UserPreference(
                id=str(uuid.uuid4()),
                user_id=user.id,
            )
            self.session.add(pref)

        pref.travel_styles = self._clean_str_list(req.travel_styles)
        pref.interests = self._clean_str_list(req.interests)
        pref.preferred_activities = self._clean_str_list(req.preferred_activities)
        pref.accommodation_preferences = self._clean_str_list(req.accommodation_preferences)
        pref.transportation_preferences = self._clean_str_list(req.transportation_preferences)
        pref.dietary_preferences = self._clean_str_list(req.dietary_preferences)
        pref.travel_pace = req.travel_pace
        pref.budget_tier = req.budget_tier
        pref.accessibility_needs = self._clean_str_list(req.accessibility_needs)
        pref.this_or_that_choices = cleaned_choices
        pref.notes = req.notes.strip() if isinstance(req.notes, str) and req.notes.strip() else None

        if req.preferred_currency:
            user.preferred_currency = req.preferred_currency.strip().upper()[:3]
        if req.full_name is not None:
            user.full_name = req.full_name.strip() or None

        user.onboarding_completed = True
        await self.session.flush()
        await self.session.refresh(user)
        await self.session.refresh(pref)

        return self._format_profile(user, pref)

    async def skip_onboarding(self, user: User) -> UserProfileResponse:
        pref = await self._get_preference_model(user.id)
        if pref is None:
            pref = UserPreference(
                id=str(uuid.uuid4()),
                user_id=user.id,
                travel_styles=[],
                interests=[],
                preferred_activities=[],
                accommodation_preferences=[],
                transportation_preferences=[],
                dietary_preferences=[],
                travel_pace="balanced",
                budget_tier="moderate",
                accessibility_needs=[],
                this_or_that_choices={},
            )
            self.session.add(pref)

        user.onboarding_completed = True
        await self.session.flush()
        await self.session.refresh(user)
        await self.session.refresh(pref)

        return self._format_profile(user, pref)

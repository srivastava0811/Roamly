from datetime import date, timedelta
from typing import Dict, List, Optional, Set
import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import EntityNotFoundException
from app.core.logging import logger
from app.models.explore import CuratedDestination, SavedDestination
from app.models.user import UserPreference
from app.providers.places import MockPlacesProvider, NominatimPlacesProvider
from app.providers.weather.mock import MockWeatherProvider
from app.providers.weather.open_meteo import OpenMeteoWeatherProvider
from app.schemas.common import CoordinatesSchema, ProvenanceMetadataSchema
from app.schemas.explore import (
    CuratedDestinationDetailSchema,
    CuratedDestinationSummarySchema,
    DailyCostBreakdownSchema,
    ExplorePlaceHighlightSchema,
    ExploreWeatherPreviewDaySchema,
    SavedDestinationStatusSchema,
)
from app.services.explore_catalog import CURATED_DESTINATION_SEEDS


class ExploreService:
    """Manages curated destination discovery, preference matching, and user saved bookmarks."""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def ensure_catalog_seeded(self) -> None:
        result = await self.session.execute(select(CuratedDestination.slug))
        existing_slugs = set(result.scalars().all())
        inserted = False

        for seed in CURATED_DESTINATION_SEEDS:
            if seed["slug"] in existing_slugs:
                continue
            model = CuratedDestination(
                id=str(uuid.uuid4()),
                slug=seed["slug"],
                name=seed["name"],
                country=seed["country"],
                region=seed["region"],
                tagline=seed["tagline"],
                description=seed["description"],
                latitude=seed["latitude"],
                longitude=seed["longitude"],
                timezone=seed["timezone"],
                collection_tags=seed["collection_tags"],
                interest_tags=seed["interest_tags"],
                budget_tier=seed["budget_tier"],
                estimated_daily_cost_usd=seed["estimated_daily_cost_usd"],
                daily_cost_breakdown=seed["daily_cost_breakdown"],
                best_months=seed["best_months"],
                kid_friendly=seed["kid_friendly"],
                suggested_days=seed["suggested_days"],
                hero_image_url=seed["hero_image_url"],
                image_attribution=seed["image_attribution"],
            )
            self.session.add(model)
            inserted = True

        if inserted:
            await self.session.flush()

    async def _get_user_context(
        self, user_id: Optional[str]
    ) -> tuple[Set[str], Set[str]]:
        if not user_id:
            return set(), set()

        saved_res = await self.session.execute(
            select(SavedDestination.destination_slug).where(SavedDestination.user_id == user_id)
        )
        saved_slugs = set(saved_res.scalars().all())

        pref_res = await self.session.execute(
            select(UserPreference).where(UserPreference.user_id == user_id)
        )
        pref = pref_res.scalars().first()
        user_interests = (
            {str(item).strip().lower() for item in (pref.interests or []) if str(item).strip()}
            if pref
            else set()
        )
        return saved_slugs, user_interests

    @staticmethod
    def _build_cost_provenance() -> ProvenanceMetadataSchema:
        return ProvenanceMetadataSchema(
            source="deterministic_estimate",
            provider_name="RoamlyExploreCatalog",
            confidence_score=0.75,
            notes=(
                "Planning estimate in USD covering local lodging, meals, attractions, and transit per day "
                "(excludes long-haul flights; not a live booking quote)."
            ),
        )

    @classmethod
    def _format_summary(
        cls,
        dest: CuratedDestination,
        saved_slugs: Set[str],
        user_interests_lower: Set[str],
    ) -> CuratedDestinationSummarySchema:
        breakdown: Dict[str, int] = dict(dest.daily_cost_breakdown or {})
        dest_interests = list(dest.interest_tags or [])
        matched = [tag for tag in dest_interests if tag.lower() in user_interests_lower]
        match_score = len(matched) * 25

        return CuratedDestinationSummarySchema(
            id=dest.id,
            slug=dest.slug,
            name=dest.name,
            country=dest.country,
            region=dest.region,
            tagline=dest.tagline,
            description=dest.description,
            coordinates=CoordinatesSchema(latitude=dest.latitude, longitude=dest.longitude),
            timezone=dest.timezone,
            collection_tags=list(dest.collection_tags or []),
            interest_tags=dest_interests,
            budget_tier=dest.budget_tier,
            estimated_daily_cost_usd=dest.estimated_daily_cost_usd,
            daily_cost_breakdown=DailyCostBreakdownSchema(
                lodging=int(breakdown.get("lodging", 0)),
                dining=int(breakdown.get("dining", 0)),
                activities=int(breakdown.get("activities", 0)),
                local_transit=int(breakdown.get("local_transit", 0)),
                total_usd=dest.estimated_daily_cost_usd,
                currency="USD",
            ),
            best_months=list(dest.best_months or []),
            kid_friendly=bool(dest.kid_friendly),
            suggested_days=dest.suggested_days,
            hero_image_url=dest.hero_image_url,
            image_attribution=dest.image_attribution,
            cost_provenance=cls._build_cost_provenance(),
            is_saved=dest.slug in saved_slugs,
            matched_interests=matched,
            preference_match_score=match_score,
        )

    async def list_destinations(
        self,
        user_id: Optional[str] = None,
        budget_tier: Optional[str] = None,
        interest: Optional[str] = None,
        collection: Optional[str] = None,
        region: Optional[str] = None,
        kid_friendly: Optional[bool] = None,
        search: Optional[str] = None,
        match_my_preferences: bool = False,
    ) -> List[CuratedDestinationSummarySchema]:
        await self.ensure_catalog_seeded()
        saved_slugs, user_interests_lower = await self._get_user_context(user_id)

        result = await self.session.execute(
            select(CuratedDestination).order_by(CuratedDestination.name.asc())
        )
        rows = list(result.scalars().all())

        norm_budget = budget_tier.strip().lower() if budget_tier and budget_tier.strip() else None
        norm_interest = interest.strip().lower() if interest and interest.strip() else None
        norm_collection = collection.strip().lower() if collection and collection.strip() else None
        norm_region = region.strip().lower() if region and region.strip() else None
        norm_search = search.strip().lower() if search and search.strip() else None

        items: List[CuratedDestinationSummarySchema] = []
        for row in rows:
            if norm_budget and row.budget_tier.lower() != norm_budget:
                continue
            if kid_friendly is not None and bool(row.kid_friendly) != kid_friendly:
                continue
            if norm_region and row.region.lower() != norm_region:
                continue
            if norm_collection and norm_collection not in [
                str(c).lower() for c in (row.collection_tags or [])
            ]:
                continue
            if norm_interest and norm_interest not in [
                str(t).lower() for t in (row.interest_tags or [])
            ]:
                continue
            if norm_search:
                haystack = f"{row.name} {row.country} {row.region} {row.tagline}".lower()
                if norm_search not in haystack:
                    continue

            summary = self._format_summary(row, saved_slugs, user_interests_lower)
            items.append(summary)

        if match_my_preferences:
            items.sort(
                key=lambda item: (-item.preference_match_score, item.estimated_daily_cost_usd, item.name)
            )

        return items

    async def get_destination_detail(
        self, slug: str, user_id: Optional[str] = None
    ) -> CuratedDestinationDetailSchema:
        await self.ensure_catalog_seeded()
        result = await self.session.execute(
            select(CuratedDestination).where(CuratedDestination.slug == slug)
        )
        dest = result.scalars().first()
        if not dest:
            raise EntityNotFoundException("CuratedDestination", slug)

        saved_slugs, user_interests_lower = await self._get_user_context(user_id)
        summary = self._format_summary(dest, saved_slugs, user_interests_lower)

        use_mock = settings.provider_mode == "mock" or settings.roamly_env == "test"

        # Fetch POI highlights via Nominatim / Mock fallback
        places_res = None
        if not use_mock:
            try:
                places_res = await NominatimPlacesProvider().search_places(
                    query="tourist attraction",
                    city=dest.name,
                    limit=6,
                )
            except Exception as exc:
                logger.warning(f"Explore POI lookup failed for '{dest.name}': {exc}")
                places_res = None

        if places_res is None:
            places_res = await MockPlacesProvider().search_places(
                query="landmarks",
                city=dest.name,
                limit=4,
            )

        poi_items = [
            ExplorePlaceHighlightSchema(
                id=p.id,
                name=p.name,
                category=p.category,
                address=p.address,
                latitude=p.latitude,
                longitude=p.longitude,
            )
            for p in places_res.data
        ]
        pois_prov = ProvenanceMetadataSchema(
            source=places_res.provenance.source.value,
            provider_name=places_res.provenance.provider_name,
            confidence_score=places_res.provenance.confidence_score,
            notes=places_res.provenance.notes,
        )

        # Fetch 5-day weather preview via Open-Meteo / Mock fallback
        today = date.today()
        end_preview = today + timedelta(days=4)
        weather_res = None
        if not use_mock:
            try:
                weather_res = await OpenMeteoWeatherProvider().get_forecast(
                    latitude=dest.latitude,
                    longitude=dest.longitude,
                    start_date=today,
                    end_date=end_preview,
                )
            except Exception as exc:
                logger.warning(f"Explore weather lookup failed for '{dest.name}': {exc}")
                weather_res = None

        if weather_res is None:
            weather_res = await MockWeatherProvider().get_forecast(
                latitude=dest.latitude,
                longitude=dest.longitude,
                start_date=today,
                end_date=end_preview,
            )

        weather_days = [
            ExploreWeatherPreviewDaySchema(
                forecast_date=day.forecast_date.isoformat(),
                temp_max_celsius=day.temp_max_celsius,
                temp_min_celsius=day.temp_min_celsius,
                weather_condition=day.weather_condition,
                precipitation_probability=day.precipitation_probability,
                is_estimate=day.is_estimate,
            )
            for day in weather_res.data
        ]
        weather_prov = ProvenanceMetadataSchema(
            source=weather_res.provenance.source.value,
            provider_name=weather_res.provenance.provider_name,
            confidence_score=weather_res.provenance.confidence_score,
            notes=weather_res.provenance.notes,
        )

        return CuratedDestinationDetailSchema(
            **summary.model_dump(),
            highlights_pois=poi_items,
            pois_provenance=pois_prov,
            weather_preview=weather_days,
            weather_provenance=weather_prov,
        )

    async def list_saved_destinations(
        self, user_id: str
    ) -> List[CuratedDestinationSummarySchema]:
        await self.ensure_catalog_seeded()
        saved_slugs, user_interests_lower = await self._get_user_context(user_id)
        if not saved_slugs:
            return []

        result = await self.session.execute(
            select(CuratedDestination)
            .where(CuratedDestination.slug.in_(saved_slugs))
            .order_by(CuratedDestination.name.asc())
        )
        rows = list(result.scalars().all())
        return [self._format_summary(row, saved_slugs, user_interests_lower) for row in rows]

    async def save_destination(
        self, user_id: str, slug: str, notes: Optional[str] = None
    ) -> SavedDestinationStatusSchema:
        await self.ensure_catalog_seeded()
        dest_res = await self.session.execute(
            select(CuratedDestination).where(CuratedDestination.slug == slug)
        )
        if not dest_res.scalars().first():
            raise EntityNotFoundException("CuratedDestination", slug)

        existing_res = await self.session.execute(
            select(SavedDestination).where(
                SavedDestination.user_id == user_id,
                SavedDestination.destination_slug == slug,
            )
        )
        existing = existing_res.scalars().first()
        if existing:
            if notes is not None:
                existing.notes = notes.strip() or None
        else:
            self.session.add(
                SavedDestination(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    destination_slug=slug,
                    notes=notes.strip() if isinstance(notes, str) and notes.strip() else None,
                )
            )

        await self.session.flush()
        return SavedDestinationStatusSchema(success=True, destination_slug=slug, is_saved=True)

    async def unsave_destination(
        self, user_id: str, slug: str
    ) -> SavedDestinationStatusSchema:
        await self.ensure_catalog_seeded()
        dest_res = await self.session.execute(
            select(CuratedDestination).where(CuratedDestination.slug == slug)
        )
        if not dest_res.scalars().first():
            raise EntityNotFoundException("CuratedDestination", slug)

        existing_res = await self.session.execute(
            select(SavedDestination).where(
                SavedDestination.user_id == user_id,
                SavedDestination.destination_slug == slug,
            )
        )
        existing = existing_res.scalars().first()
        if existing:
            await self.session.delete(existing)
            await self.session.flush()

        return SavedDestinationStatusSchema(success=True, destination_slug=slug, is_saved=False)

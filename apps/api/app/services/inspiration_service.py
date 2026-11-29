import hashlib
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.exceptions import (
    EntityNotFoundException,
    ForbiddenException,
    QuotaExceededException,
    ValidationException,
)
from app.core.llm import GeminiClient
from app.core.logging import logger
from app.core.url_validator import validate_safe_external_url
from app.models.inspiration import InspirationFinding, InspirationSource
from app.models.itinerary import Activity, ItineraryDay
from app.providers.inspiration import (
    ArticleInspirationAdapter,
    ExtractedSourceContent,
    SocialOEmbedInspirationAdapter,
    YouTubeInspirationAdapter,
    detect_source_platform,
    validate_uploaded_media,
)
from app.providers.places import MockPlacesProvider, NominatimPlacesProvider
from app.schemas.inspiration import (
    AnalyzeInspirationUrlRequest,
    ApplyFindingToTripRequest,
    ApplyFindingToTripResponse,
    BatchApplyFindingsRequest,
    BatchApplyFindingsResponse,
    InspirationFindingResponse,
    InspirationQuotaResponse,
    InspirationSourceResponse,
    UpdateInspirationFindingRequest,
    UploadInspirationMediaRequest,
)
from app.services.trip_service import TripService


class InspirationAnalysisService:
    """
    Reusable backend domain service for travel inspiration ingestion, metadata-first extraction,
    Gemini entity classification, Nominatim geo-verification, and user approval before trip pinning.
    (Strictly a domain service, NOT an autonomous 9th agent.)
    """

    MAX_URL_ANALYSES_PER_DAY = 15
    MAX_UPLOAD_ANALYSES_PER_DAY = 5

    def __init__(self, session: AsyncSession):
        self.session = session

    @staticmethod
    def _get_places_provider():
        use_mock = settings.provider_mode == "mock" or settings.roamly_env == "test"
        return MockPlacesProvider() if use_mock else NominatimPlacesProvider()

    @staticmethod
    def _utc_day_start() -> datetime:
        now = datetime.now(timezone.utc)
        return now.replace(hour=0, minute=0, second=0, microsecond=0)

    async def _count_today_analyses(self, user_id: str, upload_mode: bool) -> int:
        day_start = self._utc_day_start()
        upload_types = ("image_upload", "video_upload")
        stmt = select(func.count(InspirationSource.id)).where(
            InspirationSource.user_id == user_id,
            InspirationSource.created_at >= day_start,
            InspirationSource.extraction_mode != "cached_source",
        )
        if upload_mode:
            stmt = stmt.where(InspirationSource.source_type.in_(upload_types))
        else:
            stmt = stmt.where(~InspirationSource.source_type.in_(upload_types))

        result = await self.session.execute(stmt)
        return int(result.scalar() or 0)

    async def get_quota_status(self, user_id: str) -> InspirationQuotaResponse:
        url_used = await self._count_today_analyses(user_id, upload_mode=False)
        upload_used = await self._count_today_analyses(user_id, upload_mode=True)
        return InspirationQuotaResponse(
            url_analyses_used_today=url_used,
            url_analyses_limit_per_day=self.MAX_URL_ANALYSES_PER_DAY,
            upload_analyses_used_today=upload_used,
            upload_analyses_limit_per_day=self.MAX_UPLOAD_ANALYSES_PER_DAY,
        )

    @staticmethod
    def _format_finding(finding: InspirationFinding) -> InspirationFindingResponse:
        return InspirationFindingResponse(
            id=finding.id,
            source_id=finding.source_id,
            trip_id=finding.trip_id,
            user_id=finding.user_id,
            category=finding.category,
            name=finding.name,
            city_hint=finding.city_hint,
            country_hint=finding.country_hint,
            description=finding.description,
            source_evidence=finding.source_evidence,
            confidence_score=finding.confidence_score,
            estimated_cost_tier=finding.estimated_cost_tier,
            geo_verified=bool(finding.geo_verified),
            verification_status=finding.verification_status,
            verified_address=finding.verified_address,
            latitude=finding.latitude,
            longitude=finding.longitude,
            approval_status=finding.approval_status,
            pinned_activity_id=finding.pinned_activity_id,
            created_at=finding.created_at,
            updated_at=finding.updated_at,
        )

    @classmethod
    def _format_source(
        cls,
        source: InspirationSource,
        findings: List[InspirationFinding],
        cache_hit: bool = False,
    ) -> InspirationSourceResponse:
        return InspirationSourceResponse(
            id=source.id,
            user_id=source.user_id,
            trip_id=source.trip_id,
            source_type=source.source_type,
            source_url=source.source_url,
            title=source.title,
            author_or_publisher=source.author_or_publisher,
            thumbnail_url=source.thumbnail_url,
            extraction_status=source.extraction_status,
            extraction_mode=source.extraction_mode,
            extracted_summary=source.extracted_summary,
            uncertainty_notes=source.uncertainty_notes,
            model_identifier=source.model_identifier,
            prompt_tokens=source.prompt_tokens,
            completion_tokens=source.completion_tokens,
            estimated_cost_usd=source.estimated_cost_usd,
            cache_hit=cache_hit,
            findings=[cls._format_finding(f) for f in findings],
            created_at=source.created_at,
            updated_at=source.updated_at,
        )

    async def _lookup_cached_completed_source(
        self, content_hash: str
    ) -> Optional[InspirationSource]:
        stmt = (
            select(InspirationSource)
            .where(
                InspirationSource.content_hash == content_hash,
                InspirationSource.extraction_status == "completed",
            )
            .options(selectinload(InspirationSource.findings))
            .order_by(InspirationSource.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def _clone_cached_source_for_user(
        self,
        cached: InspirationSource,
        user_id: str,
        trip_id: Optional[str],
    ) -> InspirationSourceResponse:
        new_source_id = str(uuid.uuid4())
        new_source = InspirationSource(
            id=new_source_id,
            user_id=user_id,
            trip_id=trip_id,
            source_type=cached.source_type,
            source_url=cached.source_url,
            content_hash=cached.content_hash,
            title=cached.title,
            author_or_publisher=cached.author_or_publisher,
            thumbnail_url=cached.thumbnail_url,
            extraction_status=cached.extraction_status,
            extraction_mode="cached_source",
            extracted_summary=cached.extracted_summary,
            uncertainty_notes=cached.uncertainty_notes,
            model_identifier=cached.model_identifier,
            prompt_tokens=0,
            completion_tokens=0,
            estimated_cost_usd=0.0,
        )
        self.session.add(new_source)

        cloned_findings: List[InspirationFinding] = []
        for f in cached.findings:
            clone = InspirationFinding(
                id=str(uuid.uuid4()),
                source_id=new_source_id,
                trip_id=trip_id,
                user_id=user_id,
                category=f.category,
                name=f.name,
                city_hint=f.city_hint,
                country_hint=f.country_hint,
                description=f.description,
                source_evidence=f.source_evidence,
                confidence_score=f.confidence_score,
                estimated_cost_tier=f.estimated_cost_tier,
                geo_verified=f.geo_verified,
                verification_status=f.verification_status,
                verified_address=f.verified_address,
                latitude=f.latitude,
                longitude=f.longitude,
                approval_status="pending",
            )
            self.session.add(clone)
            cloned_findings.append(clone)

        await self.session.flush()
        await self.session.refresh(new_source)
        for item in cloned_findings:
            await self.session.refresh(item)
        return self._format_source(new_source, cloned_findings, cache_hit=True)

    async def _verify_and_persist_findings(
        self,
        source: InspirationSource,
        raw_findings: List[Dict[str, Any]],
        fallback_city: Optional[str],
        user_id: str,
        trip_id: Optional[str],
    ) -> List[InspirationFinding]:
        places_provider = self._get_places_provider()
        persisted: List[InspirationFinding] = []
        geo_categories = {"destination", "landmark", "restaurant", "activity", "neighborhood"}

        for raw in raw_findings[:12]:
            name = str(raw.get("name") or "").strip()[:200]
            if not name:
                continue
            category = str(raw.get("category") or "landmark").strip().lower()[:40]
            city_hint = (
                str(raw.get("city_hint") or fallback_city or "").strip()[:120] or None
            )
            country_hint = str(raw.get("country_hint") or "").strip()[:100] or None
            evidence = str(raw.get("source_evidence") or source.title or "Extracted from source")[:500]
            desc = str(raw.get("description") or "").strip()[:1000] or None
            cost_tier = str(raw.get("estimated_cost_tier") or "").strip()[:30] or None

            try:
                conf = max(0.0, min(1.0, float(raw.get("confidence_score", 0.75))))
            except (TypeError, ValueError):
                conf = 0.75

            geo_verified = False
            verification_status = "unverified_location"
            verified_address: Optional[str] = None
            lat: Optional[float] = None
            lon: Optional[float] = None

            if category in geo_categories and city_hint:
                try:
                    search_res = await places_provider.search_places(
                        query=name,
                        city=city_hint,
                        limit=1,
                    )
                    if search_res.data:
                        top = search_res.data[0]
                        geo_verified = True
                        verification_status = (
                            "verified_match"
                            if search_res.provenance.is_live
                            or search_res.provenance.source.value == "cached_provider"
                            else "mock_verified"
                        )
                        verified_address = top.address[:255]
                        lat = top.latitude
                        lon = top.longitude
                except Exception as exc:
                    logger.warning(f"Geo-verification failed for finding '{name}': {exc}")

            model = InspirationFinding(
                id=str(uuid.uuid4()),
                source_id=source.id,
                trip_id=trip_id,
                user_id=user_id,
                category=category,
                name=name,
                city_hint=city_hint,
                country_hint=country_hint,
                description=desc,
                source_evidence=evidence,
                confidence_score=conf,
                estimated_cost_tier=cost_tier,
                geo_verified=geo_verified,
                verification_status=verification_status,
                verified_address=verified_address,
                latitude=lat,
                longitude=lon,
                approval_status="pending",
            )
            self.session.add(model)
            persisted.append(model)

        return persisted

    async def analyze_url_or_text(
        self,
        user_id: str,
        req: AnalyzeInspirationUrlRequest,
    ) -> InspirationSourceResponse:
        if not (req.url and req.url.strip()) and not (req.user_caption and req.user_caption.strip()):
            raise ValidationException("Provide either an inspiration URL or pasted notes/caption text.")

        trip_city_hint = req.city_hint.strip() if req.city_hint and req.city_hint.strip() else None
        if req.trip_id:
            trip = await TripService(self.session).get_trip_model(req.trip_id, user_id)
            trip_city_hint = trip_city_hint or trip.destination.name

        canonical_url: Optional[str] = None
        if req.url and req.url.strip():
            canonical_url = validate_safe_external_url(req.url.strip())

        caption_norm = (req.user_caption or "").strip()
        hash_input = f"{canonical_url or 'text'}::{caption_norm}".encode("utf-8")
        content_hash = hashlib.sha256(hash_input).hexdigest()

        # Cache hit check BEFORE decrementing user daily quota
        cached = await self._lookup_cached_completed_source(content_hash)
        if cached is not None:
            return await self._clone_cached_source_for_user(cached, user_id, req.trip_id)

        used_today = await self._count_today_analyses(user_id, upload_mode=False)
        if used_today >= self.MAX_URL_ANALYSES_PER_DAY:
            raise QuotaExceededException("inspiration_url_analysis")

        # Run appropriate metadata-first adapter
        if canonical_url:
            platform = detect_source_platform(canonical_url)
            if platform == "youtube":
                extracted = await YouTubeInspirationAdapter.extract(canonical_url, req.user_caption)
            elif platform in ("instagram", "tiktok"):
                extracted = await SocialOEmbedInspirationAdapter.extract(
                    canonical_url, platform, req.user_caption
                )
            else:
                extracted = await ArticleInspirationAdapter.extract(canonical_url, req.user_caption)
        else:
            extracted = ExtractedSourceContent(
                source_type="text_snippet",
                source_url=None,
                title="Travel Notes Snippet",
                author_or_publisher="User Provided Notes",
                thumbnail_url=None,
                text_content=caption_norm[:12000],
                extraction_status="completed",
                extraction_mode="user_text",
                uncertainty_notes=None,
            )

        if extracted.extraction_status in ("manual_input_required", "blocked_by_source"):
            source = InspirationSource(
                id=str(uuid.uuid4()),
                user_id=user_id,
                trip_id=req.trip_id,
                source_type=extracted.source_type,
                source_url=extracted.source_url,
                content_hash=content_hash,
                title=extracted.title,
                author_or_publisher=extracted.author_or_publisher,
                thumbnail_url=extracted.thumbnail_url,
                extraction_status=extracted.extraction_status,
                extraction_mode=extracted.extraction_mode,
                extracted_summary=None,
                uncertainty_notes=extracted.uncertainty_notes,
                model_identifier=None,
                prompt_tokens=0,
                completion_tokens=0,
                estimated_cost_usd=0.0,
            )
            self.session.add(source)
            await self.session.flush()
            await self.session.refresh(source)
            return self._format_source(source, [])

        gemini = GeminiClient()
        parsed, _, model_name, prompt_tokens, completion_tokens = (
            await gemini.extract_inspiration_entities(
                text_content=extracted.text_content,
                source_meta={
                    "source_type": extracted.source_type,
                    "title": extracted.title,
                    "city_hint": trip_city_hint,
                    "uncertainty_notes": extracted.uncertainty_notes,
                },
            )
        )

        source = InspirationSource(
            id=str(uuid.uuid4()),
            user_id=user_id,
            trip_id=req.trip_id,
            source_type=extracted.source_type,
            source_url=extracted.source_url,
            content_hash=content_hash,
            title=extracted.title,
            author_or_publisher=extracted.author_or_publisher,
            thumbnail_url=extracted.thumbnail_url,
            extraction_status=extracted.extraction_status,
            extraction_mode=extracted.extraction_mode,
            extracted_summary=str(parsed.get("summary") or "")[:2000] or None,
            uncertainty_notes=str(
                parsed.get("uncertainty_notes") or extracted.uncertainty_notes or ""
            )[:1000]
            or None,
            model_identifier=model_name,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            estimated_cost_usd=GeminiClient.estimate_token_cost_usd(prompt_tokens, completion_tokens),
        )
        self.session.add(source)

        detected_city = str(parsed.get("detected_city") or trip_city_hint or "").strip() or None
        persisted_findings = await self._verify_and_persist_findings(
            source=source,
            raw_findings=list(parsed.get("findings") or []),
            fallback_city=detected_city,
            user_id=user_id,
            trip_id=req.trip_id,
        )

        await self.session.flush()
        await self.session.refresh(source)
        for item in persisted_findings:
            await self.session.refresh(item)
        return self._format_source(source, persisted_findings)

    async def analyze_uploaded_media(
        self,
        user_id: str,
        req: UploadInspirationMediaRequest,
    ) -> InspirationSourceResponse:
        trip_city_hint = req.city_hint.strip() if req.city_hint and req.city_hint.strip() else None
        if req.trip_id:
            trip = await TripService(self.session).get_trip_model(req.trip_id, user_id)
            trip_city_hint = trip_city_hint or trip.destination.name

        _, canonical_b64, content_hash, norm_mime = validate_uploaded_media(
            mime_type=req.mime_type,
            base64_data=req.base64_data,
        )

        # Dedup check on exact file bytes (combined with optional notes if notes provided)
        full_hash = (
            hashlib.sha256(f"{content_hash}::{req.user_notes.strip()}".encode("utf-8")).hexdigest()
            if req.user_notes and req.user_notes.strip()
            else content_hash
        )

        cached = await self._lookup_cached_completed_source(full_hash)
        if cached is not None:
            return await self._clone_cached_source_for_user(cached, user_id, req.trip_id)

        used_today = await self._count_today_analyses(user_id, upload_mode=True)
        if used_today >= self.MAX_UPLOAD_ANALYSES_PER_DAY:
            raise QuotaExceededException("inspiration_media_upload")

        is_video = norm_mime.startswith("video/")
        source_type = "video_upload" if is_video else "image_upload"
        extraction_mode = "multimodal_video" if is_video else "multimodal_image"

        gemini = GeminiClient()
        parsed, _, model_name, prompt_tokens, completion_tokens = (
            await gemini.extract_inspiration_entities(
                text_content=(req.user_notes or f"Authorized uploaded file: {req.filename}").strip(),
                source_meta={
                    "source_type": source_type,
                    "title": req.filename[:200],
                    "city_hint": trip_city_hint,
                    "inline_media": True,
                },
                inline_media={"mime_type": norm_mime, "data": canonical_b64},
            )
        )

        source = InspirationSource(
            id=str(uuid.uuid4()),
            user_id=user_id,
            trip_id=req.trip_id,
            source_type=source_type,
            source_url=None,
            content_hash=full_hash,
            title=req.filename[:300],
            author_or_publisher="Authorized User Upload",
            thumbnail_url=None,
            extraction_status="completed",
            extraction_mode=extraction_mode,
            extracted_summary=str(parsed.get("summary") or "")[:2000] or None,
            uncertainty_notes=str(parsed.get("uncertainty_notes") or "")[:1000] or None,
            model_identifier=model_name,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            estimated_cost_usd=GeminiClient.estimate_token_cost_usd(prompt_tokens, completion_tokens),
        )
        self.session.add(source)

        detected_city = str(parsed.get("detected_city") or trip_city_hint or "").strip() or None
        persisted_findings = await self._verify_and_persist_findings(
            source=source,
            raw_findings=list(parsed.get("findings") or []),
            fallback_city=detected_city,
            user_id=user_id,
            trip_id=req.trip_id,
        )

        await self.session.flush()
        await self.session.refresh(source)
        for item in persisted_findings:
            await self.session.refresh(item)
        return self._format_source(source, persisted_findings)

    async def list_sources(
        self,
        user_id: str,
        trip_id: Optional[str] = None,
        approval_status: Optional[str] = None,
    ) -> List[InspirationSourceResponse]:
        stmt = (
            select(InspirationSource)
            .where(InspirationSource.user_id == user_id)
            .options(selectinload(InspirationSource.findings))
            .order_by(InspirationSource.created_at.desc())
        )
        if trip_id:
            stmt = stmt.where(
                or_(
                    InspirationSource.trip_id == trip_id,
                    InspirationSource.findings.any(InspirationFinding.trip_id == trip_id),
                )
            )

        result = await self.session.execute(stmt)
        sources = list(result.scalars().all())
        responses: List[InspirationSourceResponse] = []
        for src in sources:
            findings = list(src.findings or [])
            if approval_status:
                findings = [f for f in findings if f.approval_status == approval_status]
            responses.append(self._format_source(src, findings, cache_hit=(src.extraction_mode == "cached_source")))
        return responses

    async def _get_owned_finding(self, finding_id: str, user_id: str) -> InspirationFinding:
        result = await self.session.execute(
            select(InspirationFinding)
            .where(InspirationFinding.id == finding_id)
            .options(selectinload(InspirationFinding.source))
        )
        finding = result.scalars().first()
        if not finding:
            raise EntityNotFoundException("InspirationFinding", finding_id)
        if finding.user_id != user_id:
            raise ForbiddenException("You do not have permission to modify this inspiration finding.")
        return finding

    async def update_finding_status(
        self,
        finding_id: str,
        user_id: str,
        req: UpdateInspirationFindingRequest,
    ) -> InspirationFindingResponse:
        finding = await self._get_owned_finding(finding_id, user_id)
        if req.trip_id:
            await TripService(self.session).get_trip_model(req.trip_id, user_id)
            finding.trip_id = req.trip_id
            if finding.source and finding.source.trip_id is None:
                finding.source.trip_id = req.trip_id

        # If unapproved/rejected while pinned to a trip activity, remove that activity cleanly
        if req.approval_status != "approved" and finding.pinned_activity_id:
            act_res = await self.session.execute(
                select(Activity).where(Activity.id == finding.pinned_activity_id)
            )
            pinned_act = act_res.scalars().first()
            if pinned_act is not None:
                await self.session.delete(pinned_act)
            finding.pinned_activity_id = None

        finding.approval_status = req.approval_status
        await self.session.flush()
        await self.session.refresh(finding)
        return self._format_finding(finding)

    @staticmethod
    def _map_finding_to_activity_category(category: str) -> str:
        cat = category.lower()
        if cat == "restaurant":
            return "dining"
        if cat in ("neighborhood", "destination", "landmark"):
            return "sightseeing"
        if cat == "activity":
            return "outdoor_adventure"
        return "sightseeing"

    @staticmethod
    def _choose_slot_and_cost(
        existing_activities: List[Activity],
        activity_category: str,
        cost_tier: Optional[str],
        currency: str,
    ) -> Tuple[str, str, float, str]:
        """Deterministically assigns an open time window and estimated cost for an inspired activity."""
        used_starts = {act.start_time for act in existing_activities if act.start_time}
        if activity_category == "dining":
            candidate_slots = [
                ("12:30", "14:00"),
                ("19:00", "20:30"),
                ("09:30", "11:00"),
                ("15:30", "17:00"),
                ("17:30", "19:00"),
                ("20:30", "22:00"),
            ]
        else:
            candidate_slots = [
                ("09:30", "11:00"),
                ("11:30", "13:00"),
                ("13:30", "15:00"),
                ("15:30", "17:00"),
                ("18:00", "19:30"),
                ("20:00", "21:30"),
            ]

        chosen_start, chosen_end = next(
            (slot for slot in candidate_slots if slot[0] not in used_starts),
            ("16:00", "17:30"),
        )

        tier = (cost_tier or "").strip().lower()
        tier_amounts = {
            "free": 0.0,
            "budget": 15.0,
            "moderate": 35.0,
            "upscale": 85.0,
        }
        amount = tier_amounts.get(tier, 25.0 if activity_category == "dining" else 20.0)
        return chosen_start, chosen_end, amount, currency

    async def _ensure_trip_days(self, trip: Any) -> List[ItineraryDay]:
        days_result = await self.session.execute(
            select(ItineraryDay)
            .where(ItineraryDay.trip_id == trip.id)
            .options(selectinload(ItineraryDay.activities))
            .order_by(ItineraryDay.day_number.asc())
        )
        days = list(days_result.scalars().all())
        if days:
            return days

        num_days = max(1, min((trip.end_date - trip.start_date).days + 1, 14))
        created: List[ItineraryDay] = []
        for idx in range(num_days):
            day_num = idx + 1
            day_date = min(trip.end_date, trip.start_date + timedelta(days=idx))
            day_model = ItineraryDay(
                id=str(uuid.uuid4()),
                trip_id=trip.id,
                day_number=day_num,
                date=day_date,
                theme_title=f"Day {day_num} — {trip.destination.name}",
            )
            self.session.add(day_model)
            created.append(day_model)
        await self.session.flush()
        for day_model in created:
            await self.session.refresh(day_model, attribute_names=["activities"])
        return created

    async def apply_finding_to_trip(
        self,
        finding_id: str,
        user_id: str,
        req: ApplyFindingToTripRequest,
    ) -> ApplyFindingToTripResponse:
        finding = await self._get_owned_finding(finding_id, user_id)
        trip = await TripService(self.session).get_trip_model(req.trip_id, user_id)
        if finding.source and finding.source.trip_id is None:
            finding.source.trip_id = trip.id

        days = await self._ensure_trip_days(trip)

        # Pick target day (explicit day_number or auto-fit least-loaded day)
        if req.day_number is not None:
            target_day = next((d for d in days if d.day_number == req.day_number), None)
            if target_day is None:
                day_date = min(
                    trip.end_date,
                    trip.start_date + timedelta(days=max(0, req.day_number - 1)),
                )
                target_day = ItineraryDay(
                    id=str(uuid.uuid4()),
                    trip_id=trip.id,
                    day_number=req.day_number,
                    date=day_date,
                    theme_title=f"Day {req.day_number} — Inspired Picks in {trip.destination.name}",
                )
                self.session.add(target_day)
                await self.session.flush()
                await self.session.refresh(target_day, attribute_names=["activities"])
        else:
            target_day = min(days, key=lambda d: (len(d.activities or []), d.day_number))

        # Idempotent handling if this finding is already pinned to an existing activity
        if finding.pinned_activity_id:
            act_res = await self.session.execute(
                select(Activity).where(Activity.id == finding.pinned_activity_id)
            )
            existing_act = act_res.scalars().first()
            if existing_act is not None:
                if req.day_number is None or existing_act.itinerary_day_id == target_day.id:
                    current_day = next(
                        (d for d in days if d.id == existing_act.itinerary_day_id),
                        target_day,
                    )
                    finding.approval_status = "approved"
                    finding.trip_id = trip.id
                    await self.session.flush()
                    await self.session.refresh(finding)
                    return ApplyFindingToTripResponse(
                        finding=self._format_finding(finding),
                        activity_id=existing_act.id,
                        itinerary_day_id=current_day.id,
                        day_number=current_day.day_number,
                    )
                existing_act.itinerary_day_id = target_day.id
                existing_act.order_index = len(target_day.activities or [])
                finding.approval_status = "approved"
                finding.trip_id = trip.id
                await self.session.flush()
                await self.session.refresh(finding)
                return ApplyFindingToTripResponse(
                    finding=self._format_finding(finding),
                    activity_id=existing_act.id,
                    itinerary_day_id=target_day.id,
                    day_number=target_day.day_number,
                )

        existing_acts = list(target_day.activities or [])
        activity_category = self._map_finding_to_activity_category(finding.category)
        start_time, end_time, cost_amount, cost_currency = self._choose_slot_and_cost(
            existing_activities=existing_acts,
            activity_category=activity_category,
            cost_tier=finding.estimated_cost_tier,
            currency=trip.total_budget_currency,
        )

        activity_id = str(uuid.uuid4())
        activity = Activity(
            id=activity_id,
            itinerary_day_id=target_day.id,
            name=finding.name,
            category=activity_category,
            description=finding.description or f"Added from inspiration: {finding.source_evidence}",
            start_time=start_time,
            end_time=end_time,
            duration_minutes=90,
            location_name=finding.verified_address or finding.city_hint or trip.destination.name,
            latitude=finding.latitude if finding.latitude is not None else trip.destination.latitude,
            longitude=finding.longitude if finding.longitude is not None else trip.destination.longitude,
            estimated_cost_amount=cost_amount,
            estimated_cost_currency=cost_currency,
            booking_required=False,
            order_index=len(existing_acts),
            is_user_approved=True,
            provenance_metadata={
                "source": "inspiration_finding",
                "source_type": finding.source.source_type if finding.source else "inspiration",
                "source_title": finding.source.title if finding.source else None,
                "finding_id": finding.id,
                "source_evidence": finding.source_evidence,
                "geo_verified": bool(finding.geo_verified),
            },
        )
        self.session.add(activity)

        finding.approval_status = "approved"
        finding.trip_id = trip.id
        finding.pinned_activity_id = activity_id

        await self.session.flush()
        await self.session.refresh(finding)

        return ApplyFindingToTripResponse(
            finding=self._format_finding(finding),
            activity_id=activity_id,
            itinerary_day_id=target_day.id,
            day_number=target_day.day_number,
        )

    async def apply_findings_batch(
        self,
        user_id: str,
        req: BatchApplyFindingsRequest,
    ) -> BatchApplyFindingsResponse:
        # Validate trip ownership upfront before applying items
        await TripService(self.session).get_trip_model(req.trip_id, user_id)

        unique_ids = list(dict.fromkeys(req.finding_ids))
        applied_items: List[ApplyFindingToTripResponse] = []
        for finding_id in unique_ids:
            day_num = req.day_assignments.get(finding_id)
            applied = await self.apply_finding_to_trip(
                finding_id=finding_id,
                user_id=user_id,
                req=ApplyFindingToTripRequest(trip_id=req.trip_id, day_number=day_num),
            )
            applied_items.append(applied)

        return BatchApplyFindingsResponse(
            applied=applied_items,
            total_applied=len(applied_items),
        )

    async def delete_source(self, source_id: str, user_id: str) -> None:
        result = await self.session.execute(
            select(InspirationSource).where(InspirationSource.id == source_id)
        )
        source = result.scalars().first()
        if not source:
            raise EntityNotFoundException("InspirationSource", source_id)
        if source.user_id != user_id:
            raise ForbiddenException("You do not have permission to delete this inspiration source.")
        await self.session.delete(source)
        await self.session.flush()

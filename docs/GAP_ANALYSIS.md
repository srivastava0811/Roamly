# Roamly — Verified Codebase Gap Analysis

> **Audit Basis**: Verified directly against repository source files, database migrations, automated test runs (`pytest` 32 passed, `vitest` 7 passed, `pnpm run typecheck` 10/10 passed), and configuration in `c:\Shubh\Hackathons\Roamly`.
> **Status Classifications**:
> - **Implemented and verified**: Working end-to-end with verified code and passing tests.
> - **Partially implemented**: Structural code or UI exists, but missing required product capabilities or frontend/backend wiring.
> - **Missing**: Does not yet exist in the repository (only mentioned in docs/types or absent entirely).
> - **Requires refactoring**: Existing implementation contradicts target requirements (e.g., destructive replanning or hardcoded/unauthenticated paths).
> - **Blocked by an external dependency**: Constrained by third-party API terms, anti-bot walls, or the $40–$60 total project budget ceiling.

---

## 1. Master Feature Status Matrix

| Domain / Feature | Status | Verified Existing Files | Key Missing / Refactor Items |
|---|---|---|---|
| **Authentication (Supabase JWT + Email/Pass)** | Implemented and verified | [security.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/core/security.py), [login/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/login/page.tsx), [supabase.ts](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/lib/supabase.ts) | Add onboarding check redirect after login/signup; add mobile Supabase auth screen. |
| **First-Time "This or That" Onboarding & Profile Prefs** | Missing | [user.ts](file:///c:/Shubh/Hackathons/Roamly/packages/shared-types/src/user.ts), [trip.ts](file:///c:/Shubh/Hackathons/Roamly/packages/shared-types/src/trip.ts#L15-L26) | No `onboarding_completed` col on [user.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/user.py), no `UserPreference` table, no `/api/v1/users/me/preferences`, no `/onboarding` UI. |
| **Trip CRUD & Geocoding** | Implemented and verified | [trips.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/trips.py), [trip_service.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/services/trip_service.py), [nominatim.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/places/nominatim.py) | Add `origin_destination_id`, `children_count`, `children_ages`, `flexible_dates` to [trip.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/trip.py). |
| **Main Dashboard** | Partially implemented | [dashboard/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/dashboard/page.tsx) | Currently uses an inline 6-field create form and lists/deletes trips; missing destination imagery thumbnails and dedicated Explore / Create Trip pillar cards. |
| **Conversational Multi-Step Create Trip Wizard** | Missing | Inline form in [dashboard/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/dashboard/page.tsx) | No `/trips/new` route, no departure city step, no children/ages inputs, no flexible date toggle, no inspiration link input, no Review & Edit summary step. |
| **Explore Destinations Experience** | Missing | Placeholder in [explore.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/%28tabs%29/explore.tsx) | No curated destination catalog/endpoints, no `SavedDestination` table, no `/explore` or `/explore/[slug]` pages on Web, static placeholder on Mobile. |
| **AI Inspiration Analysis Service** | Missing | None | No `InspirationSource` / `InspirationFinding` models, no SSRF validator, no YouTube/Article/Upload adapters, no `/api/v1/inspirations/*` routes, no approval UI. *(Direct Instagram/TikTok video downloading is Blocked by external platform restrictions).* |
| **Itinerary Day & Activity CRUD** | Implemented and verified | [itineraries.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/itineraries.py), [itinerary_service.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/services/itinerary_service.py), [trips/[id]/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/trips/%5Bid%5D/page.tsx) | Add `is_user_approved` boolean column to [Activity](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/itinerary.py#L25-L47) to lock manual & inspiration items against replanning overwrites. |
| **Weather & Wardrobe (Live 16d + Estimates + Daily Refresh)** | Implemented and verified | [open_meteo.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/weather/open_meteo.py), [weather.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/weather.py), [itinerary_service.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/services/itinerary_service.py) | Upgrade >16-day `_build_estimate` from fixed 20°C/12°C defaults to historical/latitude seasonal baselines. |
| **Deterministic Integer-Cent Budget Engine** | Implemented and verified | [budget_service.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/services/budget_service.py), [money.ts](file:///c:/Shubh/Hackathons/Roamly/packages/shared-utils/src/money.ts), [trips.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/trips.py#L71-L103) | Include selected `AccommodationOption` & `TransportationOption` totals in addition to activity estimates inside `get_trip_budget`. |
| **8-Agent Architecture & LangGraph Workflow** | Partially implemented | [base.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/agents/base.py), [registry.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/agents/registry.py), [itinerary_agent.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/agents/itinerary_agent.py), [travel_workflow.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/travel_workflow.py), [state.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/state.py) | `langgraph` is not in [pyproject.toml](file:///c:/Shubh/Hackathons/Roamly/apps/api/pyproject.toml); only `ItineraryPlannerAgent` is implemented; `DestinationDiscoveryAgent`, `TransportationAgent`, `AccommodationAgent`, and `GroupCoordinationAgent` are missing. |
| **Accommodation & Transportation Options** | Partially implemented | [AccommodationOption / TransportationOption](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/itinerary.py#L49-L83), [flights/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/flights/mock.py), [lodging/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/lodging/mock.py), [transit/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/transit/mock.py) | Tables exist in DB migration [071baabf5359](file:///c:/Shubh/Hackathons/Roamly/apps/api/alembic/versions/071baabf5359_initial_schema.py), but are never populated, exposed by API endpoints, or rendered in UI. *(Live GDS flight/hotel APIs are Blocked by $40–$60 budget ceiling).* |
| **Trip Ripple (Dependency-Aware Replanning)** | Requires refactoring | [replan.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/replan.py), [travel_workflow.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/travel_workflow.py#L354-L356) | `ReplanningDependencyGraph` is never invoked by `TripService.update_trip` or any router; `run_for_trip` currently deletes ALL `trip.itinerary_days`, wiping manual edits. |
| **SSE Agent Progress Streaming** | Partially implemented | [agents.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/agents.py#L132-L143), [publisher.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/events/publisher.py), [client.ts](file:///c:/Shubh/Hackathons/Roamly/packages/api-client/src/client.ts) | **Security bug**: `/runs/{run_id}/stream` lacks auth/ownership validation; Web `/trips/[id]` blocks on HTTP POST instead of subscribing via `streamAgentRun`. |
| **Interactive Map & Workspace Tabs** | Missing | [maps/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/maps/mock.py), [routing/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/routing/mock.py) | No MapLibre GL JS component on `/trips/[id]`; OSRM live routing adapter not yet built. |
| **Group Coordination & Voting** | Missing | Types only in [group.ts](file:///c:/Shubh/Hackathons/Roamly/packages/shared-types/src/group.ts) | No SQLAlchemy models for `Traveler`, `Group`, `GroupMembership`, or `GroupVote` in `apps/api/app/models/`; no endpoints or UI. |
| **Provider Rate Limiting, Caching & Token Quotas** | Missing | [llm.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/core/llm.py), [nominatim.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/places/nominatim.py), [agent.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/agent.py) | Nominatim calls lack 1 req/s token bucket lock and persistent geocode cache; `AgentRun` does not record token usage/USD cost or enforce per-user daily quotas. |
| **Expo Mobile Application (`apps/mobile`)** | Partially implemented | [_layout.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/_layout.tsx), [index.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/%28tabs%29/index.tsx), [explore.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/%28tabs%29/explore.tsx) | `index.tsx` calls `/health` but displays a hardcoded `Kyoto Cultural Immersion` trip array; no Supabase auth session flow; static `explore.tsx`. |

---

## 2. Detailed Backend Audit (`apps/api`)

### What Is Actually Working & Verified
- **10 Initial Database Tables** ([071baabf5359_initial_schema.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/alembic/versions/071baabf5359_initial_schema.py)): `users`, `destinations`, `trips`, `trip_revisions`, `itinerary_days`, `activities`, `accommodation_options`, `transportation_options`, `agent_runs`, `agent_events`.
- **Authentication & Authorization** ([security.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/core/security.py)): Verifies Supabase JWTs (`ES256`/`RS256` via cached JWKS and `HS256` via secret), auto-provisions `User` records on first valid request, and enforces `trip.creator_id == current_user.id` across `TripService` and `ItineraryService` (verified by 6 tests in `test_auth.py`).
- **Real External Providers**:
  - `OpenMeteoWeatherProvider` ([open_meteo.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/weather/open_meteo.py)): Fetches up to 16 days live weather, labels >16 days as explicit estimates (`is_estimate=True`), and refreshes stale/estimated stored day weather once per calendar day inside `ItineraryService._refresh_stale_weather_if_needed`.
  - `NominatimPlacesProvider` ([nominatim.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/places/nominatim.py)): Geocodes trip destinations on creation and fetches real POIs (`museum`, `park`, `restaurant`) to ground `ItineraryPlannerAgent`.
- **LLM Client** ([llm.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/core/llm.py)): Configured to default to `gemini-3.1-flash-lite` (`settings.gemini_model`), with failover across `["gemini-3.1-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash-lite"]` and deterministic fallback, correctly stripping `thought` parts when parsing JSON output.

### Backend Gaps & Refactoring Required
1. **Unauthenticated SSE Endpoint**: `GET /api/v1/agents/runs/{run_id}/stream` in [agents.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/api/v1/endpoints/agents.py#L132-L143) accepts any `run_id` without validating a user session or trip ownership (whereas `GET /runs/{run_id}` and `GET /runs/{run_id}/events` require `get_current_user` + `get_trip_model`).
2. **Database Schema Gaps**:
   - `User` ([user.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/user.py)) lacks `onboarding_completed` and has no `UserPreference` child table.
   - `Trip` ([trip.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/trip.py)) lacks `origin_destination_id`, `origin_name`, `children_count`, `children_ages` (JSON), `flexible_dates` (JSON), `transport_preferences` (JSON), `accommodation_preferences` (JSON).
   - `Activity` ([itinerary.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/models/itinerary.py)) lacks `is_user_approved` / `locked` and `inspiration_finding_id` foreign key.
   - Missing models entirely: `UserPreference`, `Traveler`, `Group`, `GroupMembership`, `GroupVote`, `CuratedDestination` / `SavedDestination`, `InspirationSource`, `InspirationFinding`, `AiUsageLedger`.
   - `main.py` SQLite auto-create (`Base.metadata.create_all` in [main.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/main.py#L22-L25)) does not apply `ALTER TABLE` schema evolutions to an existing `roamly_dev.db` file; subsequent milestones must execute `alembic upgrade head` or recreate local dev DB cleanly with Alembic migrations.
3. **Destructive Workflow & Incomplete Agents**:
   - `TravelPlanningWorkflow.run_for_trip` ([travel_workflow.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/travel_workflow.py#L354-L356)) runs `await self.session.delete(existing_day)` for every existing day, destroying user edits.
   - `ReplanningDependencyGraph` ([replan.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/workflows/replan.py)) is never imported or called anywhere outside tests/docs.
   - `DestinationDiscoveryAgent`, `TransportationAgent`, `AccommodationAgent`, and `GroupCoordinationAgent` have metadata in [registry.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/agents/registry.py) but no implementation classes.
   - `AccommodationOption` and `TransportationOption` tables have 0 writer services and 0 API routes.
4. **Hardcoded / Missing Provider Polish**:
   - `NominatimPlacesProvider.geocode_destination` hardcodes `timezone="UTC"` instead of resolving local timezone (e.g., via `timezonefinder` or Open-Meteo's `timezone` response field).
   - No 1 req/sec `asyncio.Lock` throttle exists on `NominatimPlacesProvider`, risking HTTP 429 bans under burst inspiration verification or autocomplete typing.

---

## 3. Detailed Web Frontend Audit (`apps/web`)

### Verified Working Screens
- `/` ([page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/page.tsx)): Marketing landing page + live backend health badge ([system-status.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/components/system-status.tsx)).
- `/login` ([login/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/login/page.tsx)): Working Supabase email/password sign-in and sign-up form.
- `/dashboard` ([dashboard/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/dashboard/page.tsx)): Fetches live authenticated user trips, displays budget/day stats, supports trip deletion, and provides an inline create trip form.
- `/trips/[id]` ([trips/[id]/page.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/web/src/app/trips/%5Bid%5D/page.tsx)): Displays trip metadata, triggers `POST /api/v1/agents/trips/{id}/plan`, renders AI/manual days and activities, supports manual add/delete of days/activities, displays deterministic budget breakdown, and renders weather + wardrobe recommendations with explicit estimate indicators.

### Missing Web Screens & UX Gaps
- **Missing Routes**: `/onboarding`, `/settings/preferences`, `/trips/new` (conversational wizard), `/explore`, `/explore/[slug]`.
- **Missing Components on `/trips/[id]`**:
  - Live SSE agent progress panel (even though `RoamlyApiClient.streamAgentRun` exists in [client.ts](file:///c:/Shubh/Hackathons/Roamly/packages/api-client/src/client.ts)).
  - Interactive MapLibre GL JS map (`maplibre-gl` is not installed yet in `apps/web/package.json`).
  - Transportation & Accommodation option selector cards.
  - AI Inspiration URL/Upload analyzer & finding approval drawer.
  - Activity lock/approve toggle and Restaurant/Dining category filter or dedicated highlights.
  - Group invite, member preferences, and activity voting panel.

---

## 4. Detailed Mobile & Shared Packages Audit

### Mobile (`apps/mobile`)
- **Only 2 screens exist**:
  - [src/app/(tabs)/index.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/%28tabs%29/index.tsx): Pings `/health` using `@roamly/api-client`, then renders a **hardcoded static `Kyoto Cultural Immersion` `Trip[]` state** with non-interactive cards.
  - [src/app/(tabs)/explore.tsx](file:///c:/Shubh/Hackathons/Roamly/apps/mobile/src/app/%28tabs%29/explore.tsx): Static 36-line placeholder text (`"Budget-First Discovery"`).
- **Missing**: `@supabase/supabase-js` authentication flow, `/onboarding` modal, live `getTrips()`, trip creation wizard, and trip detail/itinerary screen.

### Shared Packages (`packages/*`)
- `@roamly/design-tokens` (`colors.ts`, `spacing.ts`, `typography.ts`): Complete and shared across web & mobile.
- `@roamly/shared-utils` (`dates.ts`, `geo.ts`, `money.ts`, `validation.ts`): Complete integer-cent formatting & Haversine/date helpers (`7/7` vitest tests pass).
- `@roamly/shared-types`: Contains TypeScript interfaces for `UserPreference`/`TripPreference`, `Traveler`, `Group`, `GroupMembership`, `GroupVote`, `AccommodationOption`, and `TransportationOption` that **do not yet exist in backend tables/APIs**. Missing new TypeScript types for `UserOnboardingStatus`, `InspirationSource`, `InspirationFinding`, and `CuratedDestination`.
- `@roamly/api-client`: Working `RoamlyApiClient` with `toCamelCase` normalization; needs methods for preferences, onboarding, explore/saved destinations, inspiration analysis/approval, lodging/transport selection, selective replanning, and group voting as those backend endpoints are added.

---

## 5. External Dependency & Budget Blockers

1. **Instagram & TikTok Direct Video Extraction**: **Blocked by platform ToS, login walls, and anti-bot gates.** Roamly cannot download arbitrary Reels/TikToks server-side or bypass authentication. Architecture must use metadata/oEmbed-first extraction + user-supplied captions or uploaded screenshots.
2. **Live Commercial Flight / Hotel Booking APIs**: **Blocked by $40–$60 total project budget.** Production GDS/OTA partner keys require commercial volume contracts or per-call fees. Roamly will provide structured deterministic/mock estimates paired with deep links (`booking_deep_link`) to external search providers, clearly labeled as `FIXTURE_MOCK` / `DETERMINISTIC_ESTIMATE`—never presented as live verified fares.
3. **Google Maps / Places API**: **Blocked by pay-as-you-go billing risk.** Replaced cleanly with MapLibre GL JS + OpenStreetMap Nominatim + OSRM public/self-hosted routing + Wikimedia Commons imagery.

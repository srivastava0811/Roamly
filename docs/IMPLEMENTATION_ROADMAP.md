# Roamly — Prioritized Implementation Roadmap (Milestone Plan to Dec 15, 2026)

> **Strategy**: Build end-to-end **vertical slices** (DB migration → Backend service & OpenAPI → `@roamly/api-client` sync → Web/Mobile UI → Automated tests).
> **First Milestone Target**: Milestone 1 (User Profile & "This or That" Onboarding) enables user-aware defaults across Explore, Trip Wizard, and AI Planning.

---

## Milestone Sequence Overview

| # | Milestone Name | Complexity | Target Sequence | Key Dependencies |
|---|---|---|---|---|
| **M1** | User Profile & "This or That" Onboarding Preferences | **M** | Week 1–2 | Existing Supabase JWT Auth |
| **M2** | Conversational Multi-Step Create Trip Wizard & Extended Trip Schema | **M** | Week 2–3 | M1 (`UserPreference`), existing Nominatim Places |
| **M3** | Explore Destinations Experience & Saved Destinations | **M** | Week 4 | M1 (`UserPreference`), curated imagery/seed data |
| **M4** | AI Inspiration Analysis Service & Approval Workflow | **L** | Week 5–6 | M1, M2, existing Gemini + Nominatim providers |
| **M5** | Complete 8-Agent Grounding (Accommodation, Transport, Discovery) & Live SSE UI | **L** | Week 7–8 | M2, M4, existing `AccommodationOption`/`TransportationOption` |
| **M6** | Trip Ripple (Selective Replanning) & Interactive MapLibre Workspace | **L** | Week 9–10 | M4, M5 (`is_user_approved` + `ReplanningDependencyGraph`) |
| **M7** | Group Coordination, Multi-Traveler Preferences & Voting | **M** | Week 11 | M5, M6 |
| **M8** | Mobile App Parity (`apps/mobile`) & Production Hardening | **L** | Week 12 | M1–M7 APIs, `@roamly/api-client`, provider rate/cache guards |

---

## Detailed Vertical-Slice Specifications

### Milestone 1: User Profile & "This or That" Onboarding Preferences *(Recommended First Slice)*
- **Dependencies**: Existing Supabase Auth (`apps/api/app/core/security.py`, `apps/web/src/app/login/page.tsx`).
- **Backend Tasks**:
  - Add `onboarding_completed: Mapped[bool]` (`default=False`) to `User` (`apps/api/app/models/user.py`).
  - Create `UserPreference` model (`apps/api/app/models/user.py` or `preference.py`): `travel_styles` (JSON list), `interests` (JSON list), `accommodation_preferences` (JSON list), `dietary_preferences` (JSON list), `travel_pace` (`relaxed`/`moderate`/`fast_paced`), `accessibility_needs` (JSON list), `preferred_transport_modes` (JSON list).
  - Create Alembic migration `002_user_preferences_onboarding.py`.
  - Add `apps/api/app/schemas/user.py` + `apps/api/app/services/user_service.py` + `apps/api/app/api/v1/endpoints/users.py`:
    - `GET /api/v1/users/me`
    - `PUT /api/v1/users/me/preferences`
    - `POST /api/v1/users/me/onboarding/skip`
- **Shared Packages**: Run `scripts/generate-client.mjs`, extend `@roamly/shared-types` & `@roamly/api-client` (`getMe`, `updatePreferences`, `skipOnboarding`).
- **Frontend Web Tasks**:
  - Check `onboardingCompleted` after login on `/login` and `/dashboard` (redirect first-time users to `/onboarding`).
  - Create `apps/web/src/app/onboarding/page.tsx` with visual **"This or That"** cards + skippable flow.
  - Create `apps/web/src/app/settings/preferences/page.tsx` to edit saved preferences later + link in `auth-nav.tsx`.
- **Mobile Tasks**: Keep existing `@roamly/api-client` contract compatible (full mobile UI wired in M8).
- **Automated Tests**: `apps/api/tests/test_users.py` verifying new user auto-provisioning with `onboarding_completed=False`, `PUT /preferences` persistence, `/onboarding/skip` idempotency, and cross-user isolation.
- **Acceptance Criteria**: New signups land on `/onboarding`, can finish or skip in `<30s`, preferences survive reload, and returning logins go straight to `/dashboard`.
- **Critical Risks**: Local SQLite dev DB created via `Base.metadata.create_all` won't run `ALTER TABLE`; ensure documented Alembic migration / dev DB reset step.

---

### Milestone 2: Conversational Multi-Step Create Trip Wizard & Extended Trip Schema
- **Dependencies**: Milestone 1.
- **Backend Tasks**:
  - Extend `Trip` model (`apps/api/app/models/trip.py`) with `origin_city`, `origin_country`, `origin_lat`, `origin_lon`, `children_count`, `children_ages` (JSON), `flexible_dates` (JSON), `trip_preferences` (JSON).
  - Extend `Activity` model (`apps/api/app/models/itinerary.py`) with `is_user_approved: Mapped[bool]` (`default=False`), marking user-created/edited activities via `ItineraryService` as `True`.
  - Update `TripCreateRequest` / `TripResponse` (`apps/api/app/schemas/trip.py`) and `TripService.create_trip` (auto-geocode both origin and destination).
  - Update `ItineraryPlannerAgent._build_prompt` to inject user/trip dietary preferences, travel pace, and `children_ages`.
- **Frontend Web Tasks**:
  - Refactor `/dashboard` (`apps/web/src/app/dashboard/page.tsx`) to showcase the **3 Primary Experiences** (1. Create New Trip CTA → `/trips/new`, 2. Explore Destinations CTA → `/explore`, 3. Visual Existing Trip Cards) instead of the inline flat form.
  - Build `apps/web/src/app/trips/new/page.tsx`: 7-step conversational wizard (Origin/Destination or Discover link, Exact/Flexible Dates, Travelers + Child Ages, Budget & Currency, Interests/Lodging/Transport pre-filled from M1 profile, Optional Inspiration placeholder/notes, Review & Edit summary).
- **Mobile Tasks**: Shared types sync cleanly via `packages/shared-types`.
- **Automated Tests**: Update `test_trips.py` for origin geocoding, children ages validation, flexible dates payload, and `is_user_approved` defaults on manual activities.
- **Acceptance Criteria**: Users can complete or jump backward to edit any step in `/trips/new`, inspect review summary, and launch planning with tailored family/dietary preferences.
- **Critical Risks**: Nominatim 1 req/sec rate limit on rapid origin/destination typing → add `350ms` UI debounce + backend 1 req/s rate limiter lock + in-memory/DB geocode cache in this milestone.

---

### Milestone 3: Explore Destinations Experience & Saved Destinations
- **Dependencies**: Milestone 1 (`UserPreference` for default interest matching), Milestone 2 (wizard pre-fill query params).
- **Backend Tasks**:
  - Create `CuratedDestination` and `SavedDestination` models (`apps/api/app/models/explore.py`) + Alembic migration.
  - Seed initial curated catalog (20–30 diverse destinations across budget tiers, seasons, and kid-friendly tags with Wikimedia Commons / Unsplash attributed URLs + verified coordinates — zero fabricated trending numbers).
  - Build `apps/api/app/services/explore_service.py` & `apps/api/app/api/v1/endpoints/explore.py`:
    - `GET /api/v1/explore/destinations` (filter by `budget_tier`, `interest`, `kid_friendly`, `season`)
    - `GET /api/v1/explore/destinations/{slug}` (joins live Nominatim POIs + 16-day Open-Meteo preview)
    - `POST /api/v1/explore/saved/{slug}` / `DELETE /api/v1/explore/saved/{slug}` / `GET /api/v1/explore/saved`
- **Frontend Web Tasks**:
  - Create `apps/web/src/app/explore/page.tsx` and `apps/web/src/app/explore/[slug]/page.tsx`.
  - Show collection labels honestly ("Curated Collections", "Matches Your Preferences", "Budget-Friendly Escapes").
  - Wire **"Start Trip to [City]"** → `/trips/new?city=...&country=...`.
  - Add destination thumbnail imagery to Dashboard existing trip cards.
- **Automated Tests**: `test_explore.py` testing budget/interest filtering, saved bookmark CRUD, and honest provenance metadata on cost estimates.
- **Critical Risks**: External image link rot or attribution violations → store curated Wikimedia/Unsplash license attribution fields in DB.

---

### Milestone 4: AI Inspiration Analysis Service & Approval Workflow
- **Dependencies**: Milestone 1, Milestone 2.
- **Backend Tasks**:
  - Implement `apps/api/app/core/url_validator.py` (SSRF IP/DNS/redirect/size blocking).
  - Implement source adapters in `apps/api/app/providers/inspiration/` (`youtube.py`, `article.py`, `social_oembed.py`, `upload.py`).
  - Create `InspirationSource`, `InspirationFinding`, and `AiUsageLedger` models (`apps/api/app/models/inspiration.py`) + migration.
  - Build `InspirationAnalysisService` (`apps/api/app/services/inspiration_service.py`):
    - Per-user daily quota enforcement (15 URL/text, 5 multimodal upload/day).
    - SHA-256 content-hash deduplication cache.
    - Single `gemini-3.1-flash-lite` structured JSON call + throttled Nominatim geo-verification.
  - Build `/api/v1/inspirations/*` endpoints (`analyze`, `upload`, `list`, `update_finding_status`, `apply_to_trip`).
- **Frontend Web Tasks**:
  - Create `apps/web/src/components/inspiration/inspiration-analyzer.tsx` reusable in both `/trips/new` (Step 6) and `/trips/[id]` workspace.
  - Render candidate findings with source quote/timestamp, Nominatim verified vs unverified badge, and `Approve` / `Save for Later` / `Reject` buttons, plus caption fallback UI for restricted Instagram/TikTok links.
- **Automated Tests**: `test_inspiration.py` testing SSRF private IP rejection (`127.0.0.1`, `169.254.169.254`), YouTube oEmbed + Gemini mocked extraction, Instagram auth-wall graceful `manual_input_required` fallback, daily quota `429` enforcement, and approval gate before trip injection.
- **Critical Risks**: Instagram/TikTok aggressive blocking → clearly tested graceful UX asking for caption/screenshot without violating ToS.

---

### Milestone 5: Complete 8-Agent Grounding & Live SSE Progress UI
- **Dependencies**: Milestones 2 & 4.
- **Backend Tasks**:
  - Implement `DestinationDiscoveryAgent` (`apps/api/app/agents/destination_agent.py`), `TransportationAgent` (`transport_agent.py`), `AccommodationAgent` (`accommodation_agent.py`), and `WeatherWardrobeAgent` (`weather_agent.py`).
  - Update `TravelPlanningWorkflow` (`apps/api/app/workflows/travel_workflow.py`) to populate `AccommodationOption` & `TransportationOption` rows, compute real budget totals including selected stay/transport in `BudgetService`, and ingest `approved` `InspirationFinding` items.
  - Secure `GET /api/v1/agents/runs/{run_id}/stream` with user authorization (`fetch`-compatible Bearer token verification) + record token/cost metrics on `AgentRun`.
  - Expose `GET /api/v1/trips/{trip_id}/accommodations` and `/transportation` + `POST .../select` endpoints.
- **Frontend Web Tasks**:
  - Build live SSE Progress Stepper drawer (`apps/web/src/components/agents/agent-progress-drawer.tsx`) consuming authenticated `fetch` stream when triggering trip plan.
  - Add Accommodation & Transportation comparison cards to `/trips/[id]` showing deep links and explicit `ESTIMATE / SIMULATED FIXTURE` provenance badges.
- **Automated Tests**: Update `test_agents.py` testing all 8 logical agent events, populated `AccommodationOption`/`TransportationOption` DB rows, budget summation including stay+transport, and unauthorized SSE stream rejection (`401`/`403`).
- **Critical Risks**: Long-running HTTP requests timing out behind serverless proxies → ensure `/trips/{trip_id}/plan` can execute smoothly with streaming SSE feedback and fast `<3s` `gemini-3.1-flash-lite` single-pass planning.

---

### Milestone 6: Trip Ripple (Selective Non-Destructive Replanning) & MapLibre Map Workspace
- **Dependencies**: Milestone 5.
- **Backend Tasks**:
  - Upgrade `ReplanningDependencyGraph` (`apps/api/app/workflows/replan.py`) covering `accommodation_selection`, `dates`, `party_size_or_children`, `inspiration_approved`, `group_votes_or_preferences`, `budget`.
  - Replace full day deletion in `TravelPlanningWorkflow` with non-destructive reconciliation preserving `is_user_approved == True` activities.
  - Add OSRM public routing adapter (`apps/api/app/providers/routing/osrm.py`) with geometric fallback & caching for day route polylines.
  - Wire `POST /api/v1/agents/trips/{trip_id}/replan` and stale-dependency detection on `PATCH /api/v1/trips/{trip_id}`.
- **Frontend Web Tasks**:
  - Integrate MapLibre GL JS (`maplibre-gl` + free OpenFreeMap / OSM tiles) on `/trips/[id]` plotting daily hotel anchor + numbered activity pins + route lines.
  - Add Lock/Pin toggle button on each activity card, Replan Preview notification banner when trip settings change, and Category/Restaurant filter tabs.
- **Automated Tests**: `test_replan.py` verifying changing accommodation reruns ONLY `Itinerary & Routing` + `Budget` (`0` weather calls) while keeping `is_user_approved=True` activities untouched; verify `TripRevision` increments cleanly.

---

### Milestone 7: Group Coordination, Multi-Traveler Preferences & Voting
- **Dependencies**: Milestones 5 & 6.
- **Backend Tasks**:
  - Add SQLAlchemy models matching `@roamly/shared-types`: `Traveler`, `Group`, `GroupMembership`, `GroupVote` + Alembic migration.
  - Implement `GroupCoordinationAgent` (`apps/api/app/agents/group_agent.py`) calculating deterministic dietary/accessibility unions and activity consensus scores.
  - Add group invite, traveler management, and voting endpoints (`/api/v1/trips/{trip_id}/group/*`).
  - Update authorization helper so confirmed `GroupMembership` co-travelers can view/vote on shared trips while respecting role permissions (`owner`/`organizer`/`traveler`/`viewer`).
- **Frontend Web Tasks**:
  - Add Group Collaboration tab on `/trips/[id]`: shareable invite link/code, traveler preference conflict warnings, and thumbs-up/down voting buttons triggering **"Rebalance with Group Votes"**.
- **Automated Tests**: `test_group.py` testing invite join, RBAC permissions (`viewer` cannot mutate), consensus score math, and Group Trip Ripple preservation of consensus winners.

---

### Milestone 8: Mobile App Parity (`apps/mobile`) & Production Hardening
- **Dependencies**: Milestones 1–7 stable APIs synced into `@roamly/api-client`.
- **Mobile Tasks**:
  - Add `@supabase/supabase-js` + `expo-secure-store` auth session flow (`src/app/login.tsx`, `src/app/onboarding.tsx`).
  - Wire `src/app/(tabs)/index.tsx` to live `client.getTrips()` (removing static `Kyoto Cultural Immersion` fixture).
  - Build live `src/app/(tabs)/explore.tsx` consuming `/api/v1/explore/destinations`.
  - Build `src/app/trips/new.tsx` wizard and `src/app/trips/[id].tsx` mobile workspace (itinerary, budget, weather, map preview, inspiration share).
- **Hardening Tasks**:
  - Upgrade `OpenMeteoWeatherProvider._build_estimate` to query Open-Meteo Climate API or latitude seasonal table instead of static `20°C/12°C`.
  - Add persistent DB cache + global monthly spend circuit breaker verification for `$10.00/mo` cap.
- **Automated Tests**: Expo Jest component/smoke tests + E2E Playwright web smoke suite (`login → onboarding → create trip → analyze inspiration → approve → plan → hotel ripple → assert locked item preserved`).

# Roamly — Product Requirements Specification

> **Document Status**: Baseline v1.0 (Aligned to December 15, 2026 Release Milestone)
> **Financial Constraint**: **$40–$60 TOTAL** lifetime project budget ($0/month recurring infrastructure target)
> **Agent Constraint**: Strictly **8 Logical Agents** (`Orchestrator`, `Destination Discovery`, `Transportation & Mobility`, `Accommodation`, `Itinerary & Routing`, `Budget`, `Weather & Wardrobe`, `Group Coordination`). Inspiration analysis is a reusable backend service (`InspirationAnalysisService`), not a 9th agent.

---

## 1. Product Vision & Principles

Roamly is a budget-first, multi-platform (Next.js 15 web + Expo/React Native mobile) collaborative travel planning platform backed by FastAPI, Supabase PostgreSQL/Auth, and Gemini AI orchestration (`gemini-3.1-flash-lite` default).

### Core Product Guarantees
1. **Verified Fact vs. Estimate Transparency**: Every UI card and API response explicitly distinguishes:
   - `VERIFIED FACT` (`live_provider` / `cached_provider` — e.g., Open-Meteo 16-day forecast, Nominatim coordinates/addresses, verified source metadata).
   - `DETERMINISTIC ESTIMATE` (`deterministic_estimate` — e.g., integer-cent budget math, >16-day seasonal weather placeholder, geometric/OSRM distance estimates).
   - `AI SUGGESTION` (`ai_synthesized` — e.g., suggested itinerary timings, restaurant ideas, narrative summaries).
   - **Never fabricate live flight/hotel pricing or trending statistics without a credible verified data source.**
2. **Deterministic Financial & Temporal Logic**: All currency totals, category allocations, and date differences execute in deterministic integer-cent logic (`apps/api/app/services/budget_service.py` and `packages/shared-utils`). LLMs never perform arithmetic.
3. **Zero Client Secrets**: `apps/web` and `apps/mobile` only hold public URLs and Supabase anon keys; AI keys (`GEMINI_API_KEY`) and service credentials stay exclusively server-side in `apps/api`.

---

## 2. Functional Requirements by Product Surface

### A. First-Time User Experience ("This or That" Onboarding)

| ID | Requirement | Acceptance Criteria |
|---|---|---|
| **FR-ONB-01** | **Account Sign Up & Sign In** | Users register/authenticate with email/password (or OAuth where enabled) via Supabase Auth. Backend auto-provisions the `users` record on first authenticated request (`get_current_user`). |
| **FR-ONB-02** | **First-Time Redirect Detection** | If `user.onboarding_completed == false`, signing in redirects Web/Mobile clients to `/onboarding` instead of `/dashboard`. Returning users with `onboarding_completed == true` bypass `/onboarding` directly to `/dashboard`. |
| **FR-ONB-03** | **"This or That" Visual Preference Questionnaire** | Presents 6–8 fast, engaging "This or That" card pairs + multi-select pills covering:<br>1. **Travel Style**: Cultural Immersion vs. Scenic Relaxation / Adventure vs. Urban Explorer<br>2. **Interests & Activities**: History & Museums, Food & Culinary, Nature & Hiking, Architecture, Nightlife, Shopping, Family-Friendly<br>3. **Accommodation Preference**: Boutique Hotel, Urban Apartment/Loft, Resort/Retreat, Budget Hostel/Guesthouse<br>4. **Dietary Preferences**: None, Vegetarian, Vegan, Halal, Kosher, Gluten-Free, Dairy-Free, Allergies note<br>5. **Travel Pace**: `relaxed` (1–2 anchors/day), `moderate` / `balanced` (3 activities/day), `packed` / `fast_paced` (4+ activities/day)<br>6. **Optional Accessibility Needs**: Step-free access, wheelchair-friendly venues, low daily walking distance, sensory-friendly options. |
| **FR-ONB-04** | **Profile Persistence & Editability** | Answers persist to `user_preferences` via `PUT /api/v1/users/me/preferences` and set `users.onboarding_completed = true`. Users can view and update preferences anytime at `/settings/preferences`. |
| **FR-ONB-05** | **Skippable Onboarding** | Clicking **"Skip for now"** sets `onboarding_completed = true` (or stores a dismiss flag via `POST /api/v1/users/me/onboarding/skip`) and routes immediately to `/dashboard` using neutral defaults. |

---

### B. Main Dashboard (`/dashboard`)

The authenticated landing dashboard must present **three primary experiences**:

1. **Create a New Trip**
   - Prominent primary CTA launching the conversational multi-step Trip Creation Wizard (`/trips/new`).
   - Quick summary of how preferences from onboarding automatically pre-fill the wizard.
2. **Explore Destinations**
   - Direct entry card & preview strip linking to `/explore`, allowing users who haven't picked a destination yet to browse curated/budget-matched places.
   - Displays any user-bookmarked destinations (`SavedDestination`).
3. **View Existing Trips**
   - Visual trip cards showing:
     - Destination thumbnail photo (cached Wikimedia Commons/Unsplash URL with attribution) or stylized destination header
     - Trip title, destination city & country, origin city (when set)
     - Date range & duration badge (e.g., `7 Days • Nov 12 – Nov 19, 2026`)
     - Budget cap & currency (formatted via `formatMoney`)
     - Planning status pill (`draft`, `planning`, `planned`, `confirmed`, `active`, `completed`)
     - Quick actions: Open Workspace (`/trips/[id]`), Delete Trip (with confirmation).

---

### C. Conversational Multi-Step Create Trip Wizard (`/trips/new`)

Replaces the flat inline trip form with a guided, reviewable 7-step flow where users can jump back to edit any previous answer before triggering planning:

1. **Step 1 — Origin & Destination (or Discovery Mode)**
   - Departure city input backed by Nominatim geocoding autocomplete (`GET /api/v1/places/geocode`).
   - Destination city & country input OR **"Help me discover a destination"** toggle (which invokes `DestinationDiscoveryAgent` or opens budget-matched Explore suggestions).
2. **Step 2 — Travel Dates & Flexibility**
   - Mode toggle: **Exact Dates** (`start_date` to `end_date`) OR **Flexible Window** (`duration_days`, target month/season, weekend preference).
3. **Step 3 — Travelers & Children Composition**
   - Total party count, adult count, children count, and **individual ages for each child** (stored structured in `children_ages: int[]` / `Traveler` records) so itinerary pace, ticket pricing, and lodging beds account for infants/toddlers/teens.
   - Dietary & accessibility overrides for this trip (pre-populated from `UserPreference`).
4. **Step 4 — Budget & Currency**
   - Total trip budget amount + ISO currency (`USD`, `EUR`, `GBP`, `CAD`, `AUD`, `JPY`, `INR`) + optional budget flexibility tier (`strict`, `moderate`, `flexible`).
5. **Step 5 — Interests, Transportation & Accommodation Preferences**
   - Pre-filled from user's "This or That" profile preferences:
     - Preferred transport modes (`flight`, `train`, `drive`, `public_transit`)
     - Preferred lodging types (`hotel`, `apartment`, `resort`, `hostel`, `guesthouse`)
     - Trip pace & special requests / free-text notes.
6. **Step 6 — Optional AI Inspiration Links & Media**
   - Users can paste one or more URLs (YouTube, travel blog/article, supported Instagram/TikTok URL + optional caption) or upload authorized images/short videos.
   - Inspiration findings can be analyzed inline (calling `POST /api/v1/inspirations/analyze`) or attached to the trip for review before planning.
7. **Step 7 — Review & Confirm**
   - Conversational summary card listing every collected field with inline **"Edit"** buttons jumping directly back to the relevant step.
   - Submitting creates the trip (`POST /api/v1/trips`), saves approved inspiration links, and either lands on `/trips/[id]` with automatic AI plan generation + live SSE progress OR lets the user inspect the draft first.

---

### D. Explore Destinations Experience (`/explore` & `/explore/[slug]`)

| ID | Requirement | Acceptance Criteria |
|---|---|---|
| **FR-EXP-01** | **Curated & Seasonal Collections** | Displays curated destination collections (e.g., *Spring Blossom Capitals*, *Coastal Value Escapes*, *Family-Friendly Rail Cities*). Labels collections honestly as **Curated** or **Seasonal Highlights**. **Prohibition**: Never fabricate trending percentages, view counts, or "Top Trending #1" badges without a real verifiable dataset. |
| **FR-EXP-02** | **Budget-Aware & Interest Filtering** | Filter catalog by daily estimated cost tier (`Budget <$100/day`, `Mid-Range $100–$250/day`, `Upscale >$250/day`), interest tags matching onboarding preferences, continent/region, and child-friendliness. |
| **FR-EXP-03** | **Verified Destination Imagery** | Uses public Wikimedia Commons / Unsplash free-tier URLs stored in catalog/cache with required photographer/license attribution—no broken stock links or watermarked scraping. |
| **FR-EXP-04** | **Destination Detail Page (`/explore/[slug]`)** | Displays verified coordinates/country, narrative summary, best months to visit, deterministic sample daily cost breakdown (explicitly labeled as an estimate), top verified POIs via Nominatim, and current/16-day climate preview via Open-Meteo. |
| **FR-EXP-05** | **Save for Later & Start Trip** | Bookmark button (`POST /api/v1/explore/saved`) persists to `saved_destinations` table for logged-in users. **"Plan a Trip Here"** button deep-links to `/trips/new?destination=<slug>` pre-filling destination, currency, and suggested budget. |

---

### E. AI Inspiration Analysis Service (URL & Authorized Media Pipeline)

- **Architectural Placement**: Implemented as a reusable backend domain service (`InspirationAnalysisService`)—**never** as an autonomous 9th agent.
- **Supported Sources**:
  1. **YouTube URLs**: Extract video title, author, description, chapters, and public caption/transcript metadata first before any Gemini call.
  2. **Travel Blogs & Articles**: SSRF-safe HTTP GET fetching readable article text chunks (stripped of nav/ads).
  3. **Supported Instagram & TikTok Links**: Metadata-first lookup via public oEmbed/OpenGraph tags when permitted. When anti-bot gates, login walls, or rate limits block extraction, return explicit `partial_metadata_only` / `manual_input_required` status and invite the user to paste the caption or upload screenshots—**never bypass CAPTCHAs, auth walls, or ToS**.
  4. **Authorized User Uploads**: Image files (`JPEG`/`PNG`/`WebP`) and short video clips (`MP4`) uploaded by the user to Supabase Storage, analyzed via `gemini-3.1-flash-lite` multimodal input within strict size/quota limits.
- **Extraction & Approval Guarantees**:
  - Gemini extracts candidate `destination`, `landmark`, `restaurant`, `activity`, `neighborhood`, and `interest_tag` entities along with `source_evidence` (quote/timestamp) and confidence score.
  - Geographic verification resolves each candidate place via `NominatimPlacesProvider` to attach real lat/lon/address or mark `verification_status="unverified"`.
  - User reviews candidate findings in an **Approval Queue** (`Approve`, `Save for Later`, `Reject`). Only **user-approved** findings enter the itinerary workflow as pinned constraints.

---

### F. Complete Trip Workspace (`/trips/[id]`)

After generating a trip, users interact with a unified workspace containing:

1. **Header & Replanning Banner**: Destination title, origin → destination summary, dates, party size (including children badges), status pill, and "Replan Affected Parts" indicator when upstream settings change.
2. **Real-Time Agent Execution Progress Drawer**: Subscribes to `/api/v1/agents/runs/{run_id}/stream` (SSE) to display step-by-step updates from the 8 logical agents.
3. **Interactive Day-by-Day Itinerary & Dining Timeline**:
   - Chronological activity cards categorized (`sightseeing`, `culture`, `food_and_drink`, `outdoor_adventure`, `transport`, `lodging`, etc.).
   - Dedicated **Restaurant & Food** highlights integrated directly into daily meal slots (`food_and_drink` category inside `Destination Discovery` and `Itinerary & Routing`, respecting dietary preferences).
   - **Lock / Approve Pin (`is_user_approved`)** toggle on each activity so user-created, user-edited, and inspiration-approved items are protected during Trip Ripple replanning.
   - Add Day, Add Activity, Edit Activity (time/cost/notes), Reorder, Delete Activity.
4. **Interactive Map Panel (MapLibre GL JS)**:
   - Open-source vector/OSM tile map plotting day-color-coded markers for the selected accommodation base and daily activities with sequential route lines and provenance/OSM attribution.
5. **Estimated Budget Breakdown Panel**:
   - Integer-cent calculations across `transportation`, `lodging`, `activities`, `dining`, `contingency` via `GET /api/v1/trips/{id}/budget`.
   - Over-budget category warning badges and deterministic SHA-256 verification checksum.
6. **Transportation & Accommodation Recommendation Cards**:
   - Displays `TransportationOption` options (origin → destination arrival + local transit) and `AccommodationOption` options (matched to party size, children, and preferences) with deep links (`booking_deep_link`), provenance badges (`DETERMINISTIC ESTIMATE` vs `VERIFIED FACT` vs `SIMULATED FIXTURE`), and **"Select as Trip Stay / Transport"** mutations that trigger Trip Ripple.
7. **Weather Forecast & Packing Checklist Card**:
   - Per-day temperature high/low, WMO condition, precipitation probability, and UV index via Open-Meteo.
   - Dates >16 days in the future explicitly display **"Estimate (Live accurate data not available yet)"** and automatically refresh once per calendar day (`_refresh_stale_weather_if_needed`) as they enter the live 16-day forecast window.
   - Dynamic packing list synthesized from weather + planned activities + children's needs.
8. **Approved Inspiration Tray & Group Coordination Panel**:
   - Panel listing approved/saved inspiration findings linked to the trip and quick "Add to Day X".
   - Group invite share code, co-traveler dietary/accessibility summary, and thumbs-up/down activity voting (`GroupVote`) that feeds `GroupCoordinationAgent`.

---

### G. Trip Ripple — Dependency-Aware Selective Replanning

When users modify core trip attributes, Roamly must **avoid full blind regeneration** and **preserve `is_user_approved = true` activities**:
- **Changing Accommodation** → recalculates local routing order in `Itinerary & Routing` + updates `Budget`.
- **Changing Dates** → updates `Weather & Wardrobe`, `Transportation`, `Accommodation`, and `Itinerary & Routing` timing/seasonal fit + `Budget`.
- **Approving an Inspiration Finding** → runs `Itinerary & Routing` (slotting the new POI into the geographically closest day) + `Budget`.
- **Changing Party Size / Children / Group Preferences** → runs `Group Coordination`, `Accommodation`, `Transportation`, and `Itinerary & Routing` + `Budget`.
- **Changing Total Budget** → runs `Budget` immediately (and optionally proposes cost trims only if over budget).

---

## 3. Non-Functional Requirements

- **Security**: SSRF IP/DNS blocking on all inspiration URL fetches; Supabase JWT validation (`ES256`/`RS256` JWKS + `HS256`); strict owner/group-member resource checks on all endpoints including SSE streams.
- **Reliability & Free-Tier Compliance**: 1 req/sec global rate limiter + DB cache for Nominatim; Open-Meteo response caching; circuit-breaker fallback to deterministic generators when Gemini or external APIs are unavailable.
- **Performance**: `<200ms` p95 for CRUD endpoints; single-pass structured JSON output from `gemini-3.1-flash-lite` (`<2.5s` typical generation latency).
- **Accessibility & Responsiveness**: Responsive Web layout down to `375px` mobile viewports; keyboard-accessible "This or That" controls; React Native / Expo parity for iOS and Android.

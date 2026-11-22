# Roamly — End-to-End User Flows & State Transitions

> **Scope**: Authoritative UX and API interaction flows across Web (`apps/web`), Mobile (`apps/mobile`), and FastAPI (`apps/api`).
> **Style Rule**: Preserve existing Emerald & Neutral Tailwind styling tokens; client apps never call third-party APIs or AI models directly.

---

## 1. First-Time User & Onboarding ("This or That") Flow

### Journey Summary
1. User opens `/login` (or triggers Sign Up from `/`) and submits email + password via `supabase.auth.signUp()` / `signInWithPassword()`.
2. Client calls `GET /api/v1/users/me` with the Supabase Bearer JWT.
3. FastAPI auto-provisions the `users` row if absent (`onboarding_completed = false`) and returns `UserProfileResponse`.
4. Frontend checks `profile.onboardingCompleted`:
   - If `false`: Redirect to `/onboarding`.
   - If `true`: Redirect directly to `/dashboard` (returning user skips onboarding).
5. On `/onboarding`, the user progresses through 6–8 "This or That" visual preference steps (Travel Style, Interests, Accommodation Type, Dietary Needs, Travel Pace, Optional Accessibility Needs) OR clicks **"Skip for now"**.
6. Submitting calls `PUT /api/v1/users/me/preferences` (or `POST /api/v1/users/me/onboarding/skip`), setting `onboarding_completed = true`, and routes to `/dashboard`.
7. Later, users can edit saved preferences at `/settings/preferences`.

```mermaid
flowchart TD
    A["User signs in or signs up (/login)"] --> B["GET /api/v1/users/me (Auto-provision if new)"]
    B --> C{"onboarding_completed == true?"}
    C -- Yes --> D["Redirect to /dashboard (Returning user)"]
    C -- No --> E["Redirect to /onboarding"]
    E --> F{"User completes or skips?"}
    F -- "Completes This or That" --> G["PUT /api/v1/users/me/preferences"]
    F -- "Skips for now" --> H["POST /api/v1/users/me/onboarding/skip"]
    G --> I["Redirect to /dashboard (3 Pillars Ready)"]
    H --> I
```

---

## 2. Dashboard Hub Flow (`/dashboard`)

Authenticated users see **three primary experiences**:
1. **Create a New Trip** → Navigates to `/trips/new` (conversational multi-step wizard).
2. **Explore Destinations** → Navigates to `/explore` (with quick preview of saved destinations from `GET /api/v1/explore/saved`).
3. **View Existing Trips** → Visual cards backed by `GET /api/v1/trips` displaying:
   - Destination photo thumbnail (Wikimedia/Unsplash cached URL with attribution)
   - Destination city & country, origin city (when provided)
   - Date span & day count (`calculateDaysBetween`)
   - Total budget cap & currency (`formatMoney`)
   - Planning status badge (`draft`, `planning`, `planned`, `active`, `completed`)
   - Open Trip (`/trips/[id]`) and Delete Trip (`DELETE /api/v1/trips/{id}`).

---

## 3. Explore Destinations Flow (`/explore` & `/explore/[slug]`)

1. User opens `/explore`. Web/Mobile calls `GET /api/v1/explore/destinations` with optional query filters:
   - `budget_tier`: `budget` | `mid_range` | `luxury`
   - `interests`: matched against `user_preferences.interests` by default ("Recommended for Your Style")
   - `kid_friendly`: boolean
2. Collections are honestly titled (**Curated Highlights**, **Seasonal Suggestions**, **Matches Your Budget**)—no fabricated trending statistics.
3. User can click **Bookmark / Save** on any destination card → `POST /api/v1/explore/saved/{slug}`.
4. Clicking a card navigates to `/explore/[slug]` (`GET /api/v1/explore/destinations/{slug}`):
   - Shows verified coordinates, attributed imagery, estimated daily cost breakdown (`DETERMINISTIC_ESTIMATE`), best seasons to visit, verified POIs via Nominatim, and current 16-day forecast via Open-Meteo (`VERIFIED_FACT`).
5. Clicking **"Start a Trip Here"** navigates to `/trips/new?destination=<slug>`, pre-filling destination city, country, and suggested daily budget parameters.

---

## 4. Conversational Multi-Step Create Trip Wizard (`/trips/new`)

Users never face an intimidating blank spreadsheet; the wizard collects and confirms inputs conversationally:

```mermaid
flowchart LR
    S1["Step 1: Origin & Destination (or Discover Mode)"] --> S2["Step 2: Exact or Flexible Dates"]
    S2 --> S3["Step 3: Travelers, Children & Ages"]
    S3 --> S4["Step 4: Budget & Currency"]
    S4 --> S5["Step 5: Interests, Transport & Lodging (Pre-filled)"]
    S5 --> S6["Step 6: Optional Inspiration URLs / Media"]
    S6 --> S7["Step 7: Review & Edit Any Answer"]
    S7 --> Submit["POST /api/v1/trips -> Navigate to /trips/[id]"]
```

### Detailed Wizard Step Behavior
- **Step 1 (Origin & Destination)**:
  - Departure city field uses debounced `GET /api/v1/places/geocode` lookup.
  - Destination input OR **"Help me choose a destination"** option: opens inline `DestinationDiscovery` recommendations driven by user preferences + budget (`POST /api/v1/explore/recommend`).
- **Step 2 (Travel Dates)**:
  - Toggle **Fixed Dates** (`start_date`, `end_date`) or **Flexible Dates** (target month, `duration_days`, e.g., `7 days in October`). If flexible is chosen for creation, wizard helps select a concrete target window for initial weather/itinerary grounding while storing `flexible_dates` metadata.
- **Step 3 (Travelers & Children)**:
  - Adult count + Children count (`0..N`). For each child > 0, renders an age selector (`0..17` years) stored in `children_ages`.
  - Shows trip-level dietary & accessibility chips pre-populated from `UserPreference`.
- **Step 4 (Total Budget & Currency)**:
  - Total budget cap + Currency selector (defaults to `user.preferred_currency`).
- **Step 5 (Preferences & Special Requests)**:
  - Pre-checked transport modes (`flight`, `train`, `drive`, `transit`), accommodation types (`hotel`, `apartment`, `resort`, `hostel`), travel pace, and optional free-text note (e.g., *"Must include a cooking class and stroller-friendly walks"*).
- **Step 6 (Optional Inspiration Attach)**:
  - Paste YouTube / travel article / supported social URLs or upload images/short video clips.
  - Inline preview runs `POST /api/v1/inspirations/analyze` so user can approve findings right inside the wizard or defer review to `/trips/[id]`.
- **Step 7 (Review & Confirm)**:
  - Structured summary with **"Edit"** buttons on each section jumping back to Steps 1–6 while preserving all entered state.
  - Clicking **"Create & Plan Trip"** calls `POST /api/v1/trips` (and attaches any approved `inspiration_finding_ids`), opens `/trips/[id]?autostart=1`, and opens the live SSE Agent Execution Drawer.

---

## 5. AI Inspiration Analysis & User Approval Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as "Web / Mobile UI"
    participant API as "FastAPI /api/v1/inspirations"
    participant Service as "InspirationAnalysisService"
    participant Gemini as "Gemini 3.1 Flash Lite"
    participant Geo as "NominatimPlacesProvider"

    User->>Web: Paste URL or Upload Authorized Media
    Web->>API: POST /api/v1/inspirations/analyze
    API->>Service: Validate URL (SSRF check) & Quota
    Service->>Service: Detect Platform & Extract Metadata First
    alt Metadata Blocked by Auth/Anti-Bot (Instagram/TikTok)
        Service-->>API: status="manual_caption_required"
        API-->>Web: Prompt user to paste caption or upload screenshot
    else Content / Media Available
        Service->>Gemini: Single structured JSON extraction call
        Gemini-->>Service: Candidate places, restaurants, activities + source evidence
        Service->>Geo: Throttled 1 req/s lookup for lat/lon verification
        Geo-->>Service: Verified coordinates / OSM address
        Service-->>API: InspirationSource + pending InspirationFindings
        API-->>Web: Render Findings Card Queue with Confidence & Evidence
    end
    User->>Web: Click Approve / Save for Later / Reject
    Web->>API: PATCH /api/v1/inspirations/findings/{id}
    API-->>Web: Status updated ("approved" findings enter Trip Workflow)
```

---

## 6. Complete Trip Workspace & Trip Ripple Flow (`/trips/[id]`)

1. **Initial Workspace Load**:
   - Parallel fetches: `GET /api/v1/trips/{id}`, `GET /api/v1/trips/{id}/days` (triggers daily rolling weather refresh when cached weather is stale/`is_estimate=True`), `GET /api/v1/trips/{id}/budget`, `GET /api/v1/trips/{id}/accommodations`, `GET /api/v1/trips/{id}/transportation`, `GET /api/v1/inspirations?trip_id={id}`, and `GET /api/v1/trips/{id}/group`.
   - When planning is active (`runId` present), client opens authenticated SSE stream (`GET /api/v1/agents/runs/{runId}/stream`) displaying live progress cards from the 8 agents.
2. **Direct Manual Edits (Protected by Lock Flag)**:
   - Adding or editing an activity in the UI automatically sets `is_user_approved = true` (shown with a small Lock/Pinned badge) so future AI replans never overwrite the user's chosen plans.
   - Users can also toggle lock/unlock explicitly via `PATCH /api/v1/trips/{id}/days/{dayId}/activities/{actId}`.
3. **Triggering Trip Ripple (Dependency-Aware Selective Replanning)**:
   - **Scenario A (Select New Hotel)**: User clicks **"Choose This Stay"** on an `AccommodationOption` → `POST /api/v1/trips/{id}/accommodations/{optId}/select` → Backend invokes `ReplanningDependencyGraph` for `["accommodation_selection"]` → Only `Itinerary & Routing` (adjusting transit/start anchor around locked activities) and `Budget` (recalculating lodging + total breakdown) rerun. Weather & Flights are untouched (`0` wasted API calls).
   - **Scenario B (Change Dates)**: User updates trip dates via `PATCH /api/v1/trips/{id}` → UI shows a non-blocking banner *"Dates updated — Affected modules: Weather, Transport, Lodging, Itinerary, Budget. Replan now?"* → Confirming calls `POST /api/v1/agents/trips/{id}/replan`.
   - **Scenario C (Approve Inspiration POI)**: User clicks **"Add Approved Place to Trip"** → Triggers selective `Itinerary & Routing` + `Budget` ripple to slot the POI into the nearest-coordinate day without disturbing locked activities.
   - **Scenario D (Group Vote / Preference Change)**: Co-traveler votes down an unlocked activity → Organizer clicks **"Rebalance with Group Votes"** → `GroupCoordinationAgent` resolves consensus and `Itinerary & Routing` swaps only down-voted unlocked items.

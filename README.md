# Roamly — Personalized AI Travel Planning, Built on Real Constraints

<div align="center">

[![CI](https://github.com/srivastava0811/Roamly/actions/workflows/ci.yml/badge.svg)](https://github.com/srivastava0811/Roamly/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000.svg)](https://nextjs.org/)
[![Expo](https://img.shields.io/badge/Expo-52-000020.svg)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB.svg)](https://www.python.org/)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ECF8E.svg)](https://supabase.com/)

**Plan trips that feel like a vacation, not a spreadsheet.**  
*Budget-first itineraries grounded in live weather, verified coordinates, and your own travel inspiration.*

</div>

---

## Why Roamly?

Most AI trip planners generate confident fiction: made-up restaurant names, ungrounded driving hops, hallucinated prices, and generic stock photos. Roamly pairs expressive itinerary synthesis with strict deterministic engineering so every trip stays realistic, editable, and transparent.

| Pillar | How Roamly Implements It |
|---|---|
| **Deterministic Math & Budgets** | Financial totals, currency formatting, date ranges, and Haversine distances run deterministically in integer cents via `BudgetService` and `@roamly/shared-utils` — never inside an LLM. |
| **Fact vs. Estimate Provenance** | Live `Open-Meteo` forecasts (16-day horizon), seasonal baselines beyond 16 days, `OSM Nominatim` coordinates, live `OSRM` highway driving corridors, and explicitly badged stay/transit estimates with 1-click Google Flights, Google Hotels, and Google Maps deep links. |
| **Zero-Hallucination Imagery** | A 5-level location image resolver scores Wikimedia Commons candidates by name and coordinate proximity (`@roamly/shared-utils`) and falls back to bespoke category artwork on unverified stops instead of misleading city photos. |
| **OpenAPI Single Source of Truth** | FastAPI Pydantic v2 schemas drive `packages/api-client/openapi.json` and TypeScript contracts shared across Next.js web (`apps/web`) and Expo mobile (`apps/mobile`). |
| **Defense-in-Depth Security** | Zero AI or service keys ever touch client bundles; SSRF validation protects URL extraction; all 16 PostgreSQL `public` tables enforce Row-Level Security (`RLS`) with `anon`/`authenticated` PostgREST access revoked. |

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Applications"]
        web["Next.js 15 Web App (apps/web)"]
        mobile["Expo 52 Mobile App (apps/mobile)"]
    end

    subgraph Shared["Shared Packages"]
        client["Typed REST & SSE Client (@roamly/api-client)"]
        types["Domain Contracts (@roamly/shared-types)"]
        utils["Deterministic Utils & Image Scoring (@roamly/shared-utils)"]
        tokens["Design Tokens (@roamly/design-tokens)"]
    end

    subgraph Backend["FastAPI Platform (apps/api)"]
        api["Versioned REST & SSE Routers"]
        services["Services: Trips, Logistics, Budget, Explore & Inspiration"]
        guard["SSRF URL Validator & Auth JWT Verification"]
        workflow["Multi-Agent Grounding & Planning Workflow (Weather, Destination, Stays, Transit, Itinerary)"]
    end

    subgraph External["Providers & Persistence"]
        gemini["Google Gemini API"]
        meteo["Open-Meteo Forecasts"]
        nominatim["OSM Nominatim Geocoding"]
        osrm["OSRM Road Routing"]
        youtube["YouTube / Social Metadata & Media"]
        supaAuth["Supabase Auth (ES256/RS256/HS256)"]
        pg[("Supabase PostgreSQL (RLS Enabled)")]
    end

    web --> client
    mobile --> client
    web --> tokens
    web --> utils
    web --> osrm
    client --> types
    web --> supaAuth
    mobile --> supaAuth

    client --> api
    api --> guard
    guard --> services
    services --> workflow
    services --> pg
    workflow --> gemini
    services --> meteo
    services --> nominatim
    services --> youtube
```

---

## What Roamly Does Today

### 1. Visual Taste Onboarding & Destination Discovery
- **"This or That" Onboarding (`/onboarding`, `/settings/preferences`)**: A visual 7-step preference flow capturing travel pace, budget comfort tier, interests, stay/mobility preferences, dietary needs, and accessibility requirements (`user_preferences`).
- **Explore & Destination Guides (`/explore`, `/explore/[slug]`)**: Preference-scored curated destinations with daily cost breakdowns, 5-day `Open-Meteo` previews, and coordinate-pinned landmarks.
- **Saved Inspiration Hub (`/saved`)**: Manage bookmarked destinations alongside individual places saved from YouTube guides or uploads, with direct **Add to Trip** assignment.

### 2. YouTube, Link & Media Inspiration Extraction
- **Multi-Source Extraction (`/trips/new`, `/trips/[id]`)**: Paste a YouTube travel video URL, article link, timestamp notes, or upload a screenshot/photo/short MP4 clip (`image/jpeg`, `image/png`, `image/webp`, `video/mp4`).
- **User-Approved Weaving**: Extracted spots are geo-verified via `Nominatim` and presented as an interactive checklist. Checked places are woven into a balanced full-day itinerary alongside local dining and rest breaks (`relaxation`).
- **Session Isolation**: Video extraction in the trip creation wizard is scoped strictly per trip session (`sessionSourceIds`), so new trips start clean without surfacing previous videos.

### 3. Multi-Agent Grounding, Guided Wizard & 6-Tab Trip Workspace
- **Tap-First Trip Creation (`/trips/new`)**: Choose origin hub, curated or custom destination, arrival travel mode (`Flying`, `Driving`, `Train / Rail`, `Bus / Coach`, or `Flexible`), flexible/exact dates, travelers and child age groups, target budget, style tags, and optional inspiration links.
- **Live Traveler Progress (`PlanningProgress`)**: Streams authenticated Server-Sent Events (`GET /api/v1/agents/runs/{id}/stream`) across the 5 planning milestones (`WeatherAgent`, `DestinationAgent`, `AccommodationAgent`, `TransportationAgent`, and itinerary/budget persistence) with recoverable retry handling.
- **Trip Workspace Command Center (`/trips/[id]`)** *(compact overview header strip + silent tab-focus state preservation)*:
  - **Travel**: Split into **Getting There & Back** (`arrival_departure` round-trip flight, rail, coach, or road-trip options with interactive `DrivingRouteMap` OSRM highway corridor, distance & drive time) and **Getting Around Locally** (`local_transit` pass/mobility options + local transit guide), with independent selection and live fare/route links.
  - **Stays**: Budget-calibrated accommodation tiers (`Budget`, `Mid-Range`, `Boutique / Luxury`) with nightly and total stay math, neighborhood context, persisted selection, and 1-click Google Hotels search links.
  - **Itinerary**: Day filter pills, inline day theme editing, activity CRUD, **Pin/Lock toggles (`is_user_approved`)**, stop reordering (`order_index`), and a sticky desktop **Route Map** (`TripMapPanel` with OpenStreetMap embed, click-to-focus pins, and Haversine hop distances) plus a mobile map drawer.
  - **Packing**: Dedicated `localStorage`-persisted packing checklist seeded from weather clothing recommendations with custom item tracking.
  - **Inspiration**: Source accordions, day assignment dropdowns, **"Save"** for `/saved`, and batch add/remove actions synced silently in place.
  - **Budget**: Holistic trip budget breakdown (`LogisticsService` + `BudgetService`) rolling up selected stays, arrival/departure transit, local mobility, and daily activities against target budget alongside daily weather cards.

### 4. Editorial Design System, Dark Mode & Account Security
- **Warm Editorial & Zero-FOUC Dark Mode**: Crafted with `Fraunces` display typography, `Plus Jakarta Sans` UI text, selective glassmorphism (`.glass-nav`, `.glass-float`, `.glass-dark`), and a persistent `Light` / `Dark` / `System` theme switcher in the navbar, account menu, and `/settings`.
- **Self-Service Password Recovery**: Complete `"Forgot password?"` flow (`/login?mode=forgot` → `/reset-password`), global `PASSWORD_RECOVERY` redirect listener in `AppShell`, and in-app password updates on `/settings`.
- **PostgreSQL Row-Level Security (`RLS`)**: Alembic migration `e5f6a7b8c9d0` enables RLS across all 16 `public` tables and revokes direct `anon` and `authenticated` PostgREST table privileges.

---

## Monorepo Layout & Web Routes

| Workspace | Stack | Role |
|---|---|---|
| `apps/api` | Python 3.11+, FastAPI, SQLAlchemy 2, Alembic | REST & SSE API, JWT verification, LangGraph workflows, providers, PostgreSQL/SQLite persistence |
| `apps/web` | Next.js 15 App Router, React 18, Tailwind CSS | Editorial web app, dark mode, onboarding, discovery, wizard, map & trip workspace |
| `apps/mobile` | React Native, Expo Router 52 | Mobile client scaffold consuming shared types, tokens & API client *(full parity in M8)* |
| `packages/api-client` | TypeScript (`RoamlyApiClient`) | Typed HTTP + SSE client synchronized from `packages/api-client/openapi.json` |
| `packages/shared-types` | TypeScript | Canonical cross-platform schemas, domain models & enums |
| `packages/shared-utils` | TypeScript, Vitest | Integer-cent money helpers, date math, Haversine distance & image candidate scoring |
| `packages/design-tokens` | TypeScript | Light/dark palettes, typography, spacing, and glass tokens shared across web & mobile |

<details>
<summary><strong>Web App Route Map (apps/web)</strong></summary>

| Route | Purpose |
|---|---|
| `/` | Editorial landing page & curated city showcase |
| `/login` | Sign in, create account, and `"Forgot password?"` email recovery |
| `/reset-password` | Recovery link verification & new password setup |
| `/onboarding` | 7-step visual "This or That" taste profile builder |
| `/dashboard` | Personal home hub spotlighting active trips, matched destinations & saved bookmarks |
| `/explore` | Filterable destination directory with sticky glass filter bar & preference matching |
| `/explore/[slug]` | Destination guide with daily budget baseline, 5-day weather outlook & verified landmarks |
| `/trips` | Full trips library with search, status filters, sorting & delete confirmation |
| `/trips/new` | 5-step guided trip creation wizard with live SSE launch progress |
| `/trips/[id]` | 6-tab Trip Workspace (`Travel`, `Stays`, `Itinerary` + Map, `Packing`, `Inspiration`, `Budget`) |
| `/saved` | Saved destinations & saved places with direct trip assignment |
| `/settings` | Account details, Light/Dark/System appearance selector & password update |
| `/settings/preferences` | Editable default travel preferences |

</details>

---

## Quickstart (Local Development)

### Prerequisites
- **Node.js** `>= 20.0.0`
- **pnpm** `>= 9.0.0`
- **Python** `>= 3.11`

### 1. Install Dependencies

```bash
# Install Node workspace dependencies
pnpm install

# Create Python virtual environment for FastAPI
python -m venv apps/api/.venv
```

Activate the virtual environment and install backend dependencies:

```powershell
# Windows PowerShell
.\apps\api\.venv\Scripts\Activate.ps1
pip install -r apps/api/requirements.txt
```

```bash
# macOS / Linux
source apps/api/.venv/bin/activate
pip install -r apps/api/requirements.txt
```

### 2. Configure Environment Variables

Copy the example templates and populate your Supabase and Gemini credentials:

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

> **Security rule**: Keep `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `DATABASE_URL` strictly server-side in `apps/api/.env`. Never expose secrets via `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`.

### 3. Apply Database Migrations

```bash
cd apps/api
alembic upgrade head
```

### 4. Start the Development Servers

```bash
# Terminal 1 — FastAPI Backend (http://localhost:8000, Swagger UI at /docs)
cd apps/api
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2 — Next.js Web App (http://localhost:3000)
pnpm --filter @roamly/web dev

# Optional Terminal 3 — Expo Mobile App
pnpm --filter @roamly/mobile start
```

Or launch workspace dev processes together via Turborepo:

```bash
pnpm dev
```

---

## Verification & Quality Gates

| Check | Command | Latest Verified Scope |
|---|---|---|
| **Backend API Tests** | `$env:PYTHONPATH="apps/api"; .\apps\api\.venv\Scripts\python -m pytest apps/api/tests -v` *(or `PYTHONPATH=apps/api pytest apps/api/tests -v`)* | `57` passing tests (`pytest`, `httpx`, `aiosqlite`) |
| **Shared Utils Unit Tests** | `pnpm --filter @roamly/shared-utils test` | `13` passing tests across 3 suites (`Vitest`) |
| **Monorepo Typecheck** | `pnpm run typecheck` | `10/10` Turborepo tasks (`api-client`, `design-tokens`, `shared-types`, `shared-utils`, `mobile`, `web`) |
| **Web Production Build** | `pnpm --filter @roamly/web build` | Clean Next.js 15 build across `13` routes |
| **OpenAPI Contract Sync** | `pnpm run generate:client` | Regenerates `packages/api-client/openapi.json` (`35` endpoints) from FastAPI |

---

## Roadmap & Engineering Docs

| Milestone | Scope | Status |
|---|---|---|
| **M1** | User Profile, JWT Auth & "This or That" Onboarding Preferences | **Completed** |
| **M2** | Extended Trip/Activity Contracts, Nominatim Cache/Throttle & Option Wizard | **Completed** |
| **M3** | Explore Destinations Experience & Saved Bookmarks (`/explore`, `/saved`) | **Completed** |
| **M4** | AI Inspiration Analysis (YouTube, Social/Guide Links, Media Uploads & Selective Weaving) | **Completed** |
| **Design & Hardening** | Editorial UI/UX Redesign, 5-Level Location Imagery, Live SSE Progress, Route Map, Dark Mode, Password Recovery & PostgreSQL RLS | **Completed** |
| **M5** | Full Multi-Agent Grounding Pipeline, 6-Tab Workspace (`Travel`, `Stays`, `Packing`) & Holistic Logistics Rollups | **Completed** |
| **M6** | Trip Ripple Selective Replanning & Vector Map Upgrades | Planned |
| **M7** | Group Coordination, Multi-Traveler Preferences & Voting | Planned |
| **M8** | Expo Mobile Parity & Production Deployment Hardening | Planned |

### Architecture & Product Documentation
- [AGENTS.md](./AGENTS.md) — Multi-agent collaboration boundaries, coding standards & contract workflow
- [docs/PRODUCT_REQUIREMENTS.md](./docs/PRODUCT_REQUIREMENTS.md) — End-to-end product specification
- [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) — System architecture & boundary overview
- [docs/DATA_MODELS.md](./docs/DATA_MODELS.md) & [docs/API_CONTRACTS.md](./docs/API_CONTRACTS.md) — Domain schemas & API contracts
- [docs/INSPIRATION_ARCHITECTURE.md](./docs/INSPIRATION_ARCHITECTURE.md) — URL/media extraction pipeline & SSRF safeguards
- [docs/AGENT_INTEGRATION_PLAN.md](./docs/AGENT_INTEGRATION_PLAN.md) — 8-agent orchestration & selective replanning design
- [docs/IMPLEMENTATION_ROADMAP.md](./docs/IMPLEMENTATION_ROADMAP.md) & [docs/GAP_ANALYSIS.md](./docs/GAP_ANALYSIS.md) — Milestone sequence & audit notes
- [docs/COST_BUDGET.md](./docs/COST_BUDGET.md) — `$40–$60` lifetime budget ceiling, token accounting & API limits

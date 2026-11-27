# Roamly — Budget-First AI Travel Planning Platform

<div align="center">

[![CI](https://github.com/srivastava0811/Roamly/actions/workflows/ci.yml/badge.svg)](https://github.com/srivastava0811/Roamly/actions/workflows/ci.yml)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688.svg)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-15-000000.svg)](https://nextjs.org/)
[![Expo](https://img.shields.io/badge/Expo-52-000020.svg)](https://expo.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6.svg)](https://www.typescriptlang.org/)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB.svg)](https://www.python.org/)

**Cross-platform travel planning powered by deterministic budgeting, real-world geographic and weather grounding, and coordinated AI agents.**  
*Target Release Milestone: December 15, 2026*

</div>

---

## Overview

Roamly replaces fragmented spreadsheets and hallucination-prone travel chatbots with a unified web and mobile planning platform engineered around strict reliability and cost discipline:

- **OpenAPI as Single Source of Truth**: FastAPI schemas (`apps/api/app/schemas`) drive generated TypeScript contracts across Next.js web and Expo mobile.
- **Deterministic Financial & Temporal Logic**: All budget allocations and category rollups run in integer-cent arithmetic (`BudgetService` & `@roamly/shared-utils`) verified with SHA-256 checksums—never by an LLM.
- **Fact vs. Estimate Transparency**: Live Open-Meteo weather (`16`-day window), OpenStreetMap Nominatim coordinates/POIs, deterministic estimates (`>16`-day seasonal placeholders), and AI-synthesized itinerary suggestions are tracked with explicit provenance.
- **Strictly 8 Logical Agents**: `Orchestrator`, `Destination Discovery`, `Transportation & Mobility`, `Accommodation`, `Itinerary & Routing`, `Budget`, `Weather & Wardrobe`, and `Group Coordination` (with Inspiration Analysis designed as a reusable domain service).
- **Zero Client Secrets & $40–$60 Budget Ceiling**: All AI keys (`GEMINI_API_KEY`) and service credentials stay server-side; infrastructure targets `$0/month` recurring free-tier services.

---

## Current Capabilities (Milestones 1 & 2)

- **Supabase Auth & First-Time "This or That" Onboarding (`/login`, `/onboarding`, `/settings/preferences`)**
  - Cryptographic JWT verification (`ES256`/`RS256` JWKS and `HS256`) with automatic user provisioning and per-user resource isolation.
  - Skippable visual "This or That" preference questionnaire persisting travel styles, interests, preferred activities, accommodation/transport styles, dietary needs, travel pace, budget comfort tier, and optional accessibility needs to PostgreSQL (`user_preferences`).
  - Saved preferences automatically merge into AI trip planning and remain editable at `/settings/preferences`.

- **Option-Based Create Trip Wizard & Visual Dashboard (`/dashboard`, `/trips/new`)**
  - Tap-first multi-step trip builder requiring minimal typing: curated photo destination cards (plus optional custom city lookup), departure hubs, seasonal or exact dates, party size & children age-group presets, budget comfort tiers, and pre-filled mobility/stay tags.
  - Visual dashboard trip cards displaying destination imagery, origin-to-destination routes, dates, party/children counts, budget caps, and planning status.

- **AI Itinerary Workspace & Real External Providers (`/trips/[id]`)**
  - Single-pass structured JSON itinerary generation via `gemini-3.1-flash-lite` (with automatic multi-model failover and deterministic fallback).
  - OpenStreetMap Nominatim geocoding and POI grounding protected by a `1 req/sec` rate limiter and `24h` in-memory TTL cache.
  - Open-Meteo `16`-day live weather forecasts with explicit `"Estimate (Live accurate data not available yet)"` entries beyond 16 days and automatic daily rolling refresh.
  - Curated destination hero banners and category-matched activity photography, manual day/activity CRUD, real-time budget breakdown updates, and **Activity Pin/Lock toggles (`is_user_approved`)** to protect user choices during future selective replanning.

---

## Monorepo Architecture

| Workspace | Stack | Purpose |
|---|---|---|
| `apps/api` | Python 3.11+, FastAPI, SQLAlchemy 2, Alembic | REST & SSE API, Auth JWT verification, agents, providers, PostgreSQL/SQLite persistence |
| `apps/web` | Next.js 15 App Router, Tailwind CSS | Web dashboard, "This or That" onboarding, option-based wizard, trip workspace |
| `apps/mobile` | React Native, Expo Router 52 | Mobile client scaffold consuming shared types & API client *(full parity in M8)* |
| `packages/api-client` | TypeScript (`RoamlyApiClient`) | Typed HTTP/SSE client synced from `packages/api-client/openapi.json` |
| `packages/shared-types` | TypeScript | Canonical cross-platform domain interfaces & enums |
| `packages/shared-utils` | TypeScript, Vitest | Integer-cent money formatting, date range & Haversine geo helpers |
| `packages/design-tokens` | TypeScript | Shared Emerald/Neutral color palettes, spacing, and typography tokens |

---

## Local Development Setup

### Prerequisites
- **Node.js** `>= 20.0.0`
- **pnpm** `>= 9.0.0`
- **Python** `>= 3.11`

### 1. Install Dependencies
```bash
# Node workspaces
pnpm install

# Python backend virtual environment
python -m venv apps/api/.venv

# Activate (Windows PowerShell)
.\apps\api\.venv\Scripts\Activate.ps1
# Or Linux/macOS: source apps/api/.venv/bin/activate

# Install Python packages
pip install -r apps/api/requirements.txt
```

### 2. Configure Environment Variables
Copy the `.env.example` templates and fill in your Supabase & Gemini credentials (keep `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` strictly in `apps/api/.env`—never expose them via `NEXT_PUBLIC_*` or `EXPO_PUBLIC_*`):

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
```

### 3. Apply Database Migrations
```bash
cd apps/api
.\.venv\Scripts\alembic upgrade head
```

### 4. Run the Services
```bash
# Terminal 1 — FastAPI Backend (http://localhost:8000, Swagger at /docs)
cd apps/api
.\.venv\Scripts\uvicorn app.main:app --reload --host 0.0.0.0 --port 8000

# Terminal 2 — Next.js Web App (http://localhost:3000)
pnpm --filter @roamly/web dev

# Optional Terminal 3 — Expo Mobile Dev Server
pnpm --filter @roamly/mobile start
```

Or run workspace dev tasks together via Turborepo:
```bash
pnpm dev
```

---

## Testing & Contract Synchronization

| Check | Command | Scope |
|---|---|---|
| **Backend API Tests** | `$env:PYTHONPATH="apps/api"; .\apps\api\.venv\Scripts\python -m pytest apps/api/tests -v` | `pytest`, `httpx`, `aiosqlite` (`42` tests) |
| **Shared Utils Tests** | `pnpm --filter @roamly/shared-utils test` | `Vitest` (`7` tests) |
| **Monorepo Typecheck** | `pnpm run typecheck` | All 6 TypeScript packages (`10` Turbo tasks) |
| **Web Production Build** | `pnpm --filter @roamly/web build` | Next.js 15 production build |
| **OpenAPI Schema Sync** | `pnpm run generate:client` | Exports `packages/api-client/openapi.json` from FastAPI |

---

## Roadmap & Documentation

| Milestone | Scope | Status |
|---|---|---|
| **M1** | User Profile & "This or That" Onboarding Preferences | Completed |
| **M2** | Extended Trip/Activity Contracts, Nominatim Cache/Throttle & Option Wizard | Completed |
| **M3** | Explore Destinations Experience & Saved Destinations (`/explore`) | Completed |
| **M4** | AI Inspiration Analysis Service (YouTube, Blogs, Social Metadata & Uploads) | Next |
| **M5** | Full 8-Agent Grounding & Live SSE Progress UI | Planned |
| **M6** | Trip Ripple Selective Replanning & Interactive MapLibre Workspace | Planned |
| **M7** | Group Coordination, Multi-Traveler Preferences & Voting | Planned |
| **M8** | Expo Mobile Parity & Production Hardening | Planned |

### Engineering Docs
- [AGENTS.md](./AGENTS.md) — Multi-agent collaboration & security rules
- [docs/PRODUCT_REQUIREMENTS.md](./docs/PRODUCT_REQUIREMENTS.md) — End-to-end product specification
- [docs/GAP_ANALYSIS.md](./docs/GAP_ANALYSIS.md) — Verified codebase audit vs. product vision
- [docs/USER_FLOWS.md](./docs/USER_FLOWS.md) — User journeys & state diagrams
- [docs/INSPIRATION_ARCHITECTURE.md](./docs/INSPIRATION_ARCHITECTURE.md) — URL/media inspiration extraction pipeline & SSRF controls
- [docs/AGENT_INTEGRATION_PLAN.md](./docs/AGENT_INTEGRATION_PLAN.md) — 8-agent orchestration & Trip Ripple replanning design
- [docs/IMPLEMENTATION_ROADMAP.md](./docs/IMPLEMENTATION_ROADMAP.md) — Vertical-slice milestone sequence
- [docs/COST_BUDGET.md](./docs/COST_BUDGET.md) — `$40–$60` lifetime budget ceiling, token tracking & API terms

# Project Cost Budget & Financial Ceiling

> **Absolute Financial Ceiling**: **$40–$60 TOTAL lifetime project budget** (NOT monthly).
> **Operating Target**: **$0.00 / month recurring infrastructure cost** during development and pre-launch.
> **Approval Policy**: Automatic pay-as-you-go billing or provisioning paid cloud tiers is strictly prohibited without explicit written authorization.

---

## 1. Budget Allocation Breakdown ($40–$60 Total Ceiling)

| Component | Provider / Tier | Projected Spend | Hard Ceiling | Notes |
|---|---|---|---|---|
| **Database, Auth & Media Storage** | Supabase Free Tier | $0.00 | $0.00 | 500 MB PostgreSQL, 50,000 MAU, 1 GB File Storage (`inspiration-uploads`), 2 projects free. |
| **Web Hosting (`apps/web`)** | Vercel Hobby Free Tier | $0.00 | $0.00 | Free for Next.js App Router deployment (`100 GB` bandwidth). |
| **Backend API Hosting (`apps/api`)** | Render / Railway / Fly Free or Hobby Credits | $0.00 | $12.00 | Local Docker/Uvicorn for dev; optional hobby buffer only if needed for December 15 launch. |
| **AI Inference (`gemini-3.1-flash-lite`)** | Google AI Studio Free Tier + Controlled Buffer | $0.00 | $20.00 | Primary inference on free tier; paid reserve strictly capped by app-level monthly circuit breaker (`$10.00/mo` max). |
| **Domain Name (Optional)** | Cloudflare Registrar | $10.44 | $12.00 | Standard `.com` / `.app` at-cost annual registration for Dec 15 launch milestone. |
| **Mobile App Testing / Builds** | Expo EAS Free Tier | $0.00 | $0.00 | 30 free cloud builds/month on Expo Free Plan; local Expo Go dev. |
| **Contingency Reserve** | Unforeseen Dev Tools / Domain Buffer | $0.00 | $16.00 | Held unallocated. |
| **TOTAL** | | **$10.44** | **$60.00 MAX** | Strictly bounded inside the **$40–$60 total** budget. |

---

## 2. AI Token Cost Model & `gemini-3.1-flash-lite` Strategy

### Why `gemini-3.1-flash-lite` Is the Default (`apps/api/app/core/config.py`)
- Verified active and fast (`~1.14s` JSON response in live verification) via [llm.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/core/llm.py), with automatic failover to `gemini-3-flash-preview` and `gemini-3.5-flash-lite`, plus a $0.00 `deterministic-fallback`.
- Keeps AI inference on free tier during development/beta and extremely low cost even if billed at pay-as-you-go rates (~`$0.075` / 1M input tokens, ~`$0.30` / 1M output tokens baseline for Flash-Lite class models — *verify exact AI Studio pricing before enabling billing*).

### Estimated Token & USD Consumption per Workflow
*(Even on paid API pricing, assuming worst-case rates above; Free Tier = `$0.00`)*:

| Operation | Agents / Services Invoked | Avg Input Tokens | Avg Output Tokens | Est. Paid Cost / Op | Frequency Control |
|---|---|---|---|---|---|
| **Full Trip Plan Generation (3–7 days)** | `ItineraryPlannerAgent` (1 JSON call) + optional `DestinationDiscovery` | ~2,500 | ~1,800 | ~$0.00073 | 10 / user / day |
| **Selective Trip Ripple Replan** | `ItineraryPlannerAgent` (partial prompt) + deterministic `Budget` / `Weather` / `Lodging` | ~1,800 | ~1,000 | ~$0.00044 | Counted in trip plan quota |
| **URL / Blog Inspiration Analysis** | `InspirationAnalysisService` (metadata/text-first `gemini-3.1-flash-lite`) | ~3,000 | ~800 | ~$0.00047 | **15 / user / day** (cache hits = 0) |
| **Multimodal Image Upload Analysis** | `InspirationAnalysisService` (`image/jpeg`/`png` inline) | ~4,500 | ~800 | ~$0.00058 | **5 / user / day** |
| **Short Video Upload Analysis** | Sampled keyframes (`<=4` frames) + caption | ~8,000 | ~1,000 | ~$0.00090 | **Shared inside 5 / user / day media quota** |
| **Weather / Budget / Group Consensus** | Deterministic Python + Open-Meteo / Integer Math | 0 | 0 | **$0.00000** | Unlimited (cached) |

- **Scale Headroom**: At 1,000 full trips + 2,000 URL inspiration analyses + 500 image uploads outside the free tier, total AI token expenditure would be **~$1.96**, preserving >95% of the project budget.

---

## 3. Mandatory Token Tracking, Caching & Quota Controls

To guarantee cost safety across Milestones 4–8:

1. **Telemetry Persistence**:
   - Capture Gemini's `usageMetadata` (`promptTokenCount`, `candidatesTokenCount`, `totalTokenCount`) in `GeminiClient` and persist `prompt_tokens`, `completion_tokens`, `model_identifier`, and `estimated_cost_usd` onto `AgentRun` (`apps/api/app/models/agent.py`) and `InspirationSource`.
2. **Content-Hash Deduplication Cache (Zero Duplicate Token Spend)**:
   - Compute SHA-256 `content_hash` on normalized URLs, stripped article text, or uploaded media bytes.
   - Repeated analysis of the same viral YouTube video or blog post serves cached `InspirationSource` + verified `InspirationFinding` records at **$0.00 Gemini cost** and **$0.00 Nominatim calls**.
3. **Per-User Daily Quotas (Enforced Server-Side via `AiUsageLedger` / DB Count)**:
   - Max **10 AI Trip Plan / Replan LLM runs** per user per UTC day.
   - Max **15 URL/Text Inspiration Analyses** per user per UTC day.
   - Max **5 Multimodal Image/Video Upload Analyses** per user per UTC day.
   - Exceeding quota returns HTTP `429 Too Many Requests` with clear reset timestamp; deterministic edits, budget math, and weather updates remain unrestricted.
4. **Global Spend Circuit Breaker**:
   - Track rolling 30-day `estimated_cost_usd` across `AgentRun` + `InspirationSource`.
   - If rolling estimated spend reaches `$10.00`, `GeminiClient` automatically switches to `deterministic-fallback` (`$0.00`) and emits a warning log until manually reset by an administrator.
5. **Metadata-First Before Multimodal**:
   - YouTube uses oEmbed + description + chapters + public captions first (text tokens only). Reserve multimodal frame/image tokens strictly for direct user-uploaded images/videos.

---

## 4. Third-Party API Terms, Rate Limits & Commercial-Use Verification

| Provider | Cost | Technical Rate Limit | Attribution / Usage Restrictions Requiring Verification Before Public Launch |
|---|---|---|---|
| **OpenStreetMap Nominatim** | $0.00 | **Max 1 req/sec global limit**; valid custom `User-Agent` required ([nominatim.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/places/nominatim.py)). | **Usage Policy Restriction**: Public Nominatim (`nominatim.openstreetmap.org`) forbids high-volume live typeahead autocomplete as user types and prohibits bulk scraping without caching. **Action Required**: Add backend 1 req/sec `asyncio.Lock` + DB geocode cache + `350ms` frontend debounce immediately; before heavy commercial scale, deploy self-hosted Photon/Nominatim or switch to OpenCage/LocationIQ free tier (`2,500–5,000 req/day`). **ODbL OpenStreetMap attribution mandatory.** |
| **Open-Meteo** | $0.00 (Non-commercial) | **10,000 calls/day** free tier without API key ([open_meteo.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/weather/open_meteo.py)). | **Commercial License Restriction**: Open-Meteo's free API endpoint is **non-commercial only**. If Roamly launches paid subscriptions or ad-monetized commercial traffic after Dec 15, 2026, you must verify Open-Meteo commercial pricing (`~$29/mo` or self-host open-source Open-Meteo Docker / switch to NOAA/Met.no free commercial-friendly endpoints). Currently compliant for pre-launch/non-commercial dev. |
| **MapLibre GL JS + Tile Server** | $0.00 | Varies by public tile mirror (e.g., `demotiles.maplibre.org` demo only; OpenFreeMap / OSM tiles fair-use). | **Important**: `demotiles.maplibre.org` ([maps/mock.py](file:///c:/Shubh/Hackathons/Roamly/apps/api/app/providers/maps/mock.py)) is for development demos only and not an SLA production tile host. Use **OpenFreeMap** or **Protomaps** (static PMTiles on free CDN / Cloudflare R2 free 10 GB) with required OSM/OpenFreeMap attribution before launch. |
| **OSRM Public Demo Server** | $0.00 | Best-effort fair use; no SLA (`router.project-osrm.org`). | Demo server is not intended for production SLA traffic; cache route polylines per `(trip_id, day_number, coordinates_hash)` and fall back to deterministic Haversine estimate (`packages/shared-utils/src/geo.ts`). |
| **YouTube / TikTok / Instagram** | $0.00 | Standard public oEmbed limits; IG login-gated. | Must strictly honor platform Terms of Service: use public oEmbed/OpenGraph metadata only; never store unauthorized copies of video files; never circumvent auth walls or CAPTCHAs. |
| **Flights & Lodging Providers** | $0.00 (Mock / Deep-link) | N/A | **Do not enable paid GDS APIs** (Sabre, Travelport, Google Hotels/Flights Partner). All flight & lodging cards under $40–$60 budget use deterministic/fixture estimates paired with outbound deep links and explicit `ESTIMATE / SIMULATED FIXTURE` badges. |
| **Wikimedia Commons / Unsplash API** | $0.00 | Unsplash Demo: 50 req/hr; Production (free upon app review): 5,000 req/hr. | Requires hotlinking image URLs per Unsplash guidelines and rendering visible photographer/license attribution on every destination/activity photo card. |

---

## 5. Strict Prohibitions & Expenditure Log

### Strict Prohibitions
1. **NO** Google Maps Platform / Google Places API pay-as-you-go billing.
2. **NO** Paid vector DB cloud services (use Supabase `pgvector` if needed — `$0`).
3. **NO** Paid Redis Cloud or managed Kafka (use Python in-memory TTL + PostgreSQL caches + asyncio SSE queues).
4. **NO** Live fabricated airline fares, hotel room rates, or fake "trending" metrics.

### Expenditure Audit Log
| Date | Item Description | Amount | Status | Cumulative Spend / $60 Cap |
|---|---|---|---|---|
| Baseline | Core Infrastructure (Supabase/Vercel/Open-Meteo/Nominatim/Gemini Free Tier) | $0.00 | Active | $0.00 / $60.00 |
| *Pending Approval* | Custom Domain Registration (Dec 15 milestone) | ~$10.44 | Unpurchased | $10.44 / $60.00 |
| *Pending Approval* | Optional Backend Hobby Compute Buffer (if needed at launch) | $0.00–$12.00 | Unpurchased | <= $22.44 / $60.00 |

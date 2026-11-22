# Roamly — AI Inspiration Analysis Service Architecture

> **Architectural Rule**: Inspiration Analysis MUST be implemented as a reusable backend domain service (`InspirationAnalysisService` at `apps/api/app/services/inspiration_service.py`), **NOT** as a 9th autonomous agent.
> **Cost & Security Rules**: Metadata-first extraction (`gemini-3.1-flash-lite`), content-hash deduplication cache, strict SSRF network guards, explicit provenance/uncertainty metadata, and **zero bypass of login walls, CAPTCHAs, or platform terms of service**.

---

## 1. Architectural Positioning & Responsibilities

`InspirationAnalysisService` bridges unstructured user travel inspiration (links and uploaded media) with Roamly's structured geographic models:

1. **Receives** a URL or authorized user media upload (optionally associated with a `trip_id`).
2. **Validates** input safety (SSRF/DNS/MIME/size checks) and checks user daily quota.
3. **Checks Deduplication Cache** (normalized URL / SHA-256 file hash) so identical sources are never re-processed redundantly.
4. **Extracts Content Metadata-First** via platform-appropriate adapters (`apps/api/app/providers/inspiration/`).
5. **Synthesizes Structured Candidate Entities** via a single `gemini-3.1-flash-lite` structured JSON call (`places`, `restaurants`, `landmarks`, `activities`, `neighborhoods`, `interest_tags`, plus `evidence_quote` and `confidence`).
6. **Geographically Verifies** candidate places against `NominatimPlacesProvider` (throttled 1 req/s + cached) to attach verified `latitude`, `longitude`, `osm_place_id`, and canonical address.
7. **Persists** `InspirationSource` + `InspirationFinding` rows in `pending` state.
8. **Exposes** findings to the User Approval Queue (`Approve`, `Save for Later`, `Reject`) before `DestinationDiscoveryAgent` or `ItineraryPlannerAgent` can consume approved findings.

---

## 2. Source Adapters & Platform Extraction Matrix

Located in `apps/api/app/providers/inspiration/`:

| Platform / Input | Adapter Class | Permitted Extraction Strategy | What Must NOT Be Done | Fallback Behavior on Limit / Block |
|---|---|---|---|---|
| **YouTube** (`youtube.com`, `youtu.be`) | `YouTubeInspirationAdapter` | 1. Public YouTube oEmbed JSON (`https://www.youtube.com/oembed?format=json`) for title/author/thumbnail.<br>2. Fetch public watch-page meta description / title / chapter timestamps (`02:14 Senso-ji Temple`) & public timedtext captions when exposed without auth. | Do NOT download full MP4 video streams (`yt-dlp` bulk ripping) by default, to preserve bandwidth, storage, and quota. | If captions are disabled/unavailable, classify strictly from title + description + chapter list and set `extraction_mode="metadata_only"` (`uncertainty="No transcript available; extracted from description/chapters"`). |
| **Travel Blogs & Articles** (`https://...`) | `ArticleInspirationAdapter` | SSRF-safe `httpx` GET returning `text/html` (`<= 2 MB`), extracting `<title>`, OpenGraph meta tags, JSON-LD `Article`/`Place` schema if present, and main readable body text stripped via HTML parser (truncated to 12,000 chars). | Do NOT follow JavaScript paywall workarounds, headless browser stealth plugins, or anti-bot/CAPTCHA solvers. | If HTTP 403/429/CAPTCHA or login wall encountered, mark `status="blocked_by_source"` with clear message asking user to paste excerpt text directly. |
| **Instagram** (`instagram.com`) | `SocialOEmbedInspirationAdapter` | 1. Extract public OpenGraph metadata or official oEmbed endpoint when accessible without cookies.<br>2. Accept **optional user-pasted caption text** or **user-uploaded screenshot** alongside the URL. | Never scrape behind Instagram login walls, use session cookies, or download Reels video binaries via unofficial scrapers. | Because unauthenticated IG fetches frequently return login walls (`302 /accounts/login`), immediately return `status="manual_input_required"` + UI prompt allowing the user to paste the post caption or attach a screenshot. |
| **TikTok** (`tiktok.com`) | `SocialOEmbedInspirationAdapter` | 1. Query TikTok official public oEmbed (`https://www.tiktok.com/oembed?url=...`) which returns `title` (caption), `author_name`, and `thumbnail_url` cleanly.<br>2. Combine caption text + optional user notes. | Never run automated browser bypasses or watermark-removing downloaders. | If oEmbed fails or caption contains no place names, return `status="partial_metadata_only"` and let user supply text/screenshot or annotate findings manually. |
| **Authorized User Uploads** (Images & Short Videos) | `UploadedMediaInspirationAdapter` | User uploads authorized personal photos/screenshots (`image/jpeg`, `image/png`, `image/webp` `<= 5 MB`) or short clips (`video/mp4` `<= 15 MB` / `<= 30s`) to private Supabase Storage bucket `inspiration-uploads`.<br>Images pass directly to `gemini-3.1-flash-lite` inline base64 multimodal input; short videos extract <=4 evenly spaced keyframes or upload only when text/frames warrant multimodal tokens. | Never ingest unverified files without magic-byte MIME validation; never expose raw uploaded files publicly across accounts. | On multimodal quota exhausted or oversized clip, return clear HTTP 413/429 guidance prompting for a screenshot or text description. |
| **Raw Pasted Notes / Excerpts** | `TextSnippetAdapter` | User pastes blog excerpt, Reddit comment, or social caption directly (`<= 10,000` chars). | N/A (Zero external network fetch needed). | Highest reliability fallback (`extraction_mode="user_text"`). |

---

## 3. URL Validation & SSRF Security Controls (`apps/api/app/core/url_validator.py`)

Every URL supplied to `/api/v1/inspirations/analyze` passes through `validate_safe_external_url(url)` **before** any outbound `httpx` socket opens and **on every redirect hop** (max 3 redirects):

1. **Scheme Allowlist**: Strictly `https://` only (`http://` allowed only if upgraded or optionally blocked in production; `file://`, `ftp://`, `gopher://`, `data:` strictly rejected with HTTP 400).
2. **Hostname & DNS Resolution Check**:
   - Resolve hostname via `socket.getaddrinfo`.
   - Reject every resolved IP matching `ip.is_private`, `ip.is_loopback`, `ip.is_link_local` (blocks AWS/GCP metadata `169.254.169.254`), `ip.is_multicast`, or `ip.is_reserved`.
   - Pin validated IP / disable automatic cross-host redirects (`follow_redirects=False` loop validating each `Location` header manually).
3. **Request Resource Caps**:
   - Connect timeout `3.0s`, read timeout `7.0s`.
   - Stream response body and abort immediately if bytes read exceed `2,097,152` bytes (2 MB) for HTML/JSON.
   - Verify `Content-Type` header matches allowed text/JSON/image types before parsing.

---

## 4. Metadata-First Extraction & Geographic Verification Pipeline

```mermaid
flowchart TD
    In["Input: URL + optional user_caption OR uploaded file"] --> Q["1. Check Per-User Daily Quota"]
    Q --> V["2. Validate SSRF / File MIME & Size"]
    V --> C{"3. URL / Content SHA-256 Cache Hit?"}
    C -- Hit --> Ret["Return cached InspirationSource + copy findings"]
    C -- Miss --> Adapt["4. Run Source Adapter (Metadata / Caption / Multimodal)"]
    Adapt --> Blocked{"Blocked or empty metadata?"}
    Blocked -- Yes --> Partial["Persist status=manual_input_required + Ask User Caption/Screenshot"]
    Blocked -- No --> LLM["5. Single Gemini 3.1 Flash Lite Structured JSON Extraction"]
    LLM --> Geo["6. Verify Place Entities via Nominatim (1 req/s lock + DB Cache)"]
    Geo --> Save["7. Persist InspirationSource + Pending InspirationFindings"]
    Save --> Review["8. Return to User Approval Queue"]
```

### Structured Gemini Output Contract
Gemini returns strictly validated JSON (no free-form prose):
```json
{
  "detected_destination": {"city": "Kyoto", "country": "Japan"},
  "extraction_confidence": 0.88,
  "uncertainty_notes": "Extracted from YouTube video description and chapter titles; full video frames were not analyzed.",
  "findings": [
    {
      "category": "landmark",
      "name": "Fushimi Inari Taisha",
      "city_hint": "Kyoto",
      "country_hint": "Japan",
      "description": "Shinto shrine famous for thousands of vermilion torii gates.",
      "source_evidence": "Chapter 01: 01:15 Sunrise at Fushimi Inari gates",
      "confidence": 0.96,
      "estimated_cost_tier": "free",
      "suggested_time_of_day": "early_morning"
    },
    {
      "category": "restaurant",
      "name": "Nishiki Market Street Food Stalls",
      "city_hint": "Kyoto",
      "country_hint": "Japan",
      "description": "Historic covered market known for Kyoto street snacks and matcha sweets.",
      "source_evidence": "Description: Lunch stops around Nishiki Market",
      "confidence": 0.84,
      "estimated_cost_tier": "budget",
      "suggested_time_of_day": "midday"
    }
  ]
}
```

### Geographic Verification Rules
- Each `landmark`, `restaurant`, `activity`, or `neighborhood` finding invokes `NominatimPlacesProvider.search_places(name, city_hint, limit=1)` behind a shared `asyncio.Lock` (1 req/sec) and normalized place cache.
- If Nominatim returns a match inside a reasonable bounding box (or within 100 km of `detected_destination`):
  - `geo_verified = True`, `latitude`/`longitude`/`verified_address`/`osm_id` are saved, and provenance is marked `verified_match`.
- If Nominatim returns no match or ambiguous match:
  - `geo_verified = False`, `verification_status = "unverified_location"` — user sees a warning badge (*"Place coordinates could not be verified on OpenStreetMap; confirm location before pinning"*).

---

## 5. Persistence Schema (`apps/api/app/models/inspiration.py`)

### Table 1: `inspiration_sources`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK | UUID |
| `user_id` | `String(36)` FK → `users.id` | Owner of analysis request |
| `trip_id` | `String(36)` FK → `trips.id` (nullable) | Null if explored standalone before creating a trip |
| `source_type` | `String(30)` | `youtube` \| `article` \| `instagram` \| `tiktok` \| `image_upload` \| `video_upload` \| `text_snippet` |
| `source_url` | `String(2048)` (nullable) | Canonical sanitized HTTPS URL |
| `storage_object_path` | `String(512)` (nullable) | Private Supabase Storage key for authorized uploads |
| `content_hash` | `String(64)` (indexed) | SHA-256 hash of canonical URL or normalized text/file for deduplication |
| `title` | `String(300)` (nullable) | Source title / oEmbed headline |
| `author_or_publisher` | `String(200)` (nullable) | Attribution string |
| `thumbnail_url` | `String(2048)` (nullable) | Source thumbnail (never proxied arbitrarily) |
| `extraction_status` | `String(40)` | `completed` \| `partial_metadata_only` \| `manual_input_required` \| `blocked_by_source` \| `failed` |
| `extraction_mode` | `String(40)` | `oembed_plus_captions` \| `oembed_only` \| `article_html` \| `user_text` \| `multimodal_image` \| `multimodal_video` |
| `uncertainty_notes` | `String(1000)` (nullable) | Explicit limitations / missing evidence notice |
| `model_identifier` | `String(100)` (nullable) | e.g. `gemini-3.1-flash-lite` |
| `prompt_tokens` / `completion_tokens` | `Integer` | Cost telemetry per source |
| `estimated_cost_usd` | `Float` | Calculated deterministic cost in USD |
| `created_at` / `updated_at` | `DateTime(tz)` | From `TimestampMixin` |

### Table 2: `inspiration_findings`
| Column | Type | Notes |
|---|---|---|
| `id` | `String(36)` PK | UUID |
| `source_id` | `String(36)` FK → `inspiration_sources.id` | Parent source (`cascade="all, delete-orphan"`) |
| `trip_id` | `String(36)` FK → `trips.id` (nullable) | Linked trip |
| `user_id` | `String(36)` FK → `users.id` | Finding owner |
| `category` | `String(40)` | `destination` \| `landmark` \| `restaurant` \| `activity` \| `neighborhood` \| `interest_tag` |
| `name` | `String(200)` | Extracted entity name |
| `description` | `String(1000)` (nullable) | Concise summary |
| `source_evidence` | `String(500)` | Timestamp, quote, or caption excerpt from source |
| `confidence_score` | `Float` | `0.0` to `1.0` |
| `geo_verified` | `Boolean` | True only if Nominatim resolved real coordinates |
| `verified_address` | `String(255)` (nullable) | Nominatim canonical display address |
| `latitude` / `longitude` | `Float` (nullable) | Verified coordinates |
| `approval_status` | `String(30)` | `pending` \| `approved` \| `saved_for_later` \| `rejected` |
| `pinned_activity_id` | `String(36)` FK → `activities.id` (nullable) | Set once inserted into an itinerary day |

---

## 6. REST Endpoints & Quota Enforcement

### Proposed Endpoints (`/api/v1/inspirations`)
- `POST /api/v1/inspirations/analyze` — Analyze a URL + optional caption text (returns `InspirationSourceDetailResponse` with nested findings).
- `POST /api/v1/inspirations/upload` — Analyze an authorized uploaded image/video clip (`multipart/form-data`).
- `GET /api/v1/inspirations` — List user's sources/findings filtered by `trip_id` or `approval_status=saved_for_later`.
- `PATCH /api/v1/inspirations/findings/{finding_id}` — Approve, reject, or save a finding (`approval_status`).
- `POST /api/v1/inspirations/findings/{finding_id}/apply-to-trip` — Inserts an `approved` finding into the specified `trip_id` (`is_user_approved=True`) and triggers **Trip Ripple** (`Itinerary & Routing` + `Budget`).

### Quota & Abuse Guardrails
- Authenticated users only (`Depends(get_current_user)`).
- Daily rate quotas enforced via `AiUsageLedger` (or count query on `inspiration_sources` for current UTC day):
  - **15 URL/text analyses per user/day**
  - **5 multimodal upload analyses per user/day**
- Cache hits (same `content_hash`) return immediately **without** decrementing Gemini quota or incurring cost.

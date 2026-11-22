# Roamly — Multi-Agent Integration & Trip Ripple Plan

> **Strict Agent Architecture Rule**: Roamly uses **strictly eight (8) logical agents** corresponding directly to `AgentRole` in `apps/api/app/agents/base.py`.
> **Prohibited**: Do NOT add `Food`, `Reporter`, `Recommender`, or `Inspiration` agents. Restaurant planning belongs inside **Destination Discovery** and **Itinerary & Routing**; Inspiration Analysis belongs in `InspirationAnalysisService`.
> **Current Verification Baseline**: `AgentRole` and `agent_registry` exist in `apps/api/app/agents/base.py` and `registry.py`, and `ItineraryPlannerAgent` exists in `itinerary_agent.py`, orchestrated sequentially in `apps/api/app/workflows/travel_workflow.py`. `langgraph` is not yet installed in `apps/api/pyproject.toml`.

---

## 1. The Eight Logical Agents (Target Execution Design)

To stay well below the **$40–$60 total project budget**, not every logical agent makes an independent LLM call. Deterministic Python services and free external APIs handle factual lookups, math, and consensus scoring.

| # | Logical Agent (`AgentRole`) | Implementation Target | Execution Mode | Primary Inputs | Owned Outputs |
|---|---|---|---|---|---|
| 1 | **`ORCHESTRATOR`** | `apps/api/app/workflows/travel_workflow.py` | **Deterministic** (0 LLM calls) | `trip_id`, `changed_fields`, `user_id` | Selects full vs selective subgraph, tracks `AgentRun`/`AgentEvent`, emits SSE, records `TripRevision`. *(Note: update `registry.py` `requires_llm=False`).* |
| 2 | **`DESTINATION_DISCOVERY`** | `apps/api/app/agents/destination_agent.py` | **Provider-first + Optional 1 Gemini call** | `UserPreference`, budget ceiling, `flexible_dates`, `approved_inspiration_findings` | `discovered_destinations` (when destination undetermined) & verified POI/restaurant/neighborhood shortlist (`discovered_places`) via Nominatim + Open-Meteo preview. |
| 3 | **`TRANSPORTATION`** | `apps/api/app/agents/transport_agent.py` | **Deterministic + Adapters** (0 LLM calls default) | `origin_city`, `destination_city`, `start_date`, `end_date`, `party_size`, `children_ages`, `transport_preferences` | Populates `TransportationOption` DB rows (arrival flights/trains/drive estimates + local OSRM/transit routes) labeled with exact provenance. |
| 4 | **`ACCOMMODATION`** | `apps/api/app/agents/accommodation_agent.py` | **Deterministic + Adapters** (0 LLM calls default) | `destination_city`, dates, `party_size`, `children_ages`, budget lodging share (35%), `accommodation_preferences` | Populates `AccommodationOption` DB rows ranked by budget fit, family suitability, and transit proximity; sets default base lodging if none selected. |
| 5 | **`ITINERARY_ROUTING`** | `apps/api/app/agents/itinerary_agent.py` *(exists, extend)* | **Gemini `gemini-3.1-flash-lite` structured JSON + Deterministic Fallback** | `weather_summary`, `discovered_places`, `selected_accommodation`, `locked_activities` (`is_user_approved`), `approved_inspirations`, `dietary_preferences`, `children_ages`, `travel_pace` | Day-by-day `ItineraryDay` + `Activity` schedule (including dietary-matched restaurant/dining slots and OSRM/Haversine travel-time spacing). |
| 6 | **`BUDGET`** | `apps/api/app/services/budget_service.py` *(exists, extend)* | **Strictly Deterministic Integer-Cent Math** (0 LLM calls) | `total_budget`, selected `AccommodationOption`, selected `TransportationOption`, `Activity.estimated_cost_amount` | `BudgetBreakdownSchema` (`transportation`, `lodging`, `activities`, `dining`, `contingency`) + warning/exceeded alerts + SHA-256 checksum. |
| 7 | **`WEATHER_WARDROBE`** | `apps/api/app/agents/weather_agent.py` + `open_meteo.py` | **Provider + Deterministic Rules** (0 LLM calls default) | `destination` lat/lon, `start_date`, `end_date`, `children_ages`, planned activity categories | `weather_summary` (16-day live Open-Meteo + seasonal estimate >16d) + tailored `packing_list`. *(Note: update `registry.py` `requires_llm=False` by default to conserve tokens).* |
| 8 | **`GROUP_COORDINATION`** | `apps/api/app/agents/group_agent.py` | **Deterministic Consensus Scoring** (0 LLM calls default) | `Traveler` list, member `UserPreference` sets, `GroupVote` records | Resolved group constraints (shared interest weights, strictest accessibility/dietary union, lowest-pace denominator, vetoed activity IDs). |

---

## 2. Orchestration Topology & Workflow Graph

```mermaid
flowchart TD
    Start["ORCHESTRATOR (Initialize TravelPlanState & Subgraph Mask)"] --> Group{"Group members or votes exist?"}
    Group -- Yes --> G["8. GROUP_COORDINATION (Resolve consensus constraints)"]
    Group -- No --> Weather["7. WEATHER_WARDROBE (Open-Meteo 16d + seasonal estimates)"]
    G --> Weather
    Weather --> Dest{"Destination fixed or needs POI discovery?"}
    Dest --> D["2. DESTINATION_DISCOVERY (Nominatim POIs + approved inspirations + dining spots)"]
    D --> ParallelPrep["Fan-out Domain Grounding"]
    ParallelPrep --> Trans["3. TRANSPORTATION (Arrival + local mobility options)"]
    ParallelPrep --> Accom["4. ACCOMMODATION (Hotel/Apt options + base coordinates)"]
    Trans --> Itin["5. ITINERARY_ROUTING (Cluster around base stay; preserve locked items)"]
    Accom --> Itin
    Itin --> Budget["6. BUDGET (Deterministic integer-cent aggregation & checksum)"]
    Budget --> Commit["ORCHESTRATOR (Persist Revision, Update AgentRun Cost, Emit SSE Complete)"]
```

### Runtime Architecture Choice: Compiled Async State Machine vs. Adding `langgraph`
- **Observation**: Currently `apps/api/pyproject.toml` does not declare `langgraph` (`TravelPlanningWorkflow` executes direct async stages in `apps/api/app/workflows/travel_workflow.py`).
- **Recommendation**:
  - You can adopt lightweight `langgraph` (`>=0.2`) inside `apps/api/app/workflows/graph.py` wrapping `TravelPlanState` (zero per-call license fee, MIT open source) **OR** keep a clean deterministic DAG runner inside `TravelPlanningWorkflow` executing the exact typed `TravelPlanState` transitions and `ReplanningDependencyGraph` masks.
  - Because SSE event emission, async SQLAlchemy `AsyncSession` transaction boundaries, and token-quota guards live directly inside FastAPI's async request/worker lifecycle, **wrapping async SQLAlchemy commits around LangGraph nodes requires careful session scoping** (`run_id` flush per node so SSE listeners see immediate status). Any LangGraph adoption must pass `AgentRunnerContext` (session/user/run_id) via RunnableConfig rather than inside serialized state dicts.

---

## 3. Target `TravelPlanState` Schema (`apps/api/app/workflows/state.py`)

Extend the existing `TravelPlanState` `TypedDict` cleanly to support onboarding preferences, children, approved inspirations, locked activities, and Trip Ripple masks:

```python
class TravelPlanState(TypedDict, total=False):
    # Identifiers & Mode
    trip_id: str
    run_id: str
    revision_id: str
    user_id: str
    execution_mode: str  # "full_plan" | "selective_replan"
    affected_agents: List[AgentRole]

    # Core Trip Parameters
    title: str
    origin_city: Optional[str]
    origin_lat: Optional[float]
    origin_lon: Optional[float]
    destination_city: str
    destination_country: str
    latitude: float
    longitude: float
    start_date: str
    end_date: str
    party_size: int
    children_count: int
    children_ages: List[int]
    total_budget: float
    currency: str

    # Merged Preferences (Profile + Trip Overrides + Group Consensus)
    preferences: Dict[str, Any]
    dietary_constraints: List[str]
    accessibility_needs: List[str]
    travel_pace: str  # "relaxed" | "moderate" | "fast_paced"

    # Grounded Inputs & Immutable Constraints
    discovered_places: List[Dict[str, Any]]
    approved_inspirations: List[Dict[str, Any]]
    locked_activities: List[Dict[str, Any]]  # Activities where is_user_approved == True

    # Agent Outputs
    discovered_destinations: List[Dict[str, Any]]
    transportation_options: List[Dict[str, Any]]
    selected_transportation: Optional[Dict[str, Any]]
    accommodation_options: List[Dict[str, Any]]
    selected_accommodation: Optional[Dict[str, Any]]
    weather_summary: List[Dict[str, Any]]
    packing_list: List[str]
    itinerary_days: List[Dict[str, Any]]
    budget_breakdown: Optional[Dict[str, Any]]

    # Telemetry & Cost Tracking
    active_agent: Optional[AgentRole]
    completed_agents: List[AgentRole]
    replan_reason: Optional[str]
    tokens_consumed: Dict[str, int]
    estimated_cost_usd: float
```

---

## 4. Trip Ripple — Dependency-Aware Selective Replanning

### Gap in Current Code
In `apps/api/app/workflows/travel_workflow.py` lines 354–356:
```python
for existing_day in list(trip.itinerary_days):
    await self.session.delete(existing_day)
```
This **wipes all user-added or customized activities**, and `ReplanningDependencyGraph` in `apps/api/app/workflows/replan.py` is disconnected from `TripService.update_trip`.

### Upgraded `ReplanningDependencyGraph` Matrix

| Trigger (`changed_field`) | Agents Re-Executed (Ordered) | Agents Skipped (0 API/LLM Calls) | Non-Destructive Behavior |
|---|---|---|---|
| `destination` | `DESTINATION_DISCOVERY` → `TRANSPORTATION` → `ACCOMMODATION` → `WEATHER_WARDROBE` → `ITINERARY_ROUTING` → `BUDGET` | `GROUP_COORDINATION` | Destination changed fundamentally; keep user preferences & notes, rebuild destination options. |
| `dates` | `WEATHER_WARDROBE` → `TRANSPORTATION` → `ACCOMMODATION` → `ITINERARY_ROUTING` → `BUDGET` | `DESTINATION_DISCOVERY`, `GROUP_COORDINATION` | Shifts day count/dates; remaps `is_user_approved` activities onto matching day offsets when possible. |
| `accommodation_selection` | `ITINERARY_ROUTING` → `BUDGET` | `DESTINATION_DISCOVERY`, `TRANSPORTATION`, `ACCOMMODATION`, `WEATHER_WARDROBE`, `GROUP_COORDINATION` | Updates morning/evening anchor routing from new hotel lat/lon; preserves all `is_user_approved` activities; updates lodging cost in `BudgetService`. |
| `transportation_selection` | `ITINERARY_ROUTING` (Day 1 & final day arrival/departure buffers only) → `BUDGET` | `DESTINATION_DISCOVERY`, `TRANSPORTATION`, `ACCOMMODATION`, `WEATHER_WARDROBE`, `GROUP_COORDINATION` | Adjusts Day 1 start / last day end slots around arrival/departure times; recalculates budget. |
| `inspiration_approved` | `ITINERARY_ROUTING` → `BUDGET` | All others (`0` weather/hotel/flight calls) | Inserts approved inspiration POI into the geographically closest day around existing locked activities, or adds an explicit slot without wiping other days. |
| `party_size_or_children` | `GROUP_COORDINATION` → `TRANSPORTATION` → `ACCOMMODATION` → `ITINERARY_ROUTING` → `BUDGET` | `WEATHER_WARDROBE`, `DESTINATION_DISCOVERY` | Re-prices passenger/guest counts, filters lodging for family beds, softens pace for young children. |
| `group_votes_or_preferences` | `GROUP_COORDINATION` → `ACCOMMODATION` → `ITINERARY_ROUTING` → `BUDGET` | `WEATHER_WARDROBE`, `TRANSPORTATION` | Replaces down-voted unlocked activities while protecting any `is_user_approved` activity or positive consensus winner. |
| `budget` | `BUDGET` *(and optional `ACCOMMODATION`/`ITINERARY_ROUTING` trim only if user requests "Fit to New Budget")* | All AI/external providers | Instant integer-cent recalculation (`$0.00` LLM cost). |

### Non-Destructive Merge Algorithm (How User-Approved Activities Stay Safe)
1. **Flag Model**: Add `is_user_approved: Mapped[bool]` (`default=False`) to `Activity` (`apps/api/app/models/itinerary.py`).
   - Manual `POST .../activities` or `PATCH .../activities/{id}` sets `is_user_approved = True` automatically unless toggled off.
   - `POST /api/v1/inspirations/findings/{id}/apply-to-trip` sets `is_user_approved = True`.
2. **Pre-Execution Snapshot**: Before `ItineraryPlannerAgent` runs in selective mode:
   - Partition existing `ItineraryDay.activities` into `locked_activities` (`is_user_approved == True`) and `unlocked_activities`.
   - Pass `locked_activities` (name, day_number, time, lat/lon, estimated_cost) in the Gemini prompt as **IMMOVABLE ANCHORS** and reserve their time windows.
3. **Database Reconciliation**:
   - Instead of `await self.session.delete(existing_day)`, match by `day_number`:
   - Keep `is_user_approved == True` `Activity` rows intact with their original IDs (so UI keys & `GroupVote` references do not break!).
   - Delete **only** `is_user_approved == False` activities for affected days, insert newly generated AI suggestions into open time windows, update day themes/weather, and record a new `TripRevision` snapshot (`trigger_source="agent_replan"`).

---

## 5. Deterministic vs. LLM Discipline Checklist

- **Never use Gemini for**: summing costs, currency conversion, date differences, checking over-budget thresholds, computing Haversine distances between map pins, computing group majority votes, or checking daily quotas.
- **Only use `gemini-3.1-flash-lite` for**:
  1. Extracting unstructured candidate places/interests from inspiration metadata/media (`InspirationAnalysisService`).
  2. Synthesizing a cohesive multi-day schedule & dietary-aware meal recommendations (`ItineraryPlannerAgent`) grounded in Nominatim + weather + locked anchors.
  3. Optional narrative destination ranking when the user explicitly selects **"Help me discover a destination"** (`DestinationDiscoveryAgent`).
- **Authenticated SSE Progress**: Fix `/api/v1/agents/runs/{run_id}/stream` in `apps/api/app/api/v1/endpoints/agents.py` to enforce bearer token verification + `trip.creator_id == current_user.id` (or short-lived signed SSE stream token since browser `EventSource` cannot send custom `Authorization` headers unless using `fetch` ReadableStream — note `packages/api-client/src/client.ts` can use `fetch` with `Authorization` header cleanly!).

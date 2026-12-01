import pytest
from httpx import AsyncClient
from datetime import date, timedelta

from app.agents.base import AgentRole
from app.workflows.replan import ReplanningDependencyGraph


@pytest.mark.asyncio
async def test_list_available_agents(client: AsyncClient):
    resp = await client.get("/api/v1/agents")
    assert resp.status_code == 200
    data = resp.json()["data"]
    assert isinstance(data, list)
    roles = {agent["role"] for agent in data}
    assert len(roles) == 8
    assert "orchestrator" in roles
    assert "destination_discovery" in roles
    assert "transportation" in roles
    assert "accommodation" in roles
    assert "itinerary_routing" in roles
    assert "budget" in roles
    assert "weather_wardrobe" in roles
    assert "group_coordination" in roles


@pytest.mark.asyncio
async def test_generate_trip_plan_end_to_end(client: AsyncClient, auth_headers: dict):
    start = date(2026, 9, 10)
    end = start + timedelta(days=2)  # 3-day trip

    create_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "3 Days in Tokyo",
            "description": "Temples, ramen, and neighborhoods.",
            "start_date": start.isoformat(),
            "end_date": end.isoformat(),
            "destination_city": "Tokyo",
            "destination_country": "Japan",
            "origin_city": "San Francisco",
            "origin_country": "United States",
            "party_size": 2,
            "currency": "USD",
            "total_budget": 2400.0,
        },
        headers=auth_headers,
    )
    assert create_resp.status_code == 201
    trip_id = create_resp.json()["data"]["id"]

    # Trigger AI travel planning workflow
    plan_resp = await client.post(
        f"/api/v1/agents/trips/{trip_id}/plan",
        json={"preferences": {"pace": "balanced", "interests": ["food", "culture"]}},
        headers=auth_headers,
    )
    assert plan_resp.status_code == 200
    plan_data = plan_resp.json()["data"]

    assert plan_data["trip_id"] == trip_id
    assert plan_data["status"] == "completed"
    assert plan_data["model_identifier"] == "deterministic-fallback"
    assert len(plan_data["itinerary_days"]) == 3
    assert len(plan_data["packing_list"]) >= 1

    # Verify day dates and persisted activities (morning + dining + afternoon + cafe/rest break)
    for idx, day in enumerate(plan_data["itinerary_days"]):
        assert day["day_number"] == idx + 1
        assert day["date"] == (start + timedelta(days=idx)).isoformat()
        assert len(day["activities"]) == 4
        assert any(a["category"] == "dining" for a in day["activities"])
        assert any(a["category"] == "relaxation" for a in day["activities"])
        assert day["daily_estimated_cost"]["amount"] == 102.0  # 25 + 35 + 30 + 12 per day

    # Verify persisted accommodations and split arrival_departure + local_transit options
    accommodations = plan_data["accommodations"]
    transportation_options = plan_data["transportation_options"]
    assert len(accommodations) == 3

    arrival_opts = [
        t
        for t in transportation_options
        if t["provenance_metadata"].get("travel_scope") == "arrival_departure"
    ]
    local_opts = [
        t
        for t in transportation_options
        if t["provenance_metadata"].get("travel_scope") == "local_transit"
    ]
    assert len(arrival_opts) == 3
    assert len(local_opts) == 3

    selected_stay = next(s for s in accommodations if s["selected"])
    selected_arrival = next(t for t in arrival_opts if t["selected"])
    selected_local = next(t for t in local_opts if t["selected"])
    assert selected_arrival["provenance_metadata"]["round_trip"] is True
    assert "outbound_leg" in selected_arrival["provenance_metadata"]
    assert "return_leg" in selected_arrival["provenance_metadata"]
    assert "local_guide" in selected_local["provenance_metadata"]

    # Verify deterministic budget reflects activities (306.0) + selected stay + selected arrival + selected local
    expected_total = round(
        306.0
        + selected_stay["total_price"]["amount"]
        + selected_arrival["estimated_cost"]["amount"]
        + selected_local["estimated_cost"]["amount"],
        2,
    )
    budget = plan_data["budget_breakdown"]
    assert budget["total_estimated_cost"]["amount"] == expected_total
    assert budget["deterministic_checksum"]

    # Verify trip status transitioned to "planned"
    trip_resp = await client.get(f"/api/v1/trips/{trip_id}", headers=auth_headers)
    assert trip_resp.status_code == 200
    assert trip_resp.json()["data"]["status"] == "planned"

    # Verify itinerary days are persisted in DB
    days_resp = await client.get(f"/api/v1/trips/{trip_id}/days", headers=auth_headers)
    assert days_resp.status_code == 200
    assert len(days_resp.json()["data"]) == 3

    # Verify AgentRun and AgentEvent audit records
    run_id = plan_data["run_id"]
    run_resp = await client.get(f"/api/v1/agents/runs/{run_id}", headers=auth_headers)
    assert run_resp.status_code == 200
    run_data = run_resp.json()["data"]
    assert run_data["status"] == "completed"
    assert run_data["output_payload"]["days_generated"] == 3
    assert run_data["output_payload"]["accommodations_count"] == 3
    assert run_data["output_payload"]["transportation_count"] == 6

    events_resp = await client.get(f"/api/v1/agents/runs/{run_id}/events", headers=auth_headers)
    assert events_resp.status_code == 200
    events = events_resp.json()["data"]
    assert len(events) == 8
    stages = {ev["stage_name"] for ev in events}
    assert {
        "planning_started",
        "destination_grounding",
        "weather_grounding",
        "accommodation_grounding",
        "transportation_grounding",
        "itinerary_synthesis",
        "budget_and_persistence",
    }.issubset(stages)


@pytest.mark.asyncio
async def test_select_accommodation_and_transportation_updates_budget(
    client: AsyncClient, auth_headers: dict, other_user_headers: dict
):
    create_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Kyoto Spring Escape",
            "start_date": "2026-04-10",
            "end_date": "2026-04-12",
            "destination_city": "Kyoto",
            "destination_country": "Japan",
            "origin_city": "Tokyo",
            "origin_country": "Japan",
            "party_size": 2,
            "currency": "USD",
            "total_budget": 3000.0,
        },
        headers=auth_headers,
    )
    assert create_resp.status_code == 201
    trip_id = create_resp.json()["data"]["id"]

    plan_resp = await client.post(f"/api/v1/agents/trips/{trip_id}/plan", headers=auth_headers)
    assert plan_resp.status_code == 200

    # List stays and switch to an unselected option
    stays_resp = await client.get(f"/api/v1/trips/{trip_id}/accommodations", headers=auth_headers)
    assert stays_resp.status_code == 200
    stays = stays_resp.json()["data"]
    alt_stay = next(s for s in stays if not s["selected"])

    select_stay_resp = await client.post(
        f"/api/v1/trips/{trip_id}/accommodations/{alt_stay['id']}/select",
        headers=auth_headers,
    )
    assert select_stay_resp.status_code == 200
    sel_stay_data = select_stay_resp.json()["data"]
    assert sel_stay_data["selected_id"] == alt_stay["id"]
    lodging_cat = next(
        c for c in sel_stay_data["budget_breakdown"]["categories"] if c["category"] == "lodging"
    )
    assert lodging_cat["estimated_spent"]["amount"] == alt_stay["total_price"]["amount"]

    # List transportation options and switch local_transit WITHOUT clearing arrival_departure
    transit_resp = await client.get(f"/api/v1/trips/{trip_id}/transportation", headers=auth_headers)
    assert transit_resp.status_code == 200
    transits = transit_resp.json()["data"]

    selected_arrival = next(
        t
        for t in transits
        if t["selected"]
        and t["provenance_metadata"].get("travel_scope") == "arrival_departure"
    )
    alt_local = next(
        t
        for t in transits
        if (not t["selected"])
        and t["provenance_metadata"].get("travel_scope") == "local_transit"
    )

    select_local_resp = await client.post(
        f"/api/v1/trips/{trip_id}/transportation/{alt_local['id']}/select",
        headers=auth_headers,
    )
    assert select_local_resp.status_code == 200
    sel_local_data = select_local_resp.json()["data"]
    assert sel_local_data["selected_id"] == alt_local["id"]

    updated_transits = sel_local_data["transportation_options"]
    assert any(t["id"] == selected_arrival["id"] and t["selected"] for t in updated_transits)
    assert any(t["id"] == alt_local["id"] and t["selected"] for t in updated_transits)

    transit_cat = next(
        c
        for c in sel_local_data["budget_breakdown"]["categories"]
        if c["category"] == "transportation"
    )
    expected_transport_sum = round(
        selected_arrival["estimated_cost"]["amount"] + alt_local["estimated_cost"]["amount"], 2
    )
    assert transit_cat["estimated_spent"]["amount"] == expected_transport_sum

    # Verify cross-user isolation on stays & transit endpoints
    assert (
        await client.get(f"/api/v1/trips/{trip_id}/accommodations", headers=other_user_headers)
    ).status_code == 403
    assert (
        await client.post(
            f"/api/v1/trips/{trip_id}/accommodations/{alt_stay['id']}/select",
            headers=other_user_headers,
        )
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/trips/{trip_id}/transportation", headers=other_user_headers)
    ).status_code == 403


@pytest.mark.asyncio
async def test_driving_arrival_travel_mode_generates_road_trip_options(
    client: AsyncClient, auth_headers: dict
):
    create_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Chicago to Austin Road Trip",
            "start_date": "2026-07-10",
            "end_date": "2026-07-13",
            "destination_city": "Austin",
            "destination_country": "United States",
            "origin_city": "Chicago",
            "origin_country": "United States",
            "party_size": 2,
            "trip_preferences": {"arrival_travel_mode": "drive"},
            "currency": "USD",
            "total_budget": 2000.0,
        },
        headers=auth_headers,
    )
    assert create_resp.status_code == 201
    trip_id = create_resp.json()["data"]["id"]

    plan_resp = await client.post(f"/api/v1/agents/trips/{trip_id}/plan", headers=auth_headers)
    assert plan_resp.status_code == 200
    transits = plan_resp.json()["data"]["transportation_options"]
    arrival_opts = [
        t for t in transits if t["provenance_metadata"].get("travel_scope") == "arrival_departure"
    ]
    assert len(arrival_opts) == 2
    assert all(opt["mode"] == "drive" for opt in arrival_opts)
    selected_drive = next(opt for opt in arrival_opts if opt["selected"])
    assert selected_drive["provenance_metadata"]["road_distance_km"] > 0
    assert selected_drive["provenance_metadata"]["estimated_drive_hours"] > 0


@pytest.mark.asyncio
async def test_agent_stream_authorization(
    client: AsyncClient, auth_headers: dict, other_user_headers: dict
):
    create_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Private Stream Trip",
            "start_date": "2026-10-01",
            "end_date": "2026-10-02",
            "destination_city": "Lisbon",
            "destination_country": "Portugal",
            "party_size": 1,
        },
        headers=auth_headers,
    )
    trip_id = create_resp.json()["data"]["id"]

    plan_resp = await client.post(f"/api/v1/agents/trips/{trip_id}/plan", headers=auth_headers)
    assert plan_resp.status_code == 200
    run_id = plan_resp.json()["data"]["run_id"]

    # Unauthenticated SSE stream -> 401
    unauth_stream = await client.get(f"/api/v1/agents/runs/{run_id}/stream")
    assert unauth_stream.status_code == 401

    # Another user trying to subscribe to owner's run -> 403
    forbidden_stream = await client.get(
        f"/api/v1/agents/runs/{run_id}/stream", headers=other_user_headers
    )
    assert forbidden_stream.status_code == 403


@pytest.mark.asyncio
async def test_generate_trip_plan_authorization(
    client: AsyncClient, auth_headers: dict, other_user_headers: dict
):
    # Create trip as User A
    create_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "User A Private Trip",
            "start_date": "2026-10-01",
            "end_date": "2026-10-02",
            "destination_city": "Lisbon",
            "destination_country": "Portugal",
            "party_size": 1,
        },
        headers=auth_headers,
    )
    trip_id = create_resp.json()["data"]["id"]

    # Unauthenticated request -> 401
    unauth_resp = await client.post(f"/api/v1/agents/trips/{trip_id}/plan")
    assert unauth_resp.status_code == 401

    # User B trying to plan User A's trip -> 403 Forbidden
    forbidden_resp = await client.post(
        f"/api/v1/agents/trips/{trip_id}/plan",
        headers=other_user_headers,
    )
    assert forbidden_resp.status_code == 403

    # Unknown trip -> 404 Not Found
    not_found_resp = await client.post(
        "/api/v1/agents/trips/non-existent-trip-id/plan",
        headers=auth_headers,
    )
    assert not_found_resp.status_code == 404

    # Plan legitimately as User A, then ensure User B cannot inspect run/events
    ok_resp = await client.post(f"/api/v1/agents/trips/{trip_id}/plan", headers=auth_headers)
    assert ok_resp.status_code == 200
    run_id = ok_resp.json()["data"]["run_id"]

    assert (
        await client.get(f"/api/v1/agents/runs/{run_id}", headers=other_user_headers)
    ).status_code == 403
    assert (
        await client.get(f"/api/v1/agents/runs/{run_id}/events", headers=other_user_headers)
    ).status_code == 403


def test_replanning_dependency_graph():
    affected_budget_only = ReplanningDependencyGraph.determine_affected_agents(["budget"])
    assert affected_budget_only == [AgentRole.BUDGET]

    affected_dates = ReplanningDependencyGraph.determine_affected_agents(["dates"])
    assert AgentRole.ITINERARY_ROUTING in affected_dates
    assert AgentRole.WEATHER_WARDROBE in affected_dates
    assert AgentRole.BUDGET in affected_dates
    assert AgentRole.DESTINATION_DISCOVERY not in affected_dates

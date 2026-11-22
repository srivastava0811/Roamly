import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_get_current_user_profile_default_onboarding_false(
    client: AsyncClient,
    auth_headers: dict,
):
    resp = await client.get("/api/v1/users/me", headers=auth_headers)
    assert resp.status_code == 200
    profile = resp.json()["data"]
    assert profile["id"] == "user-default-1"
    assert profile["email"] == "traveler@example.com"
    assert profile["onboarding_completed"] is False
    assert profile["preferences"] is None

    pref_resp = await client.get("/api/v1/users/me/preferences", headers=auth_headers)
    assert pref_resp.status_code == 200
    assert pref_resp.json()["data"] is None


@pytest.mark.asyncio
async def test_update_user_preferences_completes_onboarding(
    client: AsyncClient,
    auth_headers: dict,
):
    payload = {
        "travel_styles": ["cultural_immersion", "slow_travel"],
        "interests": ["food", "history", "museums", "nature"],
        "preferred_activities": ["walking_tours", "local_markets"],
        "accommodation_preferences": ["boutique_hotel", "apartment"],
        "transportation_preferences": ["train", "walk"],
        "dietary_preferences": ["vegetarian", "nut_allergy"],
        "travel_pace": "relaxed",
        "budget_tier": "moderate",
        "accessibility_needs": ["step_free_access"],
        "this_or_that_choices": {
            "morning_vibe": "sunrise_stroll",
            "scenery": "historic_streets",
            "dining": "street_food_gems",
            "stay": "boutique_character",
        },
        "notes": "Prefer quiet neighborhoods near transit.",
        "preferred_currency": "eur",
        "full_name": "Alex Roamly",
    }

    resp = await client.put("/api/v1/users/me/preferences", json=payload, headers=auth_headers)
    assert resp.status_code == 200
    profile = resp.json()["data"]
    assert profile["onboarding_completed"] is True
    assert profile["preferred_currency"] == "EUR"
    assert profile["full_name"] == "Alex Roamly"

    prefs = profile["preferences"]
    assert prefs is not None
    assert prefs["travel_pace"] == "relaxed"
    assert prefs["budget_tier"] == "moderate"
    assert prefs["dietary_preferences"] == ["vegetarian", "nut_allergy"]
    assert prefs["accessibility_needs"] == ["step_free_access"]
    assert prefs["this_or_that_choices"]["dining"] == "street_food_gems"
    assert prefs["notes"] == "Prefer quiet neighborhoods near transit."


@pytest.mark.asyncio
async def test_update_user_preferences_idempotent_edit(
    client: AsyncClient,
    auth_headers: dict,
):
    first_resp = await client.put(
        "/api/v1/users/me/preferences",
        json={
            "travel_styles": ["adventure"],
            "interests": ["hiking"],
            "travel_pace": "fast_paced",
            "budget_tier": "budget",
        },
        headers=auth_headers,
    )
    assert first_resp.status_code == 200
    first_pref_id = first_resp.json()["data"]["preferences"]["id"]

    second_resp = await client.put(
        "/api/v1/users/me/preferences",
        json={
            "travel_styles": ["relaxation"],
            "interests": ["beaches", "spas"],
            "travel_pace": "relaxed",
            "budget_tier": "upscale",
        },
        headers=auth_headers,
    )
    assert second_resp.status_code == 200
    updated_prefs = second_resp.json()["data"]["preferences"]
    assert updated_prefs["id"] == first_pref_id
    assert updated_prefs["travel_styles"] == ["relaxation"]
    assert updated_prefs["travel_pace"] == "relaxed"
    assert updated_prefs["budget_tier"] == "upscale"


@pytest.mark.asyncio
async def test_skip_onboarding_sets_completed(
    client: AsyncClient,
    auth_headers: dict,
):
    resp = await client.post("/api/v1/users/me/onboarding/skip", headers=auth_headers)
    assert resp.status_code == 200
    profile = resp.json()["data"]
    assert profile["onboarding_completed"] is True
    assert profile["preferences"] is not None
    assert profile["preferences"]["travel_pace"] == "balanced"
    assert profile["preferences"]["budget_tier"] == "moderate"

    me_resp = await client.get("/api/v1/users/me", headers=auth_headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["data"]["onboarding_completed"] is True


@pytest.mark.asyncio
async def test_user_preferences_isolation_and_auth(
    client: AsyncClient,
    auth_headers: dict,
    other_user_headers: dict,
):
    unauth_resp = await client.get("/api/v1/users/me")
    assert unauth_resp.status_code == 401

    await client.put(
        "/api/v1/users/me/preferences",
        json={"interests": ["secret-solo-preference"], "travel_pace": "relaxed"},
        headers=auth_headers,
    )

    other_resp = await client.get("/api/v1/users/me", headers=other_user_headers)
    assert other_resp.status_code == 200
    other_profile = other_resp.json()["data"]
    assert other_profile["id"] == "user-other-2"
    assert other_profile["onboarding_completed"] is False
    assert other_profile["preferences"] is None


@pytest.mark.asyncio
async def test_trip_plan_inherits_saved_user_preferences(
    client: AsyncClient,
    auth_headers: dict,
):
    await client.put(
        "/api/v1/users/me/preferences",
        json={
            "travel_styles": ["cultural_immersion"],
            "interests": ["temples", "ramen"],
            "dietary_preferences": ["vegetarian"],
            "accessibility_needs": ["step_free_access"],
            "travel_pace": "relaxed",
            "budget_tier": "moderate",
        },
        headers=auth_headers,
    )

    trip_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Kyoto Personalization Test",
            "start_date": "2026-10-05",
            "end_date": "2026-10-06",
            "destination_city": "Kyoto",
            "destination_country": "Japan",
            "party_size": 2,
            "currency": "USD",
            "total_budget": 1800.0,
        },
        headers=auth_headers,
    )
    assert trip_resp.status_code == 201
    trip_id = trip_resp.json()["data"]["id"]

    plan_resp = await client.post(
        f"/api/v1/agents/trips/{trip_id}/plan",
        json={"preferences": {"pace": "balanced"}},
        headers=auth_headers,
    )
    assert plan_resp.status_code == 200
    run_id = plan_resp.json()["data"]["run_id"]

    run_resp = await client.get(f"/api/v1/agents/runs/{run_id}", headers=auth_headers)
    assert run_resp.status_code == 200
    run_prefs = run_resp.json()["data"]["input_payload"]["preferences"]
    assert run_prefs["dietary_preferences"] == ["vegetarian"]
    assert run_prefs["accessibility_needs"] == ["step_free_access"]
    assert run_prefs["interests"] == ["temples", "ramen"]
    # Explicit request override should take precedence over saved pace default
    assert run_prefs["pace"] == "balanced"

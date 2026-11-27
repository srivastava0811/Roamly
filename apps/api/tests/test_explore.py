import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_list_explore_destinations_filters(client: AsyncClient):
    all_resp = await client.get("/api/v1/explore/destinations")
    assert all_resp.status_code == 200
    all_items = all_resp.json()["data"]
    assert len(all_items) >= 16

    for item in all_items:
        assert item["cost_provenance"]["source"] == "deterministic_estimate"
        assert "estimate" in item["cost_provenance"]["notes"].lower()
        assert item["daily_cost_breakdown"]["total_usd"] == item["estimated_daily_cost_usd"]
        parts_sum = (
            item["daily_cost_breakdown"]["lodging"]
            + item["daily_cost_breakdown"]["dining"]
            + item["daily_cost_breakdown"]["activities"]
            + item["daily_cost_breakdown"]["local_transit"]
        )
        assert parts_sum == item["estimated_daily_cost_usd"]

    # Budget tier filter
    budget_resp = await client.get(
        "/api/v1/explore/destinations",
        params={"budget_tier": "budget", "kid_friendly": "true"},
    )
    assert budget_resp.status_code == 200
    budget_items = budget_resp.json()["data"]
    assert len(budget_items) >= 3
    assert all(d["budget_tier"] == "budget" and d["kid_friendly"] is True for d in budget_items)

    # Collection + Interest filter
    food_resp = await client.get(
        "/api/v1/explore/destinations",
        params={"collection": "budget_escapes", "interest": "Street Food & Dining"},
    )
    assert food_resp.status_code == 200
    slugs = {d["slug"] for d in food_resp.json()["data"]}
    assert "lisbon-portugal" in slugs
    assert "mexico-city-mexico" in slugs

    # Search filter
    search_resp = await client.get(
        "/api/v1/explore/destinations",
        params={"search": "Kyoto"},
    )
    assert search_resp.status_code == 200
    assert [d["slug"] for d in search_resp.json()["data"]] == ["kyoto-japan"]


@pytest.mark.asyncio
async def test_explore_destination_detail_with_pois_and_weather(client: AsyncClient):
    detail_resp = await client.get("/api/v1/explore/destinations/kyoto-japan")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()["data"]
    assert detail["slug"] == "kyoto-japan"
    assert detail["name"] == "Kyoto"
    assert detail["country"] == "Japan"
    assert abs(detail["coordinates"]["latitude"] - 35.0116) < 1e-3
    assert len(detail["highlights_pois"]) >= 1
    assert len(detail["weather_preview"]) == 5
    assert detail["pois_provenance"]["source"] in ("fixture_mock", "live_provider", "cached_provider")
    assert detail["weather_provenance"]["source"] in ("fixture_mock", "live_provider", "cached_provider")

    missing_resp = await client.get("/api/v1/explore/destinations/non-existent-city")
    assert missing_resp.status_code == 404


@pytest.mark.asyncio
async def test_explore_preference_matching_uses_onboarding_profile(
    client: AsyncClient, auth_headers: dict
):
    await client.put(
        "/api/v1/users/me/preferences",
        json={
            "interests": ["History & Museums", "Street Food & Dining", "Photography"],
            "travel_pace": "balanced",
            "budget_tier": "moderate",
        },
        headers=auth_headers,
    )

    resp = await client.get(
        "/api/v1/explore/destinations",
        params={"match_my_preferences": "true"},
        headers=auth_headers,
    )
    assert resp.status_code == 200
    items = resp.json()["data"]
    assert len(items) >= 16
    top_item = items[0]
    assert top_item["preference_match_score"] > 0
    assert len(top_item["matched_interests"]) >= 2


@pytest.mark.asyncio
async def test_save_and_unsave_destinations_with_user_isolation(
    client: AsyncClient, auth_headers: dict, other_user_headers: dict
):
    # Unauthenticated calls rejected
    assert (await client.get("/api/v1/explore/saved")).status_code == 401
    assert (await client.post("/api/v1/explore/saved/lisbon-portugal")).status_code == 401
    assert (await client.delete("/api/v1/explore/saved/lisbon-portugal")).status_code == 401

    # Save destination idempotently as User A
    save_resp = await client.post(
        "/api/v1/explore/saved/lisbon-portugal",
        json={"notes": "Spring coastal getaway"},
        headers=auth_headers,
    )
    assert save_resp.status_code == 201
    assert save_resp.json()["data"]["is_saved"] is True

    # Repeat save stays idempotent
    save_again = await client.post(
        "/api/v1/explore/saved/lisbon-portugal",
        headers=auth_headers,
    )
    assert save_again.status_code == 201

    # User A sees it saved; User B does not
    saved_a = await client.get("/api/v1/explore/saved", headers=auth_headers)
    assert saved_a.status_code == 200
    assert [d["slug"] for d in saved_a.json()["data"]] == ["lisbon-portugal"]

    detail_a = await client.get("/api/v1/explore/destinations/lisbon-portugal", headers=auth_headers)
    assert detail_a.json()["data"]["is_saved"] is True

    saved_b = await client.get("/api/v1/explore/saved", headers=other_user_headers)
    assert saved_b.status_code == 200
    assert saved_b.json()["data"] == []

    # Unsave cleanly
    del_resp = await client.delete("/api/v1/explore/saved/lisbon-portugal", headers=auth_headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["data"]["is_saved"] is False

    saved_a_after = await client.get("/api/v1/explore/saved", headers=auth_headers)
    assert saved_a_after.json()["data"] == []

    # Unknown slug -> 404
    missing_save = await client.post("/api/v1/explore/saved/unknown-slug", headers=auth_headers)
    assert missing_save.status_code == 404

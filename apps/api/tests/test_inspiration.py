import base64
import json
from unittest.mock import AsyncMock, MagicMock, patch
import pytest
from httpx import AsyncClient, Response
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import ValidationException
from app.core.url_validator import validate_safe_external_url


def _make_stream_response(content: bytes, status_code: int = 200, content_type: str = "text/html"):
    resp = MagicMock()
    resp.status_code = status_code
    resp.headers = {"content-type": content_type}

    async def _aiter_bytes():
        yield content[: len(content) // 2]
        if len(content) > len(content) // 2:
            yield content[len(content) // 2 :]

    resp.aiter_bytes = _aiter_bytes

    class _StreamCM:
        async def __aenter__(self):
            return resp

        async def __aexit__(self, exc_type, exc, tb):
            return False

    return _StreamCM()


def test_ssrf_validator_rejects_private_loopback_and_non_https():
    # Non-HTTPS schemes must fail
    with pytest.raises(ValidationException):
        validate_safe_external_url("http://example.com/guide")
    with pytest.raises(ValidationException):
        validate_safe_external_url("file:///etc/passwd")

    # Loopback & cloud metadata IP literals must fail
    with pytest.raises(ValidationException):
        validate_safe_external_url("https://127.0.0.1/admin")
    with pytest.raises(ValidationException):
        validate_safe_external_url("https://169.254.169.254/latest/meta-data/")
    with pytest.raises(ValidationException):
        validate_safe_external_url("https://10.0.0.5/internal")
    with pytest.raises(ValidationException):
        validate_safe_external_url("https://localhost/secret")

    # DNS resolution returning private IP must fail
    with patch(
        "app.core.url_validator.socket.getaddrinfo",
        return_value=[(2, 1, 6, "", ("192.168.1.50", 443))],
    ):
        with pytest.raises(ValidationException):
            validate_safe_external_url("https://rebind.attacker.example/path")


@pytest.mark.asyncio
async def test_analyze_youtube_url_geo_verification_and_dedup_cache(
    client: AsyncClient, auth_headers: dict
):
    oembed_json = json.dumps(
        {
            "title": "Top Kyoto Spots: Fushimi Inari Taisha & Nishiki Market Food Tour",
            "author_name": "Roamly Travels",
            "thumbnail_url": "https://i.ytimg.com/vi/abc123/hqdefault.jpg",
        }
    ).encode("utf-8")
    watch_html = (
        b'<html><head><title>Top Kyoto Spots</title>'
        b'<meta name="description" content="01:15 Fushimi Inari Taisha, 04:20 Nishiki Market Food Tour in Kyoto"></head>'
        b'<body><script>var ytInitialData = {"chapterRenderer":{"title":{"simpleText":"Arashiyama Bamboo Grove"}}};</script></body></html>'
    )

    mock_oembed_resp = MagicMock(spec=Response)
    mock_oembed_resp.status_code = 200
    mock_oembed_resp.headers = {"content-type": "application/json"}
    mock_oembed_resp.content = oembed_json

    with patch(
        "app.core.url_validator.socket.getaddrinfo",
        return_value=[(2, 1, 6, "", ("142.250.190.78", 443))],
    ), patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_oembed_resp) as mock_get, patch(
        "httpx.AsyncClient.stream",
        side_effect=lambda *args, **kwargs: _make_stream_response(watch_html),
    ) as mock_stream:

        resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={"url": "https://www.youtube.com/watch?v=abc123", "city_hint": "Kyoto"},
            headers=auth_headers,
        )
        assert resp.status_code == 201
        data = resp.json()["data"]
        assert data["source_type"] == "youtube"
        assert data["extraction_status"] == "completed"
        assert data["cache_hit"] is False
        assert len(data["findings"]) >= 2
        names_lower = " | ".join(f["name"].lower() for f in data["findings"])
        assert "fushimi inari" in names_lower or "nishiki market" in names_lower
        assert "arashiyama bamboo grove" in names_lower
        assert all(f["approval_status"] == "pending" for f in data["findings"])
        assert any(f["geo_verified"] is True for f in data["findings"])

        # Same URL analyzed again hits deduplication cache without calling upstream HTTP
        cached_resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={"url": "https://www.youtube.com/watch?v=abc123"},
            headers=auth_headers,
        )
        assert cached_resp.status_code == 201
        assert cached_resp.json()["data"]["cache_hit"] is True
        assert cached_resp.json()["data"]["extraction_mode"] == "cached_source"
        assert mock_get.call_count == 1
        assert mock_stream.call_count == 1


@pytest.mark.asyncio
async def test_instagram_blocked_login_wall_and_caption_fallback(
    client: AsyncClient, auth_headers: dict
):
    login_wall_html = b"<html><head><title>Login - Instagram</title></head><body>accounts/login</body></html>"
    mock_ig_resp = MagicMock(spec=Response)
    mock_ig_resp.status_code = 200
    mock_ig_resp.headers = {"content-type": "text/html"}
    mock_ig_resp.content = login_wall_html

    with patch(
        "app.core.url_validator.socket.getaddrinfo",
        return_value=[(2, 1, 6, "", ("157.240.1.174", 443))],
    ), patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_ig_resp):
        # Without user caption -> asks gracefully for manual input
        first_resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={"url": "https://www.instagram.com/reel/xyz789/"},
            headers=auth_headers,
        )
        assert first_resp.status_code == 201
        first_data = first_resp.json()["data"]
        assert first_data["source_type"] == "instagram"
        assert first_data["extraction_status"] == "manual_input_required"
        assert "caption" in (first_data["uncertainty_notes"] or "").lower()

        # Re-submitting with user caption succeeds cleanly
        second_resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={
                "url": "https://www.instagram.com/reel/xyz789/",
                "user_caption": "Best spots in Lisbon: Pasteis de Belem and Alfama Viewpoint!",
                "city_hint": "Lisbon",
            },
            headers=auth_headers,
        )
        assert second_resp.status_code == 201
        second_data = second_resp.json()["data"]
        assert second_data["extraction_status"] == "completed"
        assert second_data["extraction_mode"] == "user_text"
        assert len(second_data["findings"]) >= 1


@pytest.mark.asyncio
async def test_upload_media_magic_byte_validation_and_analysis(
    client: AsyncClient, auth_headers: dict
):
    # Spoofed non-PNG payload claiming image/png -> 422 ValidationError
    bad_b64 = base64.b64encode(b"NOT_A_REAL_PNG_FILE").decode("ascii")
    bad_resp = await client.post(
        "/api/v1/inspirations/upload",
        json={
            "filename": "fake.png",
            "mime_type": "image/png",
            "base64_data": bad_b64,
        },
        headers=auth_headers,
    )
    assert bad_resp.status_code == 422
    assert bad_resp.json()["error"]["code"] == "VALIDATION_ERROR"

    # Valid minimal PNG header -> succeeds
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    valid_b64 = f"data:image/png;base64,{base64.b64encode(valid_png).decode('ascii')}"
    ok_resp = await client.post(
        "/api/v1/inspirations/upload",
        json={
            "filename": "kyoto-shrine.png",
            "mime_type": "image/png",
            "base64_data": valid_b64,
            "user_notes": "Kiyomizu Dera Temple view in Kyoto",
            "city_hint": "Kyoto",
        },
        headers=auth_headers,
    )
    assert ok_resp.status_code == 201
    data = ok_resp.json()["data"]
    assert data["source_type"] == "image_upload"
    assert data["extraction_mode"] == "multimodal_image"
    assert len(data["findings"]) >= 1


@pytest.mark.asyncio
async def test_daily_upload_quota_enforces_429(client: AsyncClient, auth_headers: dict):
    # Upload 5 unique valid JPEGs (reaches limit of 5/day)
    for idx in range(5):
        payload_bytes = b"\xff\xd8\xff\xe0" + f"unique-photo-{idx}".encode("utf-8") + b"\x00" * 16
        resp = await client.post(
            "/api/v1/inspirations/upload",
            json={
                "filename": f"photo-{idx}.jpg",
                "mime_type": "image/jpeg",
                "base64_data": base64.b64encode(payload_bytes).decode("ascii"),
                "city_hint": "Paris",
            },
            headers=auth_headers,
        )
        assert resp.status_code == 201

    quota_resp = await client.get("/api/v1/inspirations/quota", headers=auth_headers)
    assert quota_resp.status_code == 200
    assert quota_resp.json()["data"]["upload_analyses_used_today"] == 5

    # 6th unique upload exceeds daily quota -> 429 QUOTA_EXCEEDED
    sixth_bytes = b"\xff\xd8\xff\xe0unique-photo-overflow\x00"
    overflow_resp = await client.post(
        "/api/v1/inspirations/upload",
        json={
            "filename": "photo-6.jpg",
            "mime_type": "image/jpeg",
            "base64_data": base64.b64encode(sixth_bytes).decode("ascii"),
        },
        headers=auth_headers,
    )
    assert overflow_resp.status_code == 429
    assert overflow_resp.json()["error"]["code"] == "QUOTA_EXCEEDED"


@pytest.mark.asyncio
async def test_approve_and_apply_finding_to_trip_pins_activity_and_enforces_isolation(
    client: AsyncClient, auth_headers: dict, other_user_headers: dict
):
    trip_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Rome Food & History",
            "start_date": "2026-10-12",
            "end_date": "2026-10-14",
            "destination_city": "Rome",
            "destination_country": "Italy",
            "party_size": 2,
        },
        headers=auth_headers,
    )
    assert trip_resp.status_code == 201
    trip_id = trip_resp.json()["data"]["id"]

    # Analyze pasted snippet cleanly
    analyze_resp = await client.post(
        "/api/v1/inspirations/analyze",
        json={
            "user_caption": "Must visit Colosseum Arena and Trastevere Market in Rome.",
            "trip_id": trip_id,
        },
        headers=auth_headers,
    )
    assert analyze_resp.status_code == 201
    findings = analyze_resp.json()["data"]["findings"]
    assert len(findings) >= 1
    finding_id = findings[0]["id"]

    # User B cannot approve or apply User A's finding
    forbidden_patch = await client.patch(
        f"/api/v1/inspirations/findings/{finding_id}",
        json={"approval_status": "approved"},
        headers=other_user_headers,
    )
    assert forbidden_patch.status_code == 403

    # User A saves then applies finding to Day 1 -> pins an Activity with is_user_approved=True
    save_resp = await client.patch(
        f"/api/v1/inspirations/findings/{finding_id}",
        json={"approval_status": "saved_for_later"},
        headers=auth_headers,
    )
    assert save_resp.status_code == 200
    assert save_resp.json()["data"]["approval_status"] == "saved_for_later"

    apply_resp = await client.post(
        f"/api/v1/inspirations/findings/{finding_id}/apply-to-trip",
        json={"trip_id": trip_id, "day_number": 1},
        headers=auth_headers,
    )
    assert apply_resp.status_code == 200
    applied = apply_resp.json()["data"]
    assert applied["finding"]["approval_status"] == "approved"
    assert applied["finding"]["pinned_activity_id"] == applied["activity_id"]

    days_resp = await client.get(f"/api/v1/trips/{trip_id}/days", headers=auth_headers)
    assert days_resp.status_code == 200
    day1_acts = days_resp.json()["data"][0]["activities"]
    assert len(day1_acts) == 1
    assert day1_acts[0]["is_user_approved"] is True
    assert day1_acts[0]["provenance_metadata"]["source"] == "inspiration_finding"


@pytest.mark.asyncio
async def test_batch_apply_distributes_days_unapprove_removes_and_plan_preserves_approved_findings(
    client: AsyncClient, auth_headers: dict, test_session: AsyncSession
):
    await test_session.execute(text("PRAGMA foreign_keys=ON"))
    trip_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Tokyo YouTube Adventure",
            "start_date": "2026-11-10",
            "end_date": "2026-11-12",
            "destination_city": "Tokyo",
            "destination_country": "Japan",
            "party_size": 2,
        },
        headers=auth_headers,
    )
    assert trip_resp.status_code == 201
    trip_id = trip_resp.json()["data"]["id"]

    # Analyze YouTube link with 3 timestamped spots
    oembed_json = json.dumps(
        {
            "title": "Tokyo in 3 Days Guide",
            "author_name": "Roamly Creator",
            "thumbnail_url": "https://i.ytimg.com/vi/tokyo123/hqdefault.jpg",
        }
    ).encode("utf-8")
    watch_html = (
        b'<html><head><title>Tokyo in 3 Days Guide</title></head>'
        b'<body>"shortDescription":"00:30 Senso-ji Temple\\n03:15 Tsukiji Outer Market\\n06:45 Meiji Jingu Shrine"</body></html>'
    )
    mock_oembed_resp = MagicMock(spec=Response)
    mock_oembed_resp.status_code = 200
    mock_oembed_resp.headers = {"content-type": "application/json"}
    mock_oembed_resp.content = oembed_json

    with patch(
        "app.core.url_validator.socket.getaddrinfo",
        return_value=[(2, 1, 6, "", ("142.250.190.78", 443))],
    ), patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_oembed_resp), patch(
        "httpx.AsyncClient.stream",
        side_effect=lambda *args, **kwargs: _make_stream_response(watch_html),
    ):
        analyze_resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={"url": "https://www.youtube.com/watch?v=tokyo123", "city_hint": "Tokyo"},
            headers=auth_headers,
        )
        assert analyze_resp.status_code == 201
        findings = analyze_resp.json()["data"]["findings"]
        assert len(findings) >= 3

    # Approve and batch-apply only the first 2 findings (leaving the 3rd unselected/pending)
    selected_ids = [findings[0]["id"], findings[1]["id"]]
    unselected_id = findings[2]["id"]

    batch_resp = await client.post(
        "/api/v1/inspirations/apply-batch",
        json={"trip_id": trip_id, "finding_ids": selected_ids},
        headers=auth_headers,
    )
    assert batch_resp.status_code == 200
    batch_data = batch_resp.json()["data"]
    assert batch_data["total_applied"] == 2
    assigned_days = [item["day_number"] for item in batch_data["applied"]]
    # Auto-fit spreads 2 findings across Day 1 and Day 2
    assert assigned_days == [1, 2]

    # Idempotent repeat batch call must not create duplicates
    repeat_resp = await client.post(
        "/api/v1/inspirations/apply-batch",
        json={"trip_id": trip_id, "finding_ids": selected_ids},
        headers=auth_headers,
    )
    assert repeat_resp.status_code == 200

    days_after_batch = (await client.get(f"/api/v1/trips/{trip_id}/days", headers=auth_headers)).json()["data"]
    total_acts = sum(len(d["activities"]) for d in days_after_batch)
    assert total_acts == 2

    # Unapproving finding[1] removes its Activity from the itinerary cleanly
    unapprove_resp = await client.patch(
        f"/api/v1/inspirations/findings/{selected_ids[1]}",
        json={"approval_status": "pending", "trip_id": trip_id},
        headers=auth_headers,
    )
    assert unapprove_resp.status_code == 200
    assert unapprove_resp.json()["data"]["pinned_activity_id"] is None

    days_after_unapprove = (await client.get(f"/api/v1/trips/{trip_id}/days", headers=auth_headers)).json()["data"]
    assert sum(len(d["activities"]) for d in days_after_unapprove) == 1

    # Running AI Itinerary Planner keeps the approved finding pinned and ignores the unselected finding
    plan_resp = await client.post(
        f"/api/v1/agents/trips/{trip_id}/plan",
        json={},
        headers=auth_headers,
    )
    assert plan_resp.status_code == 200
    planned_days = plan_resp.json()["data"]["itinerary_days"]
    planned_acts = [act for day in planned_days for act in day["activities"]]
    approved_name = findings[0]["name"].lower()
    unselected_name = findings[2]["name"].lower()
    assert any(approved_name in a["name"].lower() or a["name"].lower() in approved_name for a in planned_acts)
    matching_approved = [
        a for a in planned_acts if a["provenance_metadata"].get("finding_id") == selected_ids[0]
    ]
    assert len(matching_approved) == 1
    assert matching_approved[0]["is_user_approved"] is True
    assert not any(a["provenance_metadata"].get("finding_id") == unselected_id for a in planned_acts)


@pytest.mark.asyncio
async def test_initial_quiz_youtube_inspirations_added_to_full_itinerary_with_food_and_rest(
    client: AsyncClient, auth_headers: dict, test_session: AsyncSession
):
    # Enforce strict FK checks just like PostgreSQL to guard against pinned_activity_id flush order bugs
    await test_session.execute(text("PRAGMA foreign_keys=ON"))

    # 1. Analyze a YouTube video BEFORE creating the trip (simulating Step 4 of CreateTripWizard)
    oembed_json = json.dumps(
        {
            "title": "Top 4 Hidden Gems in Shanghai",
            "author_name": "Roamly Explorer",
            "thumbnail_url": "https://i.ytimg.com/vi/shanghai4/hqdefault.jpg",
        }
    ).encode("utf-8")
    watch_html = (
        b'<html><head><title>Top 4 Hidden Gems in Shanghai</title></head>'
        b'<body>"shortDescription":"00:30 Yu Garden\\n02:15 Jade Buddha Temple\\n04:10 Jing An Temple\\n06:20 Tianzifang Alleys"</body></html>'
    )
    mock_oembed_resp = MagicMock(spec=Response)
    mock_oembed_resp.status_code = 200
    mock_oembed_resp.headers = {"content-type": "application/json"}
    mock_oembed_resp.content = oembed_json

    with patch(
        "app.core.url_validator.socket.getaddrinfo",
        return_value=[(2, 1, 6, "", ("142.250.190.78", 443))],
    ), patch("httpx.AsyncClient.get", new_callable=AsyncMock, return_value=mock_oembed_resp), patch(
        "httpx.AsyncClient.stream",
        side_effect=lambda *args, **kwargs: _make_stream_response(watch_html),
    ):
        analyze_resp = await client.post(
            "/api/v1/inspirations/analyze",
            json={"url": "https://www.youtube.com/watch?v=shanghai4", "city_hint": "Shanghai"},
            headers=auth_headers,
        )
        assert analyze_resp.status_code == 201
        findings = analyze_resp.json()["data"]["findings"]
        assert len(findings) >= 4

    approved_ids = [f["id"] for f in findings[:4]]

    # 2. User creates a 3-day trip in the Option Quiz
    trip_resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "3 Days in Shanghai",
            "start_date": "2026-12-10",
            "end_date": "2026-12-12",
            "destination_city": "Shanghai",
            "destination_country": "China",
            "party_size": 2,
        },
        headers=auth_headers,
    )
    assert trip_resp.status_code == 201
    trip_id = trip_resp.json()["data"]["id"]

    # 3. Link approved findings to the trip (wizard flow) and run AI plan
    for fid in approved_ids:
        patch_resp = await client.patch(
            f"/api/v1/inspirations/findings/{fid}",
            json={"approval_status": "approved", "trip_id": trip_id},
            headers=auth_headers,
        )
        assert patch_resp.status_code == 200

    # Also pre-apply batch first to verify re-planning over existing skeleton days preserves FKs safely
    batch_resp = await client.post(
        "/api/v1/inspirations/apply-batch",
        json={"trip_id": trip_id, "finding_ids": approved_ids},
        headers=auth_headers,
    )
    assert batch_resp.status_code == 200

    plan_resp = await client.post(
        f"/api/v1/agents/trips/{trip_id}/plan",
        json={},
        headers=auth_headers,
    )
    assert plan_resp.status_code == 200

    planned_days = plan_resp.json()["data"]["itinerary_days"]
    assert len(planned_days) == 3

    all_acts = []
    for day in planned_days:
        acts = day["activities"]
        all_acts.extend(acts)
        # Every day must still have dining, rest (relaxation), and non-inspiration sightseeing/culture
        assert any(a["category"] == "dining" for a in acts), f"Day {day['day_number']} missing dining"
        assert any(a["category"] == "relaxation" for a in acts), f"Day {day['day_number']} missing rest break"
        assert any(
            a["category"] not in ("dining", "relaxation")
            and a["provenance_metadata"].get("source") != "inspiration_finding"
            for a in acts
        ), f"Day {day['day_number']} missing non-inspiration highlight"
        # Chronological sort verification
        start_times = [a["start_time"] for a in acts if a.get("start_time")]
        assert start_times == sorted(start_times)

    # All 4 approved YouTube spots are preserved as user-approved additions
    planned_finding_ids = {
        a["provenance_metadata"].get("finding_id")
        for a in all_acts
        if a["provenance_metadata"].get("source") == "inspiration_finding"
    }
    assert set(approved_ids).issubset(planned_finding_ids)
    for act in all_acts:
        if act["provenance_metadata"].get("finding_id") in approved_ids:
            assert act["is_user_approved"] is True

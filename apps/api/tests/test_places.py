import pytest
from httpx import AsyncClient, Response
from unittest.mock import patch, AsyncMock, MagicMock

from app.providers.base import ProvenanceSource
from app.providers.places.nominatim import NominatimPlacesProvider


@pytest.mark.asyncio
async def test_nominatim_provider_geocode_and_search_direct():
    NominatimPlacesProvider.clear_cache()
    provider = NominatimPlacesProvider()

    geocode_payload = [
        {
            "place_id": 123456,
            "lat": "35.6768601",
            "lon": "139.7638947",
            "display_name": "Tokyo, Japan",
        }
    ]
    search_payload = [
        {
            "place_id": 987654,
            "name": "Ichiran Shibuya",
            "type": "restaurant",
            "display_name": "Ichiran Shibuya, Shibuya-ku, Tokyo, Japan",
            "lat": "35.6612",
            "lon": "139.7005",
        }
    ]

    mock_geo_resp = MagicMock(spec=Response)
    mock_geo_resp.status_code = 200
    mock_geo_resp.json.return_value = geocode_payload
    mock_geo_resp.raise_for_status = MagicMock()

    mock_search_resp = MagicMock(spec=Response)
    mock_search_resp.status_code = 200
    mock_search_resp.json.return_value = search_payload
    mock_search_resp.raise_for_status = MagicMock()

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get, patch(
        "app.providers.places.nominatim.asyncio.sleep", new_callable=AsyncMock
    ):
        mock_get.side_effect = [mock_geo_resp, mock_search_resp]

        geo_result = await provider.geocode_destination("Tokyo", "Japan")
        assert geo_result.provenance.provider_name == "NominatimPlacesProvider"
        assert geo_result.provenance.is_live is True
        assert abs(geo_result.data.latitude - 35.6768601) < 1e-6
        assert abs(geo_result.data.longitude - 139.7638947) < 1e-6

        search_result = await provider.search_places("ramen", "Tokyo", limit=5)
        assert search_result.provenance.provider_name == "NominatimPlacesProvider"
        assert len(search_result.data) == 1
        assert search_result.data[0].name == "Ichiran Shibuya"
        assert search_result.data[0].category == "restaurant"


@pytest.mark.asyncio
async def test_nominatim_cache_hit_and_rate_limit_throttle():
    NominatimPlacesProvider.clear_cache()
    provider = NominatimPlacesProvider()

    resp_paris = MagicMock(spec=Response)
    resp_paris.status_code = 200
    resp_paris.json.return_value = [
        {"place_id": 1, "lat": "48.8566", "lon": "2.3522", "display_name": "Paris, France"}
    ]
    resp_paris.raise_for_status = MagicMock()

    resp_lyon = MagicMock(spec=Response)
    resp_lyon.status_code = 200
    resp_lyon.json.return_value = [
        {"place_id": 2, "lat": "45.7640", "lon": "4.8357", "display_name": "Lyon, France"}
    ]
    resp_lyon.raise_for_status = MagicMock()

    with patch("httpx.AsyncClient.get", new_callable=AsyncMock) as mock_get, patch(
        "app.providers.places.nominatim.asyncio.sleep", new_callable=AsyncMock
    ) as mock_sleep:
        mock_get.side_effect = [resp_paris, resp_lyon]

        first = await provider.geocode_destination("Paris", "France")
        assert first.provenance.source == ProvenanceSource.LIVE_PROVIDER
        assert mock_get.call_count == 1
        assert mock_sleep.call_count == 0

        # Identical query should hit TTL cache with 0 network or sleep calls
        cached = await provider.geocode_destination("paris", "france")
        assert cached.provenance.source == ProvenanceSource.CACHED_PROVIDER
        assert cached.provenance.is_live is False
        assert mock_get.call_count == 1
        assert mock_sleep.call_count == 0

        # Distinct query shortly after must trigger 1 req/sec throttle sleep
        second = await provider.geocode_destination("Lyon", "France")
        assert second.provenance.source == ProvenanceSource.LIVE_PROVIDER
        assert mock_get.call_count == 2
        mock_sleep.assert_awaited()


@pytest.mark.asyncio
async def test_places_endpoints_success(client: AsyncClient, auth_headers: dict):
    geo_resp = await client.get(
        "/api/v1/places/geocode",
        params={"city": "Tokyo", "country": "Japan"},
        headers=auth_headers,
    )
    assert geo_resp.status_code == 200
    geo_data = geo_resp.json()["data"]
    assert geo_data["city"] == "Tokyo"
    assert geo_data["country"] == "Japan"
    assert geo_data["latitude"] == 35.6764
    assert geo_data["longitude"] == 139.65

    search_resp = await client.get(
        "/api/v1/places/search",
        params={"query": "temples", "city": "Kyoto", "limit": 2},
        headers=auth_headers,
    )
    assert search_resp.status_code == 200
    items = search_resp.json()["data"]
    assert len(items) == 2
    assert "Kyoto" in items[0]["name"]


@pytest.mark.asyncio
async def test_places_endpoints_require_auth(client: AsyncClient):
    resp_geo = await client.get(
        "/api/v1/places/geocode",
        params={"city": "Tokyo", "country": "Japan"},
    )
    assert resp_geo.status_code == 401

    resp_search = await client.get(
        "/api/v1/places/search",
        params={"query": "temples", "city": "Kyoto"},
    )
    assert resp_search.status_code == 401


@pytest.mark.asyncio
async def test_create_trip_resolves_city_coordinates(client: AsyncClient, auth_headers: dict):
    resp = await client.post(
        "/api/v1/trips",
        json={
            "title": "Tokyo Adventure",
            "start_date": "2026-11-20",
            "end_date": "2026-11-22",
            "destination_city": "Tokyo",
            "destination_country": "Japan",
            "party_size": 2,
        },
        headers=auth_headers,
    )
    assert resp.status_code == 201
    coords = resp.json()["data"]["destination"]["coordinates"]
    assert coords["latitude"] == 35.6764
    assert coords["longitude"] == 139.65

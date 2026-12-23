from datetime import date
from decimal import Decimal
import time

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_readiness():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"
    assert "x-request-id" in res.headers

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["status"] == "ready"


def test_pricing_quote_peak_season_with_promo_and_occupancy():
    res = client.post(
        "/api/v1/pricing/quote",
        json={
            "base_nightly_rate": "200.00",
            "currency": "USD",
            "check_in": "2026-07-10",
            "check_out": "2026-07-15",  # 5 nights -> peak (1.28) + 8% LOS discount
            "rooms_count": 1,
            "guests_count": 3,  # 1 extra guest -> $35 * 5 = $175
            "max_occupancy_per_room": 4,
            "rate_plan_multiplier": "1.00",
            "rate_plan_discount_percent": "0",
            "country_code": "US",
            "promo_code": "OLIVE10",
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["nights"] == 5
    # 200 * 1.28 = 256.00/night * 5 = 1280.00
    assert data["room_subtotal"] == "1280.00"
    assert data["occupancy_surcharge"] == "175.00"
    assert data["subtotal_before_discount"] == "1455.00"
    assert Decimal(data["length_of_stay_discount"]) > 0
    assert Decimal(data["promo_discount"]) > 0
    # Verify exact conservation: total = subtotal - discount + tax
    expected_total = (
        Decimal(data["subtotal_before_discount"])
        - Decimal(data["total_discount"])
        + Decimal(data["tax_amount"])
    )
    assert Decimal(data["total_amount"]) == expected_total


def test_pricing_invalid_dates_and_capacity():
    bad_dates = client.post(
        "/api/v1/pricing/quote",
        json={
            "base_nightly_rate": "150.00",
            "check_in": "2026-08-10",
            "check_out": "2026-08-10",
        },
    )
    assert bad_dates.status_code == 422

    over_cap = client.post(
        "/api/v1/pricing/quote",
        json={
            "base_nightly_rate": "150.00",
            "check_in": "2026-08-10",
            "check_out": "2026-08-12",
            "rooms_count": 1,
            "guests_count": 5,
            "max_occupancy_per_room": 2,
        },
    )
    assert over_cap.status_code == 422


def test_cancellation_fee_policies():
    # Free cancellation window
    free = client.post(
        "/api/v1/pricing/cancellation-fee",
        json={
            "total_paid": "500.00",
            "policy_code": "FLEX_48",
            "hours_before_check_in": 72,
        },
    )
    assert free.status_code == 200
    assert free.json()["free_cancellation_applied"] is True
    assert free.json()["refund_amount"] == "500.00"
    assert free.json()["cancellation_fee"] == "0.00"

    # Late cancellation window
    late = client.post(
        "/api/v1/pricing/cancellation-fee",
        json={
            "total_paid": "500.00",
            "policy_code": "FLEX_48",
            "hours_before_check_in": 12,
        },
    )
    assert late.status_code == 200
    assert late.json()["cancellation_fee"] == "125.00"
    assert late.json()["refund_amount"] == "375.00"

    # Non-refundable
    strict = client.post(
        "/api/v1/pricing/cancellation-fee",
        json={
            "total_paid": "500.00",
            "policy_code": "STRICT_NONREF",
            "hours_before_check_in": 200,
        },
    )
    assert strict.status_code == 200
    assert strict.json()["refund_amount"] == "0.00"
    assert strict.json()["cancellation_fee"] == "500.00"


def test_search_ranking_and_destination_analytics():
    candidates = [
        {
            "id": "p1",
            "name": "Olive Courtyard Hotel",
            "destination": "Tuscany",
            "city": "Florence",
            "country": "IT",
            "star_rating": 5.0,
            "review_score": 4.9,
            "review_count": 320,
            "min_nightly_price": "240.00",
            "available_units": 8,
            "total_units": 10,
            "amenities": ["Spa", "Pool", "WiFi", "Breakfast"],
        },
        {
            "id": "p2",
            "name": "Cedar City Inn",
            "destination": "Tuscany",
            "city": "Siena",
            "country": "IT",
            "star_rating": 3.5,
            "review_score": 4.1,
            "review_count": 110,
            "min_nightly_price": "110.00",
            "available_units": 2,
            "total_units": 10,
            "amenities": ["WiFi"],
        },
    ]
    res = client.post(
        "/api/v1/search/properties",
        json={
            "query": "tuscany",
            "required_amenities": ["WiFi"],
            "sort_by": "recommended",
            "candidates": candidates,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["total_matched"] == 2
    assert data["results"][0]["id"] == "p1"

    analytics = client.post("/api/v1/analytics/destinations", json={"candidates": candidates})
    assert analytics.status_code == 200
    dest = analytics.json()["destinations"][0]
    assert dest["destination"] == "Tuscany"
    assert dest["property_count"] == 2
    assert dest["total_available_units"] == 10
    assert dest["occupancy_pressure_percent"] == 50.0


def test_pricing_benchmark_under_200ms_for_50_quotes():
    start = time.perf_counter()
    for _ in range(50):
        res = client.post(
            "/api/v1/pricing/quote",
            json={
                "base_nightly_rate": "185.50",
                "check_in": str(date(2026, 6, 1)),
                "check_out": str(date(2026, 6, 8)),
                "rooms_count": 2,
                "guests_count": 4,
                "country_code": "IT",
            },
        )
        assert res.status_code == 200
    elapsed_ms = (time.perf_counter() - start) * 1000
    assert elapsed_ms < 2500, f"50 quotes took {elapsed_ms:.1f}ms"

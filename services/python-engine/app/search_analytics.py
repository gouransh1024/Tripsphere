from __future__ import annotations

from collections import defaultdict
from decimal import Decimal

from .schemas import (
    DestinationAnalyticsRequest,
    DestinationAnalyticsResponse,
    DestinationMetric,
    RankedProperty,
    SearchRankRequest,
    SearchRankResponse,
    money,
)

RANKING_FORMULA = (
    "0.30*availability_ratio + 0.25*(review_score/5) + "
    "0.20*price_competitiveness + 0.15*(star_rating/5) + 0.10*amenity_match"
)


def rank_properties(req: SearchRankRequest) -> SearchRankResponse:
    query = (req.query or "").strip().lower()
    req_amenities = {a.strip().lower() for a in req.required_amenities if a.strip()}

    filtered = []
    for p in req.candidates:
        if query and not (
            query in p.name.lower()
            or query in p.destination.lower()
            or query in p.city.lower()
            or query in p.country.lower()
        ):
            continue
        if req.min_price is not None and p.min_nightly_price < req.min_price:
            continue
        if req.max_price is not None and p.min_nightly_price > req.max_price:
            continue
        if req.min_stars is not None and p.star_rating < req.min_stars:
            continue
        p_amenities = {a.lower() for a in p.amenities}
        if req_amenities and not req_amenities.issubset(p_amenities):
            continue
        filtered.append(p)

    if not filtered:
        return SearchRankResponse(total_matched=0, ranking_formula=RANKING_FORMULA, results=[])

    prices = [float(p.min_nightly_price) for p in filtered]
    min_p, max_p = min(prices), max(prices)
    price_span = max(max_p - min_p, 1.0)

    ranked: list[RankedProperty] = []
    for p in filtered:
        availability_ratio = min(1.0, p.available_units / p.total_units)
        review_norm = p.review_score / 5.0
        price_comp = 1.0 if max_p == min_p else (max_p - float(p.min_nightly_price)) / price_span
        star_norm = p.star_rating / 5.0
        if req_amenities:
            p_amenities = {a.lower() for a in p.amenities}
            amenity_match = len(req_amenities & p_amenities) / len(req_amenities)
        else:
            amenity_match = min(1.0, len(p.amenities) / 6.0)

        score = (
            0.30 * availability_ratio
            + 0.25 * review_norm
            + 0.20 * price_comp
            + 0.15 * star_norm
            + 0.10 * amenity_match
        )
        ranked.append(
            RankedProperty(
                id=p.id,
                name=p.name,
                destination=p.destination,
                city=p.city,
                country=p.country,
                star_rating=p.star_rating,
                review_score=p.review_score,
                min_nightly_price=f"{money(p.min_nightly_price):.2f}",
                available_units=p.available_units,
                total_units=p.total_units,
                ranking_score=round(score, 4),
                score_components={
                    "availability": round(availability_ratio, 3),
                    "review": round(review_norm, 3),
                    "price_competitiveness": round(price_comp, 3),
                    "star_rating": round(star_norm, 3),
                    "amenity_match": round(amenity_match, 3),
                },
            )
        )

    if req.sort_by == "price_asc":
        ranked.sort(key=lambda x: Decimal(x.min_nightly_price))
    elif req.sort_by == "price_desc":
        ranked.sort(key=lambda x: Decimal(x.min_nightly_price), reverse=True)
    elif req.sort_by == "rating_desc":
        ranked.sort(key=lambda x: x.review_score, reverse=True)
    else:
        ranked.sort(key=lambda x: x.ranking_score, reverse=True)

    total_matched = len(ranked)
    page = ranked[req.offset : req.offset + req.limit]
    return SearchRankResponse(
        total_matched=total_matched,
        ranking_formula=RANKING_FORMULA,
        results=page,
    )


def aggregate_destination_analytics(req: DestinationAnalyticsRequest) -> DestinationAnalyticsResponse:
    grouped = defaultdict(list)
    for c in req.candidates:
        grouped[c.destination].append(c)

    metrics: list[DestinationMetric] = []
    for dest, items in sorted(grouped.items()):
        avg_price = sum((i.min_nightly_price for i in items), Decimal("0")) / Decimal(len(items))
        avg_rating = sum(i.review_score for i in items) / len(items)
        avail = sum(i.available_units for i in items)
        total = sum(i.total_units for i in items)
        occ_pressure = ((total - avail) / total * 100.0) if total > 0 else 0.0
        metrics.append(
            DestinationMetric(
                destination=dest,
                property_count=len(items),
                average_nightly_price=f"{money(avg_price):.2f}",
                average_review_score=round(avg_rating, 2),
                total_available_units=avail,
                occupancy_pressure_percent=round(occ_pressure, 1),
            )
        )

    return DestinationAnalyticsResponse(destinations=metrics)

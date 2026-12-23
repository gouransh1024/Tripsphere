from __future__ import annotations

from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from typing import Literal
from pydantic import BaseModel, Field, model_validator

TWO_PLACES = Decimal("0.01")


def money(value: Decimal | int | float | str) -> Decimal:
    """Round strictly to 2 decimal places using ROUND_HALF_UP."""
    return Decimal(str(value)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


class PricingQuoteRequest(BaseModel):
    base_nightly_rate: Decimal = Field(..., gt=0, description="Base nightly room rate")
    currency: str = Field(default="USD", min_length=3, max_length=3)
    check_in: date
    check_out: date
    rooms_count: int = Field(default=1, ge=1, le=10)
    guests_count: int = Field(default=2, ge=1, le=40)
    max_occupancy_per_room: int = Field(default=2, ge=1, le=8)
    rate_plan_multiplier: Decimal = Field(default=Decimal("1.00"), gt=0, le=5)
    rate_plan_discount_percent: Decimal = Field(default=Decimal("0"), ge=0, le=50)
    country_code: str = Field(default="US", min_length=2, max_length=2)
    promo_code: str | None = Field(default=None, max_length=32)

    @model_validator(mode="after")
    def validate_dates_and_capacity(self) -> "PricingQuoteRequest":
        if self.check_out <= self.check_in:
            raise ValueError("check_out must be strictly after check_in")
        if self.guests_count > self.rooms_count * self.max_occupancy_per_room:
            raise ValueError("guests_count exceeds total room capacity")
        self.currency = self.currency.upper()
        self.country_code = self.country_code.upper()
        return self


class NightlyBreakdown(BaseModel):
    stay_date: date
    season: Literal["peak", "shoulder", "low"]
    seasonal_multiplier: str
    rate_per_room: str


class PricingQuoteResponse(BaseModel):
    currency: str
    nights: int
    rooms_count: int
    guests_count: int
    nightly_breakdown: list[NightlyBreakdown]
    room_subtotal: str
    occupancy_surcharge: str
    subtotal_before_discount: str
    rate_plan_discount: str
    length_of_stay_discount: str
    promo_discount: str
    total_discount: str
    tax_rate_percent: str
    tax_amount: str
    total_amount: str
    average_nightly_effective: str
    applied_rules: list[str]


class CancellationFeeRequest(BaseModel):
    total_paid: Decimal = Field(..., ge=0)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    policy_code: Literal["FLEX_48", "MOD_72", "STRICT_NONREF"]
    hours_before_check_in: Decimal = Field(..., description="Hours remaining until property check-in time")
    is_no_show: bool = False


class CancellationFeeResponse(BaseModel):
    currency: str
    policy_code: str
    free_cancellation_applied: bool
    fee_percent: str
    cancellation_fee: str
    refund_amount: str
    rationale: str


class PropertyCandidate(BaseModel):
    id: str
    name: str
    destination: str
    city: str
    country: str
    star_rating: float = Field(..., ge=1, le=5)
    review_score: float = Field(..., ge=0, le=5)
    review_count: int = Field(default=0, ge=0)
    min_nightly_price: Decimal = Field(..., gt=0)
    available_units: int = Field(..., ge=0)
    total_units: int = Field(..., gt=0)
    amenities: list[str] = Field(default_factory=list)


class SearchRankRequest(BaseModel):
    query: str | None = None
    min_price: Decimal | None = Field(default=None, ge=0)
    max_price: Decimal | None = Field(default=None, gt=0)
    min_stars: float | None = Field(default=None, ge=1, le=5)
    required_amenities: list[str] = Field(default_factory=list)
    sort_by: Literal["recommended", "price_asc", "price_desc", "rating_desc"] = "recommended"
    limit: int = Field(default=20, ge=1, le=100)
    offset: int = Field(default=0, ge=0)
    candidates: list[PropertyCandidate]


class RankedProperty(BaseModel):
    id: str
    name: str
    destination: str
    city: str
    country: str
    star_rating: float
    review_score: float
    min_nightly_price: str
    available_units: int
    total_units: int
    ranking_score: float
    score_components: dict[str, float]


class SearchRankResponse(BaseModel):
    total_matched: int
    ranking_formula: str
    results: list[RankedProperty]


class DestinationAnalyticsRequest(BaseModel):
    candidates: list[PropertyCandidate]


class DestinationMetric(BaseModel):
    destination: str
    property_count: int
    average_nightly_price: str
    average_review_score: float
    total_available_units: int
    occupancy_pressure_percent: float


class DestinationAnalyticsResponse(BaseModel):
    destinations: list[DestinationMetric]

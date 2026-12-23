from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from typing import Literal

from .schemas import (
    CancellationFeeRequest,
    CancellationFeeResponse,
    PricingQuoteRequest,
    PricingQuoteResponse,
    NightlyBreakdown,
    money,
)

# Configurable seasonal multipliers (by month 1..12)
SEASONAL_MULTIPLIERS: dict[int, tuple[Literal["peak", "shoulder", "low"], Decimal]] = {
    1: ("low", Decimal("0.92")),
    2: ("low", Decimal("0.95")),
    3: ("shoulder", Decimal("1.00")),
    4: ("shoulder", Decimal("1.08")),
    5: ("shoulder", Decimal("1.10")),
    6: ("peak", Decimal("1.22")),
    7: ("peak", Decimal("1.28")),
    8: ("peak", Decimal("1.25")),
    9: ("shoulder", Decimal("1.05")),
    10: ("shoulder", Decimal("1.02")),
    11: ("low", Decimal("0.96")),
    12: ("peak", Decimal("1.30")),
}

TAX_RATES_BY_COUNTRY: dict[str, Decimal] = {
    "US": Decimal("12.00"),
    "GB": Decimal("20.00"),
    "FR": Decimal("10.00"),
    "IT": Decimal("10.00"),
    "JP": Decimal("10.00"),
    "IN": Decimal("18.00"),
    "ES": Decimal("10.00"),
    "MA": Decimal("10.00"),
}

PROMO_CODES: dict[str, Decimal] = {
    "OLIVE10": Decimal("10.00"),
    "TRIPSAVE15": Decimal("15.00"),
    "EARLYBIRD5": Decimal("5.00"),
}

POLICY_RULES: dict[str, tuple[Decimal, Decimal, Decimal]] = {
    # policy_code: (free_cancel_hours_before, late_fee_percent, no_show_fee_percent)
    "FLEX_48": (Decimal("48"), Decimal("25.00"), Decimal("100.00")),
    "MOD_72": (Decimal("72"), Decimal("50.00"), Decimal("100.00")),
    "STRICT_NONREF": (Decimal("0"), Decimal("100.00"), Decimal("100.00")),
}

EXTRA_GUEST_FEE_PER_NIGHT = Decimal("35.00")


def calculate_pricing_quote(req: PricingQuoteRequest) -> PricingQuoteResponse:
    """Calculate deterministic reservation price quote using Decimal arithmetic."""
    nights = (req.check_out - req.check_in).days
    breakdown: list[NightlyBreakdown] = []
    room_subtotal = Decimal("0.00")
    applied_rules: list[str] = []

    for offset in range(nights):
        stay_date = req.check_in + timedelta(days=offset)
        season, season_mult = SEASONAL_MULTIPLIERS[stay_date.month]
        nightly_rate = money(req.base_nightly_rate * req.rate_plan_multiplier * season_mult)
        room_subtotal += nightly_rate * req.rooms_count
        breakdown.append(
            NightlyBreakdown(
                stay_date=stay_date,
                season=season,
                seasonal_multiplier=f"{season_mult:.2f}",
                rate_per_room=f"{nightly_rate:.2f}",
            )
        )

    room_subtotal = money(room_subtotal)
    applied_rules.append(f"seasonal_pricing_applied:{nights}_nights")

    # Occupancy surcharge: first 2 guests per room are included in base rate
    included_guests = req.rooms_count * 2
    extra_guests = max(0, req.guests_count - included_guests)
    occupancy_surcharge = money(Decimal(extra_guests) * EXTRA_GUEST_FEE_PER_NIGHT * Decimal(nights))
    if extra_guests > 0:
        applied_rules.append(f"occupancy_surcharge:{extra_guests}_extra_guests")

    subtotal_before_discount = money(room_subtotal + occupancy_surcharge)

    # 1. Rate-plan discount
    rate_plan_discount = money(subtotal_before_discount * (req.rate_plan_discount_percent / Decimal("100")))
    if rate_plan_discount > 0:
        applied_rules.append(f"rate_plan_discount:{req.rate_plan_discount_percent}%")

    # 2. Length-of-stay discount
    los_percent = Decimal("0")
    if nights >= 7:
        los_percent = Decimal("12.00")
        applied_rules.append("length_of_stay_discount:12%_7plus_nights")
    elif nights >= 5:
        los_percent = Decimal("8.00")
        applied_rules.append("length_of_stay_discount:8%_5plus_nights")

    running_after_rp = subtotal_before_discount - rate_plan_discount
    length_of_stay_discount = money(running_after_rp * (los_percent / Decimal("100")))

    # 3. Promo code discount
    promo_discount = Decimal("0.00")
    if req.promo_code:
        code = req.promo_code.strip().upper()
        if code in PROMO_CODES:
            pct = PROMO_CODES[code]
            running_after_los = running_after_rp - length_of_stay_discount
            promo_discount = money(running_after_los * (pct / Decimal("100")))
            applied_rules.append(f"promo_code:{code}:{pct}%")
        else:
            applied_rules.append(f"promo_code_ignored:{code}")

    total_discount = money(rate_plan_discount + length_of_stay_discount + promo_discount)
    taxable_amount = max(Decimal("0.00"), money(subtotal_before_discount - total_discount))

    tax_rate = TAX_RATES_BY_COUNTRY.get(req.country_code, Decimal("12.00"))
    tax_amount = money(taxable_amount * (tax_rate / Decimal("100")))
    total_amount = money(taxable_amount + tax_amount)
    avg_nightly = money(total_amount / Decimal(nights))

    return PricingQuoteResponse(
        currency=req.currency,
        nights=nights,
        rooms_count=req.rooms_count,
        guests_count=req.guests_count,
        nightly_breakdown=breakdown,
        room_subtotal=f"{room_subtotal:.2f}",
        occupancy_surcharge=f"{occupancy_surcharge:.2f}",
        subtotal_before_discount=f"{subtotal_before_discount:.2f}",
        rate_plan_discount=f"{rate_plan_discount:.2f}",
        length_of_stay_discount=f"{length_of_stay_discount:.2f}",
        promo_discount=f"{promo_discount:.2f}",
        total_discount=f"{total_discount:.2f}",
        tax_rate_percent=f"{tax_rate:.2f}",
        tax_amount=f"{tax_amount:.2f}",
        total_amount=f"{total_amount:.2f}",
        average_nightly_effective=f"{avg_nightly:.2f}",
        applied_rules=applied_rules,
    )


def calculate_cancellation_fee(req: CancellationFeeRequest) -> CancellationFeeResponse:
    """Compute cancellation fee & refund strictly per cancellation policy."""
    free_hours, late_fee_pct, no_show_pct = POLICY_RULES[req.policy_code]
    currency = req.currency.upper()

    if req.is_no_show:
        fee_pct = no_show_pct
        free_applied = False
        rationale = f"No-show policy applies ({fee_pct:.2f}% fee)."
    elif req.policy_code == "STRICT_NONREF":
        fee_pct = late_fee_pct
        free_applied = False
        rationale = "Non-refundable rate plan: 100% cancellation fee applies."
    elif req.hours_before_check_in >= free_hours:
        fee_pct = Decimal("0.00")
        free_applied = True
        rationale = f"Cancelled {req.hours_before_check_in}h before check-in (>= {free_hours}h window)."
    else:
        fee_pct = late_fee_pct
        free_applied = False
        rationale = f"Cancelled {req.hours_before_check_in}h before check-in (< {free_hours}h window): {fee_pct:.2f}% fee."

    fee = money(req.total_paid * (fee_pct / Decimal("100")))
    refund = money(max(Decimal("0.00"), req.total_paid - fee))

    return CancellationFeeResponse(
        currency=currency,
        policy_code=req.policy_code,
        free_cancellation_applied=free_applied,
        fee_percent=f"{fee_pct:.2f}",
        cancellation_fee=f"{fee:.2f}",
        refund_amount=f"{refund:.2f}",
        rationale=rationale,
    )

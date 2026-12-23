import { config } from '../config';
import { PolicyCode } from '../types';
import { enumerateStayDates, roundMoney } from '../utils/dates';

export interface QuoteInput {
  baseNightlyRate: number;
  currency: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  guestsCount: number;
  maxOccupancyPerRoom: number;
  ratePlanMultiplier: number;
  ratePlanDiscountPercent: number;
  countryCode: string;
  promoCode?: string;
}

export interface QuoteResult {
  currency: string;
  nights: number;
  subtotalBeforeDiscount: number;
  totalDiscount: number;
  taxAmount: number;
  totalAmount: number;
  taxRatePercent: number;
  occupancySurcharge: number;
  promoDiscount: number;
  lengthOfStayDiscount: number;
  source: 'python-engine' | 'local-fallback';
  appliedRules: string[];
}

export interface CancelFeeResult {
  policyCode: PolicyCode;
  freeCancellationApplied: boolean;
  feePercent: number;
  cancellationFee: number;
  refundAmount: number;
  rationale: string;
  source: 'python-engine' | 'local-fallback';
}

const SEASONAL: Record<number, number> = {
  1: 0.92, 2: 0.95, 3: 1.0, 4: 1.08, 5: 1.1, 6: 1.22,
  7: 1.28, 8: 1.25, 9: 1.05, 10: 1.02, 11: 0.96, 12: 1.3,
};

const TAXES: Record<string, number> = {
  US: 12, GB: 20, FR: 10, IT: 10, JP: 10, IN: 18, ES: 10, MA: 10,
};

const PROMOS: Record<string, number> = {
  OLIVE10: 10, TRIPSAVE15: 15, EARLYBIRD5: 5,
};

const POLICIES: Record<PolicyCode, { freeHours: number; latePct: number }> = {
  FLEX_48: { freeHours: 48, latePct: 25 },
  MOD_72: { freeHours: 72, latePct: 50 },
  STRICT_NONREF: { freeHours: 0, latePct: 100 },
};

function computeLocalQuote(input: QuoteInput): QuoteResult {
  const dates = enumerateStayDates(input.checkIn, input.checkOut);
  const nights = dates.length;
  let roomSubtotal = 0;
  for (const d of dates) {
    const month = Number(d.slice(5, 7));
    const nightly = roundMoney(input.baseNightlyRate * input.ratePlanMultiplier * (SEASONAL[month] ?? 1));
    roomSubtotal += nightly * input.roomsCount;
  }
  roomSubtotal = roundMoney(roomSubtotal);
  const extraGuests = Math.max(0, input.guestsCount - input.roomsCount * 2);
  const occupancySurcharge = roundMoney(extraGuests * 35 * nights);
  const subtotalBeforeDiscount = roundMoney(roomSubtotal + occupancySurcharge);

  const rpDisc = roundMoney(subtotalBeforeDiscount * (input.ratePlanDiscountPercent / 100));
  const losPct = nights >= 7 ? 12 : nights >= 5 ? 8 : 0;
  const losDisc = roundMoney((subtotalBeforeDiscount - rpDisc) * (losPct / 100));
  const promoKey = input.promoCode?.trim().toUpperCase();
  const promoPct = promoKey ? (PROMOS[promoKey] ?? 0) : 0;
  const promoDisc = roundMoney((subtotalBeforeDiscount - rpDisc - losDisc) * (promoPct / 100));
  const totalDiscount = roundMoney(rpDisc + losDisc + promoDisc);

  const taxable = Math.max(0, roundMoney(subtotalBeforeDiscount - totalDiscount));
  const taxRate = TAXES[input.countryCode.toUpperCase()] ?? 12;
  const taxAmount = roundMoney(taxable * (taxRate / 100));
  const totalAmount = roundMoney(taxable + taxAmount);

  return {
    currency: input.currency.toUpperCase(),
    nights,
    subtotalBeforeDiscount,
    totalDiscount,
    taxAmount,
    totalAmount,
    taxRatePercent: taxRate,
    occupancySurcharge,
    promoDiscount: promoDisc,
    lengthOfStayDiscount: losDisc,
    source: 'local-fallback',
    appliedRules: ['seasonal_pricing', ...(losPct ? [`los_${losPct}pct`] : []), ...(promoPct ? [`promo_${promoKey}`] : [])],
  };
}

export async function getPricingQuote(input: QuoteInput): Promise<QuoteResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.pythonEngineTimeoutMs);
  try {
    const res = await fetch(`${config.pythonEngineUrl}/api/v1/pricing/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        base_nightly_rate: input.baseNightlyRate.toFixed(2),
        currency: input.currency,
        check_in: input.checkIn,
        check_out: input.checkOut,
        rooms_count: input.roomsCount,
        guests_count: input.guestsCount,
        max_occupancy_per_room: input.maxOccupancyPerRoom,
        rate_plan_multiplier: input.ratePlanMultiplier.toFixed(2),
        rate_plan_discount_percent: input.ratePlanDiscountPercent.toFixed(2),
        country_code: input.countryCode,
        promo_code: input.promoCode ?? null,
      }),
    });
    if (!res.ok) {
      return computeLocalQuote(input);
    }
    const data = (await res.json()) as Record<string, unknown>;
    return {
      currency: String(data.currency),
      nights: Number(data.nights),
      subtotalBeforeDiscount: Number(data.subtotal_before_discount),
      totalDiscount: Number(data.total_discount),
      taxAmount: Number(data.tax_amount),
      totalAmount: Number(data.total_amount),
      taxRatePercent: Number(data.tax_rate_percent),
      occupancySurcharge: Number(data.occupancy_surcharge),
      promoDiscount: Number(data.promo_discount),
      lengthOfStayDiscount: Number(data.length_of_stay_discount),
      source: 'python-engine',
      appliedRules: Array.isArray(data.applied_rules) ? data.applied_rules.map(String) : [],
    };
  } catch {
    return computeLocalQuote(input);
  } finally {
    clearTimeout(timer);
  }
}

export async function getCancellationFee(
  totalPaid: number,
  currency: string,
  policyCode: PolicyCode,
  hoursBeforeCheckIn: number
): Promise<CancelFeeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.pythonEngineTimeoutMs);
  try {
    const res = await fetch(`${config.pythonEngineUrl}/api/v1/pricing/cancellation-fee`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        total_paid: totalPaid.toFixed(2),
        currency,
        policy_code: policyCode,
        hours_before_check_in: hoursBeforeCheckIn.toFixed(2),
        is_no_show: false,
      }),
    });
    if (!res.ok) throw new Error('Engine non-200');
    const data = (await res.json()) as Record<string, unknown>;
    return {
      policyCode,
      freeCancellationApplied: Boolean(data.free_cancellation_applied),
      feePercent: Number(data.fee_percent),
      cancellationFee: Number(data.cancellation_fee),
      refundAmount: Number(data.refund_amount),
      rationale: String(data.rationale),
      source: 'python-engine',
    };
  } catch {
    const rule = POLICIES[policyCode];
    const isFree = policyCode !== 'STRICT_NONREF' && hoursBeforeCheckIn >= rule.freeHours;
    const feePct = isFree ? 0 : rule.latePct;
    const fee = roundMoney(totalPaid * (feePct / 100));
    const refund = roundMoney(Math.max(0, totalPaid - fee));
    return {
      policyCode,
      freeCancellationApplied: isFree,
      feePercent: feePct,
      cancellationFee: fee,
      refundAmount: refund,
      rationale: isFree
        ? `Free cancellation applied (>= ${rule.freeHours}h before check-in).`
        : `${feePct}% policy fee applied for ${policyCode}.`,
      source: 'local-fallback',
    };
  } finally {
    clearTimeout(timer);
  }
}

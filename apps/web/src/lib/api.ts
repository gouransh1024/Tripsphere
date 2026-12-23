export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: 'traveler' | 'property_manager' | 'support_agent' | 'admin';
  createdAt: string;
}

export interface PropertySummary {
  id: string;
  slug: string;
  name: string;
  destination: string;
  city: string;
  country: string;
  countryCode: string;
  address: string;
  timezone: string;
  starRating: number;
  reviewScore: number;
  reviewCount: number;
  tagline: string;
  description: string;
  amenities: string[];
  imageUrls: string[];
  propertyType: string;
  cancellationPolicyCode: string;
  minNightlyPrice: number;
  availableUnitsForDates: number;
  hasEligibleRoom: boolean;
  rankingScore: number;
  policy?: {
    code: string;
    name: string;
    description: string;
  };
}

export interface RatePlan {
  id: string;
  roomTypeId: string;
  code: string;
  name: string;
  multiplier: number;
  includesBreakfast: boolean;
  isRefundable: boolean;
  discountPercent: number;
  minNights: number;
}

export interface RoomWithAvailability {
  id: string;
  propertyId: string;
  code: string;
  name: string;
  description: string;
  bedType: string;
  areaSqm: number;
  maxOccupancy: number;
  totalUnits: number;
  basePrice: number;
  currency: string;
  amenities: string[];
  availableUnitsForDates: number;
  meetsCapacity: boolean;
  ratePlans: RatePlan[];
}

export interface PricingQuote {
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
  source: string;
  appliedRules: string[];
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null } = {}
): Promise<T> {
  const { token, headers, ...rest } = options;
  const res = await fetch(`${API_BASE}${path}`, {
    ...rest,
    headers: {
      'content-type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers ?? {}),
    },
    cache: 'no-store',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = data?.error;
    throw new ApiError(res.status, err?.code ?? 'REQUEST_FAILED', err?.message ?? 'Request failed');
  }
  return data as T;
}

export function defaultCheckIn(offsetDays = 7): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

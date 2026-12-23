'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft, MapPin, Star, Users, Maximize2, ShieldCheck, CheckCircle2, Tag, Lock,
} from 'lucide-react';
import {
  apiFetch, defaultCheckIn, PricingQuote, PropertySummary, RoomWithAvailability,
} from '@/lib/api';
import { useAuth } from '@/components/Providers';

export default function PropertyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { accessToken, user } = useAuth();

  const [checkIn, setCheckIn] = useState(searchParams.get('checkIn') ?? defaultCheckIn(7));
  const [checkOut, setCheckOut] = useState(searchParams.get('checkOut') ?? defaultCheckIn(10));
  const [guests, setGuests] = useState(Number(searchParams.get('guests') ?? 2));
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [holdError, setHoldError] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['property', id, checkIn, checkOut, guests],
    queryFn: () =>
      apiFetch<{
        property: PropertySummary;
        policy: { code: string; name: string; description: string };
        nights: number;
        rooms: RoomWithAvailability[];
      }>(`/properties/${id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`),
  });

  useEffect(() => {
    if (data?.rooms?.length && !selectedRoomId) {
      const firstAvail = data.rooms.find((r) => r.availableUnitsForDates > 0) ?? data.rooms[0];
      setSelectedRoomId(firstAvail.id);
      setSelectedPlanId(firstAvail.ratePlans[0]?.id ?? null);
    }
  }, [data, selectedRoomId]);

  const quoteQuery = useQuery({
    queryKey: ['quote', selectedRoomId, selectedPlanId, checkIn, checkOut, guests, promoCode],
    enabled: Boolean(selectedRoomId && selectedPlanId),
    queryFn: () =>
      apiFetch<{ quote: PricingQuote }>('/pricing/quote', {
        method: 'POST',
        body: JSON.stringify({
          roomTypeId: selectedRoomId,
          ratePlanId: selectedPlanId,
          checkIn,
          checkOut,
          roomsCount: 1,
          guestsCount: guests,
          promoCode: promoCode.trim() || undefined,
        }),
      }),
  });

  const handleCreateHold = async () => {
    setHoldError(null);
    if (!user || !accessToken) {
      router.push(`/login?next=/properties/${id}`);
      return;
    }
    if (!selectedRoomId || !selectedPlanId) return;
    setHolding(true);
    try {
      const res = await apiFetch<{ hold: { id: string; expiresAt: string }; quote: PricingQuote }>(
        '/holds',
        {
          method: 'POST',
          token: accessToken,
          headers: { 'idempotency-key': `hold_${selectedRoomId}_${checkIn}_${checkOut}_${Date.now()}` },
          body: JSON.stringify({
            roomTypeId: selectedRoomId,
            ratePlanId: selectedPlanId,
            checkIn,
            checkOut,
            roomsCount: 1,
            guestsCount: guests,
          }),
        }
      );
      window.sessionStorage.setItem(
        'ts_active_hold',
        JSON.stringify({
          hold: res.hold,
          quote: quoteQuery.data?.quote ?? res.quote,
          promoCode: promoCode.trim() || undefined,
          propertyName: data?.property.name,
          roomName: data?.rooms.find((r) => r.id === selectedRoomId)?.name,
          checkIn,
          checkOut,
          guests,
        })
      );
      router.push('/checkout');
    } catch (err) {
      setHoldError((err as Error).message);
    } finally {
      setHolding(false);
    }
  };

  if (isLoading || !data) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="h-96 animate-pulse rounded-2xl bg-sand-warm" />
      </div>
    );
  }

  const { property, policy, rooms } = data;
  const quote = quoteQuery.data?.quote;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-umber hover:text-olive-deep">
        <ArrowLeft className="h-4 w-4" />
        Back to explore
      </Link>

      {/* Header & Gallery */}
      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <div className="grid gap-3 sm:grid-cols-2">
            {property.imageUrls.map((url, idx) => (
              <div key={url} className={`overflow-hidden rounded-2xl bg-espresso ${idx === 0 ? 'sm:col-span-2 h-80' : 'h-48'}`}>
                <img src={url} alt={`${property.name} ${idx + 1}`} className="h-full w-full object-cover" />
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-olive">
                <span className="capitalize">{property.propertyType}</span>
                <span>•</span>
                <span>{property.starRating} Star Estate</span>
              </div>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-obsidian sm:text-4xl">
                {property.name}
              </h1>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-umber">
                <MapPin className="h-4 w-4 text-olive" />
                {property.address}
              </p>
            </div>
            <div className="rounded-xl border border-sand-border bg-white px-4 py-2 text-center shadow-sm">
              <div className="flex items-center justify-center gap-1 font-serif text-2xl font-semibold text-olive-deep">
                <Star className="h-4 w-4 fill-olive text-olive" />
                {property.reviewScore.toFixed(2)}
              </div>
              <div className="text-[11px] text-umber">{property.reviewCount} verified reviews</div>
            </div>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-espresso/90">{property.description}</p>

          <div className="mt-5 flex flex-wrap gap-2">
            {property.amenities.map((a) => (
              <span key={a} className="badge-olive">
                <CheckCircle2 className="h-3 w-3" />
                {a}
              </span>
            ))}
          </div>

          <div className="mt-6 rounded-xl border border-sand-border bg-sand-warm/70 p-4 text-xs text-espresso">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldCheck className="h-4 w-4 text-olive" />
              Cancellation Policy: {policy.name}
            </div>
            <p className="mt-1 text-umber">{policy.description}</p>
          </div>

          {/* Room Selection */}
          <h2 className="mt-10 font-serif text-2xl font-semibold text-obsidian">
            Select a Room & Rate Plan
          </h2>
          <div className="mt-4 space-y-4">
            {rooms.map((room) => {
              const isSelected = room.id === selectedRoomId;
              const soldOut = room.availableUnitsForDates <= 0;
              return (
                <div
                  key={room.id}
                  onClick={() => {
                    if (!soldOut) {
                      setSelectedRoomId(room.id);
                      setSelectedPlanId(room.ratePlans[0]?.id ?? null);
                    }
                  }}
                  className={`card-editorial cursor-pointer p-5 transition ${
                    isSelected ? 'border-olive ring-2 ring-olive/25 bg-olive-tint/25' : 'hover:border-umber-light'
                  } ${soldOut ? 'opacity-60 cursor-not-allowed' : ''}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-serif text-xl font-semibold text-espresso">{room.name}</h3>
                        <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${soldOut ? 'bg-red-100 text-red-800' : 'bg-olive-tint text-olive-deep'}`}>
                          {soldOut ? 'Sold Out' : `${room.availableUnitsForDates} available`}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-umber">{room.description}</p>
                      <div className="mt-2 flex flex-wrap gap-4 text-xs text-espresso/80">
                        <span className="inline-flex items-center gap-1"><Maximize2 className="h-3.5 w-3.5 text-olive" /> {room.areaSqm} m²</span>
                        <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-olive" /> Up to {room.maxOccupancy} guests</span>
                        <span>{room.bedType}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-umber-muted">Base / night</div>
                      <div className="font-serif text-2xl font-semibold text-obsidian">${room.basePrice}</div>
                    </div>
                  </div>

                  {/* Rate Plans */}
                  <div className="mt-4 grid gap-2 border-t border-sand-border pt-3 sm:grid-cols-3">
                    {room.ratePlans.map((plan) => {
                      const planActive = isSelected && selectedPlanId === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          disabled={soldOut}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRoomId(room.id);
                            setSelectedPlanId(plan.id);
                          }}
                          className={`rounded-lg border p-2.5 text-left text-xs transition ${
                            planActive
                              ? 'border-olive bg-olive text-white'
                              : 'border-sand-border bg-white text-espresso hover:border-olive'
                          }`}
                        >
                          <div className="font-semibold">{plan.name}</div>
                          <div className={`mt-0.5 ${planActive ? 'text-olive-tint' : 'text-umber'}`}>
                            {plan.includesBreakfast ? 'Breakfast included' : 'Room only'} •{' '}
                            {plan.isRefundable ? 'Refundable' : 'Non-refundable'}
                          </div>
                          {plan.discountPercent > 0 && (
                            <div className={`mt-0.5 font-medium ${planActive ? 'text-white' : 'text-olive-deep'}`}>
                              Save {plan.discountPercent}%
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Sticky Pricing & Hold Panel */}
        <aside className="lg:col-span-4">
          <div className="card-editorial sticky top-24 p-6">
            <h2 className="font-serif text-xl font-semibold text-espresso">Reserve Your Dates</h2>
            <p className="mt-1 text-xs text-umber">
              Inventory is locked atomically for 15 minutes during checkout.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Check-in</label>
                <input type="date" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} className="input-warm mt-1" />
              </div>
              <div>
                <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Check-out</label>
                <input type="date" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} className="input-warm mt-1" />
              </div>
            </div>

            <div className="mt-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Guests</label>
              <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="input-warm mt-1">
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>{n} {n === 1 ? 'Guest' : 'Guests'}</option>
                ))}
              </select>
            </div>

            <div className="mt-3">
              <label className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-umber">
                <Tag className="h-3 w-3 text-olive" />
                Promo Code (Try OLIVE10)
              </label>
              <input
                type="text"
                placeholder="OLIVE10"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                className="input-warm mt-1 uppercase"
              />
            </div>

            {quote && (
              <div className="mt-5 space-y-2 rounded-xl bg-sand-warm/70 p-4 text-xs text-espresso">
                <div className="flex justify-between">
                  <span>Stay Subtotal ({quote.nights} nights)</span>
                  <span className="font-medium">${quote.subtotalBeforeDiscount.toFixed(2)}</span>
                </div>
                {quote.occupancySurcharge > 0 && (
                  <div className="flex justify-between text-umber">
                    <span>Includes extra guest fee</span>
                    <span>${quote.occupancySurcharge.toFixed(2)}</span>
                  </div>
                )}
                {quote.totalDiscount > 0 && (
                  <div className="flex justify-between text-olive-deep font-medium">
                    <span>Discounts applied</span>
                    <span>-${quote.totalDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Taxes ({quote.taxRatePercent}%)</span>
                  <span>${quote.taxAmount.toFixed(2)}</span>
                </div>
                <div className="flex justify-between border-t border-sand-border pt-2 font-serif text-lg font-semibold text-obsidian">
                  <span>Total ({quote.currency})</span>
                  <span>${quote.totalAmount.toFixed(2)}</span>
                </div>
                <div className="text-[10px] text-umber-muted">
                  Pricing engine: {quote.source}
                </div>
              </div>
            )}

            {holdError && (
              <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
                {holdError}
              </div>
            )}

            <button
              onClick={handleCreateHold}
              disabled={holding || !selectedRoomId}
              className="btn-olive mt-5 w-full py-3"
            >
              <Lock className="h-4 w-4" />
              {holding ? 'Locking inventory...' : user ? 'Hold Room & Checkout' : 'Sign In to Reserve'}
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}

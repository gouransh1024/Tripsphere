'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Bell, XCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface ReservationItem {
  id: string;
  bookingReference: string;
  status: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestsCount: number;
  totalAmount: number;
  cancellationFee: number;
  refundAmount: number;
  currency: string;
  property?: { name: string; city: string; country: string };
  roomType?: { name: string };
}

const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: 'bg-olive-tint text-olive-deep',
  PENDING_PAYMENT: 'bg-amber-100 text-amber-900',
  PAYMENT_FAILED: 'bg-red-100 text-red-900',
  CANCELLED: 'bg-sand-warm text-espresso',
  REFUNDED: 'bg-espresso text-sand',
};

export default function ItinerariesPage() {
  const { user, accessToken } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['my-reservations', accessToken],
    enabled: Boolean(accessToken),
    queryFn: () => apiFetch<{ reservations: ReservationItem[] }>('/reservations/mine', { token: accessToken }),
  });

  const notifsQuery = useQuery({
    queryKey: ['my-notifications', accessToken],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiFetch<{ notifications: { id: string; subject: string; bodyPreview: string; sentAt: string }[] }>(
        '/notifications/mine',
        { token: accessToken }
      ),
  });

  const handleCancel = async (id: string, ref: string) => {
    if (!accessToken) return;
    setMsg(null);
    try {
      const res = await apiFetch<{ feeRationale: string; reservation: { refundAmount: number } }>(
        `/reservations/${id}/cancel`,
        {
          method: 'POST',
          token: accessToken,
          body: JSON.stringify({ reason: 'Traveler requested cancellation via itinerary' }),
        }
      );
      setMsg(`Cancelled ${ref}. ${res.feeRationale} Refund: $${res.reservation.refundAmount.toFixed(2)}.`);
      qc.invalidateQueries({ queryKey: ['my-reservations'] });
      qc.invalidateQueries({ queryKey: ['my-notifications'] });
    } catch (err) {
      setMsg((err as Error).message);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card-editorial p-8">
          <h1 className="font-serif text-2xl text-espresso">Sign In to View Itineraries</h1>
          <p className="mt-2 text-sm text-umber">Manage confirmed stays, download receipts, and cancel reservations.</p>
          <Link href="/login?next=/itineraries" className="btn-olive mt-5">Sign In</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-sand-border pb-5">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-obsidian">My Itineraries</h1>
          <p className="mt-1 text-sm text-umber">Welcome back, {user.fullName}. Manage your upcoming and past stays.</p>
        </div>
        <Link href="/" className="btn-outline text-xs">Book Another Stay</Link>
      </div>

      {msg && (
        <div className="mt-5 rounded-xl border border-olive/30 bg-olive-tint/70 p-4 text-sm text-olive-deep">
          {msg}
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-4">
          {isLoading && <div className="h-40 animate-pulse rounded-2xl bg-sand-warm" />}
          {data && data.reservations.length === 0 && (
            <div className="card-editorial p-10 text-center">
              <p className="text-sm text-umber">You have no reservations yet.</p>
              <Link href="/" className="btn-olive mt-4">Explore Estates</Link>
            </div>
          )}
          {data?.reservations.map((r) => (
            <div key={r.id} className="card-editorial p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-umber">{r.bookingReference}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[r.status] ?? 'bg-sand-warm text-espresso'}`}>
                      {r.status}
                    </span>
                  </div>
                  <h2 className="mt-1 font-serif text-xl font-semibold text-espresso">
                    {r.property?.name ?? 'TripSphere Estate'}
                  </h2>
                  <p className="text-xs text-umber">
                    {r.roomType?.name} • {r.property?.city}, {r.property?.country}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-serif text-2xl font-semibold text-obsidian">${r.totalAmount.toFixed(2)}</div>
                  <div className="text-[11px] text-umber">{r.nights} nights • {r.guestsCount} guests</div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-sand-border pt-3 text-xs">
                <div className="inline-flex items-center gap-1.5 text-espresso">
                  <Calendar className="h-3.5 w-3.5 text-olive" />
                  {r.checkIn} → {r.checkOut}
                </div>
                {(r.status === 'CONFIRMED' || r.status === 'PENDING_PAYMENT') && (
                  <button
                    onClick={() => handleCancel(r.id, r.bookingReference)}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 font-medium text-red-800 hover:bg-red-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Cancel Booking
                  </button>
                )}
                {r.refundAmount > 0 && (
                  <span className="font-medium text-olive-deep">Refunded: ${r.refundAmount.toFixed(2)}</span>
                )}
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4">
          <div className="card-editorial p-5">
            <h3 className="flex items-center gap-2 font-serif text-lg font-semibold text-espresso">
              <Bell className="h-4 w-4 text-olive" />
              Notifications
            </h3>
            <div className="mt-4 space-y-3">
              {notifsQuery.data?.notifications.length === 0 && (
                <p className="text-xs text-umber">No notifications yet.</p>
              )}
              {notifsQuery.data?.notifications.map((n) => (
                <div key={n.id} className="rounded-lg bg-sand-warm/70 p-3 text-xs">
                  <div className="font-semibold text-espresso">{n.subject}</div>
                  <div className="mt-1 text-umber">{n.bodyPreview}</div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

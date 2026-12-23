'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, CheckCircle2, AlertTriangle, ShieldCheck, CreditCard } from 'lucide-react';
import { z } from 'zod';
import { apiFetch, PricingQuote } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface ActiveHoldSession {
  hold: { id: string; expiresAt: string };
  quote: PricingQuote;
  promoCode?: string;
  propertyName: string;
  roomName: string;
  checkIn: string;
  checkOut: string;
  guests: number;
}

const guestSchema = z.object({
  fullName: z.string().min(2, 'Please enter the primary guest name'),
  email: z.string().email('Please enter a valid email address'),
  specialRequests: z.string().max(400).optional(),
});

export default function CheckoutPage() {
  const { accessToken, user } = useAuth();
  const [session, setSession] = useState<ActiveHoldSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [specialRequests, setSpecialRequests] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<{
    reservationId: string;
    bookingReference: string;
    providerIntentId: string;
    totalAmount: number;
  } | null>(null);
  const [outcomeState, setOutcomeState] = useState<{
    status: 'CONFIRMED' | 'PAYMENT_FAILED';
    bookingReference: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    const raw = window.sessionStorage.getItem('ts_active_hold');
    if (raw) {
      const parsed = JSON.parse(raw) as ActiveHoldSession;
      setSession(parsed);
      setSecondsLeft(Math.max(0, Math.floor((new Date(parsed.hold.expiresAt).getTime() - Date.now()) / 1000)));
    }
    if (user) {
      setFullName(user.fullName);
      setEmail(user.email);
    }
  }, [user]);

  useEffect(() => {
    if (!session || outcomeState) return;
    const timer = setInterval(() => {
      setSecondsLeft(Math.max(0, Math.floor((new Date(session.hold.expiresAt).getTime() - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, [session, outcomeState]);

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = guestSchema.safeParse({ fullName, email, specialRequests });
    if (!parsed.success) {
      setError(parsed.error.issues[0].message);
      return;
    }
    if (!session || !accessToken) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{
        reservation: { id: string; bookingReference: string; totalAmount: number };
        payment: { providerIntentId: string };
      }>('/reservations', {
        method: 'POST',
        token: accessToken,
        body: JSON.stringify({
          holdId: session.hold.id,
          promoCode: session.promoCode,
          specialRequests: specialRequests || undefined,
          guests: [{ fullName, email, isPrimary: true, ageCategory: 'adult' }],
        }),
      });
      setPendingPayment({
        reservationId: res.reservation.id,
        bookingReference: res.reservation.bookingReference,
        providerIntentId: res.payment.providerIntentId,
        totalAmount: res.reservation.totalAmount,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const completeSandboxPayment = async (outcome: 'succeeded' | 'failed') => {
    if (!pendingPayment || !accessToken) return;
    setError(null);
    setSubmitting(true);
    try {
      await apiFetch('/payments/sandbox/complete', {
        method: 'POST',
        token: accessToken,
        body: JSON.stringify({
          providerIntentId: pendingPayment.providerIntentId,
          outcome,
          failureReason: outcome === 'failed' ? 'Simulated sandbox card decline' : undefined,
        }),
      });
      window.sessionStorage.removeItem('ts_active_hold');
      setOutcomeState({
        status: outcome === 'succeeded' ? 'CONFIRMED' : 'PAYMENT_FAILED',
        bookingReference: pendingPayment.bookingReference,
        message:
          outcome === 'succeeded'
            ? 'Payment verified via HMAC-SHA256 webhook. Your reservation is confirmed.'
            : 'Payment failed safely. No booking was confirmed and your inventory hold has been released.',
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  if (outcomeState) {
    const ok = outcomeState.status === 'CONFIRMED';
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="card-editorial p-8 text-center">
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${ok ? 'bg-olive-tint text-olive-deep' : 'bg-red-100 text-red-800'}`}>
            {ok ? <CheckCircle2 className="h-8 w-8" /> : <AlertTriangle className="h-8 w-8" />}
          </div>
          <h1 className="mt-4 font-serif text-3xl font-semibold text-obsidian">
            {ok ? 'Reservation Confirmed' : 'Payment Failed — Hold Released'}
          </h1>
          <div className="mt-3 inline-block rounded-lg bg-sand-warm px-4 py-1.5 font-mono text-sm font-semibold text-espresso">
            Ref: {outcomeState.bookingReference}
          </div>
          <p className="mt-3 text-sm text-umber">{outcomeState.message}</p>
          <div className="mt-7 flex justify-center gap-3">
            <Link href="/itineraries" className="btn-olive">
              View My Itineraries
            </Link>
            <Link href="/" className="btn-outline">
              Explore More Stays
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card-editorial p-8">
          <h1 className="font-serif text-2xl text-espresso">No Active Hold</h1>
          <p className="mt-2 text-sm text-umber">Select a property and room first to lock dates for checkout.</p>
          <Link href="/" className="btn-olive mt-5">Browse Properties</Link>
        </div>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="page-container max-w-[1200px] py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-olive/30 bg-olive-tint/70 px-6 py-4">
        <div className="flex items-center gap-2.5 text-[15px] font-medium text-olive-deep">
          <Clock className="h-5 w-5" />
          Inventory Hold Active — expires in <span className="font-mono font-bold">{mm}:{ss}</span>
        </div>
        <span className="text-[14px] text-espresso/85">Room locked exclusively for your session</span>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {!pendingPayment ? (
            <form onSubmit={handleCreateReservation} className="card-editorial p-6">
              <h1 className="font-serif text-2xl font-semibold text-obsidian">Guest Details</h1>
              <div className="mt-4 space-y-4">
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-umber">Primary Guest Full Name</label>
                  <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="input-warm mt-1" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-umber">Confirmation Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input-warm mt-1" />
                </div>
                <div>
                  <label className="text-xs font-semibold uppercase tracking-wider text-umber">Special Requests (Optional)</label>
                  <textarea
                    rows={3}
                    placeholder="Late arrival, dietary preferences, high floor..."
                    value={specialRequests}
                    onChange={(e) => setSpecialRequests(e.target.value)}
                    className="input-warm mt-1"
                  />
                </div>
              </div>
              {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-900">{error}</div>}
              <button disabled={submitting || secondsLeft === 0} className="btn-olive mt-6 w-full py-3">
                {submitting ? 'Creating reservation...' : 'Continue to Sandbox Payment'}
              </button>
            </form>
          ) : (
            <div className="card-editorial p-6">
              <div className="flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-olive" />
                <h1 className="font-serif text-2xl font-semibold text-obsidian">Sandbox Payment</h1>
              </div>
              <p className="mt-2 text-sm text-umber">
                Booking Reference <span className="font-mono font-semibold text-espresso">{pendingPayment.bookingReference}</span> is
                currently <span className="badge-umber">PENDING_PAYMENT</span>. Choose a simulated outcome below:
              </p>

              <div className="mt-5 rounded-xl bg-sand-warm p-4 text-xs text-espresso">
                <div className="flex justify-between"><span>Payment Intent</span><span className="font-mono">{pendingPayment.providerIntentId}</span></div>
                <div className="mt-2 flex justify-between font-serif text-lg font-semibold"><span>Amount Due</span><span>${pendingPayment.totalAmount.toFixed(2)}</span></div>
              </div>

              {error && <div className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-900">{error}</div>}

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  disabled={submitting}
                  onClick={() => completeSandboxPayment('succeeded')}
                  className="btn-olive py-3"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Approve Payment (Succeed)
                </button>
                <button
                  disabled={submitting}
                  onClick={() => completeSandboxPayment('failed')}
                  className="btn-espresso py-3"
                >
                  <AlertTriangle className="h-4 w-4" />
                  Simulate Card Decline
                </button>
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="card-editorial p-6">
            <h2 className="font-serif text-xl font-semibold text-espresso">{session.propertyName}</h2>
            <p className="mt-1 text-sm text-olive-deep font-medium">{session.roomName}</p>
            <div className="mt-4 space-y-2.5 border-t border-sand-border pt-4 text-[14px] text-espresso">
              <div className="flex justify-between"><span>Check-in</span><span className="font-medium">{session.checkIn}</span></div>
              <div className="flex justify-between"><span>Check-out</span><span className="font-medium">{session.checkOut}</span></div>
              <div className="flex justify-between"><span>Guests</span><span className="font-medium">{session.guests}</span></div>
              <div className="flex justify-between"><span>Subtotal</span><span>${session.quote.subtotalBeforeDiscount.toFixed(2)}</span></div>
              {session.quote.totalDiscount > 0 && (
                <div className="flex justify-between text-olive-deep"><span>Discounts</span><span>-${session.quote.totalDiscount.toFixed(2)}</span></div>
              )}
              <div className="flex justify-between"><span>Taxes</span><span>${session.quote.taxAmount.toFixed(2)}</span></div>
              <div className="flex justify-between border-t border-sand-border pt-2 font-serif text-xl font-semibold text-obsidian">
                <span>Total</span>
                <span>${session.quote.totalAmount.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Search, MapPin, Calendar, Users, Star, ShieldCheck, ArrowRight,
  CalendarCheck, Briefcase, KeyRound,
} from 'lucide-react';
import { apiFetch, defaultCheckIn, PropertySummary } from '@/lib/api';

const PROPERTY_TYPES = [
  { key: 'all', label: 'All Stays' },
  { key: 'villa', label: 'Villas' },
  { key: 'boutique', label: 'Boutique' },
  { key: 'hotel', label: 'Hotels' },
  { key: 'lodge', label: 'Lodges' },
];

export default function HomePage() {
  const [queryInput, setQueryInput] = useState('');
  const [checkIn, setCheckIn] = useState(() => defaultCheckIn(7));
  const [checkOut, setCheckOut] = useState(() => defaultCheckIn(10));
  const [guests, setGuests] = useState(2);
  const [propertyType, setPropertyType] = useState('all');
  const [sortBy, setSortBy] = useState('recommended');
  const [appliedQuery, setAppliedQuery] = useState('');

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['properties', appliedQuery, checkIn, checkOut, guests, propertyType, sortBy],
    queryFn: () => {
      const qs = new URLSearchParams({
        q: appliedQuery,
        checkIn,
        checkOut,
        guests: String(guests),
        propertyType,
        sortBy,
      });
      return apiFetch<{
        nights: number;
        total: number;
        properties: PropertySummary[];
      }>(`/properties?${qs.toString()}`);
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedQuery(queryInput);
  };

  return (
    <div className="w-full">
      {/* Full-Width Responsive Hero */}
      <section className="relative w-full overflow-hidden bg-espresso-deep text-sand">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1800&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-espresso/75 to-espresso-deep" />

        <div className="page-container relative py-14 lg:py-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-olive-light/50 bg-olive/30 px-4 py-1.5 text-[13px] font-medium text-olive-tint">
              <ShieldCheck className="h-4 w-4" />
              Atomic Room Holds • Transparent Dynamic Pricing
            </span>
            <h1 className="mt-5 font-serif text-3xl font-semibold leading-tight text-sand sm:text-4xl lg:text-5xl">
              Search curated estates, compare rooms, and reserve with confidence.
            </h1>
            <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-sand/85 sm:text-[17px]">
              TripSphere connects travelers with boutique hotels, villas, and lodges using
              real-time availability locks, Decimal pricing accuracy, and instant itinerary management.
            </p>
          </div>

          {/* Balanced Full-Width Search Form */}
          <form
            onSubmit={handleSearch}
            className="mt-9 grid gap-4 rounded-2xl border border-umber/40 bg-sand p-5 text-obsidian shadow-elevated md:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-espresso">
                <MapPin className="h-4 w-4 text-olive" />
                Destination or Property
              </label>
              <input
                type="text"
                placeholder="Tuscany, Kyoto, Marrakech, Udaipur..."
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                className="input-warm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-espresso">
                <Calendar className="h-4 w-4 text-olive" />
                Check-in
              </label>
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="input-warm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-espresso">
                <Calendar className="h-4 w-4 text-olive" />
                Check-out
              </label>
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="input-warm"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-espresso">
                <Users className="h-4 w-4 text-olive" />
                Guests
              </label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="input-warm"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Guest' : 'Guests'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end lg:col-span-2">
              <button type="submit" className="btn-olive h-[48px] w-full">
                <Search className="h-4 w-4" />
                Search Stays
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Clear Feature Quick-Access Bar */}
      <section className="page-container pt-8">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <a
            href="#stays"
            className="card-editorial flex items-start gap-3.5 p-5 transition hover:border-olive"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-olive-tint text-olive-deep">
              <Search className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-sans text-[15px] font-semibold text-espresso">1. Browse &amp; Compare</h2>
              <p className="mt-0.5 text-[13px] text-umber">Filter stays and check live room availability.</p>
            </div>
          </a>

          <Link
            href="/itineraries"
            className="card-editorial flex items-start gap-3.5 p-5 transition hover:border-olive"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-olive-tint text-olive-deep">
              <CalendarCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-sans text-[15px] font-semibold text-espresso">2. My Itineraries</h2>
              <p className="mt-0.5 text-[13px] text-umber">View bookings, receipts, refunds &amp; alerts.</p>
            </div>
          </Link>

          <Link
            href="/manager"
            className="card-editorial flex items-start gap-3.5 p-5 transition hover:border-olive"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sand-warm text-espresso">
              <Briefcase className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-sans text-[15px] font-semibold text-espresso">3. Manager Portal</h2>
              <p className="mt-0.5 text-[13px] text-umber">Edit daily room inventory &amp; inspect audit logs.</p>
            </div>
          </Link>

          <Link
            href="/login"
            className="card-editorial flex items-start gap-3.5 p-5 transition hover:border-olive"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-espresso text-sand">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-sans text-[15px] font-semibold text-espresso">4. Demo Roles Login</h2>
              <p className="mt-0.5 text-[13px] text-umber">One-click Traveler, Manager, Support &amp; Admin.</p>
            </div>
          </Link>
        </div>
      </section>

      {/* Filter Toolbar & Property Grid */}
      <section id="stays" className="page-container py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand-border pb-5">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-obsidian sm:text-3xl">
              Available Properties
            </h2>
            <p className="mt-1 text-[14px] text-umber">
              {data ? `Showing ${data.total} curated estates for ${data.nights} night(s)` : 'Loading properties...'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {PROPERTY_TYPES.map((t) => (
              <button
                key={t.key}
                onClick={() => setPropertyType(t.key)}
                className={`rounded-full px-4 py-2 text-[14px] font-medium transition ${
                  propertyType === t.key
                    ? 'bg-espresso text-sand'
                    : 'border border-sand-border bg-white text-umber hover:border-olive hover:text-olive-deep'
                }`}
              >
                {t.label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-sand-border bg-white px-3.5 py-2 text-[14px] font-medium text-espresso focus:border-olive focus:outline-none"
            >
              <option value="recommended">Sort: Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Loading / Error / Empty states */}
        {isLoading && (
          <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card-editorial h-[440px] animate-pulse bg-sand-warm/70" />
            ))}
          </div>
        )}

        {isError && (
          <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-[15px] text-red-900">
            Could not load properties: {(error as Error).message}. Ensure the Express API is running on port 4000.
          </div>
        )}

        {data && data.properties.length === 0 && (
          <div className="mt-10 card-editorial p-12 text-center">
            <h3 className="font-serif text-2xl text-espresso">No matching estates found</h3>
            <p className="mt-2 text-[15px] text-umber">
              Try clearing your destination filter or selecting a different stay type.
            </p>
            <button
              onClick={() => {
                setQueryInput('');
                setAppliedQuery('');
                setPropertyType('all');
              }}
              className="btn-olive mt-5"
            >
              Reset Filters
            </button>
          </div>
        )}

        {/* Property Cards */}
        {data && data.properties.length > 0 && (
          <div className="mt-8 grid gap-7 sm:grid-cols-2 lg:grid-cols-3">
            {data.properties.map((p) => (
              <article
                key={p.id}
                className="card-editorial group flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-1 hover:shadow-elevated"
              >
                <div className="relative h-64 overflow-hidden bg-espresso">
                  <img
                    src={p.imageUrls[0]}
                    alt={p.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-obsidian/75 via-transparent to-transparent" />
                  <div className="absolute left-3.5 top-3.5 flex gap-2">
                    <span className="rounded-full bg-obsidian/85 px-3 py-1 text-[13px] font-medium capitalize text-sand backdrop-blur">
                      {p.propertyType}
                    </span>
                    {p.availableUnitsForDates <= 2 && p.availableUnitsForDates > 0 && (
                      <span className="rounded-full bg-umber px-3 py-1 text-[13px] font-medium text-sand">
                        {p.availableUnitsForDates} rooms left
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3.5 left-3.5 flex items-center gap-1.5 text-[14px] font-medium text-sand">
                    <MapPin className="h-4 w-4 text-olive-tint" />
                    {p.city}, {p.country}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-[22px] font-semibold leading-snug text-espresso group-hover:text-olive-deep">
                      {p.name}
                    </h3>
                    <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-olive-tint px-2.5 py-1 text-[13px] font-semibold text-olive-deep">
                      <Star className="h-3.5 w-3.5 fill-olive text-olive" />
                      {p.reviewScore.toFixed(2)}
                    </div>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-umber line-clamp-2">{p.tagline}</p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {p.amenities.slice(0, 4).map((a) => (
                      <span key={a} className="badge-umber">
                        {a}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-end justify-between border-t border-sand-border pt-5 mt-6">
                    <div>
                      <div className="text-[12px] uppercase tracking-wider text-umber-muted">
                        From / night
                      </div>
                      <div className="font-serif text-2xl font-semibold text-obsidian">
                        ${p.minNightlyPrice}
                      </div>
                    </div>
                    <Link
                      href={`/properties/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className="btn-espresso"
                    >
                      View Rooms
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Trust strip */}
        <div className="mt-12 grid gap-6 rounded-2xl border border-sand-border bg-sand-warm/80 p-7 md:grid-cols-3">
          {[
            {
              title: 'Zero Double-Booking Guarantee',
              desc: 'Every hold locks date-based inventory atomically with automatic 15-minute expiry.',
            },
            {
              title: 'Transparent Decimal Pricing',
              desc: 'Seasonal multipliers, occupancy fees, promo codes, and taxes calculated by FastAPI.',
            },
            {
              title: 'Verified Sandbox Webhooks',
              desc: 'HMAC-SHA256 signed callbacks prevent phantom confirmations and duplicate charges.',
            },
          ].map((item) => (
            <div key={item.title} className="flex gap-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-olive text-white">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-sans text-[15px] font-semibold text-espresso">{item.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-umber">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Search, MapPin, Calendar, Users, Star, ShieldCheck, ArrowRight, Sparkles,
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
    <div>
      {/* Editorial Hero — Obsidian, Espresso Brown & Olive Green */}
      <section className="relative overflow-hidden bg-espresso-deep text-sand">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-35"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1800&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-espresso/75 to-espresso-deep" />

        <div className="relative mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 lg:px-8 lg:pt-20">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-olive-light/40 bg-olive/25 px-3 py-1 text-xs font-medium text-olive-tint">
              <Sparkles className="h-3.5 w-3.5" />
              Atomic Inventory • Real-Time Pricing
            </span>
            <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight text-sand sm:text-5xl lg:text-6xl">
              Unhurried stays crafted in stone, timber, and olive shade.
            </h1>
            <p className="mt-4 max-w-2xl text-base text-sand/80 sm:text-lg">
              Search architectural estates worldwide, compare verified room plans with
              Decimal pricing precision, and lock dates with zero double-booking risk.
            </p>
          </div>

          {/* Search Console */}
          <form
            onSubmit={handleSearch}
            className="mt-10 grid gap-3 rounded-2xl border border-umber/40 bg-sand p-3 text-obsidian shadow-elevated sm:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-4">
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-umber">
                <MapPin className="h-3 w-3 text-olive" />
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
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-umber">
                <Calendar className="h-3 w-3 text-olive" />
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
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-umber">
                <Calendar className="h-3 w-3 text-olive" />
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
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-umber">
                <Users className="h-3 w-3 text-olive" />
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
              <button type="submit" className="btn-olive h-[42px] w-full">
                <Search className="h-4 w-4" />
                Search Stays
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Filter Toolbar & Results */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sand-border pb-5">
          <div className="flex flex-wrap items-center gap-2">
            {PROPERTY_TYPES.map((t) => (
              <button
                key={t.key}
                onClick={() => setPropertyType(t.key)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  propertyType === t.key
                    ? 'bg-espresso text-sand'
                    : 'border border-sand-border bg-white text-umber hover:border-olive hover:text-olive-deep'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs text-umber">
              {data ? `${data.total} estates • ${data.nights} nights` : 'Loading...'}
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-lg border border-sand-border bg-white px-3 py-1.5 text-xs font-medium text-espresso focus:border-olive focus:outline-none"
            >
              <option value="recommended">Recommended</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="rating_desc">Highest Rated</option>
            </select>
          </div>
        </div>

        {/* Loading / Error / Empty states */}
        {isLoading && (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card-editorial h-96 animate-pulse bg-sand-warm/70" />
            ))}
          </div>
        )}

        {isError && (
          <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-900">
            Could not load properties: {(error as Error).message}. Make sure the Express API is running on port 4000.
          </div>
        )}

        {data && data.properties.length === 0 && (
          <div className="mt-10 card-editorial p-12 text-center">
            <h3 className="font-serif text-xl text-espresso">No matching estates found</h3>
            <p className="mt-2 text-sm text-umber">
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
                className="card-editorial group flex flex-col overflow-hidden transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="relative h-56 overflow-hidden bg-espresso">
                  <img
                    src={p.imageUrls[0]}
                    alt={p.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-obsidian/70 via-transparent to-transparent" />
                  <div className="absolute left-3 top-3 flex gap-1.5">
                    <span className="rounded-full bg-obsidian/80 px-2.5 py-1 text-[11px] font-medium capitalize text-sand backdrop-blur">
                      {p.propertyType}
                    </span>
                    {p.availableUnitsForDates <= 2 && p.availableUnitsForDates > 0 && (
                      <span className="rounded-full bg-umber px-2.5 py-1 text-[11px] font-medium text-sand">
                        {p.availableUnitsForDates} left
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3 left-3 flex items-center gap-1 text-xs font-medium text-sand">
                    <MapPin className="h-3.5 w-3.5 text-olive-tint" />
                    {p.city}, {p.country}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-serif text-xl font-semibold text-espresso group-hover:text-olive-deep">
                      {p.name}
                    </h2>
                    <div className="inline-flex shrink-0 items-center gap-1 rounded-md bg-olive-tint px-2 py-0.5 text-xs font-semibold text-olive-deep">
                      <Star className="h-3 w-3 fill-olive text-olive" />
                      {p.reviewScore.toFixed(2)}
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm text-umber line-clamp-2">{p.tagline}</p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {p.amenities.slice(0, 4).map((a) => (
                      <span key={a} className="badge-umber">
                        {a}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-end justify-between border-t border-sand-border pt-4 mt-5">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-umber-muted">
                        From / night
                      </div>
                      <div className="font-serif text-2xl font-semibold text-obsidian">
                        ${p.minNightlyPrice}
                      </div>
                    </div>
                    <Link
                      href={`/properties/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className="btn-espresso text-xs"
                    >
                      View Rooms
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Trust strip */}
        <div className="mt-14 grid gap-4 rounded-2xl border border-sand-border bg-sand-warm/70 p-6 sm:grid-cols-3">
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
            <div key={item.title} className="flex gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-olive text-white">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-sans text-sm font-semibold text-espresso">{item.title}</h3>
                <p className="mt-1 text-xs text-umber">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

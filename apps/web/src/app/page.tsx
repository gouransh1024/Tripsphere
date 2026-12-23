'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Search, MapPin, Calendar, Users, Star, ShieldCheck, ArrowRight,
  CalendarCheck, Briefcase, KeyRound, CheckCircle2, Lock, CreditCard, Calculator,
} from 'lucide-react';
import { apiFetch, defaultCheckIn, PropertySummary } from '@/lib/api';

const PROPERTY_TYPES = [
  { key: 'all', label: 'All Stays' },
  { key: 'villa', label: 'Villas' },
  { key: 'boutique', label: 'Boutique' },
  { key: 'hotel', label: 'Hotels' },
  { key: 'lodge', label: 'Lodges' },
];

const CORE_MODULES = [
  { title: 'Property Listings & Search', desc: 'Filter by destination, dates, guests, and stay type with ranked results.', href: '#stays', icon: Search },
  { title: 'Room Types & Rate Plans', desc: 'Compare Flexible, Breakfast Included, and Non-Refundable rates.', href: '#stays', icon: CheckCircle2 },
  { title: 'Dynamic Python Pricing', desc: 'Seasonal multipliers, occupancy fees, promo codes (OLIVE10), and taxes.', href: '#stays', icon: Calculator },
  { title: 'Atomic 15-Min Room Holds', desc: 'Lock rooms safely with automatic TTL expiry preventing double bookings.', href: '#stays', icon: Lock },
  { title: 'Sandbox Payments & Webhooks', desc: 'Simulate card approval/decline with HMAC-SHA256 verification.', href: '/checkout', icon: CreditCard },
  { title: 'Cancellations, Refunds & Itineraries', desc: 'Policy-aware fee math, instant refunds, and notification alerts.', href: '/itineraries', icon: CalendarCheck },
  { title: 'Property Manager Portal', desc: 'Manage date-based inventory, stop-sell flags, KPIs, and audit logs.', href: '/manager', icon: Briefcase },
  { title: 'Multi-Role Auth & RBAC', desc: 'One-click login for Traveler, Manager, Support Agent, and Admin.', href: '/login', icon: KeyRound },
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
      {/* Full-Width High-Contrast Hero */}
      <section className="relative w-full overflow-hidden bg-espresso-deep text-white">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-30"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1800&q=80')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-espresso/80 to-espresso-deep" />

        <div className="page-container relative py-14 lg:py-18">
          <div className="max-w-4xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-olive-light bg-olive px-4 py-1.5 text-[14px] font-medium text-white">
              <ShieldCheck className="h-4 w-4" />
              Atomic Room Holds • Transparent Dynamic Pricing
            </span>
            <h1 className="mt-5 font-serif text-3xl font-bold leading-tight text-white sm:text-4xl lg:text-5xl">
              Search curated estates, compare rooms, and reserve with confidence.
            </h1>
            <p className="mt-4 max-w-3xl text-[17px] leading-relaxed text-sand">
              TripSphere connects travelers with boutique hotels, villas, and lodges using
              real-time availability locks, Decimal pricing accuracy, and instant itinerary management.
            </p>
          </div>

          {/* Balanced Full-Width Search Form — Dark Brown Text on White/Sand */}
          <form
            onSubmit={handleSearch}
            className="mt-9 grid gap-4 rounded-2xl border-2 border-sand-border bg-sand p-5 text-espresso shadow-elevated md:grid-cols-2 lg:grid-cols-12"
          >
            <div className="lg:col-span-4">
              <label className="mb-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-espresso">
                <MapPin className="h-4 w-4 text-olive-deep" />
                Destination or Property
              </label>
              <input
                type="text"
                placeholder="Tuscany, Kyoto, Marrakech, Udaipur..."
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                className="input-warm font-medium text-espresso"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-espresso">
                <Calendar className="h-4 w-4 text-olive-deep" />
                Check-in
              </label>
              <input
                type="date"
                value={checkIn}
                onChange={(e) => setCheckIn(e.target.value)}
                className="input-warm font-medium text-espresso"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-espresso">
                <Calendar className="h-4 w-4 text-olive-deep" />
                Check-out
              </label>
              <input
                type="date"
                value={checkOut}
                onChange={(e) => setCheckOut(e.target.value)}
                className="input-warm font-medium text-espresso"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="mb-1.5 flex items-center gap-1.5 text-[14px] font-semibold text-espresso">
                <Users className="h-4 w-4 text-olive-deep" />
                Guests
              </label>
              <select
                value={guests}
                onChange={(e) => setGuests(Number(e.target.value))}
                className="input-warm font-medium text-espresso"
              >
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'Guest' : 'Guests'}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end lg:col-span-2">
              <button type="submit" className="btn-olive h-[48px] w-full font-semibold">
                <Search className="h-4 w-4" />
                Search Stays
              </button>
            </div>
          </form>
        </div>
      </section>

      {/* Filter Toolbar & Property Grid */}
      <section id="stays" className="page-container py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-sand-border pb-5">
          <div>
            <h2 className="font-serif text-3xl font-bold text-espresso">
              Available Properties
            </h2>
            <p className="mt-1 text-[15px] font-medium text-umber">
              {data ? `Showing ${data.total} curated estates for ${data.nights} night(s)` : 'Loading properties...'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {PROPERTY_TYPES.map((t) => (
              <button
                key={t.key}
                onClick={() => setPropertyType(t.key)}
                className={`rounded-full px-4 py-2 text-[14px] font-semibold transition ${
                  propertyType === t.key
                    ? 'bg-espresso text-white'
                    : 'border border-sand-border bg-white text-espresso hover:border-olive hover:bg-olive-tint'
                }`}
              >
                {t.label}
              </button>
            ))}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="rounded-xl border border-sand-border bg-white px-4 py-2 text-[14px] font-semibold text-espresso focus:border-olive focus:outline-none"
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
              <div key={i} className="card-editorial h-[440px] animate-pulse bg-sand-warm" />
            ))}
          </div>
        )}

        {isError && (
          <div className="mt-8 rounded-xl border border-red-300 bg-red-50 p-6 text-[15px] font-medium text-red-900">
            Could not load properties: {(error as Error).message}. Ensure the Express API is running on port 4000.
          </div>
        )}

        {data && data.properties.length === 0 && (
          <div className="mt-10 card-editorial p-12 text-center">
            <h3 className="font-serif text-2xl font-semibold text-espresso">No matching estates found</h3>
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
                  <div className="absolute inset-0 bg-gradient-to-t from-obsidian/80 via-transparent to-transparent" />
                  <div className="absolute left-3.5 top-3.5 flex gap-2">
                    <span className="rounded-full bg-obsidian px-3 py-1 text-[13px] font-semibold capitalize text-white">
                      {p.propertyType}
                    </span>
                    {p.availableUnitsForDates <= 2 && p.availableUnitsForDates > 0 && (
                      <span className="rounded-full bg-espresso px-3 py-1 text-[13px] font-semibold text-white">
                        {p.availableUnitsForDates} rooms left
                      </span>
                    )}
                  </div>
                  <div className="absolute bottom-3.5 left-3.5 flex items-center gap-1.5 text-[14px] font-semibold text-white">
                    <MapPin className="h-4 w-4 text-olive-tint" />
                    {p.city}, {p.country}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-serif text-[22px] font-bold leading-snug text-espresso">
                      {p.name}
                    </h3>
                    <div className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-olive-tint px-2.5 py-1 text-[14px] font-bold text-olive-deep">
                      <Star className="h-4 w-4 fill-olive text-olive" />
                      {p.reviewScore.toFixed(2)}
                    </div>
                  </div>
                  <p className="mt-2 text-[15px] leading-relaxed text-umber line-clamp-2">{p.tagline}</p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {p.amenities.slice(0, 4).map((a) => (
                      <span key={a} className="rounded-full bg-sand-warm px-3 py-1 text-[13px] font-medium text-espresso">
                        {a}
                      </span>
                    ))}
                  </div>

                  <div className="mt-auto flex items-end justify-between border-t border-sand-border pt-5 mt-6">
                    <div>
                      <div className="text-[13px] font-semibold uppercase tracking-wide text-umber">
                        From / night
                      </div>
                      <div className="font-serif text-2xl font-bold text-espresso">
                        ${p.minNightlyPrice}
                      </div>
                    </div>
                    <Link
                      href={`/properties/${p.id}?checkIn=${checkIn}&checkOut=${checkOut}&guests=${guests}`}
                      className="btn-olive font-semibold"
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
      </section>

      {/* Complete Project Requirements & Modules Hub */}
      <section className="page-container pb-8">
        <div className="rounded-2xl border-2 border-sand-border bg-sand-warm p-7 lg:p-9">
          <h2 className="font-serif text-2xl font-bold text-espresso sm:text-3xl">
            TripSphere Platform Modules &amp; Quick Access
          </h2>
          <p className="mt-1.5 text-[15px] font-medium text-umber">
            Jump directly to every core requirement delivered in this project.
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {CORE_MODULES.map((m) => (
              <Link
                key={m.title}
                href={m.href}
                className="flex flex-col rounded-xl border border-sand-border bg-white p-5 transition hover:border-olive hover:shadow-md"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-olive text-white">
                  <m.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3 font-sans text-[16px] font-bold text-espresso">{m.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-umber">{m.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

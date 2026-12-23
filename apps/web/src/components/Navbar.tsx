'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, LogOut, User, Briefcase, CalendarCheck, Search } from 'lucide-react';
import { useAuth } from './Providers';

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const linkCls = (href: string) =>
    `inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[15px] font-semibold transition-colors whitespace-nowrap ${
      pathname === href
        ? 'bg-olive text-white shadow-sm'
        : 'text-espresso hover:bg-sand-warm hover:text-obsidian'
    }`;

  return (
    <header className="sticky top-0 z-50 w-full border-b-2 border-sand-border bg-white shadow-sm">
      <div className="page-container flex min-h-[76px] flex-wrap items-center justify-between gap-4 py-3">
        <Link href="/" className="flex items-center gap-3 shrink-0">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-olive text-white">
            <Compass className="h-6 w-6" />
          </div>
          <div>
            <div className="font-serif text-[22px] font-bold leading-tight text-espresso">
              TripSphere
            </div>
            <div className="text-[12px] font-semibold uppercase tracking-[0.12em] text-umber">
              Hotel &amp; Travel Platform
            </div>
          </div>
        </Link>

        <nav className="flex flex-wrap items-center gap-2 sm:gap-3" aria-label="Main navigation">
          <Link href="/" className={linkCls('/')}>
            <Search className="h-4 w-4" />
            Explore Stays
          </Link>
          <Link href="/itineraries" className={linkCls('/itineraries')}>
            <CalendarCheck className="h-4 w-4" />
            My Itineraries
          </Link>
          <Link href="/manager" className={linkCls('/manager')}>
            <Briefcase className="h-4 w-4" />
            Manager Portal
          </Link>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <>
              <div className="flex items-center gap-2 rounded-xl border border-sand-border bg-sand-warm px-3.5 py-2 text-[14px] text-espresso">
                <User className="h-4 w-4 text-olive-deep" />
                <span className="font-semibold">{user.fullName}</span>
                <span className="rounded-md bg-olive px-2 py-0.5 text-[12px] font-medium capitalize text-white">
                  {user.role.replace('_', ' ')}
                </span>
              </div>
              <button
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-espresso/30 bg-white px-4 py-2 text-[14px] font-semibold text-espresso transition hover:bg-sand-warm"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="btn-espresso px-5 py-2.5 text-[15px] font-semibold">
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

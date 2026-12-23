'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, LogOut, User, Briefcase, CalendarCheck, Search } from 'lucide-react';
import { useAuth } from './Providers';

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const linkCls = (href: string) =>
    `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[15px] font-medium transition-colors whitespace-nowrap ${
      pathname === href
        ? 'bg-olive text-white'
        : 'text-sand/90 hover:bg-espresso-soft hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-umber/35 bg-obsidian/98 backdrop-blur">
      <div className="page-container flex min-h-[72px] flex-wrap items-center justify-between gap-4 py-2.5">
        <Link href="/" className="flex items-center gap-3 group shrink-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-olive text-sand transition group-hover:bg-olive-light">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif text-xl font-semibold leading-tight text-sand">
              TripSphere
            </div>
            <div className="text-[12px] tracking-[0.14em] uppercase text-umber-muted">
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
              <div className="flex items-center gap-2 rounded-full border border-umber/40 bg-espresso-soft px-3.5 py-1.5 text-[14px] text-sand">
                <User className="h-4 w-4 text-olive-light" />
                <span className="font-medium">{user.fullName}</span>
                <span className="rounded bg-olive px-2 py-0.5 text-[12px] capitalize text-white">
                  {user.role.replace('_', ' ')}
                </span>
              </div>
              <button
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-umber/50 px-3.5 py-2 text-[14px] font-medium text-sand transition hover:border-olive hover:bg-espresso-soft"
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="btn-olive px-5 py-2.5 text-[15px]">
              Sign In
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

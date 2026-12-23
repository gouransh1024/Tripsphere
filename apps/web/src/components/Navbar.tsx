'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Compass, LogOut, User, Briefcase, CalendarCheck } from 'lucide-react';
import { useAuth } from './Providers';

export function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();

  const linkCls = (href: string) =>
    `inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
      pathname === href ? 'text-olive-tint' : 'text-sand/80 hover:text-white'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-umber/30 bg-obsidian/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-olive text-sand transition group-hover:bg-olive-light">
            <Compass className="h-5 w-5" />
          </div>
          <div>
            <div className="font-serif text-lg font-semibold leading-none text-sand">
              TripSphere
            </div>
            <div className="text-[10px] uppercase tracking-[0.22em] text-umber-muted">
              Curated Stays
            </div>
          </div>
        </Link>

        <nav className="hidden items-center gap-7 md:flex">
          <Link href="/" className={linkCls('/')}>
            Explore
          </Link>
          <Link href="/itineraries" className={linkCls('/itineraries')}>
            <CalendarCheck className="h-4 w-4" />
            Itineraries
          </Link>
          <Link href="/manager" className={linkCls('/manager')}>
            <Briefcase className="h-4 w-4" />
            Manager Portal
          </Link>
        </nav>

        <div className="flex items-center gap-3">
          {user ? (
            <>
              <div className="hidden items-center gap-2 rounded-full border border-umber/40 bg-espresso-soft px-3 py-1.5 text-xs text-sand sm:flex">
                <User className="h-3.5 w-3.5 text-olive-light" />
                <span>{user.fullName}</span>
                <span className="rounded bg-olive/80 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-white">
                  {user.role.replace('_', ' ')}
                </span>
              </div>
              <button
                onClick={() => logout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-umber/40 px-3 py-1.5 text-xs font-medium text-sand/85 transition hover:border-olive hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </button>
            </>
          ) : (
            <Link href="/login" className="btn-olive px-4 py-2 text-xs">
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-20 border-t border-umber/30 bg-obsidian text-sand/80">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        <div>
          <h3 className="font-serif text-lg text-sand">TripSphere</h3>
          <p className="mt-2 text-sm text-sand/65">
            Architectural stays and reliable reservations powered by atomic inventory
            locking, Decimal pricing precision, and real-time availability control.
          </p>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-umber-muted">
            Platform
          </h4>
          <ul className="mt-3 space-y-2 text-sm">
            <li><Link href="/" className="hover:text-olive-tint">Destination Search</Link></li>
            <li><Link href="/itineraries" className="hover:text-olive-tint">Traveler Itineraries</Link></li>
            <li><Link href="/manager" className="hover:text-olive-tint">Property Manager Portal</Link></li>
            <li><Link href="/login" className="hover:text-olive-tint">Account & Demo Roles</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-[0.2em] text-umber-muted">
            Architecture Notice
          </h4>
          <p className="mt-3 text-xs leading-relaxed text-sand/60">
            Educational assessment build using synthetic hospitality inventory and
            sandbox payment flows. No real financial transactions are processed.
          </p>
        </div>
      </div>
      <div className="border-t border-umber/20 py-4 text-center text-xs text-sand/50">
        © {new Date().getFullYear()} TripSphere • Orion LMS Project 11
      </div>
    </footer>
  );
}

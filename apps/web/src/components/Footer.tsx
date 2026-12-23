import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 w-full border-t border-umber/30 bg-obsidian text-sand/85">
      <div className="page-container grid gap-10 py-12 md:grid-cols-3">
        <div>
          <h3 className="font-serif text-xl font-semibold text-sand">TripSphere</h3>
          <p className="mt-3 text-[15px] leading-relaxed text-sand/75">
            Architectural stays and reliable reservations powered by atomic inventory
            locking, Decimal pricing precision, and real-time availability control.
          </p>
        </div>
        <div>
          <h4 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-umber-muted">
            Quick Navigation
          </h4>
          <ul className="mt-3 space-y-2.5 text-[15px]">
            <li><Link href="/" className="hover:text-olive-tint">Explore Destinations &amp; Stays</Link></li>
            <li><Link href="/itineraries" className="hover:text-olive-tint">My Itineraries &amp; Refunds</Link></li>
            <li><Link href="/manager" className="hover:text-olive-tint">Property Manager Portal</Link></li>
            <li><Link href="/login" className="hover:text-olive-tint">Account &amp; Demo Roles</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-[13px] font-semibold uppercase tracking-[0.16em] text-umber-muted">
            Environment Note
          </h4>
          <p className="mt-3 text-[14px] leading-relaxed text-sand/70">
            Educational full-stack build using synthetic hospitality inventory and
            sandbox payment flows. No real financial transactions are processed.
          </p>
        </div>
      </div>
      <div className="border-t border-umber/25 py-5 text-center text-[13px] text-sand/60">
        © {new Date().getFullYear()} TripSphere • Orion LMS Project 11
      </div>
    </footer>
  );
}

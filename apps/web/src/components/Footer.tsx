import Link from 'next/link';

export function Footer() {
  return (
    <footer className="mt-16 w-full border-t-2 border-umber/40 bg-espresso text-sand">
      <div className="page-container grid gap-10 py-12 md:grid-cols-3">
        <div>
          <h3 className="font-serif text-xl font-bold text-white">TripSphere</h3>
          <p className="mt-3 text-[15px] leading-relaxed text-sand">
            Architectural stays and reliable reservations powered by atomic inventory
            locking, Decimal pricing precision, and real-time availability control.
          </p>
        </div>
        <div>
          <h4 className="text-[13px] font-bold uppercase tracking-[0.14em] text-olive-tint">
            Quick Navigation
          </h4>
          <ul className="mt-3 space-y-2.5 text-[15px]">
            <li><Link href="/" className="text-sand hover:text-white underline-offset-4 hover:underline">Explore Destinations &amp; Stays</Link></li>
            <li><Link href="/itineraries" className="text-sand hover:text-white underline-offset-4 hover:underline">My Itineraries &amp; Refunds</Link></li>
            <li><Link href="/manager" className="text-sand hover:text-white underline-offset-4 hover:underline">Property Manager Portal</Link></li>
            <li><Link href="/login" className="text-sand hover:text-white underline-offset-4 hover:underline">Account &amp; Demo Roles</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="text-[13px] font-bold uppercase tracking-[0.14em] text-olive-tint">
            Environment Note
          </h4>
          <p className="mt-3 text-[14px] leading-relaxed text-sand">
            Educational full-stack build using synthetic hospitality inventory and
            sandbox payment flows. No real financial transactions are processed.
          </p>
        </div>
      </div>
      <div className="border-t border-white/20 py-5 text-center text-[13px] text-sand">
        © {new Date().getFullYear()} TripSphere • Orion LMS Project 11
      </div>
    </footer>
  );
}

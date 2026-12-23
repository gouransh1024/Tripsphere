'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, DollarSign, Lock, CalendarCheck, ShieldAlert } from 'lucide-react';
import { apiFetch, defaultCheckIn } from '@/lib/api';
import { useAuth } from '@/components/Providers';

interface ManagerOverview {
  stats: {
    managedProperties: number;
    totalReservations: number;
    confirmedReservations: number;
    activeHolds: number;
    confirmedRevenue: number;
  };
  properties: { id: string; name: string; city: string; rooms: { id: string; name: string; totalUnits: number }[] }[];
  reservations: {
    id: string;
    bookingReference: string;
    propertyName: string;
    roomName: string;
    checkIn: string;
    checkOut: string;
    status: string;
    totalAmount: number;
  }[];
  auditLogs: { id: string; action: string; entityType: string; createdAt: string }[];
}

export default function ManagerPortalPage() {
  const { user, accessToken } = useAuth();
  const qc = useQueryClient();
  const [roomTypeId, setRoomTypeId] = useState('rt-olivo-courtyard');
  const [date, setDate] = useState(() => defaultCheckIn(7));
  const [totalUnits, setTotalUnits] = useState(4);
  const [isClosed, setIsClosed] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const authorized = user && ['property_manager', 'support_agent', 'admin'].includes(user.role);

  const { data, isLoading, error } = useQuery({
    queryKey: ['manager-overview', accessToken],
    enabled: Boolean(authorized && accessToken),
    queryFn: () => apiFetch<ManagerOverview>('/manager/overview', { token: accessToken }),
  });

  const handleInventoryUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    try {
      await apiFetch('/manager/inventory', {
        method: 'PATCH',
        token: accessToken,
        body: JSON.stringify({ roomTypeId, date, totalUnits, isClosed }),
      });
      setNotice(`Updated inventory for ${date} (${totalUnits} units, ${isClosed ? 'CLOSED' : 'OPEN'}).`);
      qc.invalidateQueries({ queryKey: ['manager-overview'] });
    } catch (err) {
      setNotice((err as Error).message);
    }
  };

  if (!authorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="card-editorial p-8">
          <ShieldAlert className="mx-auto h-10 w-10 text-umber" />
          <h1 className="mt-3 font-serif text-2xl text-espresso">Staff Access Required</h1>
          <p className="mt-2 text-sm text-umber">
            Sign in with a <strong>Property Manager</strong>, <strong>Support Agent</strong>, or <strong>Admin</strong> demo account to open this portal.
          </p>
          <Link href="/login?next=/manager" className="btn-olive mt-5">Sign In with Staff Role</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container py-10">
      <div className="border-b border-sand-border pb-5">
        <div className="text-[13px] font-semibold uppercase tracking-[0.18em] text-olive">Operations Console</div>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-obsidian sm:text-4xl">Property Manager Portal</h1>
      </div>

      {isLoading && <div className="mt-8 h-40 animate-pulse rounded-2xl bg-sand-warm" />}
      {error && <div className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-900">{(error as Error).message}</div>}

      {data && (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Managed Properties', val: data.stats.managedProperties, icon: Building2 },
              { label: 'Confirmed Bookings', val: data.stats.confirmedReservations, icon: CalendarCheck },
              { label: 'Active Holds', val: data.stats.activeHolds, icon: Lock },
              { label: 'Confirmed Revenue', val: `$${data.stats.confirmedRevenue.toFixed(2)}`, icon: DollarSign },
            ].map((k) => (
              <div key={k.label} className="card-editorial p-5">
                <div className="flex items-center justify-between text-xs uppercase tracking-wider text-umber">
                  <span>{k.label}</span>
                  <k.icon className="h-4 w-4 text-olive" />
                </div>
                <div className="mt-2 font-serif text-3xl font-semibold text-obsidian">{k.val}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 grid gap-6 lg:grid-cols-12">
            {/* Inventory Control */}
            <form onSubmit={handleInventoryUpdate} className="card-editorial p-6 lg:col-span-4">
              <h2 className="font-serif text-xl font-semibold text-espresso">Adjust Date Inventory</h2>
              <div className="mt-4 space-y-3">
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Room Type</label>
                  <select value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)} className="input-warm mt-1">
                    {data.properties.flatMap((p) =>
                      p.rooms.map((r) => (
                        <option key={r.id} value={r.id}>{p.name} — {r.name}</option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Date</label>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="input-warm mt-1" />
                </div>
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-umber">Total Units</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={totalUnits}
                    onChange={(e) => setTotalUnits(Number(e.target.value))}
                    className="input-warm mt-1"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-espresso">
                  <input type="checkbox" checked={isClosed} onChange={(e) => setIsClosed(e.target.checked)} />
                  Close date (stop-sell)
                </label>
              </div>
              {notice && <div className="mt-3 rounded-lg bg-olive-tint p-2.5 text-xs text-olive-deep">{notice}</div>}
              <button className="btn-olive mt-5 w-full">Save Inventory</button>
            </form>

            {/* Reservations Table */}
            <div className="card-editorial overflow-hidden lg:col-span-8">
              <div className="border-b border-sand-border px-6 py-4">
                <h2 className="font-serif text-xl font-semibold text-espresso">Recent Reservations</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[14px]">
                  <thead className="bg-sand-warm text-umber uppercase tracking-wider">
                    <tr>
                      <th className="px-4 py-3">Ref</th>
                      <th className="px-4 py-3">Property / Room</th>
                      <th className="px-4 py-3">Dates</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sand-border">
                    {data.reservations.length === 0 && (
                      <tr><td colSpan={5} className="px-4 py-6 text-center text-umber">No reservations recorded yet.</td></tr>
                    )}
                    {data.reservations.map((r) => (
                      <tr key={r.id} className="hover:bg-sand/60">
                        <td className="px-4 py-3 font-mono font-semibold text-espresso">{r.bookingReference}</td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-obsidian">{r.propertyName}</div>
                          <div className="text-umber">{r.roomName}</div>
                        </td>
                        <td className="px-4 py-3 text-espresso">{r.checkIn} → {r.checkOut}</td>
                        <td className="px-4 py-3"><span className="badge-olive">{r.status}</span></td>
                        <td className="px-4 py-3 text-right font-semibold">${r.totalAmount.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Audit Log */}
          <div className="mt-8 card-editorial p-6">
            <h2 className="font-serif text-xl font-semibold text-espresso">Recent Audit Events</h2>
            <div className="mt-3 space-y-2.5 text-[14px]">
              {data.auditLogs.length === 0 && <p className="text-umber">No audit events recorded yet.</p>}
              {data.auditLogs.slice(0, 10).map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-sand-warm/60 px-3 py-2">
                  <span className="font-mono font-semibold text-olive-deep">{a.action}</span>
                  <span className="text-espresso">{a.entityType}</span>
                  <span className="text-umber-muted">{new Date(a.createdAt).toLocaleString()}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

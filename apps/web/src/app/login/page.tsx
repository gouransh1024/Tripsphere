'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/Providers';

const DEMO_ACCOUNTS = [
  { label: 'Traveler', email: 'traveler@tripsphere.demo', pass: 'Traveler123!' },
  { label: 'Property Manager', email: 'manager@tripsphere.demo', pass: 'Manager123!' },
  { label: 'Support Agent', email: 'support@tripsphere.demo', pass: 'Support123!' },
  { label: 'Admin', email: 'admin@tripsphere.demo', pass: 'Admin123!' },
];

function LoginContent() {
  const { login, register } = useAuth();
  const router = useRouter();
  const sp = useSearchParams();
  const nextUrl = sp.get('next') ?? '/';

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('traveler@tripsphere.demo');
  const [password, setPassword] = useState('Traveler123!');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') await login(email, password);
      else await register(fullName, email, password);
      router.push(nextUrl);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg px-5 py-16">
      <div className="card-editorial p-8 sm:p-10">
        <h1 className="font-serif text-3xl font-semibold text-obsidian">
          {mode === 'login' ? 'Welcome back' : 'Create account'}
        </h1>
        <p className="mt-1 text-sm text-umber">
          {mode === 'login'
            ? 'Sign in to reserve stays or manage properties.'
            : 'Join TripSphere to book curated estates.'}
        </p>

        <div className="mt-5 flex rounded-xl bg-sand-warm p-1 text-[14px] font-medium">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`flex-1 rounded-md py-1.5 ${mode === 'login' ? 'bg-espresso text-sand' : 'text-umber'}`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`flex-1 rounded-md py-1.5 ${mode === 'register' ? 'bg-espresso text-sand' : 'text-umber'}`}
          >
            Register
          </button>
        </div>

        <form onSubmit={submit} className="mt-5 space-y-4">
          {mode === 'register' && (
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-umber">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className="input-warm mt-1" />
            </div>
          )}
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-umber">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="input-warm mt-1" />
          </div>
          <div>
            <label className="text-xs font-semibold uppercase tracking-wider text-umber">Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="input-warm mt-1" />
          </div>

          {error && <div className="rounded-lg bg-red-50 p-3 text-xs text-red-900">{error}</div>}

          <button disabled={busy} className="btn-olive w-full py-2.5">
            {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        {mode === 'login' && (
          <div className="mt-6 border-t border-sand-border pt-4">
            <div className="text-[12px] font-semibold uppercase tracking-wider text-umber-muted">
              Quick-fill Synthetic Demo Roles
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                  }}
                  className="btn-outline justify-start px-3.5 py-2 text-[14px]"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-umber">Loading sign in...</div>}>
      <LoginContent />
    </Suspense>
  );
}

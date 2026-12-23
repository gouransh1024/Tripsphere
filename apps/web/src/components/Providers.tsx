'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { apiFetch, SafeUser } from '@/lib/api';

interface AuthContextValue {
  user: SafeUser | null;
  accessToken: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<SafeUser>;
  register: (fullName: string, email: string, password: string) => Promise<SafeUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
      })
  );
  const [user, setUser] = useState<SafeUser | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const storedToken = window.localStorage.getItem('ts_access_token');
    const storedUser = window.localStorage.getItem('ts_user');
    if (storedToken && storedUser) {
      setAccessToken(storedToken);
      try {
        setUser(JSON.parse(storedUser));
      } catch {
        window.localStorage.removeItem('ts_user');
      }
    }
    setLoading(false);
  }, []);

  const persistSession = (u: SafeUser, access: string, refresh: string) => {
    setUser(u);
    setAccessToken(access);
    window.localStorage.setItem('ts_access_token', access);
    window.localStorage.setItem('ts_refresh_token', refresh);
    window.localStorage.setItem('ts_user', JSON.stringify(u));
  };

  const login = async (email: string, password: string) => {
    const data = await apiFetch<{ user: SafeUser; accessToken: string; refreshToken: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    );
    persistSession(data.user, data.accessToken, data.refreshToken);
    return data.user;
  };

  const register = async (fullName: string, email: string, password: string) => {
    const data = await apiFetch<{ user: SafeUser; accessToken: string; refreshToken: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify({ fullName, email, password }) }
    );
    persistSession(data.user, data.accessToken, data.refreshToken);
    return data.user;
  };

  const logout = async () => {
    const refreshToken = window.localStorage.getItem('ts_refresh_token');
    await apiFetch('/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    }).catch(() => {});
    setUser(null);
    setAccessToken(null);
    window.localStorage.removeItem('ts_access_token');
    window.localStorage.removeItem('ts_refresh_token');
    window.localStorage.removeItem('ts_user');
  };

  return (
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={{ user, accessToken, loading, login, register, logout }}>
        {children}
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside Providers');
  return ctx;
}

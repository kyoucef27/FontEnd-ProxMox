'use client';

import { useRef, useState } from 'react';
import { apiUrl } from '@/lib/api';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const loginInFlight = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginInFlight.current) return;
    loginInFlight.current = true;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.toLowerCase().includes('json')) {
        throw new Error(
          `Login endpoint returned a non-JSON response (HTTP ${res.status}). Check that NEXT_PUBLIC_API_URL points to the backend origin.`
        );
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Authentication rejected: Invalid credentials.');
        return;
      }
      
      // Store token in localStorage and cookie
      localStorage.setItem('token', data.token);
      document.cookie = `token=${data.token}; path=/; max-age=${8 * 3600}; SameSite=Lax`;
      
      // Hard navigation to dashboard
      window.location.href = '/';
    } catch (err: any) {
      setError(err.message || 'System error: Unable to contact authentication endpoint.');
    } finally {
      loginInFlight.current = false;
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--ink)] text-[var(--text)] flex flex-col justify-between p-6 sm:p-10">
      {/* Top Ledger Header */}
      <div className="flex justify-between items-center font-data text-[11px] uppercase tracking-[0.2em] text-[var(--muted)] border-b border-[var(--line)] pb-4">
        <div className="flex items-center space-x-2">
          <span className="h-1.5 w-1.5 bg-[var(--gold)] inline-block" />
          <span className="text-[var(--text)] font-medium">VELURIAN</span>
          <span className="text-[var(--muted)]">/</span>
          <span>SECURITY GATEWAY</span>
        </div>
        <div className="hidden sm:block">STATUS: STANDBY</div>
      </div>

      {/* Main Authentication Card */}
      <div className="w-full max-w-md mx-auto my-auto py-12">
        <div className="border border-[var(--line)] bg-[var(--panel)] p-8 sm:p-10 space-y-8 relative">
          {/* Subtle architectural corner accents */}
          <span className="absolute -top-[1px] -left-[1px] w-2 h-2 border-t border-l border-[var(--gold)]" />
          <span className="absolute -top-[1px] -right-[1px] w-2 h-2 border-t border-r border-[var(--gold)]" />
          <span className="absolute -bottom-[1px] -left-[1px] w-2 h-2 border-b border-l border-[var(--gold)]" />
          <span className="absolute -bottom-[1px] -right-[1px] w-2 h-2 border-b border-r border-[var(--gold)]" />

          {/* Header Typography */}
          <div className="space-y-3">
            <span className="font-data text-[10px] uppercase tracking-[0.25em] text-[var(--muted)] block">
              Authorization Required
            </span>
            <h1 className="text-3xl font-display font-normal text-[var(--text)] tracking-tight">
              Sign In to Console
            </h1>
            <p className="text-xs text-[var(--muted)] font-light leading-relaxed">
              Enter your verified credentials to access the Velurian catalog and transaction ledger.
            </p>
          </div>

          {/* Diagnostic Error Banner */}
          {error && (
            <div className="admin-alert" role="alert">
              <span><strong className="font-semibold block mb-0.5">ACCESS DENIED</strong>
              {error}
              </span>
            </div>
          )}

          {/* Login Form */}
          <form className="space-y-5" onSubmit={handleSubmit}>
            <div className="space-y-1.5">
              <label 
                htmlFor="email-address" 
                className="block font-data text-[11px] uppercase tracking-wider text-[var(--muted)]"
              >
                Operator Email
              </label>
              <input
                id="email-address"
                name="email"
                type="email"
                autoComplete="email"
                required
                className="admin-input font-data"
                placeholder="operator@velurian.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                disabled={isLoading}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center">
                <label 
                  htmlFor="password" 
                className="block font-data text-[11px] uppercase tracking-wider text-[var(--muted)]"
                >
                  Password Key
                </label>
              </div>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                className="admin-input font-data"
                placeholder="&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;&bull;"
                value={password}
                onChange={e => setPassword(e.target.value)}
                disabled={isLoading}
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="admin-button w-full min-h-[44px]"
                aria-busy={isLoading}
              >
                {isLoading ? (
                  <><span className="admin-button-spinner" aria-hidden="true" />AUTHENTICATING...</>
                ) : (
                  <span>AUTHENTICATE &rarr;</span>
                )}
              </button>
            </div>
          </form>

          {/* Security Notice */}
          <div className="pt-4 border-t border-[var(--line)] flex items-center justify-between font-data text-[10px] text-[var(--muted)]">
            <span>PROTOCOL: JWT / AES-256</span>
            <span>RESTRICTED TERMINAL</span>
          </div>
        </div>
      </div>

      {/* Bottom Footer Stamp */}
      <div className="flex flex-col sm:flex-row justify-between items-center font-data text-[10px] text-[var(--muted)] uppercase tracking-widest pt-4 border-t border-[var(--line)] gap-2">
        <span>Velurian Atelier Core Infrastructure</span>
        <span>Authorized Personnel Only</span>
      </div>
    </div>
  );
}

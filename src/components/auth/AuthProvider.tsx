'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { apiUrl, authHeaders } from '@/lib/api';

/**
 * Velurian AuthProvider
 * Pure client-side wrapper replacing legacy NextAuth SessionProvider.
 * Authentication state is maintained via backend JWT tokens & HTTP cookies.
 */
export default function AuthProvider({ 
  children 
}: { 
  children: React.ReactNode 
}) {
  const pathname = usePathname();
  const [authorized, setAuthorized] = useState(false);
  const isLoginPage = pathname === '/login' || pathname === '/login/';

  useEffect(() => {
    if (isLoginPage) {
      setAuthorized(true);
      return;
    }

    const token = localStorage.getItem('token');
    if (!token) {
      window.location.replace('/login/');
      return;
    }

    let active = true;
    fetch(apiUrl('/api/auth/me'), { headers: authHeaders() })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok || data.user?.role !== 'admin') {
          throw new Error(data.message || 'Administrator access is required.');
        }
        if (active) setAuthorized(true);
      })
      .catch(() => {
        localStorage.removeItem('token');
        document.cookie = 'token=; path=/; max-age=0; SameSite=Lax';
        if (active) window.location.replace('/login/?unauthorized=1');
      });

    return () => { active = false; };
  }, [isLoginPage]);

  if (!isLoginPage && !authorized) return null;
  return <>{children}</>;
}

'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/ToastProvider';

const navLinks = [
  { href: '/', label: 'Overview', index: '01' },
  { href: '/products', label: 'Inventory', index: '02' },
  { href: '/orders', label: 'Orders', index: '03' },
  { href: '/upload', label: 'Ingest Asset', index: '04' },
];

export default function Navbar() {
  const router = useRouter();
  const { notify } = useToast();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const normalizedPath = pathname.replace(/\/$/, '') || '/';

  useEffect(() => {
    if (!drawerOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  useEffect(() => setDrawerOpen(false), [pathname]);

  const handleSignOut = () => {
    localStorage.removeItem('token');
    document.cookie = 'token=; path=/; max-age=0; SameSite=Lax';
    notify('You have signed out.', 'success');
    router.replace('/login');
  };

  if (normalizedPath === '/login') return null;

  const renderNavigation = () => (
    <>
      <div className="admin-nav-label">Workspace</div>
      <nav className="admin-nav" aria-label="Admin navigation">
        {navLinks.map((link) => {
          const active = normalizedPath === link.href;
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? 'page' : undefined}
              className="admin-nav-link"
              onClick={() => setDrawerOpen(false)}
            >
              <span className="admin-nav-index" aria-hidden="true">{link.index}</span>
              {link.label}
            </Link>
          );
        })}
      </nav>
    </>
  );

  const renderAccount = () => (
    <div className="admin-sidebar-bottom">
      <div className="admin-profile">
        <span className="admin-avatar" aria-hidden="true">AD</span>
        <div>
          <div className="admin-profile-title">Admin session</div>
          <div className="admin-profile-subtitle">Access verified</div>
        </div>
      </div>
      <button type="button" onClick={handleSignOut} className="admin-button-secondary admin-signout">Sign out</button>
    </div>
  );

  return (
    <>
      <aside className="admin-sidebar" aria-label="Admin sidebar">
        <Link href="/" className="admin-brand">
          <span className="admin-brand-mark" aria-hidden="true" />
          <span><span className="admin-brand-name">VELURIAN</span><span className="admin-brand-caption">Admin workspace</span></span>
        </Link>
        {renderNavigation()}
        {renderAccount()}
      </aside>

      <header className="admin-topbar">
        <Link href="/" className="admin-brand">
          <span className="admin-brand-mark" aria-hidden="true" />
          <span className="admin-brand-name">VELURIAN</span>
        </Link>
        <button
          type="button"
          className="admin-icon-button admin-menu-trigger"
          aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={drawerOpen}
          aria-controls="admin-mobile-navigation"
          onClick={() => setDrawerOpen((open) => !open)}
        >
          {drawerOpen ? (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="m4 4 10 10M14 4 4 14" stroke="currentColor" strokeWidth="1.5" /></svg>
          ) : (
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M2.5 5h13M2.5 9h13M2.5 13h13" stroke="currentColor" strokeWidth="1.5" /></svg>
          )}
        </button>
      </header>

      {drawerOpen && (
        <>
          <button type="button" className="admin-mobile-backdrop" aria-label="Close navigation menu" onClick={() => setDrawerOpen(false)} />
          <aside id="admin-mobile-navigation" className="admin-mobile-drawer" aria-label="Mobile admin navigation">
            {renderNavigation()}
            {renderAccount()}
          </aside>
        </>
      )}
    </>
  );
}

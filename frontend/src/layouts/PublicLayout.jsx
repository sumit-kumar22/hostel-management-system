import React from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { BrandLogo } from '../components/BrandLogo';

export function PublicLayout() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'var(--bg-app)' }}>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="public-header">
        <nav className="public-nav" aria-label="Public navigation">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }}>
            <BrandLogo height={44} />
          </Link>

          <div className="public-links">
            <NavLink to="/about">About</NavLink>
            <NavLink to="/facilities">Facilities</NavLink>
            <NavLink to="/rules">Rules</NavLink>
            <NavLink to="/contact">Contact</NavLink>
            <NavLink to="/login" className="btn btn-primary btn-sm">
              Portal Login
            </NavLink>
          </div>
        </nav>
      </header>

      <main id="main-content" style={{ flex: 1 }}>
        <Outlet />
      </main>

      <footer
        style={{
          background: 'var(--bg-surface)',
          borderTop: '1px solid var(--border-light)',
          padding: '20px',
          fontSize: 13,
          color: 'var(--text-secondary)',
        }}
      >
        <div
          style={{
            maxWidth: 1200,
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <span>© 2026 Vasatiq Hostel Management · Vidya Bhavan School Hostel (Release 1.0 MVP).</span>
          <div style={{ display: 'flex', gap: 16 }}>
            <Link to="/privacy">Privacy & DPDP Notice</Link>
            <Link to="/terms">Terms of Use</Link>
            <Link to="/contact">Grievance & Emergency</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

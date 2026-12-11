import React from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, CheckCircle2, FileCheck2, ShieldAlert, ShieldCheck, Wrench } from 'lucide-react';

export function LandingPage() {
  const highlights = [
    {
      icon: UserCheckIcon,
      title: 'Digital Admissions & Minor Consent',
      desc: 'Verified admissions with DPDP-compliant parental consent before activating under-18 student accounts.',
    },
    {
      icon: BedDouble,
      title: 'Conflict-Free Bed Allocation',
      desc: 'Track Hostel, Building, Floor, Room, and individual Bed availability with zero double allocations.',
    },
    {
      icon: FileCheck2,
      title: 'Transparent Fees & Receipts',
      desc: 'Sequential, immutable fee receipts, installment tracking, and clear dues history for guardians.',
    },
    {
      icon: Wrench,
      title: 'Trackable Complaints & SLA',
      desc: 'Every maintenance ticket has an owner, priority SLA, status history, and completion confirmation.',
    },
    {
      icon: ShieldCheck,
      title: 'Accountable Leave & Outpass',
      desc: 'Guardian approval before warden sign-off for minors, separate exit/return logs, and overdue alerts.',
    },
    {
      icon: ShieldAlert,
      title: 'Emergency & Safety Ready',
      desc: 'Always-visible emergency contacts (112, warden, medical), fire drill schedules, and pinned notices.',
    },
  ];

  return (
    <div>
      <section
        style={{
          background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)',
          color: '#fff',
          padding: '64px 20px',
        }}
      >
        <div style={{ maxWidth: 1120, margin: '0 auto', display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', alignItems: 'center' }}>
          <div>
            <span className="badge badge-info" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff', borderColor: 'rgba(255,255,255,0.25)' }}>
              Vasatiq Hostel Management · Vidya Bhavan School Hostel
            </span>
            <h1 style={{ fontSize: 36, lineHeight: 1.18, margin: '14px 0 12px', fontWeight: 700 }}>
              Safe, transparent & organized hostel operations.
            </h1>
            <p style={{ fontSize: 16, color: '#cbd5e1', margin: '0 0 24px', maxWidth: 560 }}>
              One role-based portal where students, parents/guardians, wardens, accountants, and maintenance staff manage admissions, beds, fees, leave, and safety together.
            </p>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
              <Link to="/login" className="btn btn-accent">
                Sign In to Portal
              </Link>
              <Link to="/facilities" className="btn btn-secondary">
                Explore Facilities & Rules
              </Link>
            </div>
          </div>
          <div className="card" style={{ color: 'var(--text-primary)' }}>
            <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Key Commitments (School Hostel)</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                'Zero double-allocated beds with atomic room transfers',
                'Verifiable guardian consent for every resident under 18',
                '100% receipt reconciliation for all hostel & mess fees',
                'Guardian-first approval on student leave & outpasses',
                'Role-scoped access protecting student privacy & health data',
              ].map((item) => (
                <li key={item} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 13 }}>
                  <CheckCircle2 size={16} style={{ color: 'var(--color-accent)', flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="public-container">
        <h2 style={{ fontSize: 24, margin: '0 0 6px' }}>Core Portal Capabilities</h2>
        <p style={{ color: 'var(--text-secondary)', margin: '0 0 24px' }}>
          Built for reliability across desktop and mobile devices.
        </p>
        <div className="grid grid-cols-3">
          {highlights.map((h) => {
            const Icon = h.icon;
            return (
              <div key={h.title} className="card">
                <div className="kpi-icon" style={{ background: 'var(--color-primary-soft)', color: 'var(--color-primary)', marginBottom: 12 }}>
                  <Icon size={20} aria-hidden="true" />
                </div>
                <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>{h.title}</h3>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>{h.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function UserCheckIcon(props) {
  return <CheckCircle2 {...props} />;
}

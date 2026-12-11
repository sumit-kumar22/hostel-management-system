import React from 'react';
import { Flame, PhoneCall, ShieldAlert, Stethoscope } from 'lucide-react';

export function EmergencyPage() {
  const contacts = [
    { role: 'National Emergency (Police / Fire / Ambulance)', number: '112', hours: '24/7 Toll Free' },
    { role: 'Childline India (Child Protection)', number: '1098', hours: '24/7 Toll Free' },
    { role: 'Block A Warden — Mr. Rajesh Kulkarni', number: '+91 98201 11003', hours: '24/7 Residential' },
    { role: 'Block B Warden — Mrs. Shalini Patil', number: '+91 98201 11009', hours: '24/7 Residential' },
    { role: 'Hostel Infirmary / On-Call Doctor', number: '+91 98201 11055', hours: '24/7 Medical Desk' },
    { role: 'Main Gate Security Desk', number: '+91 98201 11066', hours: '24/7 Gate Post' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Emergency Contacts & Evacuation Guide</h1>
          <p className="page-description">
            Always-visible quick response directory. Note: This portal does not dispatch emergency services—always dial directly in an emergency.
          </p>
        </div>
      </div>

      <div className="alert alert-danger" role="alert">
        <ShieldAlert size={20} aria-hidden="true" />
        <div>
          <strong>Immediate Danger?</strong> Dial <strong>112</strong> first and alert the Residential Warden immediately by phone. Do not wait for an in-app ticket response.
        </div>
      </div>

      <div className="grid grid-cols-3">
        {contacts.map((c) => (
          <div key={c.role} className="card">
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{c.hours}</div>
            <h2 className="card-title" style={{ marginTop: 4 }}>{c.role}</h2>
            <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <strong style={{ fontSize: 18, color: 'var(--color-danger)' }}>{c.number}</strong>
              <a href={`tel:${c.number.replace(/\s+/g, '')}`} className="btn btn-danger btn-sm">
                <PhoneCall size={14} aria-hidden="true" /> Call
              </a>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Flame size={18} style={{ color: 'var(--color-danger)' }} aria-hidden="true" />
            <h2 className="card-title">Fire & Evacuation Instructions</h2>
          </div>
          <ol style={{ margin: 0, paddingLeft: 18, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Trigger the nearest corridor fire alarm call point.</li>
            <li>Exit calmly via marked staircases—never use elevators.</li>
            <li>Assemble at the <strong>Main Courtyard Assembly Point</strong> for Warden roll call.</li>
            <li>Do not re-enter the building until the Fire Officer or Warden gives clearance.</li>
          </ol>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Stethoscope size={18} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 className="card-title">Medical & Child Safeguarding Protocol</h2>
          </div>
          <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
            For sudden illness or injury, inform the Warden and Infirmary Nurse immediately. Parents/guardians of minor residents are notified by phone before hospital transport. Any suspected child safety or POCSO-reportable matter must be escalated immediately to the Safeguarding Officer and Police / Special Juvenile Police Unit (112).
          </p>
        </div>
      </div>
    </div>
  );
}

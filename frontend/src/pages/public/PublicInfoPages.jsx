import React from 'react';

export function PublicInfoPages({ page }) {
  if (page === 'about') {
    return (
      <div className="public-container">
        <div className="card">
          <h1 className="page-title">About Vidya Bhavan School Hostel</h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            Vidya Bhavan School Hostel provides safe residential accommodation for students in Classes VI to XII across dedicated Boys (Block A) and Girls (Block B) wings.
          </p>
          <p style={{ color: 'var(--text-secondary)' }}>
            Our Hostel Management System replaces paper registers with verifiable admissions, guardian consent records, structured bed allocation, traceable fee receipts, and accountable leave workflows.
          </p>
        </div>
      </div>
    );
  }

  if (page === 'facilities') {
    return (
      <div className="public-container">
        <h1 className="page-title" style={{ marginBottom: 16 }}>Hostel Facilities</h1>
        <div className="grid grid-cols-2">
          {[
            { title: 'Accommodation', text: 'Double and Triple sharing rooms with individual study desks, cupboards, ceiling fans/AC options, and attached or floor washrooms.' },
            { title: 'Safety & Supervision', text: '24/7 resident wardens per block, controlled visitor registration, and scheduled fire safety drills.' },
            { title: 'Utilities & Maintenance', text: 'Backup power generator, RO drinking water stations, Wi-Fi during study hours, and tracked maintenance SLAs.' },
            { title: 'Infirmary & Emergency', text: 'On-campus first-aid support, emergency doctor on call, and direct ambulance/112 escalation protocols.' },
          ].map((f) => (
            <div key={f.title} className="card">
              <h2 className="card-title">{f.title}</h2>
              <p style={{ color: 'var(--text-secondary)', marginBottom: 0 }}>{f.text}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'rules') {
    return (
      <div className="public-container">
        <div className="card">
          <h1 className="page-title" style={{ marginBottom: 12 }}>Hostel Rules & Code of Conduct</h1>
          <ol style={{ color: 'var(--text-secondary)', paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <li>Students under 18 require verified parental/guardian consent before hostel activation and leave approvals.</li>
            <li>No student may leave the campus without an approved outpass and recorded exit at the warden/gate desk.</li>
            <li>Study hours (7:00 PM – 9:30 PM) must be observed quietly in rooms and study halls.</li>
            <li>Ragging, bullying, or harassment of any form is strictly prohibited and subject to immediate safeguarding escalation.</li>
            <li>Hostel property damage noted during room inspection or check-out is recoverable from the security deposit.</li>
          </ol>
        </div>
      </div>
    );
  }

  if (page === 'contact') {
    return (
      <div className="public-container">
        <h1 className="page-title" style={{ marginBottom: 16 }}>Contact, Grievance & Emergency</h1>
        <div className="grid grid-cols-2">
          <div className="card">
            <h2 className="card-title">Hostel Office</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Plot 14, Education Enclave, Pune 411004<br />
              Office Hours: Monday – Saturday, 09:00 AM – 05:30 PM IST<br />
              Phone: +91 20 2555 0100 · Email: office@vidyabhavan.edu.in
            </p>
          </div>
          <div className="card">
            <h2 className="card-title">Data Grievance & Safeguarding</h2>
            <p style={{ color: 'var(--text-secondary)' }}>
              Data Grievance Officer: Mrs. Kavita Rao (grievance@vidyabhavan.edu.in)<br />
              Safeguarding Officer: Mr. Rajesh Kulkarni (+91 98201 11003)<br />
              National Emergency Helpline: <strong>112</strong> · Childline: <strong>1098</strong>
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'privacy') {
    return (
      <div className="public-container">
        <div className="card">
          <h1 className="page-title" style={{ marginBottom: 12 }}>Privacy & DPDP Act (2023) Notice</h1>
          <p style={{ color: 'var(--text-secondary)' }}>
            Vidya Bhavan School Hostel collects only necessary student, guardian, fee, and safety records to administer residential stay and child safeguarding.
          </p>
          <ul style={{ color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <li><strong>Under-18 Residents:</strong> Verifiable parental/guardian consent is recorded before processing personal data.</li>
            <li><strong>Identity Numbers:</strong> Full Aadhaar numbers are never stored without legal basis; displayed identity proofs are masked.</li>
            <li><strong>Role-Scoped Access:</strong> Health and private documents are restricted to authorized personnel; every view or export is audited.</li>
            <li><strong>Rights:</strong> Guardians and students may request access, correction, erasure, or consent withdrawal via the Data Grievance Officer.</li>
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="public-container">
      <div className="card">
        <h1 className="page-title" style={{ marginBottom: 12 }}>Terms of Use</h1>
        <p style={{ color: 'var(--text-secondary)' }}>
          Access to this portal is restricted to authorized students, parents/guardians, and hostel staff. Credentials must not be shared. Unauthorized access attempts are logged and audited.
        </p>
      </div>
    </div>
  );
}

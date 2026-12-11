import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, ShieldAlert, Users, Wrench } from 'lucide-react';
import { KpiCard } from '../../components/KpiCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { complaintService } from '../../services/complaintService';
import { leaveService } from '../../services/leaveService';
import { studentService } from '../../services/studentService';
import { formatDateTimeIST } from '../../utils/formatters';

export function WardenDashboard() {
  const { user } = useAuth();
  const version = useHmsVersion();
  const [state, setState] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      studentService.listStudents({ currentUser: user }),
      leaveService.listLeaves({ currentUser: user }),
      complaintService.listComplaints({ currentUser: user }),
    ]).then(([students, leaves, compData]) => {
      if (!active) return;
      setState({ students, leaves, complaints: compData.complaints });
    });
    return () => {
      active = false;
    };
  }, [user, version]);

  if (!state) return <div className="card">Loading Warden Dashboard...</div>;

  const pendingLeaves = state.leaves.filter((l) =>
    ['Guardian Pending', 'Warden Pending'].includes(l.status)
  );
  const overdueLeaves = state.leaves.filter((l) => l.status === 'Overdue');
  const openComplaints = state.complaints.filter((c) => !['Closed', 'Resolved'].includes(c.status));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Warden Block Dashboard</h1>
          <p className="page-description">
            Scoped to your assigned block(s): Block A (Boys). Finance and other blocks are restricted.
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/leave" className="btn btn-primary btn-sm">
            Review Leave Requests
          </Link>
          <Link to="/app/emergency" className="btn btn-danger btn-sm">
            Emergency Contacts
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-4">
        <KpiCard
          label="Students in Block"
          value={state.students.length}
          to="/app/students"
          asOf="Assigned block"
          icon={Users}
        />
        <KpiCard
          label="Pending Leave"
          value={pendingLeaves.length}
          to="/app/leave"
          asOf="Needs action"
          icon={CalendarClock}
          iconBg="var(--color-warning-bg)"
          iconColor="var(--color-warning)"
          trendSentiment={pendingLeaves.length > 0 ? 'bad' : 'good'}
          trendText="Guardian-first for minors"
        />
        <KpiCard
          label="Overdue / Not Returned"
          value={overdueLeaves.length}
          to="/app/leave?status=Overdue"
          asOf="Live outpass check"
          icon={ShieldAlert}
          iconBg="var(--color-danger-bg)"
          iconColor="var(--color-danger)"
          trendSentiment={overdueLeaves.length > 0 ? 'bad' : 'good'}
          trendText={overdueLeaves.length > 0 ? 'Alert guardian immediately' : 'All on time'}
        />
        <KpiCard
          label="Open Block Complaints"
          value={openComplaints.length}
          to="/app/complaints"
          asOf="Assigned block"
          icon={Wrench}
          iconBg="var(--color-info-bg)"
          iconColor="var(--color-info)"
        />
      </div>

      <div className="grid grid-cols-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Leave & Outpass Queue</h2>
            <Link to="/app/leave" style={{ fontSize: 12, fontWeight: 600 }}>Manage all</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {state.leaves.map((l) => (
              <div key={l.id} style={{ padding: 12, borderRadius: 8, background: 'var(--bg-subtle)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{l.studentName} · {l.type}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {l.destination} · Expected return: {formatDateTimeIST(l.expectedReturnAt)}
                  </div>
                </div>
                <StatusBadge status={l.status} />
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Open Block Complaints</h2>
            <Link to="/app/complaints" style={{ fontSize: 12, fontWeight: 600 }}>Open queue</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {openComplaints.map((c) => (
              <div key={c.id} style={{ padding: 12, borderRadius: 8, border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{c.id} · {c.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{c.location}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

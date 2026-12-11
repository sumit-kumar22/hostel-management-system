import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, FileCheck2, IndianRupee, ShieldCheck } from 'lucide-react';
import { KpiCard } from '../../components/KpiCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { feeService } from '../../services/feeService';
import { leaveService } from '../../services/leaveService';
import { noticeService } from '../../services/noticeService';
import { studentService } from '../../services/studentService';
import { formatDateTimeIST, formatPaise } from '../../utils/formatters';

export function GuardianDashboard() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();
  const [state, setState] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      studentService.listStudents({ currentUser: user }),
      leaveService.listLeaves({ currentUser: user }),
      feeService.getFeeOverview({ currentUser: user }),
      noticeService.listNotices(),
    ]).then(([wards, leaves, fees, notices]) => {
      if (!active) return;
      setState({ wards, leaves, fees, notices });
    });
    return () => {
      active = false;
    };
  }, [user, version]);

  if (!state) return <div className="card">Loading Guardian Dashboard...</div>;

  const ward = state.wards[0];
  const pendingApprovals = state.leaves.filter((l) => l.status === 'Guardian Pending');
  const outstandingPaise = state.fees.invoices.reduce((sum, i) => sum + i.balancePaise, 0);

  const handleLeaveDecision = async (leaveId, approve) => {
    try {
      await leaveService.recordGuardianDecision(
        leaveId,
        {
          approve,
          method: 'Guardian Portal (Demo)',
          notes: approve ? 'Approved by guardian in portal.' : 'Declined by guardian.',
        },
        user.name
      );
      addToast(`Leave ${leaveId} ${approve ? 'approved (forwarded to Warden)' : 'rejected'}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Parent / Guardian Portal</h1>
          <p className="page-description">
            Viewing records strictly scoped to your ward: {ward?.name} ({ward?.admissionNo}).
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/admissions" className="btn btn-secondary btn-sm">
            Consents & Profile
          </Link>
          <Link to="/app/emergency" className="btn btn-danger btn-sm">
            Hostel & Emergency Contacts
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-4">
        <KpiCard
          label="Ward Status"
          value={ward?.status || '—'}
          to="/app/students"
          asOf={`Room ${ward?.roomCode || '—'}`}
          icon={ShieldCheck}
        />
        <KpiCard
          label="Leave Approvals Needed"
          value={pendingApprovals.length}
          to="/app/leave"
          asOf="Action required"
          icon={CalendarClock}
          iconBg="var(--color-warning-bg)"
          iconColor="var(--color-warning)"
        />
        <KpiCard
          label="Ward Outstanding Dues"
          value={formatPaise(outstandingPaise)}
          to="/app/fees"
          asOf={`${state.fees.receipts.length} receipt(s)`}
          icon={IndianRupee}
        />
        <KpiCard
          label="Guardian Consent"
          value={ward?.consentStatus || '—'}
          to="/app/admissions"
          asOf="DPDP Child Safety"
          icon={FileCheck2}
          iconBg="var(--color-success-bg)"
          iconColor="var(--color-success)"
        />
      </div>

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Pending Leave Approvals for {ward?.name}</h2>
          <span className="badge badge-warning">Demo Approval</span>
        </div>
        {pendingApprovals.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>No leave requests awaiting your approval.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {pendingApprovals.map((l) => (
              <div
                key={l.id}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: '1px solid var(--border-light)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {l.type} — {l.destination}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    From {formatDateTimeIST(l.fromAt)} to {formatDateTimeIST(l.expectedReturnAt)} · Reason: {l.reason}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleLeaveDecision(l.id, false)}>
                    Decline
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => handleLeaveDecision(l.id, true)}>
                    Approve Leave
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

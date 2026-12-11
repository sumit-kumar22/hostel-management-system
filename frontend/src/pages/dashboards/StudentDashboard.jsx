import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BedDouble, CalendarClock, IndianRupee, Megaphone, ShieldAlert, Wrench } from 'lucide-react';
import { KpiCard } from '../../components/KpiCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { complaintService } from '../../services/complaintService';
import { feeService } from '../../services/feeService';
import { leaveService } from '../../services/leaveService';
import { noticeService } from '../../services/noticeService';
import { studentService } from '../../services/studentService';
import { formatDateIST, formatPaise } from '../../utils/formatters';

export function StudentDashboard() {
  const { user } = useAuth();
  const version = useHmsVersion();
  const [state, setState] = useState(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      studentService.listStudents({ currentUser: user }),
      feeService.getFeeOverview({ currentUser: user }),
      complaintService.listComplaints({ currentUser: user }),
      leaveService.listLeaves({ currentUser: user }),
      noticeService.listNotices(),
    ]).then(([students, fees, compData, leaves, notices]) => {
      if (!active) return;
      setState({
        student: students[0] || null,
        invoices: fees.invoices,
        receipts: fees.receipts,
        complaints: compData.complaints,
        leaves,
        notices,
      });
    });
    return () => {
      active = false;
    };
  }, [user, version]);

  if (!state) return <div className="card">Loading Student Dashboard...</div>;

  const totalDuePaise = state.invoices.reduce((sum, i) => sum + i.balancePaise, 0);
  const nextDueInvoice = state.invoices.find((i) => i.balancePaise > 0);
  const latestReceipt = state.receipts[0];
  const openComplaints = state.complaints.filter((c) => !['Closed', 'Resolved'].includes(c.status));
  const activeLeave = state.leaves[0];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Welcome, {state.student?.name || user.name}</h1>
          <p className="page-description">
            Admission No: {state.student?.admissionNo} · {state.student?.classCourse}
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/my-id-card" className="btn btn-accent btn-sm">
            My Hostel ID Card
          </Link>
          <Link to="/app/complaints" className="btn btn-secondary btn-sm">
            Raise Complaint
          </Link>
          <Link to="/app/leave" className="btn btn-primary btn-sm">
            Apply for Leave
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-4">
        <KpiCard
          label="My Room & Bed"
          value={state.student?.roomCode || 'Unallocated'}
          to="/app/rooms"
          asOf={`Bed ${state.student?.bedCode || '—'}`}
          icon={BedDouble}
        />
        <KpiCard
          label="Outstanding Dues"
          value={formatPaise(totalDuePaise)}
          to="/app/fees"
          asOf={nextDueInvoice ? `Due ${formatDateIST(nextDueInvoice.dueDate)}` : 'All paid'}
          icon={IndianRupee}
          iconBg={totalDuePaise > 0 ? 'var(--color-warning-bg)' : 'var(--color-success-bg)'}
          iconColor={totalDuePaise > 0 ? 'var(--color-warning)' : 'var(--color-success)'}
        />
        <KpiCard
          label="Open Complaints"
          value={openComplaints.length}
          to="/app/complaints"
          asOf="Active tickets"
          icon={Wrench}
          iconBg="var(--color-info-bg)"
          iconColor="var(--color-info)"
        />
        <KpiCard
          label="Latest Leave Status"
          value={activeLeave ? activeLeave.status : 'None'}
          to="/app/leave"
          asOf={activeLeave ? activeLeave.type : 'No active request'}
          icon={CalendarClock}
          iconBg="var(--color-accent-soft)"
          iconColor="var(--color-accent)"
        />
      </div>

      <div className="grid grid-cols-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Latest Fee Receipt & Quick Links</h2>
            <Link to="/app/fees" style={{ fontSize: 12, fontWeight: 600 }}>All fees & receipts</Link>
          </div>
          {latestReceipt ? (
            <div style={{ padding: 14, borderRadius: 8, background: 'var(--bg-subtle)', marginBottom: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{latestReceipt.receiptNumber}</strong>
                <StatusBadge status={latestReceipt.status === 'Valid' ? 'Paid' : 'Reversed'} label={latestReceipt.status} />
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 4 }}>
                Amount: <strong>{formatPaise(latestReceipt.amountPaise)}</strong> · Issued {formatDateIST(latestReceipt.issuedAt)}
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)' }}>No receipts issued yet.</p>
          )}

          <div className="alert alert-danger" style={{ alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" />
            <div style={{ flex: 1 }}>
              <strong>Emergency Contacts:</strong> Hostel Warden (+91 98201 11003) · Police/Ambulance <strong>112</strong>
            </div>
            <Link to="/app/emergency" className="btn btn-danger btn-sm">SOS Page</Link>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Megaphone size={16} aria-hidden="true" />
              <h2 className="card-title">Hostel Notices</h2>
            </div>
            <Link to="/app/notices" style={{ fontSize: 12, fontWeight: 600 }}>View all</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {state.notices.map((n) => (
              <div key={n.id} style={{ padding: 10, border: '1px solid var(--border-light)', borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 13 }}>{n.title}</strong>
                  {n.pinned && <span className="badge badge-danger">Pinned</span>}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

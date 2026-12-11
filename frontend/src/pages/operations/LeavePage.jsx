import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PhoneCall, Plus, Search, ShieldAlert } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { leaveService } from '../../services/leaveService';
import { formatDateTimeIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';

export function LeavePage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();
  const [searchParams] = useSearchParams();

  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ALL');
  const [search, setSearch] = useState('');

  const [applyOpen, setApplyOpen] = useState(false);
  const [phoneConfirmTarget, setPhoneConfirmTarget] = useState(null);
  const [phoneForm, setPhoneForm] = useState({ phoneCalled: '', notes: '', approve: true });
  const [formError, setFormError] = useState('');

  const [applyForm, setApplyForm] = useState({
    type: 'Day Out',
    fromAt: '',
    expectedReturnAt: '',
    destination: '',
    reason: '',
    accompanyingPerson: '',
    isEmergencyException: false,
  });

  const isWardenOrAdmin = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN].includes(user?.role);

  useEffect(() => {
    setLoading(true);
    leaveService
      .listLeaves({ currentUser: user, status: statusFilter, search })
      .then((res) => {
        setLeaves(res);
        setLoading(false);
      });
  }, [user, statusFilter, search, version]);

  const handleApply = async (e) => {
    e.preventDefault();
    setFormError('');
    try {
      await leaveService.applyLeave(
        {
          studentId: user.studentId || 'STU-1',
          ...applyForm,
        },
        user.name
      );
      addToast('Leave application submitted.', 'success');
      setApplyOpen(false);
    } catch (err) {
      setFormError(err.message);
    }
  };

  const handleGuardianDecision = async (leave, approve, method, phoneCalled, notes) => {
    try {
      await leaveService.recordGuardianDecision(
        leave.id,
        { approve, method, phoneCalled, notes },
        user.name
      );
      addToast(`Guardian decision recorded (${approve ? 'Approved' : 'Rejected'}).`, 'success');
      setPhoneConfirmTarget(null);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleWardenDecision = async (leaveId, approve) => {
    const notes = approve ? 'Approved by Warden' : window.prompt('Enter rejection reason (required):');
    if (!approve && !notes) return;
    try {
      await leaveService.recordWardenDecision(leaveId, { approve, notes }, user.name);
      addToast(`Leave ${leaveId} ${approve ? 'approved' : 'rejected'}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleExit = async (leave) => {
    try {
      await leaveService.markExit(leave.id, user.name, leave._mongoId);
      addToast('Student hostel exit recorded.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleReturn = async (leave) => {
    try {
      await leaveService.markReturn(leave.id, user.name, leave._mongoId);
      addToast('Student return recorded.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const columns = [
    { key: 'id', label: 'Outpass #', render: (r) => <strong>{r.id}</strong> },
    {
      key: 'studentName',
      label: 'Student',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.studentName}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {r.type} {r.isMinor ? '· Minor' : ''}
          </div>
        </div>
      ),
    },
    { key: 'destination', label: 'Destination & Companion', render: (r) => <div><div>{r.destination}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.accompanyingPerson}</div></div> },
    {
      key: 'fromAt',
      label: 'Window',
      render: (r) => (
        <div style={{ fontSize: 12 }}>
          <div>Out: {formatDateTimeIST(r.fromAt)}</div>
          <div>Ret: {formatDateTimeIST(r.expectedReturnAt)}</div>
        </div>
      ),
    },
    {
      key: 'guardianApproval',
      label: 'Guardian Consent',
      render: (r) =>
        r.guardianApproval?.approved === true ? (
          <div style={{ fontSize: 12 }}>
            <StatusBadge status="Approved" label="Confirmed" />
            <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{r.guardianApproval.method}</div>
          </div>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Pending ({r.guardianName})</span>
        ),
    },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Workflow Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {user?.role === ROLES.GUARDIAN && r.status === 'Guardian Pending' && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => handleGuardianDecision(r, true, 'Guardian Portal (Demo)', null, 'Approved')}>
                Approve
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => handleGuardianDecision(r, false, 'Guardian Portal (Demo)', null, 'Declined')}>
                Decline
              </button>
            </>
          )}
          {isWardenOrAdmin && r.status === 'Guardian Pending' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setPhoneConfirmTarget(r);
                setPhoneForm({ phoneCalled: r.guardianPhone, notes: '', approve: true });
              }}
            >
              <PhoneCall size={13} aria-hidden="true" /> Log Phone Confirm
            </button>
          )}
          {isWardenOrAdmin && r.status === 'Warden Pending' && (
            <>
              <button type="button" className="btn btn-primary btn-sm" onClick={() => handleWardenDecision(r.id, true)}>
                Warden Approve
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={() => handleWardenDecision(r.id, false)}>
                Reject
              </button>
            </>
          )}
          {isWardenOrAdmin && r.status === 'Approved' && (
            <button type="button" className="btn btn-accent btn-sm" onClick={() => handleExit(r)}>
              Mark Exited
            </button>
          )}
          {isWardenOrAdmin && ['Exited', 'Overdue'].includes(r.status) && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleReturn(r)}>
              Mark Returned
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Leave & Outpass Management</h1>
          <p className="page-description">
            Minors require Guardian approval (or Warden phone confirmation log) before Warden sign-off. Exit and return are recorded separately.
          </p>
        </div>
        {user?.role === ROLES.STUDENT && (
          <button type="button" className="btn btn-primary" onClick={() => setApplyOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Apply for Leave
          </button>
        )}
      </div>

      {leaves.some((l) => l.status === 'Overdue') && (
        <div className="alert alert-danger" role="alert" style={{ marginBottom: 16 }}>
          <ShieldAlert size={18} aria-hidden="true" />
          <span>
            <strong>Overdue Alert:</strong> One or more students have not returned by their expected time. Contact the guardian immediately.
          </span>
        </div>
      )}

      <div className="filter-bar">
        <div className="search-input-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-control"
            placeholder="Search outpass #, student, destination..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select aria-label="Filter by leave status" className="form-control" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="Guardian Pending">Guardian Pending</option>
          <option value="Warden Pending">Warden Pending</option>
          <option value="Approved">Approved</option>
          <option value="Exited">Exited</option>
          <option value="Overdue">Overdue</option>
          <option value="Returned">Returned</option>
          <option value="Rejected">Rejected</option>
        </select>
      </div>

      <DataStateWrapper loading={loading} empty={leaves.length === 0}>
        <ResponsiveTable columns={columns} rows={leaves} renderMobileHeader={(r) => `${r.id} · ${r.studentName}`} />
      </DataStateWrapper>

      {/* Apply Leave Modal */}
      <Modal
        open={applyOpen}
        title="Apply for Leave / Outpass"
        onClose={() => setApplyOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setApplyOpen(false)}>Cancel</button>
            <button type="submit" form="leave-apply-form" className="btn btn-primary">Submit Leave</button>
          </>
        }
      >
        <form id="leave-apply-form" onSubmit={handleApply} className="form-grid">
          {formError && (
            <div className="alert alert-danger" style={{ gridColumn: '1 / -1' }}>
              <span>{formError}</span>
            </div>
          )}
          <FormField label="Leave Type" htmlFor="lv-type" required>
            <select id="lv-type" className="form-control" value={applyForm.type} onChange={(e) => setApplyForm({ ...applyForm, type: e.target.value })}>
              <option>Day Out</option>
              <option>Overnight</option>
              <option>Home Visit</option>
              <option>Emergency</option>
            </select>
          </FormField>
          <FormField label="Accompanying Person" htmlFor="lv-acc" required>
            <input id="lv-acc" className="form-control" placeholder="e.g. Father / Self" value={applyForm.accompanyingPerson} onChange={(e) => setApplyForm({ ...applyForm, accompanyingPerson: e.target.value })} required />
          </FormField>
          <FormField label="Departure Date & Time" htmlFor="lv-from" required>
            <input id="lv-from" type="datetime-local" className="form-control" value={applyForm.fromAt} onChange={(e) => setApplyForm({ ...applyForm, fromAt: e.target.value })} required />
          </FormField>
          <FormField label="Expected Return Date & Time" htmlFor="lv-ret" required>
            <input id="lv-ret" type="datetime-local" className="form-control" value={applyForm.expectedReturnAt} onChange={(e) => setApplyForm({ ...applyForm, expectedReturnAt: e.target.value })} required />
          </FormField>
          <FormField label="Destination" htmlFor="lv-dest" required fullWidth>
            <input id="lv-dest" className="form-control" value={applyForm.destination} onChange={(e) => setApplyForm({ ...applyForm, destination: e.target.value })} required />
          </FormField>
          <FormField label="Reason" htmlFor="lv-reason" required fullWidth>
            <textarea id="lv-reason" className="form-control" rows={2} value={applyForm.reason} onChange={(e) => setApplyForm({ ...applyForm, reason: e.target.value })} required />
          </FormField>
        </form>
      </Modal>

      {/* MVP Warden Phone Confirmation Modal */}
      <Modal
        open={Boolean(phoneConfirmTarget)}
        title={`Log Guardian Phone Confirmation — ${phoneConfirmTarget?.studentName || ''}`}
        onClose={() => setPhoneConfirmTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPhoneConfirmTarget(null)}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() =>
                handleGuardianDecision(
                  phoneConfirmTarget,
                  phoneForm.approve,
                  'Phone Call Confirmation (MVP)',
                  phoneForm.phoneCalled,
                  phoneForm.notes
                )
              }
            >
              Save Call Log
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <FormField label="Guardian Number Called" htmlFor="ph-num" required>
            <input id="ph-num" className="form-control" value={phoneForm.phoneCalled} onChange={(e) => setPhoneForm({ ...phoneForm, phoneCalled: e.target.value })} />
          </FormField>
          <FormField label="Guardian Response" htmlFor="ph-res" required>
            <select id="ph-res" className="form-control" value={String(phoneForm.approve)} onChange={(e) => setPhoneForm({ ...phoneForm, approve: e.target.value === 'true' })}>
              <option value="true">Confirmed & Approved by Guardian</option>
              <option value="false">Declined by Guardian</option>
            </select>
          </FormField>
          <FormField label="Call Notes (time & summary)" htmlFor="ph-note" required>
            <textarea id="ph-note" className="form-control" rows={2} value={phoneForm.notes} onChange={(e) => setPhoneForm({ ...phoneForm, notes: e.target.value })} placeholder="Spoke with father/mother, confirmed pickup time..." />
          </FormField>
        </div>
      </Modal>
    </div>
  );
}

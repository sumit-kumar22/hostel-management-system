import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, CheckSquare, LogOut as CheckoutIcon, Plus } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { allocationService } from '../../services/allocationService';
import { structureService } from '../../services/structureService';
import { studentService } from '../../services/studentService';
import { formatDateIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';

export function AllocationsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [tab, setTab] = useState(user?.role === ROLES.STUDENT ? 'transfers' : 'allocations');
  const [allocations, setAllocations] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [students, setStudents] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);

  const [allocateModal, setAllocateModal] = useState(false);
  const [transferModal, setTransferModal] = useState(false);
  const [checkoutTarget, setCheckoutTarget] = useState(null);

  const [allocForm, setAllocForm] = useState({
    studentId: '',
    bedId: '',
    startDate: new Date().toISOString().slice(0, 10),
    roomConditionNotes: 'Keys handed over; furniture and electrical fittings intact.',
  });
  const [transferForm, setTransferForm] = useState({ requestedBedId: '', reason: '' });
  const [checkoutForm, setCheckoutForm] = useState({
    duesCleared: true,
    propertyReturned: true,
    inspectionNotes: 'Room inspected; no damage.',
    depositRefundRupees: '10000',
  });

  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role);
  const canReviewTransfer = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN].includes(user?.role);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      allocationService.listAllocations(),
      allocationService.listTransferRequests(user),
      studentService.listStudents({ currentUser: user }),
      structureService.getStructureSummary(),
    ]).then(([allocs, trfs, studs, struct]) => {
      setAllocations(allocs);
      setTransfers(trfs);
      setStudents(studs);
      setRooms(struct.rooms);
      setLoading(false);
    });
  }, [user, version]);

  const eligibleStudents = students.filter(
    (s) =>
      ['Approved', 'Active'].includes(s.status) &&
      !allocations.some((a) => a.studentId === s.id && a.status === 'Active')
  );

  const selectedStudent = students.find((s) => s.id === allocForm.studentId);
  const eligibleBeds = rooms
    .filter((r) => !selectedStudent || r.category === selectedStudent.genderCategory)
    .flatMap((r) => r.beds.map((b) => ({ ...b, roomCode: r.code, category: r.category })))
    .filter((b) => b.status === 'Available');

  const allAvailableBeds = rooms
    .flatMap((r) => r.beds.map((b) => ({ ...b, roomCode: r.code, category: r.category })))
    .filter((b) => b.status === 'Available');

  const handleAllocate = async (e) => {
    e.preventDefault();
    try {
      await allocationService.allocateBed(
        {
          studentId: allocForm.studentId,
          bedId: allocForm.bedId,
          startDate: allocForm.startDate,
          checklist: {
            idVerified: true,
            consentVerified: true,
            depositPaid: true,
            keysHandedOver: true,
            roomConditionNotes: allocForm.roomConditionNotes,
          },
        },
        user.name
      );
      addToast('Bed allocated and check-in completed atomically.', 'success');
      setAllocateModal(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRequestTransfer = async (e) => {
    e.preventDefault();
    try {
      await allocationService.requestTransfer(
        {
          studentId: user.studentId,
          requestedBedId: transferForm.requestedBedId,
          reason: transferForm.reason,
        },
        user.name
      );
      addToast('Transfer request submitted for review.', 'success');
      setTransferModal(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleReviewTransfer = async (id, approve) => {
    const notes = approve ? 'Approved transfer' : window.prompt('Enter rejection reason (required):');
    if (!approve && !notes) return;
    try {
      await allocationService.reviewTransfer(id, { approve, notes }, user.name);
      addToast(`Transfer ${approve ? 'approved (atomic bed swap complete)' : 'rejected'}.`, 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    try {
      await allocationService.checkoutAllocation(
        checkoutTarget.id,
        {
          duesCleared: checkoutForm.duesCleared,
          propertyReturned: checkoutForm.propertyReturned,
          inspectionNotes: checkoutForm.inspectionNotes,
          depositRefundPaise: Math.round(Number(checkoutForm.depositRefundRupees || 0) * 100),
        },
        user.name
      );
      addToast('Check-out completed and bed freed.', 'success');
      setCheckoutTarget(null);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const allocColumns = [
    { key: 'studentName', label: 'Student', render: (r) => <div><strong>{r.studentName}</strong><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.admissionNo}</div></div> },
    { key: 'buildingName', label: 'Block' },
    { key: 'bedCode', label: 'Room / Bed', render: (r) => `${r.roomCode} · ${r.bedCode}` },
    { key: 'startDate', label: 'Check-In Date', render: (r) => formatDateIST(r.startDate) },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        isAdmin && r.status === 'Active' ? (
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setCheckoutTarget(r)}>
            <CheckoutIcon size={14} aria-hidden="true" /> Check-Out
          </button>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>History kept</span>
        ),
    },
  ];

  const transferColumns = [
    { key: 'studentName', label: 'Student', render: (r) => <strong>{r.studentName}</strong> },
    { key: 'fromBedCode', label: 'Current Bed' },
    { key: 'requestedBedCode', label: 'Requested Bed' },
    { key: 'reason', label: 'Reason' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Decision',
      render: (r) =>
        canReviewTransfer && r.status === 'Pending' ? (
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleReviewTransfer(r.id, true)}>
              Approve Swap
            </button>
            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleReviewTransfer(r.id, false)}>
              Reject
            </button>
          </div>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.decisionNotes || '—'}</span>
        ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user?.role === ROLES.STUDENT ? 'Room Transfer Request' : 'Allocations, Transfers & Check-In/Out'}
          </h1>
          <p className="page-description">
            Conflict-free single active allocation per bed and student, with atomic transfers and check-out inspection.
          </p>
        </div>
        <div className="page-actions">
          {isAdmin && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setAllocForm((f) => ({ ...f, studentId: eligibleStudents[0]?.id || '', bedId: '' }));
                setAllocateModal(true);
              }}
            >
              <Plus size={16} aria-hidden="true" /> Allocate Bed & Check-In
            </button>
          )}
          {user?.role === ROLES.STUDENT && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setTransferForm({ requestedBedId: allAvailableBeds[0]?.id || '', reason: '' });
                setTransferModal(true);
              }}
            >
              <ArrowLeftRight size={16} aria-hidden="true" /> Request Room Transfer
            </button>
          )}
        </div>
      </div>

      {user?.role !== ROLES.STUDENT && (
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'allocations' ? 'active' : ''}`} onClick={() => setTab('allocations')}>
            Allocations & Check-In/Out ({allocations.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'transfers' ? 'active' : ''}`} onClick={() => setTab('transfers')}>
            Transfer Requests ({transfers.length})
          </button>
        </div>
      )}

      <DataStateWrapper loading={loading} empty={tab === 'allocations' ? allocations.length === 0 : transfers.length === 0}>
        {tab === 'allocations' ? (
          <ResponsiveTable columns={allocColumns} rows={allocations} renderMobileHeader={(r) => r.studentName} />
        ) : (
          <ResponsiveTable columns={transferColumns} rows={transfers} renderMobileHeader={(r) => r.studentName} />
        )}
      </DataStateWrapper>

      {/* Allocate & Check-in Modal */}
      <Modal
        open={allocateModal}
        title="Allocate Bed & Complete Check-In"
        onClose={() => setAllocateModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setAllocateModal(false)}>Cancel</button>
            <button type="submit" form="allocate-form" className="btn btn-primary" disabled={!allocForm.studentId || !allocForm.bedId}>
              Confirm Allocation
            </button>
          </>
        }
      >
        {eligibleStudents.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>No unallocated Approved/Active students found.</p>
        ) : (
          <form id="allocate-form" onSubmit={handleAllocate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <FormField label="Approved Student" htmlFor="alc-stu" required>
              <select
                id="alc-stu"
                className="form-control"
                value={allocForm.studentId}
                onChange={(e) => setAllocForm({ ...allocForm, studentId: e.target.value, bedId: '' })}
              >
                {eligibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admissionNo}) — {s.genderCategory}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Eligible Available Bed" htmlFor="alc-bed" required>
              <select
                id="alc-bed"
                className="form-control"
                value={allocForm.bedId}
                onChange={(e) => setAllocForm({ ...allocForm, bedId: e.target.value })}
                required
              >
                <option value="">Select available bed...</option>
                {eligibleBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} (Room {b.roomCode} · {b.category})
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Start Date" htmlFor="alc-date" required>
              <input id="alc-date" type="date" className="form-control" value={allocForm.startDate} onChange={(e) => setAllocForm({ ...allocForm, startDate: e.target.value })} required />
            </FormField>
            <FormField label="Check-In Room Condition & Key Handover Notes" htmlFor="alc-notes">
              <textarea id="alc-notes" className="form-control" rows={2} value={allocForm.roomConditionNotes} onChange={(e) => setAllocForm({ ...allocForm, roomConditionNotes: e.target.value })} />
            </FormField>
          </form>
        )}
      </Modal>

      {/* Transfer Request Modal */}
      <Modal
        open={transferModal}
        title="Request Room / Bed Transfer"
        onClose={() => setTransferModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTransferModal(false)}>Cancel</button>
            <button type="submit" form="trf-form" className="btn btn-primary">Submit Request</button>
          </>
        }
      >
        <form id="trf-form" onSubmit={handleRequestTransfer} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField label="Preferred Available Bed" htmlFor="trf-bed" required>
            <select id="trf-bed" className="form-control" value={transferForm.requestedBedId} onChange={(e) => setTransferForm({ ...transferForm, requestedBedId: e.target.value })} required>
              {allAvailableBeds.map((b) => (
                <option key={b.id} value={b.id}>{b.code} (Room {b.roomCode})</option>
              ))}
            </select>
          </FormField>
          <FormField label="Reason for Transfer" htmlFor="trf-reason" required>
            <textarea id="trf-reason" className="form-control" rows={3} value={transferForm.reason} onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })} required />
          </FormField>
        </form>
      </Modal>

      {/* Check-Out Modal */}
      <Modal
        open={Boolean(checkoutTarget)}
        title={`Hostel Check-Out: ${checkoutTarget?.studentName || ''}`}
        onClose={() => setCheckoutTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCheckoutTarget(null)}>Cancel</button>
            <button type="submit" form="checkout-form" className="btn btn-primary">Complete Check-Out & Free Bed</button>
          </>
        }
      >
        <form id="checkout-form" onSubmit={handleCheckout} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={checkoutForm.duesCleared} onChange={(e) => setCheckoutForm({ ...checkoutForm, duesCleared: e.target.checked })} />
            <span><CheckSquare size={14} style={{ verticalAlign: 'middle' }} /> All fee dues cleared or reconciled</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={checkoutForm.propertyReturned} onChange={(e) => setCheckoutForm({ ...checkoutForm, propertyReturned: e.target.checked })} />
            <span>Room keys, mattress & hostel property returned</span>
          </label>
          <FormField label="Room Inspection & Damage Notes" htmlFor="chk-notes">
            <textarea id="chk-notes" className="form-control" rows={2} value={checkoutForm.inspectionNotes} onChange={(e) => setCheckoutForm({ ...checkoutForm, inspectionNotes: e.target.value })} />
          </FormField>
          <FormField label="Security Deposit Refund Amount (₹)" htmlFor="chk-refund">
            <input id="chk-refund" type="number" min={0} className="form-control" value={checkoutForm.depositRefundRupees} onChange={(e) => setCheckoutForm({ ...checkoutForm, depositRefundRupees: e.target.value })} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

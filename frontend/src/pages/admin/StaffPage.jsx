import React, { useEffect, useState } from 'react';
import { Plus, UserX } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { adminService } from '../../services/adminService';
import { ROLE_LABELS, ROLES } from '../../utils/permissions';

export function StaffPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [staff, setStaff] = useState([]);
  const [createOpen, setCreateOpen] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState(null);
  const [handoverTo, setHandoverTo] = useState('');

  const [form, setForm] = useState({
    name: '',
    role: ROLES.WARDEN,
    phone: '',
    email: '',
    dutyShift: 'Residential Warden',
  });

  useEffect(() => {
    adminService.listStaff().then(setStaff);
  }, [version]);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await adminService.createStaff(form, user.name);
      addToast('Staff profile added.', 'success');
      setCreateOpen(false);
      setForm({ name: '', role: ROLES.WARDEN, phone: '', email: '', dutyShift: 'Residential Warden' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleDeactivate = async (e) => {
    e.preventDefault();
    try {
      await adminService.deactivateStaff(deactivateTarget.id, { handoverTo }, user.name);
      addToast(`Staff deactivated and active sessions ended (handover to ${handoverTo}).`, 'success');
      setDeactivateTarget(null);
      setHandoverTo('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const columns = [
    { key: 'name', label: 'Name', render: (r) => <strong>{r.name}</strong> },
    { key: 'role', label: 'Role', render: (r) => ROLE_LABELS[r.role] || r.role },
    { key: 'phone', label: 'Contact', render: (r) => <div><div>{r.phone}</div><div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.email}</div></div> },
    { key: 'dutyShift', label: 'Duty Shift' },
    { key: 'active', label: 'Status', render: (r) => <StatusBadge status={r.active ? 'Active' : 'Inactive'} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) =>
        r.active ? (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setDeactivateTarget(r);
              setHandoverTo('Priya Nair');
            }}
          >
            <UserX size={14} aria-hidden="true" /> Deactivate
          </button>
        ) : (
          <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>Handover: {r.handoverTo}</span>
        ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Staff & Role Assignments</h1>
          <p className="page-description">
            Manage hostel staff profiles, assigned buildings, duty shifts, and deactivation handovers (payroll excluded).
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
          <Plus size={16} aria-hidden="true" /> Add Staff Member
        </button>
      </div>

      <DataStateWrapper empty={staff.length === 0}>
        <ResponsiveTable columns={columns} rows={staff} renderMobileHeader={(r) => r.name} />
      </DataStateWrapper>

      <Modal
        open={createOpen}
        title="Add Staff Member"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" form="stf-form" className="btn btn-primary">Save Staff</button>
          </>
        }
      >
        <form id="stf-form" onSubmit={handleAdd} className="form-grid">
          <FormField label="Full Name" htmlFor="stf-name" required>
            <input id="stf-name" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </FormField>
          <FormField label="Role" htmlFor="stf-role" required>
            <select id="stf-role" className="form-control" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
              <option value={ROLES.HOSTEL_ADMIN}>Hostel Admin</option>
              <option value={ROLES.WARDEN}>Warden</option>
              <option value={ROLES.ACCOUNTANT}>Accountant</option>
              <option value={ROLES.MAINTENANCE}>Maintenance Staff</option>
            </select>
          </FormField>
          <FormField label="Phone" htmlFor="stf-phone" required>
            <input id="stf-phone" className="form-control" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
          </FormField>
          <FormField label="Email" htmlFor="stf-email" required>
            <input id="stf-email" type="email" className="form-control" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </FormField>
          <FormField label="Duty Shift" htmlFor="stf-shift" fullWidth>
            <input id="stf-shift" className="form-control" value={form.dutyShift} onChange={(e) => setForm({ ...form, dutyShift: e.target.value })} />
          </FormField>
        </form>
      </Modal>

      <Modal
        open={Boolean(deactivateTarget)}
        title={`Deactivate ${deactivateTarget?.name || ''}`}
        onClose={() => setDeactivateTarget(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setDeactivateTarget(null)}>Cancel</button>
            <button type="submit" form="stf-deact-form" className="btn btn-danger">Deactivate & End Sessions</button>
          </>
        }
      >
        <form id="stf-deact-form" onSubmit={handleDeactivate}>
          <FormField label="Handover Responsibilities To" htmlFor="stf-hand" required hint="Required before ending active staff sessions.">
            <input id="stf-hand" className="form-control" value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)} required />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

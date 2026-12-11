import React, { useEffect, useState } from 'react';
import { PhoneCall, Plus, Search, ShieldAlert, Wrench } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { complaintService } from '../../services/complaintService';
import { formatDateTimeIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';

export function ComplaintsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [tab, setTab] = useState('complaints');
  const [complaints, setComplaints] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  const [createOpen, setCreateOpen] = useState(false);
  const [detailModal, setDetailModal] = useState(null);
  const [taskModal, setTaskModal] = useState(false);

  const [cForm, setCForm] = useState({
    category: 'Water',
    title: '',
    description: '',
    location: '',
    priority: 'Medium',
  });
  const [transitionForm, setTransitionForm] = useState({
    nextStatus: '',
    assignedTo: 'Suresh Yadav',
    note: '',
    internalNote: '',
  });
  const [tForm, setTForm] = useState({
    title: '',
    location: '',
    scheduledDate: '2026-12-20',
    assignedTo: 'Suresh Yadav',
    notes: '',
  });

  const isStaff = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN, ROLES.MAINTENANCE].includes(user?.role);

  useEffect(() => {
    setLoading(true);
    complaintService
      .listComplaints({
        currentUser: user,
        status: statusFilter,
        priority: priorityFilter,
        search,
      })
      .then((res) => {
        setComplaints(res.complaints);
        setTasks(res.maintenanceTasks);
        if (detailModal) {
          const updated = res.complaints.find((c) => c.id === detailModal.id);
          if (updated) setDetailModal(updated);
        }
        setLoading(false);
      });
  }, [user, statusFilter, priorityFilter, search, version]);

  const handleRaiseComplaint = async (e) => {
    e.preventDefault();
    try {
      await complaintService.createComplaint(
        {
          studentId: user.studentId || 'STU-1',
          ...cForm,
        },
        user.name
      );
      addToast('Complaint ticket created.', 'success');
      setCreateOpen(false);
      setCForm({ category: 'Water', title: '', description: '', location: '', priority: 'Medium' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleTransition = async (e) => {
    e.preventDefault();
    try {
      await complaintService.transitionStatus(detailModal.id, transitionForm, user.name);
      addToast(`Ticket ${detailModal.id} moved to ${transitionForm.nextStatus}.`, 'success');
      setTransitionForm((f) => ({ ...f, note: '' }));
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAddTask = async (e) => {
    e.preventDefault();
    try {
      await complaintService.addMaintenanceTask(tForm, user.name);
      addToast('Planned maintenance scheduled.', 'success');
      setTaskModal(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const columns = [
    { key: 'id', label: 'Ticket #', render: (r) => <strong>{r.id}</strong> },
    {
      key: 'title',
      label: 'Issue',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.title}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {r.category} · {r.location}
          </div>
        </div>
      ),
    },
    { key: 'priority', label: 'Priority', render: (r) => <StatusBadge status={r.priority} /> },
    { key: 'assignedTo', label: 'Owner', render: (r) => r.assignedTo || 'Unassigned' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Track / Update',
      render: (r) => (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setDetailModal(r);
            setTransitionForm({
              nextStatus: r.allowedNext[0] || '',
              assignedTo: r.assignedTo || 'Suresh Yadav',
              note: '',
              internalNote: r.internalNotes || '',
            });
          }}
        >
          Open Ticket
        </button>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Complaints & Planned Maintenance</h1>
          <p className="page-description">
            Tracked SLA workflow: Submitted → Under Review → Assigned → In Progress → Resolved → Closed / Reopened.
          </p>
        </div>
        <div className="page-actions">
          {(user?.role === ROLES.STUDENT || user?.role === ROLES.HOSTEL_ADMIN) && (
            <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
              <Plus size={16} aria-hidden="true" /> Raise Complaint
            </button>
          )}
          {isStaff && (
            <button type="button" className="btn btn-secondary" onClick={() => setTaskModal(true)}>
              <Wrench size={16} aria-hidden="true" /> Schedule Maintenance
            </button>
          )}
        </div>
      </div>

      <div className="alert alert-warning" style={{ marginBottom: 16 }}>
        <PhoneCall size={16} aria-hidden="true" />
        <span>
          <strong>Emergency Notice:</strong> For electrical sparks, water bursts, or safety hazards, call Warden (+91 98201 11003) or Security immediately — a ticket never replaces a phone call.
        </span>
      </div>

      {isStaff && (
        <div className="tabs">
          <button type="button" className={`tab-btn ${tab === 'complaints' ? 'active' : ''}`} onClick={() => setTab('complaints')}>
            Complaints ({complaints.length})
          </button>
          <button type="button" className={`tab-btn ${tab === 'planned' ? 'active' : ''}`} onClick={() => setTab('planned')}>
            Planned Maintenance ({tasks.length})
          </button>
        </div>
      )}

      {tab === 'complaints' && (
        <>
          <div className="filter-bar">
            <div className="search-input-wrap">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="form-control"
                placeholder="Search ticket #, title, location..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select aria-label="Filter by complaint status" className="form-control" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">All Statuses</option>
              <option value="Submitted">Submitted</option>
              <option value="Under Review">Under Review</option>
              <option value="Assigned">Assigned</option>
              <option value="In Progress">In Progress</option>
              <option value="Waiting for Student">Waiting for Student</option>
              <option value="Resolved">Resolved</option>
              <option value="Reopened">Reopened</option>
              <option value="Closed">Closed</option>
            </select>
            <select aria-label="Filter by priority" className="form-control" style={{ width: 'auto' }} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="ALL">All Priorities</option>
              <option value="Emergency">Emergency</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <DataStateWrapper loading={loading} empty={complaints.length === 0}>
            <ResponsiveTable columns={columns} rows={complaints} renderMobileHeader={(r) => `${r.id} · ${r.title}`} />
          </DataStateWrapper>
        </>
      )}

      {tab === 'planned' && (
        <div className="grid grid-cols-2">
          {tasks.map((t) => (
            <div key={t.id} className="card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{t.title}</strong>
                <StatusBadge status={t.status} />
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6 }}>
                Location: {t.location} · Scheduled: {t.scheduledDate} · Assigned: {t.assignedTo}
              </div>
              {t.notes && <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 0 }}>{t.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Raise Complaint Modal */}
      <Modal
        open={createOpen}
        title="Raise New Complaint"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" form="cmp-form" className="btn btn-primary">Submit Ticket</button>
          </>
        }
      >
        <form id="cmp-form" onSubmit={handleRaiseComplaint} className="form-grid">
          <FormField label="Category" htmlFor="cmp-cat" required>
            <select id="cmp-cat" className="form-control" value={cForm.category} onChange={(e) => setCForm({ ...cForm, category: e.target.value })}>
              {['Water', 'Electricity', 'Wi-Fi', 'Washroom', 'Cleaning', 'Furniture', 'Fan/AC', 'Plumbing', 'Pest Control', 'Mess', 'Security', 'Other'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </FormField>
          <FormField label="Priority" htmlFor="cmp-pri" required>
            <select id="cmp-pri" className="form-control" value={cForm.priority} onChange={(e) => setCForm({ ...cForm, priority: e.target.value })}>
              <option value="Low">Low (48h response / 7d target)</option>
              <option value="Medium">Medium (24h / 72h)</option>
              <option value="High">High (4h / 24h)</option>
              <option value="Emergency">Emergency (15m / Same day)</option>
            </select>
          </FormField>
          {cForm.priority === 'Emergency' && (
            <div className="alert alert-danger full-width" style={{ gridColumn: '1 / -1' }}>
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Emergency selected: Call Warden (+91 98201 11003) immediately after submitting.</span>
            </div>
          )}
          <FormField label="Title" htmlFor="cmp-title" required fullWidth>
            <input id="cmp-title" className="form-control" value={cForm.title} onChange={(e) => setCForm({ ...cForm, title: e.target.value })} required />
          </FormField>
          <FormField label="Location (Block / Room)" htmlFor="cmp-loc" required fullWidth>
            <input id="cmp-loc" className="form-control" placeholder="Block A, Room A-101" value={cForm.location} onChange={(e) => setCForm({ ...cForm, location: e.target.value })} required />
          </FormField>
          <FormField label="Description" htmlFor="cmp-desc" required fullWidth>
            <textarea id="cmp-desc" className="form-control" rows={3} value={cForm.description} onChange={(e) => setCForm({ ...cForm, description: e.target.value })} required />
          </FormField>
        </form>
      </Modal>

      {/* Ticket Detail & Transition Modal */}
      <Modal
        open={Boolean(detailModal)}
        title={detailModal ? `${detailModal.id} — ${detailModal.title}` : ''}
        size="lg"
        onClose={() => setDetailModal(null)}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setDetailModal(null)}>
            Close
          </button>
        }
      >
        {detailModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <StatusBadge status={detailModal.priority} />
              <StatusBadge status={detailModal.status} />
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{detailModal.slaLabel}</span>
            </div>
            <p style={{ margin: 0 }}>{detailModal.description}</p>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Location: <strong>{detailModal.location}</strong> · Reported by: <strong>{detailModal.studentName}</strong>
            </div>

            {isStaff && detailModal.internalNotes !== undefined && (
              <div className="alert alert-info">
                <div>
                  <strong>Internal Staff Note (hidden from students):</strong> {detailModal.internalNotes || 'None'}
                </div>
              </div>
            )}

            <div>
              <h3 style={{ fontSize: 14, margin: '0 0 8px' }}>Ticket History</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {detailModal.history.map((h, i) => (
                  <div key={i} style={{ fontSize: 12, padding: 8, background: 'var(--bg-subtle)', borderRadius: 6, display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span><strong>{h.status}</strong> — {h.note} ({h.by})</span>
                    <span style={{ color: 'var(--text-muted)' }}>{formatDateTimeIST(h.at)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Transition Form */}
            {detailModal.allowedNext.length > 0 && (isStaff || (user?.role === ROLES.STUDENT && ['Resolved', 'Waiting for Student'].includes(detailModal.status))) && (
              <form onSubmit={handleTransition} style={{ borderTop: '1px solid var(--border-light)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h3 style={{ fontSize: 14, margin: 0 }}>Update Ticket Status</h3>
                <div className="form-grid">
                  <FormField label="Next Allowed Status" htmlFor="tr-next" required>
                    <select
                      id="tr-next"
                      className="form-control"
                      value={transitionForm.nextStatus}
                      onChange={(e) => setTransitionForm({ ...transitionForm, nextStatus: e.target.value })}
                      required
                    >
                      {detailModal.allowedNext
                        .filter((st) => (user?.role === ROLES.STUDENT ? ['Closed', 'Reopened'].includes(st) : true))
                        .map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                    </select>
                  </FormField>
                  {isStaff && (
                    <FormField label="Assigned Maintenance Staff" htmlFor="tr-owner">
                      <input
                        id="tr-owner"
                        className="form-control"
                        value={transitionForm.assignedTo}
                        onChange={(e) => setTransitionForm({ ...transitionForm, assignedTo: e.target.value })}
                      />
                    </FormField>
                  )}
                </div>
                <FormField label="Update / Work Note" htmlFor="tr-note">
                  <input id="tr-note" className="form-control" value={transitionForm.note} onChange={(e) => setTransitionForm({ ...transitionForm, note: e.target.value })} placeholder="Add action note or close reason..." />
                </FormField>
                {isStaff && (
                  <FormField label="Internal Staff Note (Hidden from Student)" htmlFor="tr-int">
                    <input id="tr-int" className="form-control" value={transitionForm.internalNote} onChange={(e) => setTransitionForm({ ...transitionForm, internalNote: e.target.value })} />
                  </FormField>
                )}
                <div>
                  <button type="submit" className="btn btn-primary btn-sm">Apply Status Update</button>
                </div>
              </form>
            )}
          </div>
        )}
      </Modal>

      {/* Schedule Planned Maintenance Modal */}
      <Modal
        open={taskModal}
        title="Schedule Planned Maintenance"
        onClose={() => setTaskModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setTaskModal(false)}>Cancel</button>
            <button type="submit" form="task-form" className="btn btn-primary">Schedule</button>
          </>
        }
      >
        <form id="task-form" onSubmit={handleAddTask} className="form-grid">
          <FormField label="Task Title" htmlFor="t-title" required fullWidth>
            <input id="t-title" className="form-control" value={tForm.title} onChange={(e) => setTForm({ ...tForm, title: e.target.value })} required />
          </FormField>
          <FormField label="Location" htmlFor="t-loc" required>
            <input id="t-loc" className="form-control" value={tForm.location} onChange={(e) => setTForm({ ...tForm, location: e.target.value })} required />
          </FormField>
          <FormField label="Scheduled Date" htmlFor="t-date" required>
            <input id="t-date" type="date" className="form-control" value={tForm.scheduledDate} onChange={(e) => setTForm({ ...tForm, scheduledDate: e.target.value })} required />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

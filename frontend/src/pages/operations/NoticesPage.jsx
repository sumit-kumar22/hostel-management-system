import React, { useEffect, useState } from 'react';
import { CheckCircle2, Megaphone, Pin, Plus } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { noticeService } from '../../services/noticeService';
import { formatDateTimeIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';

export function NoticesPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [notices, setNotices] = useState([]);
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    type: 'general',
    title: '',
    body: '',
    targetAudience: 'All Residents & Staff',
    pinned: false,
    expiresAt: '2026-12-31T18:00',
  });

  const canPublish = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN, ROLES.WARDEN].includes(user?.role);

  useEffect(() => {
    noticeService.listNotices({ type: typeFilter }).then(setNotices);
  }, [typeFilter, version]);

  const handlePublish = async (e) => {
    e.preventDefault();
    try {
      await noticeService.createNotice(form, user.name);
      addToast('Notice published.', 'success');
      setCreateOpen(false);
      setForm({ type: 'general', title: '', body: '', targetAudience: 'All Residents & Staff', pinned: false, expiresAt: '2026-12-31T18:00' });
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleAck = async (id) => {
    await noticeService.acknowledgeNotice(id, user.id, user.name);
    addToast('Notice acknowledged.', 'success');
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Hostel Notices & Announcements</h1>
          <p className="page-description">
            Targeted circulars with expiry dates, pinning, and resident acknowledgement tracking.
          </p>
        </div>
        {canPublish && (
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} aria-hidden="true" /> Publish Notice
          </button>
        )}
      </div>

      <div className="filter-bar">
        <select aria-label="Filter notices by type" className="form-control" style={{ width: 'auto' }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="ALL">All Types</option>
          <option value="emergency">Emergency</option>
          <option value="fee">Fee</option>
          <option value="maintenance">Maintenance</option>
          <option value="holiday">Holiday</option>
          <option value="rules">Rules</option>
          <option value="general">General</option>
        </select>
      </div>

      <DataStateWrapper empty={notices.length === 0} emptyTitle="No notices found">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {notices.map((n) => {
            const acked = n.acknowledgedByUserIds.includes(user?.id);
            return (
              <div key={n.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <Megaphone size={16} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
                      <h2 className="card-title">{n.title}</h2>
                      {n.pinned && (
                        <span className="badge badge-danger">
                          <Pin size={11} aria-hidden="true" /> Pinned
                        </span>
                      )}
                      <span className="badge badge-info">{n.type.toUpperCase()}</span>
                    </div>
                    <p style={{ margin: '8px 0', color: 'var(--text-secondary)' }}>{n.body}</p>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Target: <strong>{n.targetAudience}</strong> · Published by {n.publishedBy} on {formatDateTimeIST(n.publishedAt)} · Acknowledgements: {n.acknowledgedByUserIds.length}
                    </div>
                  </div>
                  <div>
                    {acked ? (
                      <span className="badge badge-success">
                        <CheckCircle2 size={12} aria-hidden="true" /> Acknowledged
                      </span>
                    ) : (
                      <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleAck(n.id)}>
                        Acknowledge
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </DataStateWrapper>

      <Modal
        open={createOpen}
        title="Publish Notice"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" form="notice-form" className="btn btn-primary">Publish</button>
          </>
        }
      >
        <form id="notice-form" onSubmit={handlePublish} className="form-grid">
          <FormField label="Notice Type" htmlFor="nt-type" required>
            <select id="nt-type" className="form-control" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="general">General</option>
              <option value="fee">Fee</option>
              <option value="maintenance">Maintenance</option>
              <option value="holiday">Holiday</option>
              <option value="rules">Rules</option>
              <option value="emergency">Emergency</option>
            </select>
          </FormField>
          <FormField label="Target Audience" htmlFor="nt-target" required>
            <select id="nt-target" className="form-control" value={form.targetAudience} onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}>
              <option>All Residents & Staff</option>
              <option>Students & Guardians</option>
              <option>Block A (Boys)</option>
              <option>Block B (Girls)</option>
              <option>Staff Only</option>
            </select>
          </FormField>
          <FormField label="Title" htmlFor="nt-title" required fullWidth>
            <input id="nt-title" className="form-control" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </FormField>
          <FormField label="Message" htmlFor="nt-body" required fullWidth>
            <textarea id="nt-body" className="form-control" rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} required />
          </FormField>
          <FormField label="Expiry Date/Time" htmlFor="nt-exp">
            <input id="nt-exp" type="datetime-local" className="form-control" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
          </FormField>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'end', paddingBottom: 8 }}>
            <input type="checkbox" checked={form.pinned} onChange={(e) => setForm({ ...form, pinned: e.target.checked })} />
            <span>Pin notice to top</span>
          </label>
        </form>
      </Modal>
    </div>
  );
}

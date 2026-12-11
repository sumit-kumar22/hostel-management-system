import React, { useEffect, useState } from 'react';
import { Ban, CreditCard, Eye, Layers, Plus, RefreshCw, Repeat, Search } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { HostelIdCardView } from '../../components/HostelIdCardView';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { idCardService } from '../../services/idCardService';
import { studentService } from '../../services/studentService';
import { formatDateTimeIST } from '../../utils/formatters';

export function IdCardsAdminPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [tab, setTab] = useState('cards');
  const [cards, setCards] = useState([]);
  const [history, setHistory] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [viewCard, setViewCard] = useState(null);
  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({ studentId: '', expiryDate: '2027-05-31' });
  const [actionModal, setActionModal] = useState(null); // { type: 'block'|'replace'|'regen', card }
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [cardRes, studRes] = await Promise.all([
        idCardService.listCards({ search, status: statusFilter }),
        studentService.listStudents({ currentUser: user }),
      ]);
      setCards(cardRes.cards || []);
      setHistory(cardRes.history || []);
      setStudents(studRes || []);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [search, statusFilter, version]);

  const eligibleStudents = students.filter(
    (s) =>
      ['Approved', 'Active'].includes(s.status) &&
      s.roomCode !== 'Unallocated' &&
      !cards.some((c) => String(c.studentId) === String(s.id) && c.status === 'Active')
  );

  const handleGenerate = async (e) => {
    e.preventDefault();
    try {
      await idCardService.generateCard(genForm, user.name);
      addToast('Hostel ID Card & QR token generated.', 'success');
      setGenOpen(false);
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleBulkGenerate = async () => {
    try {
      const res = await idCardService.bulkGenerate('2027-05-31', user.name);
      addToast(`Bulk generation complete: ${res.count} card(s) issued.`, 'success');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleCardAction = async (e) => {
    e.preventDefault();
    try {
      const { type, card } = actionModal;
      if (type === 'block') {
        await idCardService.blockCard(card.id || card._id, reason, user.name);
        addToast(`Card ${card.cardNumber} blocked and QR revoked.`, 'success');
      } else if (type === 'replace') {
        await idCardService.replaceCard(card.id || card._id, reason, user.name);
        addToast(`Card replaced and old QR revoked.`, 'success');
      } else if (type === 'regen') {
        await idCardService.regenerateQr(card.id || card._id, reason, user.name);
        addToast(`New QR token issued for ${card.cardNumber}.`, 'success');
      }
      setActionModal(null);
      setReason('');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const columns = [
    {
      key: 'hostelUniqueId',
      label: 'Hostel ID / Card #',
      render: (r) => (
        <div>
          <strong>{r.hostelUniqueId}</strong>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{r.cardNumber}</div>
        </div>
      ),
    },
    {
      key: 'studentName',
      label: 'Student',
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.studentName}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {r.admissionNo} · {r.roomCode} ({r.buildingName})
          </div>
        </div>
      ),
    },
    { key: 'expiryDate', label: 'Valid Until' },
    {
      key: 'status',
      label: 'Status',
      render: (r) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <StatusBadge status={r.status} />
          {r.replacementRequested && (
            <span className="badge badge-warning">Replacement Requested</span>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Card Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewCard(r)}>
            <Eye size={13} aria-hidden="true" /> View / PDF
          </button>
          {r.status === 'Active' && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setActionModal({ type: 'regen', card: r });
                  setReason('Scheduled QR rotation');
                }}
              >
                <RefreshCw size={13} aria-hidden="true" /> Regen QR
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setActionModal({ type: 'replace', card: r });
                  setReason('Lost card replacement');
                }}
              >
                <Repeat size={13} aria-hidden="true" /> Replace
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setActionModal({ type: 'block', card: r });
                  setReason('');
                }}
              >
                <Ban size={13} aria-hidden="true" /> Block
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  const historyColumns = [
    { key: 'timestamp', label: 'Time (IST)', render: (r) => formatDateTimeIST(r.timestamp) },
    { key: 'student', label: 'Student', render: (r) => r.studentId?.name || '—' },
    { key: 'action', label: 'Action', render: (r) => <StatusBadge status="Issued" label={r.action} /> },
    { key: 'reason', label: 'Reason' },
    { key: 'performedBy', label: 'Performed By' },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Student ID Card Management</h1>
          <p className="page-description">
            Generate, print, download PDF, block, replace lost cards, and rotate revocable QR tokens.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary" onClick={handleBulkGenerate}>
            <Layers size={16} aria-hidden="true" /> Bulk Generate Eligible
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setGenForm({ studentId: eligibleStudents[0]?.id || '', expiryDate: '2027-05-31' });
              setGenOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" /> Generate ID Card
          </button>
        </div>
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'cards' ? 'active' : ''}`} onClick={() => setTab('cards')}>
          Issued ID Cards ({cards.length})
        </button>
        <button type="button" className={`tab-btn ${tab === 'history' ? 'active' : ''}`} onClick={() => setTab('history')}>
          Card Replacement & QR History ({history.length})
        </button>
      </div>

      {tab === 'cards' && (
        <>
          <div className="filter-bar">
            <div className="search-input-wrap">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="form-control"
                placeholder="Search student name, admission no, Hostel ID, card #..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              aria-label="Filter ID cards by status"
              className="form-control"
              style={{ width: 'auto' }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="ALL">All Card Statuses</option>
              <option value="Active">Active</option>
              <option value="Blocked">Blocked</option>
              <option value="Lost">Lost</option>
              <option value="Replaced">Replaced</option>
              <option value="Expired">Expired</option>
            </select>
          </div>

          <DataStateWrapper loading={loading} empty={cards.length === 0} emptyTitle="No Hostel ID Cards found">
            <ResponsiveTable columns={columns} rows={cards} renderMobileHeader={(r) => `${r.hostelUniqueId} · ${r.studentName}`} />
          </DataStateWrapper>
        </>
      )}

      {tab === 'history' && (
        <DataStateWrapper empty={history.length === 0} emptyTitle="No card history yet">
          <ResponsiveTable
            columns={historyColumns}
            rows={history.map((h, i) => ({ ...h, id: h._id || h.id || i }))}
            renderMobileHeader={(r) => r.action}
          />
        </DataStateWrapper>
      )}

      {/* View Front/Back ID Card Modal */}
      <Modal
        open={Boolean(viewCard)}
        title={viewCard ? `Digital Hostel ID Card — ${viewCard.studentName}` : ''}
        size="lg"
        onClose={() => setViewCard(null)}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setViewCard(null)}>
            Close
          </button>
        }
      >
        <HostelIdCardView card={viewCard} />
      </Modal>

      {/* Generate Individual Card Modal */}
      <Modal
        open={genOpen}
        title="Generate Student Hostel ID Card"
        onClose={() => setGenOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setGenOpen(false)}>Cancel</button>
            <button type="submit" form="gen-card-form" className="btn btn-primary" disabled={!genForm.studentId}>
              <CreditCard size={15} aria-hidden="true" /> Issue Card & QR
            </button>
          </>
        }
      >
        {eligibleStudents.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>
            All eligible active/allocated students already have an active Hostel ID Card.
          </p>
        ) : (
          <form id="gen-card-form" onSubmit={handleGenerate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <FormField label="Eligible Allocated Student" htmlFor="gen-stu" required>
              <select
                id="gen-stu"
                className="form-control"
                value={genForm.studentId}
                onChange={(e) => setGenForm({ ...genForm, studentId: e.target.value })}
              >
                {eligibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admissionNo}) — Room {s.roomCode}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Card Expiry Date" htmlFor="gen-exp" required>
              <input
                id="gen-exp"
                type="date"
                className="form-control"
                value={genForm.expiryDate}
                onChange={(e) => setGenForm({ ...genForm, expiryDate: e.target.value })}
                required
              />
            </FormField>
          </form>
        )}
      </Modal>

      {/* Block / Replace / Regenerate QR Modal */}
      <Modal
        open={Boolean(actionModal)}
        title={
          actionModal?.type === 'block'
            ? `Block ID Card ${actionModal.card.cardNumber}`
            : actionModal?.type === 'replace'
              ? `Replace Lost Card ${actionModal.card.cardNumber}`
              : `Regenerate QR Token — ${actionModal?.card?.cardNumber || ''}`
        }
        onClose={() => setActionModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setActionModal(null)}>Cancel</button>
            <button
              type="submit"
              form="card-action-form"
              className={`btn btn-${actionModal?.type === 'block' ? 'danger' : 'primary'}`}
            >
              Confirm
            </button>
          </>
        }
      >
        <form id="card-action-form" onSubmit={handleCardAction}>
          <FormField
            label="Reason (Audit Logged)"
            htmlFor="act-reason"
            required
            hint="Old QR tokens are immediately revoked and will return ACCESS DENIED at the gate."
          >
            <textarea
              id="act-reason"
              className="form-control"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

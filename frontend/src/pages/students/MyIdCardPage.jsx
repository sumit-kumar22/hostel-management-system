import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { HostelIdCardView } from '../../components/HostelIdCardView';
import { Modal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { idCardService } from '../../services/idCardService';
import { formatDateTimeIST } from '../../utils/formatters';

export function MyIdCardPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);
  const [reason, setReason] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await idCardService.getMyCard(user.studentId);
      setData(res);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user, version]);

  const handleRequestReplacement = async (e) => {
    e.preventDefault();
    try {
      await idCardService.requestReplacement(reason, user.name, user.studentId);
      addToast('Lost card replacement request sent to Hostel Admin.', 'success');
      setReqOpen(false);
      setReason('');
      load();
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const card = data?.card;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">My Hostel ID Card</h1>
          <p className="page-description">
            Official digital Hostel ID card and QR credential. Details are read-only; contact Hostel Admin for corrections.
          </p>
        </div>
        {card && (
          <button type="button" className="btn btn-secondary" onClick={() => setReqOpen(true)}>
            <AlertTriangle size={15} aria-hidden="true" /> Request Lost Card Replacement
          </button>
        )}
      </div>

      <DataStateWrapper
        loading={loading}
        empty={!card}
        emptyTitle="Hostel ID Card not issued yet"
        emptyDescription="Contact the Hostel Admin office once your admission and room allocation are active."
      >
        {card && (
          <>
            {card.replacementRequested && (
              <div className="alert alert-warning">
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Your lost-card replacement request is pending Admin review.</span>
              </div>
            )}

            <HostelIdCardView card={card} />

            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Card Status & History</h2>
                <StatusBadge status={card.status} />
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 10 }}>
                Card Serial: <strong>{card.cardNumber}</strong> · Hostel ID: <strong>{card.hostelUniqueId}</strong> · Expires: <strong>{card.expiryDate}</strong>
              </div>
              {(data?.history || []).length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {data.history.map((h, i) => (
                    <div
                      key={h._id || h.id || i}
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        background: 'var(--bg-subtle)',
                        fontSize: 12,
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span><strong>{h.action}</strong> — {h.reason}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{formatDateTimeIST(h.timestamp)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </DataStateWrapper>

      <Modal
        open={reqOpen}
        title="Request Lost Card Replacement"
        onClose={() => setReqOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReqOpen(false)}>Cancel</button>
            <button type="submit" form="rep-req-form" className="btn btn-primary">Submit Request</button>
          </>
        }
      >
        <form id="rep-req-form" onSubmit={handleRequestReplacement}>
          <FormField label="Reason / Where Card Was Lost" htmlFor="rep-reason" required>
            <textarea
              id="rep-reason"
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

import React, { useState } from 'react';
import { HelpCircle, Send } from 'lucide-react';
import { FormField } from '../../components/FormField';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';

export function HelpPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await adminService.submitSupportRequest({ subject, message }, user.name);
      addToast('Support request submitted to Hostel Office.', 'success');
      setSubject('');
      setMessage('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Help, FAQs & Support Desk</h1>
          <p className="page-description">Hostel rules, common questions, and office support form.</p>
        </div>
      </div>

      <div className="grid grid-cols-2">
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <HelpCircle size={18} style={{ color: 'var(--color-primary)' }} aria-hidden="true" />
            <h2 className="card-title">Frequently Asked Questions</h2>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
            <div>
              <strong>How do under-18 students get leave approved?</strong>
              <p style={{ margin: '3px 0 0', color: 'var(--text-secondary)' }}>
                Guardian approval is mandatory first (via Guardian Portal or Warden phone verification log), followed by Warden approval.
              </p>
            </div>
            <div>
              <strong>Can a fee receipt be edited?</strong>
              <p style={{ margin: '3px 0 0', color: 'var(--text-secondary)' }}>
                No. Receipts have sequential numbers and are immutable. Corrections are handled through an audited reversal entry by Accounts.
              </p>
            </div>
            <div>
              <strong>Who can see health or private documents?</strong>
              <p style={{ margin: '3px 0 0', color: 'var(--text-secondary)' }}>
                Only authorized roles within scope. Identity proofs are masked and sensitive views are logged.
              </p>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>Submit Support Request</h2>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <FormField label="Subject" htmlFor="sup-sub" required>
              <input id="sup-sub" className="form-control" value={subject} onChange={(e) => setSubject(e.target.value)} required />
            </FormField>
            <FormField label="Details" htmlFor="sup-msg" required>
              <textarea id="sup-msg" className="form-control" rows={4} value={message} onChange={(e) => setMessage(e.target.value)} required />
            </FormField>
            <div>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                <Send size={14} aria-hidden="true" /> Submit Request
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

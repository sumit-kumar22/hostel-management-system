import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { authService } from '../../services/authService';
import { DemoBadge, FormField } from '../../components/FormField';

export function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult('');
    setSubmitting(true);
    try {
      const res = await authService.requestPasswordReset(identifier);
      setResult(res.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="public-container" style={{ maxWidth: 480 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <h1 style={{ margin: 0, fontSize: 20 }}>Reset Password</h1>
          <DemoBadge />
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
          Enter your email, phone, or student ID to request a single-use reset token (expires in 15 minutes).
        </p>

        {result && (
          <div className="alert alert-success" role="status" style={{ marginBottom: 14 }}>
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{result}</span>
          </div>
        )}
        {error && (
          <div className="alert alert-danger" role="alert" style={{ marginBottom: 14 }}>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField label="Registered Email / Phone / Admission ID" htmlFor="reset-id" required>
            <input
              id="reset-id"
              type="text"
              className="form-control"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </FormField>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Link to="/login" style={{ fontSize: 13 }}>
              Back to Login
            </Link>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Sending...' : 'Request Reset Link'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

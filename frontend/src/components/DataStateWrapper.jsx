import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export function DataStateWrapper({
  loading,
  error,
  empty,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filter criteria.',
  onRetry,
  children,
}) {
  if (loading) {
    return (
      <div className="card" role="status" aria-live="polite" style={{ textAlign: 'center', padding: '40px 20px' }}>
        <div style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Loading records...</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 12, marginTop: 4 }}>
          Fetching latest hostel data
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <AlertCircle size={18} aria-hidden="true" />
          <div>
            <strong>Unable to load data</strong>
            <div>{error}</div>
          </div>
        </div>
        {onRetry && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
            <RefreshCw size={14} aria-hidden="true" />
            Retry
          </button>
        )}
      </div>
    );
  }

  if (empty) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '40px 20px' }}>
        <Inbox size={32} style={{ color: 'var(--text-muted)', marginBottom: 8 }} aria-hidden="true" />
        <div style={{ fontWeight: 600, fontSize: 15 }}>{emptyTitle}</div>
        <div style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>{emptyDescription}</div>
      </div>
    );
  }

  return children;
}

import React from 'react';
import { USE_MOCKS } from '../services/apiClient';

export function FormField({ label, htmlFor, required, error, hint, fullWidth, children }) {
  return (
    <div className={`form-field ${fullWidth ? 'full-width' : ''}`}>
      {label && (
        <label htmlFor={htmlFor} className="form-label">
          {label}
          {required && <span className="form-required" aria-hidden="true">*</span>}
        </label>
      )}
      {children}
      {error && (
        <span className="form-error" role="alert">
          {error}
        </span>
      )}
      {!error && hint && <span className="form-hint">{hint}</span>}
    </div>
  );
}

export function DemoBadge({ text = 'Demo Mode' }) {
  if (!USE_MOCKS) return null;
  return (
    <span className="badge badge-warning" title="Phase 1 mock data — no live backend">
      {text}
    </span>
  );
}

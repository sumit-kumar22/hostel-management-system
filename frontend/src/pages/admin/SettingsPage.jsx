import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { hmsStore } from '../../services/hmsStore';
import { ROLE_LABELS } from '../../utils/permissions';

export function SettingsPage() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const { addToast } = useToast();

  const handleResetDemoData = () => {
    hmsStore.reset();
    hmsStore.emit();
    addToast('Demo dataset reset to initial Release 1.0 seed state.', 'info');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Account & System Settings</h1>
          <p className="page-description">Profile preferences, security status, and Phase 1 demo reset controls.</p>
        </div>
      </div>

      <div className="grid grid-cols-2">
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 10 }}>Signed-In Profile</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13 }}>
            <div><strong>Name:</strong> {user?.name}</div>
            <div><strong>Role:</strong> {ROLE_LABELS[user?.role]}</div>
            <div><strong>Email:</strong> {user?.email}</div>
            <div><strong>Phone:</strong> {user?.phone}</div>
            <div><strong>Active Academic Year:</strong> {academicYear}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <ShieldCheck size={16} style={{ color: 'var(--color-success)' }} aria-hidden="true" />
              <span>MFA status: {user?.mfaEnabled ? 'Enabled (Required for Production)' : 'Standard'}</span>
            </div>
          </div>
        </div>

        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 10 }}>Phase 1 Demo Controls</h2>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
            Reset the in-memory mock database back to its original seed records if you want to replay admissions, allocations, payments, or leave scenarios.
          </p>
          <button type="button" className="btn btn-secondary" onClick={handleResetDemoData}>
            Reset Mock Demo Data
          </button>
        </div>
      </div>
    </div>
  );
}

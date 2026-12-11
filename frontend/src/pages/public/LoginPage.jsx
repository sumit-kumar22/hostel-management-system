import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getDefaultRouteForRole, ROLE_LABELS } from '../../utils/permissions';
import { BrandLogo } from '../../components/BrandLogo';
import { DemoBadge, FormField } from '../../components/FormField';

export function LoginPage() {
  const { login, switchRole, demoUsers, loading } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('admin@hms.demo');
  const [password, setPassword] = useState('demo1234');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const user = await login({ identifier, password });
      navigate(getDefaultRouteForRole(user.role));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleQuickDemo = async (role) => {
    setError('');
    const user = await switchRole(role);
    navigate(getDefaultRouteForRole(user.role));
  };

  return (
    <div className="public-container" style={{ maxWidth: 920 }}>
      <div className="grid grid-cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <BrandLogo height={42} />
              <h1 style={{ margin: 0, fontSize: 19 }}>Portal Sign In</h1>
            </div>
            <DemoBadge />
          </div>

          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 0 }}>
            Sign in with your email, phone number, or admission ID.
          </p>

          {error && (
            <div className="alert alert-danger" role="alert" style={{ marginBottom: 14 }}>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <FormField label="Email, Phone or Admission ID" htmlFor="login-identifier" required>
              <input
                id="login-identifier"
                type="text"
                className="form-control"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="e.g. admin@hms.demo or ADM-2026-001"
                required
              />
            </FormField>

            <FormField label="Password" htmlFor="login-password" required hint="Demo accepts any 4+ character password for demo users.">
              <input
                id="login-password"
                type="password"
                className="form-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </FormField>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Link to="/forgot-password" style={{ fontSize: 13 }}>
                Forgot password?
              </Link>
              <button type="submit" className="btn btn-primary" disabled={loading}>
                {loading ? 'Signing in...' : 'Sign In'}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <KeyRound size={18} style={{ color: 'var(--color-accent)' }} aria-hidden="true" />
            <h2 className="card-title">Quick Demo Role Login</h2>
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 0 }}>
            Phase 1 Frontend Preview — click any role to inspect its scoped screens and permissions. (Disabled in production.)
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {demoUsers.map((du) => (
              <button
                key={du.id}
                type="button"
                className="btn btn-secondary"
                style={{ justifyContent: 'space-between', width: '100%' }}
                onClick={() => handleQuickDemo(du.role)}
              >
                <span style={{ fontWeight: 600 }}>{ROLE_LABELS[du.role]}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {du.name} ({du.identifier})
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

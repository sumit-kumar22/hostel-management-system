import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { USE_MOCKS } from '../../services/apiClient';
import { getDefaultRouteForRole, ROLE_LABELS, ROLES } from '../../utils/permissions';
import { BrandLogo } from '../../components/BrandLogo';

const FEATURE_HIGHLIGHTS = [
  {
    title: 'Rooms & beds',
    desc: 'Live allotment and availability',
  },
  {
    title: 'Fees & receipts',
    desc: 'Clear dues and payment history',
  },
  {
    title: 'Leave & safety',
    desc: 'Guardian and warden approvals',
  },
];

const DEMO_DISPLAY_ORDER = [
  ROLES.HOSTEL_ADMIN,
  ROLES.SUPER_ADMIN,
  ROLES.WARDEN,
  ROLES.ACCOUNTANT,
  ROLES.MAINTENANCE,
  ROLES.SECURITY,
  ROLES.STUDENT,
  ROLES.GUARDIAN,
];

export function LoginPage() {
  const { login, verifyMfa, switchRole, demoUsers, loading } = useAuth();
  const navigate = useNavigate();

  // Demo UI & Demo badge appear strictly in local dev mock mode or GitHub Pages static showcase; never in Vercel/Render production builds
  const showDemoMode = USE_MOCKS;

  const [identifier, setIdentifier] = useState(showDemoMode ? 'admin@hms.demo' : '');
  const [password, setPassword] = useState(showDemoMode ? 'demo1234' : '');
  const [mfaChallengeToken, setMfaChallengeToken] = useState('');
  const [mfaOtp, setMfaOtp] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [activeDemoRole, setActiveDemoRole] = useState(ROLES.HOSTEL_ADMIN);

  const orderedDemoUsers = useMemo(() => {
    if (!showDemoMode) return [];
    const orderMap = new Map(DEMO_DISPLAY_ORDER.map((r, i) => [r, i]));
    return [...demoUsers].sort(
      (a, b) => (orderMap.get(a.role) ?? 99) - (orderMap.get(b.role) ?? 99)
    );
  }, [demoUsers, showDemoMode]);

  const validate = () => {
    const errs = {};
    if (mfaChallengeToken) {
      if (!/^\d{6}$/.test(mfaOtp.trim())) {
        errs.otp = 'Enter the 6-digit authenticator code.';
      }
      setFieldErrors(errs);
      return Object.keys(errs).length === 0;
    }
    if (!identifier.trim()) {
      errs.identifier = 'Enter your email, phone number, or admission ID.';
    }
    if (!password) {
      errs.password = 'Enter your password.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!validate()) return;
    try {
      if (mfaChallengeToken) {
        const user = await verifyMfa({ challengeToken: mfaChallengeToken, otp: mfaOtp.trim() });
        navigate(getDefaultRouteForRole(user.role));
        return;
      }
      const result = await login({ identifier, password });
      if (result?.mfaRequired) {
        setMfaChallengeToken(result.challengeToken);
        return;
      }
      navigate(getDefaultRouteForRole(result.role));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleQuickDemo = async (role) => {
    setError('');
    setFieldErrors({});
    setActiveDemoRole(role);
    try {
      const user = await switchRole(role);
      navigate(getDefaultRouteForRole(user.role));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="login-split-page">
      <a href="#login-main" className="skip-link">
        Skip to sign in form
      </a>

      {/* Left Brand Panel (Desktop) */}
      <aside className="login-brand-panel" aria-label="Vasatiq hostel overview">
        <div>
          <Link to="/" className="login-brand-logo-wrap">
            <BrandLogo height={42} />
          </Link>

          <div className="login-hero-copy">
            <h1>
              Hostel life,
              <br />
              <span>simple and safe.</span>
            </h1>
            <p>One place for students, parents and staff of Vidya Bhavan School Hostel.</p>
          </div>

          <div className="login-feature-list">
            {FEATURE_HIGHLIGHTS.map((item) => (
              <div key={item.title} className="login-feature-item">
                <span className="login-feature-icon" aria-hidden="true">
                  <Check size={16} strokeWidth={3} />
                </span>
                <div>
                  <div className="login-feature-title">{item.title}</div>
                  <div className="login-feature-desc">{item.desc}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="login-brand-footer">© 2026 Vasatiq Hostel Management</div>
      </aside>

      {/* Right Login Panel */}
      <main id="login-main" className="login-form-panel">
        <nav className="login-top-links" aria-label="Public pages">
          <Link to="/about">About</Link>
          <Link to="/facilities">Facilities</Link>
          <Link to="/rules">Rules</Link>
          <Link to="/contact">Contact</Link>
        </nav>

        {/* Mobile-only top logo header (left brand panel hidden below 900px) */}
        <div className="login-mobile-logo">
          <Link to="/" aria-label="Vasatiq home">
            <BrandLogo height={46} />
          </Link>
        </div>

        <div className="login-card-wrap">
          <div className="login-card">
            <div className="login-card-header">
              <div>
                <h1 className="login-card-title">Welcome back</h1>
                <p className="login-card-subtitle">Sign in to continue to your portal.</p>
              </div>
              {showDemoMode && (
                <span className="demo-badge">Demo Mode</span>
              )}
            </div>

            {error && (
              <div className="alert alert-danger" role="alert" style={{ marginBottom: 14 }}>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="login-form" noValidate>
              <div className="form-field">
                <label className="form-label" htmlFor="login-identifier">
                  Email, phone or admission ID
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  className={`form-control login-input ${fieldErrors.identifier ? 'input-invalid' : ''}`}
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.identifier) setFieldErrors((p) => ({ ...p, identifier: '' }));
                  }}
                  placeholder={showDemoMode ? 'e.g. admin@hms.demo or ADM-2026-001' : 'Email, phone or admission ID'}
                />
                {fieldErrors.identifier && (
                  <span className="form-error">{fieldErrors.identifier}</span>
                )}
              </div>

              <div className="form-field">
                <div className="login-password-label-row">
                  <label className="form-label" htmlFor="login-password">
                    Password
                  </label>
                  <Link to="/forgot-password" className="login-forgot-link">
                    Forgot password?
                  </Link>
                </div>
                <div className="login-password-wrap">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className={`form-control login-input login-password-input ${fieldErrors.password ? 'input-invalid' : ''}`}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    }}
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    className="login-show-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                    <span>{showPassword ? 'HIDE' : 'SHOW'}</span>
                  </button>
                </div>
                {fieldErrors.password && (
                  <span className="form-error">{fieldErrors.password}</span>
                )}
              </div>

              {mfaChallengeToken && (
                <div className="form-field">
                  <label className="form-label" htmlFor="login-mfa-otp">
                    Authenticator Code (6-digit TOTP)
                  </label>
                  <input
                    id="login-mfa-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    className={`form-control login-input ${fieldErrors.otp ? 'input-invalid' : ''}`}
                    value={mfaOtp}
                    onChange={(e) => {
                      setMfaOtp(e.target.value);
                      if (fieldErrors.otp) setFieldErrors((p) => ({ ...p, otp: '' }));
                    }}
                    placeholder="Enter 6-digit code"
                  />
                  {fieldErrors.otp && <span className="form-error">{fieldErrors.otp}</span>}
                </div>
              )}

              <button type="submit" className="btn btn-primary login-submit-btn" disabled={loading}>
                <span>{loading ? 'Signing in...' : mfaChallengeToken ? 'Verify & Sign In' : 'Sign In'}</span>
                {!loading && <ArrowRight size={16} aria-hidden="true" />}
              </button>
            </form>

            {showDemoMode && (
              <div className="login-demo-section">
                <div className="login-demo-divider">
                  <span>Try a demo role</span>
                </div>
                <div className="demo-role-grid">
                  {orderedDemoUsers.map((du) => {
                    const isActive = activeDemoRole === du.role;
                    return (
                      <button
                        key={du.id}
                        type="button"
                        className={`demo-role-btn ${isActive ? 'active' : ''}`}
                        onClick={() => handleQuickDemo(du.role)}
                      >
                        <span className="demo-role-title">{ROLE_LABELS[du.role]}</span>
                        <span className="demo-role-name">{du.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <footer className="login-legal-footer">
            <span>
              Emergency? <strong>Call warden or 112</strong>
            </span>
            <span aria-hidden="true" className="login-footer-dot">·</span>
            <Link to="/contact">Grievance &amp; Emergency</Link>
            <span aria-hidden="true" className="login-footer-dot">·</span>
            <Link to="/privacy">Privacy</Link>
            <span aria-hidden="true" className="login-footer-dot">·</span>
            <Link to="/terms">Terms</Link>
          </footer>
        </div>
      </main>
    </div>
  );
}

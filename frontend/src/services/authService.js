import { DEMO_USERS } from '../mocks/seedData';
import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

export const authService = {
  async login({ identifier, password, otp }) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: { identifier, password, ...(otp ? { otp } : {}) },
      });
      if (data.mfaRequired) {
        return { mfaRequired: true, challengeToken: data.challengeToken, message: data.message };
      }
      return data.user;
    }

    const clean = String(identifier || '').trim().toLowerCase();
    if (!clean || !password) {
      throw new Error('Please enter your email/phone/admission ID and password.');
    }
    const found = DEMO_USERS.find(
      (u) =>
        u.email.toLowerCase() === clean ||
        u.identifier.toLowerCase() === clean ||
        u.phone.replace(/\s+/g, '') === clean.replace(/\s+/g, '')
    );
    if (!found || password.length < 4) {
      throw new Error('Invalid credentials. Please check your login details.');
    }
    if (!found.active) {
      throw new Error('Invalid credentials. Please contact the hostel office.');
    }
    hmsStore.appendAudit({
      actor: `${found.name} (${found.role})`,
      action: 'LOGIN_DEMO',
      module: 'Auth',
      recordId: found.id,
      summary: 'Signed in via Demo authentication',
    });
    hmsStore.emit();
    return withDelay(found);
  },

  async verifyMfaLogin({ challengeToken, otp }) {
    if (USE_MOCKS) {
      throw new Error('MFA verification is not used in mock mode.');
    }
    const data = await apiRequest('/auth/mfa/verify', {
      method: 'POST',
      body: { challengeToken, otp },
    });
    return data.user;
  },

  async logout() {
    if (!USE_MOCKS) {
      await apiRequest('/auth/logout', { method: 'POST' });
    }
  },

  async getCurrentUser() {
    if (USE_MOCKS) return null;
    const data = await apiRequest('/auth/me');
    return data.user;
  },

  async switchDemoRole(role) {
    if (!USE_MOCKS) {
      throw new Error('Demo login is disabled in production.');
    }
    const user = DEMO_USERS.find((u) => u.role === role);
    if (!user) throw new Error('Demo user not found for selected role.');
    return withDelay(user, 60);
  },

  async requestPasswordReset(identifier) {
    if (!USE_MOCKS) {
      return apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { identifier },
      });
    }
    if (!identifier || !String(identifier).trim()) {
      throw new Error('Please enter your registered email, phone, or student ID.');
    }
    return withDelay({
      message:
        'If an account matches those details, a single-use reset link (valid for 15 minutes) has been dispatched. (Demo mode)',
    });
  },

  async resetPassword({ token, newPassword }) {
    if (!USE_MOCKS) {
      return apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
    }
    if (!token || token.length < 6) {
      throw new Error('Reset token is invalid or expired.');
    }
    return withDelay({
      message: 'Password updated successfully. Please sign in with your new password. (Demo mode)',
    });
  },
};

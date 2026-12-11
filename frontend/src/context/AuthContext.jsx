import React, { createContext, useContext, useEffect, useState } from 'react';
import { USE_MOCKS } from '../services/apiClient';
import { authService } from '../services/authService';
import { DEMO_USERS } from '../mocks/seedData';

const AuthContext = createContext(null);
const DEMO_USER_ID_KEY = 'hms_demo_user_id';

function readInitialMockUser() {
  if (!USE_MOCKS || typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const savedId = window.sessionStorage.getItem(DEMO_USER_ID_KEY);
    if (!savedId) return null;
    return DEMO_USERS.find((u) => u.id === savedId) || null;
  } catch {
    return null;
  }
}

function persistMockUserId(userId) {
  if (!USE_MOCKS || typeof window === 'undefined' || !window.sessionStorage) return;
  try {
    if (userId) {
      window.sessionStorage.setItem(DEMO_USER_ID_KEY, userId);
    } else {
      window.sessionStorage.removeItem(DEMO_USER_ID_KEY);
    }
  } catch {
    // Ignore storage errors cleanly
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readInitialMockUser);
  const [loading, setLoading] = useState(!USE_MOCKS);

  useEffect(() => {
    if (USE_MOCKS) return;
    // Real mode uses server HttpOnly cookie session via /auth/me (never browser storage)
    authService
      .getCurrentUser()
      .then((u) => setUser(u))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const login = async (credentials) => {
    setLoading(true);
    try {
      const u = await authService.login(credentials);
      setUser(u);
      persistMockUserId(u?.id || null);
      return u;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
      persistMockUserId(null);
    }
  };

  const switchRole = async (role) => {
    const u = await authService.switchDemoRole(role);
    setUser(u);
    persistMockUserId(u?.id || null);
    return u;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        demoUsers: DEMO_USERS,
        login,
        logout,
        switchRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

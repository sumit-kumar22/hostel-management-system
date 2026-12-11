/**
 * Role definitions, Release 1.0 module flags, and PRD Section 4.1 permission matrix.
 * Note: Frontend checks only guide UI visibility; Phase 2 backend enforces all permissions.
 */

export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  HOSTEL_ADMIN: 'HOSTEL_ADMIN',
  WARDEN: 'WARDEN',
  ACCOUNTANT: 'ACCOUNTANT',
  MAINTENANCE: 'MAINTENANCE',
  SECURITY: 'SECURITY',
  STUDENT: 'STUDENT',
  GUARDIAN: 'GUARDIAN',
};

export const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin / Owner',
  HOSTEL_ADMIN: 'Hostel Admin',
  WARDEN: 'Warden',
  ACCOUNTANT: 'Accountant',
  MAINTENANCE: 'Maintenance Staff',
  SECURITY: 'Security Guard',
  STUDENT: 'Student',
  GUARDIAN: 'Parent / Guardian',
};

export const RELEASE_MODULES = {
  // Release 1.0 MVP active modules
  AUTH: true,
  DASHBOARD: true,
  STUDENTS: true,
  ADMISSIONS: true,
  ROOMS_BEDS: true,
  ALLOCATIONS: true,
  FEES: true,
  COMPLAINTS: true,
  LEAVE: true,
  NOTICES: true,
  STAFF: true,
  REPORTS: true,
  AUDIT_LOGS: true,
  EMERGENCY: true,
  // Release 1.1 & 1.2 modules hidden in 1.0 per PRD Section 5.2 & 17 (CR-001 enables GATE_SECURITY)
  MESS: false,
  GATE_SECURITY: true,
  ATTENDANCE: false,
  VISITORS: false,
  HEALTH: false,
  INCIDENTS: false,
  INVENTORY: false,
};

/**
 * PRD Section 4.1 Permission Matrix:
 * F = Full, S = Own or assigned scope, R = Read within scope, null = None
 */
export const PERMISSION_MATRIX = {
  students: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'R',
    ACCOUNTANT: 'R',
    MAINTENANCE: null,
    STUDENT: 'S',
    GUARDIAN: 'S',
  },
  admissions: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'R',
    ACCOUNTANT: null,
    MAINTENANCE: null,
    STUDENT: null,
    GUARDIAN: 'S',
  },
  rooms: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'R',
    ACCOUNTANT: 'R',
    MAINTENANCE: 'R',
    STUDENT: 'R',
    GUARDIAN: 'R',
  },
  allocations: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'S',
    ACCOUNTANT: null,
    MAINTENANCE: null,
    STUDENT: 'S',
    GUARDIAN: 'R',
  },
  fees: {
    SUPER_ADMIN: 'R',
    HOSTEL_ADMIN: 'F',
    WARDEN: null,
    ACCOUNTANT: 'F',
    MAINTENANCE: null,
    STUDENT: 'S',
    GUARDIAN: 'S',
  },
  leave: {
    SUPER_ADMIN: 'R',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'S',
    ACCOUNTANT: null,
    MAINTENANCE: null,
    STUDENT: 'S',
    GUARDIAN: 'S',
  },
  complaints: {
    SUPER_ADMIN: 'R',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'S',
    ACCOUNTANT: null,
    MAINTENANCE: 'S',
    STUDENT: 'S',
    GUARDIAN: 'R',
  },
  notices: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'S',
    ACCOUNTANT: 'R',
    MAINTENANCE: 'R',
    STUDENT: 'R',
    GUARDIAN: 'R',
  },
  staff: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: null,
    ACCOUNTANT: null,
    MAINTENANCE: null,
    STUDENT: null,
    GUARDIAN: null,
  },
  reports: {
    SUPER_ADMIN: 'R',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'S',
    ACCOUNTANT: 'S',
    MAINTENANCE: null,
    STUDENT: null,
    GUARDIAN: null,
  },
  auditLogs: {
    SUPER_ADMIN: 'R',
    HOSTEL_ADMIN: 'R',
    WARDEN: null,
    ACCOUNTANT: null,
    MAINTENANCE: null,
    SECURITY: null,
    STUDENT: null,
    GUARDIAN: null,
  },
  idCards: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'R',
    ACCOUNTANT: null,
    MAINTENANCE: null,
    SECURITY: 'R',
    STUDENT: 'S',
    GUARDIAN: null,
  },
  smartGate: {
    SUPER_ADMIN: 'F',
    HOSTEL_ADMIN: 'F',
    WARDEN: 'R',
    ACCOUNTANT: null,
    MAINTENANCE: null,
    SECURITY: 'S',
    STUDENT: null,
    GUARDIAN: null,
  },
};

export function hasModuleAccess(role, moduleKey) {
  if (!role || !PERMISSION_MATRIX[moduleKey]) return false;
  return Boolean(PERMISSION_MATRIX[moduleKey][role]);
}

export function getAccessLevel(role, moduleKey) {
  return PERMISSION_MATRIX[moduleKey]?.[role] || null;
}

export function canWriteModule(role, moduleKey) {
  const level = getAccessLevel(role, moduleKey);
  return level === 'F' || level === 'S';
}

export function getDefaultRouteForRole(role) {
  switch (role) {
    case ROLES.STUDENT:
      return '/app/student/dashboard';
    case ROLES.WARDEN:
      return '/app/warden/dashboard';
    case ROLES.ACCOUNTANT:
      return '/app/fees';
    case ROLES.MAINTENANCE:
      return '/app/complaints';
    case ROLES.SECURITY:
      return '/app/security/dashboard';
    case ROLES.GUARDIAN:
      return '/app/guardian/dashboard';
    case ROLES.SUPER_ADMIN:
    case ROLES.HOSTEL_ADMIN:
    default:
      return '/app/dashboard';
  }
}

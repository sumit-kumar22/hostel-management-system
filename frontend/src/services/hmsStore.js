import {
  INITIAL_ALLOCATIONS,
  INITIAL_AUDIT_LOGS,
  INITIAL_BEDS,
  INITIAL_BUILDINGS,
  INITIAL_COMPLAINTS,
  INITIAL_CONSENTS,
  INITIAL_DOCUMENTS,
  INITIAL_FEE_STRUCTURES,
  INITIAL_FLOORS,
  INITIAL_GUARDIANS,
  INITIAL_HOSTELS,
  INITIAL_INVOICES,
  INITIAL_LEAVES,
  INITIAL_MAINTENANCE_TASKS,
  INITIAL_NOTICES,
  INITIAL_NOTIFICATIONS,
  INITIAL_PAYMENTS,
  INITIAL_RECEIPTS,
  INITIAL_ROOMS,
  INITIAL_STAFF,
  INITIAL_STUDENTS,
  INITIAL_TRANSFER_REQUESTS,
} from '../mocks/seedData';
import { USE_MOCKS } from './apiClient';

const clone = (obj) => JSON.parse(JSON.stringify(obj));
const DEMO_STORE_KEY = 'hms_demo_store_v1';

function createInitialState() {
  if (!USE_MOCKS) {
    return {
      hostels: [],
      buildings: [],
      floors: [],
      rooms: [],
      beds: [],
      guardians: [],
      students: [],
      consents: [],
      allocations: [],
      transferRequests: [],
      feeStructures: [],
      invoices: [],
      payments: [],
      receipts: [],
      discrepancies: [],
      refunds: [],
      complaints: [],
      maintenanceTasks: [],
      leaves: [],
      notices: [],
      staff: [],
      notifications: [],
      auditLogs: [],
      documents: [],
      supportRequests: [],
      receiptCounter: 0,
      idCounter: 0,
    };
  }
  return {
    hostels: clone(INITIAL_HOSTELS),
    buildings: clone(INITIAL_BUILDINGS),
    floors: clone(INITIAL_FLOORS),
    rooms: clone(INITIAL_ROOMS),
    beds: clone(INITIAL_BEDS),
    guardians: clone(INITIAL_GUARDIANS),
    students: clone(INITIAL_STUDENTS),
    consents: clone(INITIAL_CONSENTS),
    allocations: clone(INITIAL_ALLOCATIONS),
    transferRequests: clone(INITIAL_TRANSFER_REQUESTS),
    feeStructures: clone(INITIAL_FEE_STRUCTURES),
    invoices: clone(INITIAL_INVOICES),
    payments: clone(INITIAL_PAYMENTS),
    receipts: clone(INITIAL_RECEIPTS),
    discrepancies: [],
    refunds: [],
    complaints: clone(INITIAL_COMPLAINTS),
    maintenanceTasks: clone(INITIAL_MAINTENANCE_TASKS),
    leaves: clone(INITIAL_LEAVES),
    notices: clone(INITIAL_NOTICES),
    staff: clone(INITIAL_STAFF),
    notifications: clone(INITIAL_NOTIFICATIONS),
    auditLogs: clone(INITIAL_AUDIT_LOGS),
    documents: clone(INITIAL_DOCUMENTS),
    supportRequests: [],
    receiptCounter: 4,
    idCounter: 500,
  };
}

/**
 * In-memory reactive store for Phase 1 frontend demo mode.
 * Persists demo state ONLY in sessionStorage while USE_MOCKS is true.
 * Real mode uses the backend API and never relies on browser mock storage.
 */
class HmsMockStore {
  constructor() {
    this.listeners = new Set();
    this.state = this.loadState();
  }

  loadState() {
    if (USE_MOCKS && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const raw = window.sessionStorage.getItem(DEMO_STORE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          return { ...createInitialState(), ...parsed };
        }
      } catch {
        // Ignore storage read errors and fall back to fresh seed data
      }
    }
    return createInitialState();
  }

  persistDemoState() {
    if (!USE_MOCKS || typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      window.sessionStorage.setItem(DEMO_STORE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore quota exceeded / private mode errors cleanly
    }
  }

  reset() {
    this.state = createInitialState();
    if (typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.removeItem(DEMO_STORE_KEY);
      } catch {
        // Ignore storage removal errors
      }
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    this.persistDemoState();
    this.listeners.forEach((fn) => fn(this.state));
  }

  nextId(prefix) {
    this.state.idCounter += 1;
    return `${prefix}-${this.state.idCounter}`;
  }

  nextReceiptNumber() {
    const num = String(this.state.receiptCounter).padStart(4, '0');
    this.state.receiptCounter += 1;
    return `RCP-2026-${num}`;
  }

  appendAudit({ actor, action, module, recordId, summary }) {
    this.state.auditLogs.unshift({
      id: this.nextId('AUD'),
      actor,
      action,
      module,
      recordId,
      summary,
      timestamp: new Date().toISOString(),
      ip: '127.0.0.1 (Demo)',
    });
  }

  pushNotification({ userId, title, message, link }) {
    this.state.notifications.unshift({
      id: this.nextId('NTF'),
      userId,
      title,
      message,
      link,
      read: false,
      createdAt: new Date().toISOString(),
    });
  }
}

export const hmsStore = new HmsMockStore();

/**
 * Derived Room Status per PRD Section 5.4:
 * Room status (Vacant, Partially Occupied, Full, Under Maintenance, Inactive)
 * is calculated from its beds, not typed by hand.
 */
export function computeRoomStatus(roomBeds) {
  if (!roomBeds || roomBeds.length === 0) return 'Inactive';
  if (roomBeds.every((b) => b.status === 'Inactive')) return 'Inactive';
  if (roomBeds.every((b) => b.status === 'Under Maintenance' || b.status === 'Inactive')) {
    return 'Under Maintenance';
  }
  const activeBeds = roomBeds.filter((b) => b.status !== 'Inactive' && b.status !== 'Under Maintenance');
  const occupiedOrReserved = activeBeds.filter((b) => b.status === 'Occupied' || b.status === 'Reserved');
  if (occupiedOrReserved.length === 0) return 'Vacant';
  if (occupiedOrReserved.length < activeBeds.length) return 'Partially Occupied';
  return 'Full';
}

export async function withDelay(result, ms = 120) {
  await new Promise((r) => setTimeout(r, ms));
  return result;
}

import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';
import { idCardService } from './idCardService';

function ensureMockGateState() {
  if (!hmsStore.state.gateEvents) {
    hmsStore.state.gateEvents = [];
  }
  if (!hmsStore.state.studentGateMap) {
    hmsStore.state.studentGateMap = { 'STU-1': 'INSIDE', 'STU-2': 'OUTSIDE', 'STU-3': 'INSIDE', 'STU-4': 'INSIDE', 'STU-8': 'INSIDE' };
  }
}

function evaluateMockGate({ qrToken, studentId, intendedDirection }) {
  ensureMockGateState();
  let card = null;
  let stu = null;

  if (qrToken !== undefined && qrToken !== null) {
    const t = String(qrToken).trim();
    if (!t || hmsStore.state.revokedTokens?.has(t)) {
      return { granted: false, reason: 'Invalid QR' };
    }
    card = (hmsStore.state.idCards || []).find((c) => c.qrToken === t);
    if (!card) return { granted: false, reason: 'Invalid QR' };
    if (card.status === 'Blocked') return { granted: false, reason: 'Blocked ID Card', card };
    if (card.status !== 'Active') return { granted: false, reason: 'Invalid QR', card };
    stu = hmsStore.state.students.find((s) => s.id === card.studentId);
  } else if (studentId) {
    stu = hmsStore.state.students.find((s) => s.id === studentId);
    card = (hmsStore.state.idCards || []).find((c) => c.studentId === studentId && c.status === 'Active');
    if (!card) return { granted: false, reason: 'Invalid QR', student: stu };
  }

  if (!stu) return { granted: false, reason: 'Inactive Student' };
  if (card.expiryDate < new Date().toISOString().slice(0, 10)) return { granted: false, reason: 'Expired ID Card', student: stu, card };
  if (stu.status === 'Checked Out') return { granted: false, reason: 'Student Checked Out', student: stu, card };
  if (stu.status !== 'Active') return { granted: false, reason: 'Inactive Student', student: stu, card };

  const alloc = hmsStore.state.allocations.find((a) => a.studentId === stu.id && a.status === 'Active');
  if (!alloc) return { granted: false, reason: 'No Active Room Allocation', student: stu, card };

  const currentGateState = hmsStore.state.studentGateMap[stu.id] || 'INSIDE';
  if (intendedDirection === 'ENTRY' && currentGateState === 'INSIDE') {
    return { granted: false, reason: 'Invalid Gate Movement', student: stu, card };
  }
  if (intendedDirection === 'EXIT' && currentGateState === 'OUTSIDE') {
    return { granted: false, reason: 'Invalid Gate Movement', student: stu, card };
  }

  const room = hmsStore.state.rooms.find((r) => r.id === alloc.roomId);
  const bed = hmsStore.state.beds.find((b) => b.id === alloc.bedId);
  const building = room ? hmsStore.state.buildings.find((b) => b.id === room.buildingId) : null;
  const floor = room ? hmsStore.state.floors.find((f) => f.id === room.floorId) : null;

  return {
    granted: true,
    student: {
      studentId: stu.id,
      cardId: card.id,
      name: stu.name,
      photoUrl: '',
      hostelUniqueId: card.hostelUniqueId,
      cardNumber: card.cardNumber,
      admissionNo: stu.admissionNo,
      classCourse: stu.classCourse,
      roomCode: room?.code || '—',
      bedCode: bed?.code || '—',
      buildingName: building?.name || '—',
      floorName: floor?.name || '—',
      currentGateState,
      allowedNextAction: currentGateState === 'INSIDE' ? 'EXIT' : 'ENTRY',
      verifiedAt: new Date().toISOString(),
    },
  };
}

export const gateService = {
  async verifyQr({ qrToken, gateLocation }) {
    if (!USE_MOCKS) {
      return apiRequest('/gate/verify-qr', { method: 'POST', body: { qrToken, gateLocation } });
    }
    await idCardService.listCards();
    const res = evaluateMockGate({ qrToken });
    if (!res.granted) {
      hmsStore.state.gateEvents.unshift({
        _id: hmsStore.nextId('GEV'),
        gateEventId: `GTE-2026-${hmsStore.state.gateEvents.length + 1}`,
        eventType: 'SCAN_DENIED',
        verificationStatus: 'DENIED',
        denialReason: res.reason,
        gateLocation: gateLocation || 'Main Hostel Gate',
        guardName: 'Ramesh Pawar',
        timestamp: new Date().toISOString(),
      });
      hmsStore.emit();
      return withDelay({ access: 'ACCESS DENIED', granted: false, reason: res.reason, verifiedAt: new Date().toISOString() });
    }
    return withDelay({ access: 'ACCESS GRANTED', granted: true, student: res.student });
  },

  async manualSearch(q) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/gate/manual-search?q=${encodeURIComponent(q)}`);
      return data.results || [];
    }
    await idCardService.listCards();
    ensureMockGateState();
    const query = q.trim().toLowerCase();
    if (!query) return [];
    return hmsStore.state.students
      .filter((s) => s.name.toLowerCase().includes(query) || s.admissionNo.toLowerCase().includes(query))
      .map((s) => {
        const card = (hmsStore.state.idCards || []).find((c) => c.studentId === s.id && c.status === 'Active');
        const alloc = hmsStore.state.allocations.find((a) => a.studentId === s.id && a.status === 'Active');
        const room = alloc ? hmsStore.state.rooms.find((r) => r.id === alloc.roomId) : null;
        return {
          studentId: s.id,
          name: s.name,
          admissionNo: s.admissionNo,
          hostelUniqueId: card?.hostelUniqueId || 'No Card',
          cardStatus: card?.status || 'None',
          roomCode: room?.code || 'Unallocated',
          studentStatus: s.status,
          currentGateState: hmsStore.state.studentGateMap[s.id] || 'INSIDE',
        };
      });
  },

  async recordMovement(direction, { qrToken, studentId, gateLocation, isCorrection, correctionReason }, actorName) {
    if (!USE_MOCKS) {
      const endpoint = direction === 'ENTRY' ? '/gate/entry' : '/gate/exit';
      return apiRequest(endpoint, {
        method: 'POST',
        body: { qrToken, studentId, gateLocation, isCorrection, correctionReason },
      });
    }

    await idCardService.listCards();
    const res = evaluateMockGate({ qrToken, studentId, intendedDirection: isCorrection ? null : direction });
    if (!res.granted) throw new Error(`ACCESS DENIED: ${res.reason}`);

    const newState = direction === 'ENTRY' ? 'INSIDE' : 'OUTSIDE';
    hmsStore.state.studentGateMap[res.student.studentId] = newState;
    const ev = {
      _id: hmsStore.nextId('GEV'),
      gateEventId: `GTE-2026-${String(hmsStore.state.gateEvents.length + 1).padStart(5, '0')}`,
      studentId: { name: res.student.name, admissionNo: res.student.admissionNo },
      cardId: { hostelUniqueId: res.student.hostelUniqueId },
      eventType: direction,
      verificationStatus: 'GRANTED',
      gateLocation: gateLocation || 'Main Hostel Gate',
      guardName: actorName,
      isCorrection: Boolean(isCorrection),
      correctionReason: correctionReason || '',
      timestamp: new Date().toISOString(),
    };
    hmsStore.state.gateEvents.unshift(ev);
    if (isCorrection) {
      hmsStore.appendAudit({ actor: actorName, action: 'GATE_MOVEMENT_CORRECTION', module: 'SmartGate', recordId: ev.gateEventId, summary: `Corrected ${direction}: ${correctionReason}` });
    }
    hmsStore.emit();
    return withDelay({ access: 'ACCESS GRANTED', event: ev, student: { ...res.student, currentGateState: newState } });
  },

  async getDashboard() {
    if (!USE_MOCKS) {
      return apiRequest('/gate/dashboard');
    }
    await idCardService.listCards();
    ensureMockGateState();
    const events = hmsStore.state.gateEvents;
    const activeStudents = hmsStore.state.students.filter((s) => s.status === 'Active');
    const inside = activeStudents.filter((s) => (hmsStore.state.studentGateMap[s.id] || 'INSIDE') === 'INSIDE').length;
    const outside = activeStudents.length - inside;
    const lateReturns = hmsStore.state.leaves.filter((l) => l.status === 'Overdue');
    return withDelay({
      stats: {
        todayEntries: events.filter((e) => e.eventType === 'ENTRY').length,
        todayExits: events.filter((e) => e.eventType === 'EXIT').length,
        currentlyInside: inside,
        currentlyOutside: outside,
        invalidScansToday: events.filter((e) => e.eventType === 'SCAN_DENIED').length,
        blockedAttemptsToday: events.filter((e) => e.denialReason === 'Blocked ID Card').length,
        lateReturnsCount: lateReturns.length,
      },
      lateReturns,
      recentEvents: events.slice(0, 20),
    });
  },

  async getReports({ reportType = 'movement_history', search = '', from = '', to = '', page = 1, limit = 20 } = {}) {
    if (!USE_MOCKS) {
      const qs = new URLSearchParams({ reportType, page: String(page), limit: String(limit) });
      if (search) qs.set('search', search);
      if (from) qs.set('from', from);
      if (to) qs.set('to', to);
      return apiRequest(`/gate/reports?${qs.toString()}`);
    }

    ensureMockGateState();
    if (reportType === 'inside' || reportType === 'outside') {
      const target = reportType === 'inside' ? 'INSIDE' : 'OUTSIDE';
      const rows = hmsStore.state.students.filter((s) => s.status === 'Active' && (hmsStore.state.studentGateMap[s.id] || 'INSIDE') === target);
      return withDelay({ reportType, total: rows.length, page: 1, limit: 20, rows });
    }
    if (reportType === 'late_returns') {
      const rows = hmsStore.state.leaves.filter((l) => l.status === 'Overdue');
      return withDelay({ reportType, total: rows.length, page: 1, limit: 20, rows });
    }
    let rows = [...hmsStore.state.gateEvents];
    if (reportType === 'today_entries') rows = rows.filter((e) => e.eventType === 'ENTRY');
    if (reportType === 'today_exits') rows = rows.filter((e) => e.eventType === 'EXIT');
    if (reportType === 'invalid_qr') rows = rows.filter((e) => e.eventType === 'SCAN_DENIED');
    if (reportType === 'blocked_card') rows = rows.filter((e) => e.denialReason === 'Blocked ID Card');
    return withDelay({ reportType, total: rows.length, page, limit, rows });
  },
};

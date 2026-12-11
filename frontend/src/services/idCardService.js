import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

function ensureMockIdCardState() {
  if (!hmsStore.state.idCards) {
    hmsStore.state.idCards = [
      {
        id: 'CRD-2026-0001',
        cardNumber: 'CRD-2026-0001',
        hostelUniqueId: 'VAS-2026-0001',
        studentId: 'STU-1',
        academicYear: '2026-27',
        issueDate: '2026-06-01',
        expiryDate: '2027-05-31',
        status: 'Active',
        qrToken: 'VSQ.DEMO88492011AARAV0001',
        issuedBy: 'Priya Nair',
        replacementRequested: false,
      },
      {
        id: 'CRD-2026-0002',
        cardNumber: 'CRD-2026-0002',
        hostelUniqueId: 'VAS-2026-0002',
        studentId: 'STU-2',
        academicYear: '2026-27',
        issueDate: '2026-06-02',
        expiryDate: '2027-05-31',
        status: 'Active',
        qrToken: 'VSQ.DEMO99201133ROHAN0002',
        issuedBy: 'Priya Nair',
        replacementRequested: false,
      },
    ];
    hmsStore.state.cardHistory = [
      {
        id: 'CH-1',
        studentId: 'STU-1',
        action: 'Issued',
        reason: 'Initial card issuance',
        performedBy: 'Priya Nair',
        timestamp: '2026-06-01T10:00:00Z',
      },
    ];
    hmsStore.state.revokedTokens = new Set();
  }
}

function enrichMockCard(card) {
  const stu = hmsStore.state.students.find((s) => s.id === card.studentId);
  const alloc = hmsStore.state.allocations.find((a) => a.studentId === card.studentId && a.status === 'Active');
  const room = alloc ? hmsStore.state.rooms.find((r) => r.id === alloc.roomId) : null;
  const bed = alloc ? hmsStore.state.beds.find((b) => b.id === alloc.bedId) : null;
  const building = room ? hmsStore.state.buildings.find((b) => b.id === room.buildingId) : null;
  const floor = room ? hmsStore.state.floors.find((f) => f.id === room.floorId) : null;
  return {
    ...card,
    studentName: stu?.name || '—',
    admissionNo: stu?.admissionNo || '—',
    classCourse: stu?.classCourse || '—',
    studentStatus: stu?.status || '—',
    hostelName: hmsStore.state.hostels[0]?.name || 'Vidya Bhavan School Hostel',
    buildingName: building?.name || 'Unallocated',
    floorName: floor?.name || '—',
    floorNumber: floor?.number ?? '—',
    roomCode: room?.code || 'Unallocated',
    bedCode: bed?.code || '—',
  };
}

export const idCardService = {
  async listCards({ search = '', status = 'ALL' } = {}) {
    if (!USE_MOCKS) {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status && status !== 'ALL') qs.set('status', status);
      return apiRequest(`/id-cards?${qs.toString()}`);
    }

    ensureMockIdCardState();
    let cards = hmsStore.state.idCards.map(enrichMockCard);
    if (status !== 'ALL') cards = cards.filter((c) => c.status === status);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      cards = cards.filter(
        (c) =>
          c.studentName.toLowerCase().includes(q) ||
          c.admissionNo.toLowerCase().includes(q) ||
          c.hostelUniqueId.toLowerCase().includes(q) ||
          c.cardNumber.toLowerCase().includes(q)
      );
    }
    const history = (hmsStore.state.cardHistory || []).map((h) => {
      const stu = hmsStore.state.students.find((s) => s.id === h.studentId);
      return { ...h, studentId: stu ? { name: stu.name, admissionNo: stu.admissionNo } : null };
    });
    return withDelay({ cards, history });
  },

  async getMyCard(studentId) {
    if (!USE_MOCKS) {
      return apiRequest('/id-cards/my-card');
    }
    ensureMockIdCardState();
    const cards = hmsStore.state.idCards.filter((c) => c.studentId === studentId).map(enrichMockCard);
    const active = cards.find((c) => c.status === 'Active') || cards[0] || null;
    const history = (hmsStore.state.cardHistory || []).filter((h) => h.studentId === studentId);
    return withDelay({ card: active, cards, history });
  },

  async generateCard({ studentId, expiryDate }, actorName) {
    if (!USE_MOCKS) {
      return apiRequest('/id-cards/generate', { method: 'POST', body: { studentId, expiryDate } });
    }
    ensureMockIdCardState();
    const stu = hmsStore.state.students.find((s) => s.id === studentId);
    const alloc = hmsStore.state.allocations.find((a) => a.studentId === studentId && a.status === 'Active');
    if (!stu || !alloc || !['Approved', 'Active'].includes(stu.status)) {
      throw new Error('Student must be Active/Approved with an active room allocation.');
    }
    if (hmsStore.state.idCards.some((c) => c.studentId === studentId && c.status === 'Active')) {
      throw new Error('Student already has an Active ID card.');
    }
    const num = String(hmsStore.state.idCards.length + 1).padStart(4, '0');
    const card = {
      id: `CRD-2026-${num}`,
      cardNumber: `CRD-2026-${num}`,
      hostelUniqueId: `VAS-2026-${num}`,
      studentId,
      academicYear: stu.academicYear,
      issueDate: new Date().toISOString().slice(0, 10),
      expiryDate: expiryDate || '2027-05-31',
      status: 'Active',
      qrToken: `VSQ.${Math.random().toString(36).slice(2, 12).toUpperCase()}${num}`,
      issuedBy: actorName,
      replacementRequested: false,
    };
    hmsStore.state.idCards.unshift(card);
    hmsStore.state.cardHistory.unshift({
      id: hmsStore.nextId('CH'),
      studentId,
      action: 'Issued',
      reason: 'Admin issued card',
      performedBy: actorName,
      timestamp: new Date().toISOString(),
    });
    hmsStore.appendAudit({ actor: actorName, action: 'ID_CARD_GENERATED', module: 'IDCards', recordId: card.cardNumber, summary: `Issued ${card.cardNumber}` });
    hmsStore.emit();
    return withDelay({ card: enrichMockCard(card) });
  },

  async bulkGenerate(expiryDate, actorName) {
    if (!USE_MOCKS) {
      return apiRequest('/id-cards/bulk-generate', { method: 'POST', body: { expiryDate } });
    }
    ensureMockIdCardState();
    let count = 0;
    for (const alloc of hmsStore.state.allocations.filter((a) => a.status === 'Active')) {
      if (!hmsStore.state.idCards.some((c) => c.studentId === alloc.studentId && c.status === 'Active')) {
        await this.generateCard({ studentId: alloc.studentId, expiryDate }, actorName);
        count += 1;
      }
    }
    return withDelay({ count });
  },

  async blockCard(cardId, reason, actorName) {
    if (!USE_MOCKS) {
      return apiRequest(`/id-cards/${cardId}/block`, { method: 'POST', body: { reason } });
    }
    ensureMockIdCardState();
    const card = hmsStore.state.idCards.find((c) => c.id === cardId);
    if (!card) throw new Error('Card not found.');
    hmsStore.state.revokedTokens.add(card.qrToken);
    card.status = 'Blocked';
    card.blockReason = reason;
    hmsStore.state.cardHistory.unshift({ id: hmsStore.nextId('CH'), studentId: card.studentId, action: 'Blocked', reason, performedBy: actorName, timestamp: new Date().toISOString() });
    hmsStore.appendAudit({ actor: actorName, action: 'ID_CARD_BLOCKED', module: 'IDCards', recordId: card.cardNumber, summary: `Blocked ${card.cardNumber}: ${reason}` });
    hmsStore.emit();
    return withDelay({ card });
  },

  async replaceCard(cardId, reason, actorName) {
    if (!USE_MOCKS) {
      return apiRequest(`/id-cards/${cardId}/replace`, { method: 'POST', body: { reason } });
    }
    ensureMockIdCardState();
    const oldCard = hmsStore.state.idCards.find((c) => c.id === cardId);
    if (!oldCard) throw new Error('Card not found.');
    hmsStore.state.revokedTokens.add(oldCard.qrToken);
    oldCard.status = 'Lost';
    oldCard.replacementRequested = false;

    const num = String(hmsStore.state.idCards.length + 1).padStart(4, '0');
    const newCard = {
      ...oldCard,
      id: `CRD-2026-${num}`,
      cardNumber: `CRD-2026-${num}`,
      issueDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      qrToken: `VSQ.${Math.random().toString(36).slice(2, 12).toUpperCase()}${num}`,
      issuedBy: actorName,
    };
    hmsStore.state.idCards.unshift(newCard);
    hmsStore.state.cardHistory.unshift({ id: hmsStore.nextId('CH'), studentId: oldCard.studentId, action: 'Replaced Lost', reason, performedBy: actorName, timestamp: new Date().toISOString() });
    hmsStore.appendAudit({ actor: actorName, action: 'ID_CARD_REPLACED', module: 'IDCards', recordId: newCard.cardNumber, summary: `Replaced ${oldCard.cardNumber} with ${newCard.cardNumber}` });
    hmsStore.emit();
    return withDelay({ card: enrichMockCard(newCard) });
  },

  async regenerateQr(cardId, reason, actorName) {
    if (!USE_MOCKS) {
      return apiRequest(`/id-cards/${cardId}/regenerate-qr`, { method: 'POST', body: { reason } });
    }
    ensureMockIdCardState();
    const card = hmsStore.state.idCards.find((c) => c.id === cardId);
    if (!card || card.status !== 'Active') throw new Error('Only Active cards can regenerate QR.');
    hmsStore.state.revokedTokens.add(card.qrToken);
    card.qrToken = `VSQ.${Math.random().toString(36).slice(2, 14).toUpperCase()}`;
    hmsStore.state.cardHistory.unshift({ id: hmsStore.nextId('CH'), studentId: card.studentId, action: 'QR Regenerated', reason, performedBy: actorName, timestamp: new Date().toISOString() });
    hmsStore.appendAudit({ actor: actorName, action: 'QR_TOKEN_REGENERATED', module: 'IDCards', recordId: card.cardNumber, summary: `Regenerated QR for ${card.cardNumber}` });
    hmsStore.emit();
    return withDelay({ card: enrichMockCard(card) });
  },

  async requestReplacement(reason, actorName, studentId) {
    if (!USE_MOCKS) {
      return apiRequest('/id-cards/my-card/request-replacement', { method: 'POST', body: { reason } });
    }
    ensureMockIdCardState();
    const card = hmsStore.state.idCards.find((c) => c.studentId === studentId && c.status === 'Active');
    if (!card) throw new Error('No active card found.');
    card.replacementRequested = true;
    card.replacementRequestReason = reason;
    hmsStore.state.cardHistory.unshift({ id: hmsStore.nextId('CH'), studentId, action: 'Replacement Requested', reason, performedBy: actorName, timestamp: new Date().toISOString() });
    hmsStore.emit();
    return withDelay({ card });
  },
};

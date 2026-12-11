import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';
import { isMinor } from '../utils/formatters';

export const allocationService = {
  async listAllocations() {
    if (!USE_MOCKS) {
      const data = await apiRequest('/allocations');
      return (data.allocations || []).map((a) => ({
        ...a,
        id: a._id,
        studentName: a.studentId?.name || '—',
        admissionNo: a.studentId?.admissionNo || '—',
        roomCode: a.roomId?.code || '—',
        bedCode: a.bedId?.code || '—',
        buildingName: 'Assigned Block',
      }));
    }

    const items = hmsStore.state.allocations.map((a) => {
      const student = hmsStore.state.students.find((s) => s.id === a.studentId);
      const room = hmsStore.state.rooms.find((r) => r.id === a.roomId);
      const bed = hmsStore.state.beds.find((b) => b.id === a.bedId);
      const building = room ? hmsStore.state.buildings.find((b) => b.id === room.buildingId) : null;
      return {
        ...a,
        studentName: student?.name || '—',
        admissionNo: student?.admissionNo || '—',
        roomCode: room?.code || '—',
        bedCode: bed?.code || '—',
        buildingName: building?.name || '—',
      };
    });
    return withDelay(items);
  },

  async listTransferRequests(currentUser) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/allocations/transfers');
      return (data.transfers || []).map((t) => ({
        ...t,
        id: t._id,
        studentName: t.studentId?.name || '—',
        fromBedCode: t.fromBedId?.code || '—',
        requestedBedCode: t.requestedBedId?.code || '—',
      }));
    }

    let items = hmsStore.state.transferRequests.map((t) => {
      const student = hmsStore.state.students.find((s) => s.id === t.studentId);
      const fromBed = hmsStore.state.beds.find((b) => b.id === t.fromBedId);
      const requestedBed = hmsStore.state.beds.find((b) => b.id === t.requestedBedId);
      return {
        ...t,
        studentName: student?.name || '—',
        fromBedCode: fromBed?.code || '—',
        requestedBedCode: requestedBed?.code || '—',
      };
    });
    if (currentUser?.role === 'STUDENT') {
      items = items.filter((t) => t.studentId === currentUser.studentId);
    }
    return withDelay(items);
  },

  async allocateBed({ studentId, bedId, startDate, checklist }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/allocations', {
        method: 'POST',
        body: { studentId, bedId, startDate, checklist },
      });
      return data.allocation;
    }

    const student = hmsStore.state.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');
    if (!['Approved', 'Active'].includes(student.status)) {
      throw new Error('Only Approved or Active students can be allocated a bed.');
    }
    if (isMinor(student.dob) && student.consentStatus !== 'Verified') {
      throw new Error('Minor student requires verified guardian consent before bed allocation.');
    }

    const existingStudentAlloc = hmsStore.state.allocations.find(
      (a) => a.studentId === studentId && a.status === 'Active'
    );
    if (existingStudentAlloc) throw new Error('Student already has an active bed allocation.');

    const bed = hmsStore.state.beds.find((b) => b.id === bedId);
    if (!bed) throw new Error('Bed not found.');
    if (bed.status !== 'Available') {
      throw new Error(`Bed ${bed.code} is not available (current status: ${bed.status}).`);
    }

    const room = hmsStore.state.rooms.find((r) => r.id === bed.roomId);
    if (room.category !== student.genderCategory) {
      throw new Error(`Category mismatch: ${student.genderCategory} student cannot be placed in ${room.category} room.`);
    }

    const allocId = hmsStore.nextId('ALC');
    const newAlloc = {
      id: allocId,
      hostelId: 'H1',
      studentId,
      roomId: room.id,
      bedId,
      academicYear: student.academicYear,
      startDate: startDate || new Date().toISOString().slice(0, 10),
      endDate: null,
      status: 'Active',
      checkedInAt: new Date().toISOString(),
      checkInChecklist: checklist || {
        idVerified: true,
        consentVerified: true,
        depositPaid: true,
        keysHandedOver: true,
        roomConditionNotes: 'Standard check-in completed.',
      },
    };

    hmsStore.state.allocations.unshift(newAlloc);
    bed.status = 'Occupied';
    student.status = 'Active';
    student.buildingId = room.buildingId;

    hmsStore.appendAudit({
      actor: actorName,
      action: 'BED_ALLOCATED',
      module: 'Allocations',
      recordId: allocId,
      summary: `Allocated bed ${bed.code} to ${student.name} (${student.admissionNo})`,
    });
    hmsStore.emit();
    return withDelay(newAlloc);
  },

  async requestTransfer({ studentId, requestedBedId, reason }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/allocations/transfers', {
        method: 'POST',
        body: { requestedBedId, reason },
      });
      return data.transfer;
    }

    const active = hmsStore.state.allocations.find(
      (a) => a.studentId === studentId && a.status === 'Active'
    );
    if (!active) throw new Error('No active allocation found to transfer from.');
    if (!reason || reason.trim().length < 5) throw new Error('Please enter a valid transfer reason.');

    const req = {
      id: hmsStore.nextId('TRF'),
      hostelId: 'H1',
      studentId,
      fromBedId: active.bedId,
      requestedBedId,
      reason: reason.trim(),
      status: 'Pending',
      requestedAt: new Date().toISOString(),
      reviewedBy: null,
      decisionNotes: '',
    };
    hmsStore.state.transferRequests.unshift(req);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'TRANSFER_REQUESTED',
      module: 'Allocations',
      recordId: req.id,
      summary: `Requested transfer from ${active.bedId} to ${requestedBedId}`,
    });
    hmsStore.emit();
    return withDelay(req);
  },

  async reviewTransfer(transferId, { approve, notes }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/allocations/transfers/${transferId}/decision`, {
        method: 'POST',
        body: { approve, notes },
      });
      return data.transfer;
    }

    const req = hmsStore.state.transferRequests.find((t) => t.id === transferId);
    if (!req) throw new Error('Transfer request not found.');
    if (req.status !== 'Pending') throw new Error('Transfer request already decided.');
    if (!approve && (!notes || !notes.trim())) throw new Error('Rejection reason is required.');

    if (!approve) {
      req.status = 'Rejected';
      req.reviewedBy = actorName;
      req.decisionNotes = notes.trim();
      hmsStore.appendAudit({
        actor: actorName,
        action: 'TRANSFER_REJECTED',
        module: 'Allocations',
        recordId: transferId,
        summary: `Rejected transfer ${transferId}: ${req.decisionNotes}`,
      });
      hmsStore.emit();
      return withDelay(req);
    }

    const oldAlloc = hmsStore.state.allocations.find(
      (a) => a.studentId === req.studentId && a.status === 'Active'
    );
    const oldBed = oldAlloc ? hmsStore.state.beds.find((b) => b.id === oldAlloc.bedId) : null;
    const newBed = hmsStore.state.beds.find((b) => b.id === req.requestedBedId);
    if (!newBed || newBed.status !== 'Available') throw new Error('Target bed is no longer available.');
    const newRoom = hmsStore.state.rooms.find((r) => r.id === newBed.roomId);

    if (oldAlloc) {
      oldAlloc.status = 'Closed';
      oldAlloc.endDate = new Date().toISOString().slice(0, 10);
    }
    if (oldBed) oldBed.status = 'Available';

    const newAllocId = hmsStore.nextId('ALC');
    hmsStore.state.allocations.unshift({
      id: newAllocId,
      hostelId: 'H1',
      studentId: req.studentId,
      roomId: newRoom.id,
      bedId: newBed.id,
      academicYear: oldAlloc?.academicYear || '2026-27',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: null,
      status: 'Active',
      checkedInAt: new Date().toISOString(),
      checkInChecklist: oldAlloc?.checkInChecklist || {},
    });
    newBed.status = 'Occupied';
    req.status = 'Approved';
    req.reviewedBy = actorName;
    req.decisionNotes = notes || 'Approved and transferred.';

    hmsStore.appendAudit({
      actor: actorName,
      action: 'TRANSFER_APPROVED',
      module: 'Allocations',
      recordId: transferId,
      summary: `Transferred student to bed ${newBed.code}`,
    });
    hmsStore.emit();
    return withDelay(req);
  },

  async checkoutAllocation(allocationId, { duesCleared, propertyReturned, inspectionNotes, depositRefundPaise }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/allocations/${allocationId}/checkout`, {
        method: 'POST',
        body: { duesCleared, propertyReturned, inspectionNotes, depositRefundPaise },
      });
      return data.allocation;
    }

    const alloc = hmsStore.state.allocations.find((a) => a.id === allocationId);
    if (!alloc || alloc.status !== 'Active') throw new Error('Active allocation not found.');
    if (!duesCleared || !propertyReturned) {
      throw new Error('Dues clearance and hostel property return checks must be confirmed before check-out.');
    }
    const bed = hmsStore.state.beds.find((b) => b.id === alloc.bedId);
    const student = hmsStore.state.students.find((s) => s.id === alloc.studentId);

    alloc.status = 'Checked Out';
    alloc.endDate = new Date().toISOString().slice(0, 10);
    alloc.checkOutDetails = {
      checkedOutAt: new Date().toISOString(),
      inspectionNotes: inspectionNotes || 'Room inspected, no damage.',
      depositRefundPaise: Number(depositRefundPaise || 0),
      processedBy: actorName,
    };
    if (bed) bed.status = 'Available';
    if (student) student.status = 'Checked Out';

    hmsStore.appendAudit({
      actor: actorName,
      action: 'STUDENT_CHECKOUT',
      module: 'Allocations',
      recordId: allocationId,
      summary: `Checked out ${student?.name} and freed bed ${bed?.code}`,
    });
    hmsStore.emit();
    return withDelay(alloc);
  },
};

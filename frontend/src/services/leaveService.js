import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';
import { isMinor } from '../utils/formatters';
import { validateLeaveDates } from '../utils/validators';

export const leaveService = {
  async listLeaves({ currentUser, status = 'ALL', search = '' } = {}) {
    if (!USE_MOCKS) {
      const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
      const data = await apiRequest(`/leave-applications${qs}`);
      let items = (data.leaves || []).map((l) => ({
        ...l,
        id: l.outpassNumber || l._id,
        _mongoId: l._id,
        studentName: l.studentId?.name || '—',
        admissionNo: l.studentId?.admissionNo || '—',
        isMinor: l.studentId?.dob ? isMinor(l.studentId.dob) : true,
        guardianName: 'Guardian',
        guardianPhone: '',
      }));
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        items = items.filter(
          (l) =>
            l.id.toLowerCase().includes(q) ||
            l.studentName.toLowerCase().includes(q) ||
            l.destination.toLowerCase().includes(q)
        );
      }
      return items;
    }

    let items = hmsStore.state.leaves.map((l) => {
      const student = hmsStore.state.students.find((s) => s.id === l.studentId);
      const guardian = student ? hmsStore.state.guardians.find((g) => g.id === student.guardianId) : null;
      return {
        ...l,
        studentName: student?.name || '—',
        admissionNo: student?.admissionNo || '—',
        isMinor: student ? isMinor(student.dob) : true,
        guardianName: guardian?.name || '—',
        guardianPhone: guardian?.phone || '—',
      };
    });

    if (currentUser?.role === 'STUDENT') items = items.filter((l) => l.studentId === currentUser.studentId);
    else if (currentUser?.role === 'GUARDIAN') items = items.filter((l) => (currentUser.wardStudentIds || []).includes(l.studentId));
    else if (currentUser?.role === 'WARDEN') items = items.filter((l) => (currentUser.assignedBuildings || []).includes(l.buildingId));

    if (status && status !== 'ALL') items = items.filter((l) => l.status === status);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (l) =>
          l.id.toLowerCase().includes(q) ||
          l.studentName.toLowerCase().includes(q) ||
          l.destination.toLowerCase().includes(q)
      );
    }
    return withDelay(items);
  },

  async applyLeave(payload, actorName) {
    const dateErr = validateLeaveDates(payload.fromAt, payload.expectedReturnAt, payload.isEmergencyException);
    if (dateErr) throw new Error(dateErr);

    if (!USE_MOCKS) {
      const data = await apiRequest('/leave-applications', { method: 'POST', body: payload });
      return data.leave;
    }

    const student = hmsStore.state.students.find((s) => s.id === payload.studentId);
    if (!student) throw new Error('Student record not found.');
    const minor = isMinor(student.dob);

    const id = `LVE-${200 + hmsStore.state.leaves.length + 1}`;
    const newLeave = {
      id,
      hostelId: 'H1',
      buildingId: student.buildingId || 'B1',
      studentId: student.id,
      type: payload.type,
      fromAt: new Date(payload.fromAt).toISOString(),
      expectedReturnAt: new Date(payload.expectedReturnAt).toISOString(),
      destination: payload.destination.trim(),
      reason: payload.reason.trim(),
      accompanyingPerson: payload.accompanyingPerson.trim(),
      isEmergencyException: Boolean(payload.isEmergencyException),
      status: minor ? 'Guardian Pending' : 'Warden Pending',
      guardianApproval: { approved: null, method: null, phoneCalled: null, calledAt: null, notes: '', by: null },
      wardenDecision: null,
      exitedAt: null,
      returnedAt: null,
      createdAt: new Date().toISOString(),
    };

    hmsStore.state.leaves.unshift(newLeave);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'LEAVE_APPLIED',
      module: 'Leave',
      recordId: id,
      summary: `${student.name} applied for ${newLeave.type} (${newLeave.status})`,
    });
    hmsStore.emit();
    return withDelay(newLeave);
  },

  async recordGuardianDecision(leaveId, { approve, method, phoneCalled, notes, _mongoId }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/leave-applications/${_mongoId || leaveId}/guardian-decision`, {
        method: 'PATCH',
        body: { approve, method, phoneCalled, notes },
      });
      return data.leave;
    }

    const leave = hmsStore.state.leaves.find((l) => l.id === leaveId);
    if (!leave) throw new Error('Leave request not found.');
    if (leave.status !== 'Guardian Pending') throw new Error('Leave is not awaiting guardian approval.');
    leave.guardianApproval = {
      approved: approve,
      method: method || 'Guardian Portal (Demo)',
      phoneCalled: phoneCalled || null,
      calledAt: new Date().toISOString(),
      notes: notes || '',
      by: actorName,
    };
    leave.status = approve ? 'Warden Pending' : 'Rejected';
    hmsStore.appendAudit({
      actor: actorName,
      action: approve ? 'LEAVE_GUARDIAN_APPROVED' : 'LEAVE_GUARDIAN_REJECTED',
      module: 'Leave',
      recordId: leaveId,
      summary: `Guardian decision for ${leaveId}: ${approve ? 'Approved' : 'Rejected'} (${leave.guardianApproval.method})`,
    });
    hmsStore.emit();
    return withDelay(leave);
  },

  async recordWardenDecision(leaveId, { approve, notes, _mongoId }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/leave-applications/${_mongoId || leaveId}/warden-decision`, {
        method: 'PATCH',
        body: { approve, notes },
      });
      return data.leave;
    }

    const leave = hmsStore.state.leaves.find((l) => l.id === leaveId);
    if (!leave) throw new Error('Leave request not found.');
    const student = hmsStore.state.students.find((s) => s.id === leave.studentId);
    if (approve && student && isMinor(student.dob) && !leave.guardianApproval?.approved) {
      throw new Error('Minor leave requires Guardian Approval before Warden approval.');
    }
    if (!approve && (!notes || !notes.trim())) throw new Error('Please provide a reason for rejection.');
    leave.wardenDecision = { approved: approve, by: actorName, at: new Date().toISOString(), notes: notes || '' };
    leave.status = approve ? 'Approved' : 'Rejected';
    hmsStore.appendAudit({
      actor: actorName,
      action: approve ? 'LEAVE_WARDEN_APPROVED' : 'LEAVE_WARDEN_REJECTED',
      module: 'Leave',
      recordId: leaveId,
      summary: `Warden ${approve ? 'approved' : 'rejected'} leave ${leaveId}`,
    });
    hmsStore.emit();
    return withDelay(leave);
  },

  async markExit(leaveId, actorName, mongoId) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/leave-applications/${mongoId || leaveId}/exit`, { method: 'POST', body: {} });
      return data.leave;
    }

    const leave = hmsStore.state.leaves.find((l) => l.id === leaveId);
    if (!leave || leave.status !== 'Approved') throw new Error('Only Approved leave requests can be marked Exited.');
    leave.status = 'Exited';
    leave.exitedAt = new Date().toISOString();
    hmsStore.appendAudit({ actor: actorName, action: 'LEAVE_EXITED', module: 'Leave', recordId: leaveId, summary: `Recorded hostel exit for leave ${leaveId}` });
    hmsStore.emit();
    return withDelay(leave);
  },

  async markReturn(leaveId, actorName, mongoId) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/leave-applications/${mongoId || leaveId}/return`, { method: 'POST', body: {} });
      return data.leave;
    }

    const leave = hmsStore.state.leaves.find((l) => l.id === leaveId);
    if (!leave || !['Exited', 'Overdue'].includes(leave.status)) {
      throw new Error('Only Exited or Overdue leave requests can be marked Returned.');
    }
    leave.status = 'Returned';
    leave.returnedAt = new Date().toISOString();
    hmsStore.appendAudit({ actor: actorName, action: 'LEAVE_RETURNED', module: 'Leave', recordId: leaveId, summary: `Recorded hostel return for leave ${leaveId}` });
    hmsStore.emit();
    return withDelay(leave);
  },
};

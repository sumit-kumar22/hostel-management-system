import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

export const adminService = {
  async listStaff() {
    if (!USE_MOCKS) {
      const data = await apiRequest('/staff');
      return (data.staff || []).map((s) => ({ ...s, id: s._id }));
    }
    return withDelay([...hmsStore.state.staff]);
  },

  async createStaff(payload, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/staff', { method: 'POST', body: payload });
      return data.staff;
    }
    const staff = {
      id: hmsStore.nextId('STF'),
      hostelId: 'H1',
      userId: null,
      name: payload.name.trim(),
      role: payload.role,
      phone: payload.phone.trim(),
      email: payload.email.trim(),
      assignedBuildings: payload.assignedBuildings || ['B1'],
      dutyShift: payload.dutyShift || 'General (09:00–18:00)',
      active: true,
      handoverTo: null,
    };
    hmsStore.state.staff.unshift(staff);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'STAFF_ADDED',
      module: 'Staff',
      recordId: staff.id,
      summary: `Added staff member ${staff.name} (${staff.role})`,
    });
    hmsStore.emit();
    return withDelay(staff);
  },

  async deactivateStaff(staffId, { handoverTo }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/staff/${staffId}/deactivate`, {
        method: 'PATCH',
        body: { handoverTo },
      });
      return data.staff;
    }
    const member = hmsStore.state.staff.find((s) => s.id === staffId);
    if (!member) throw new Error('Staff record not found.');
    if (!handoverTo || !handoverTo.trim()) throw new Error('Handover assignee is required when deactivating staff.');
    member.active = false;
    member.handoverTo = handoverTo.trim();
    hmsStore.appendAudit({
      actor: actorName,
      action: 'STAFF_DEACTIVATED',
      module: 'Staff',
      recordId: staffId,
      summary: `Deactivated ${member.name}; handover assigned to ${member.handoverTo}`,
    });
    hmsStore.emit();
    return withDelay(member);
  },

  async listAuditLogs({ module = 'ALL', search = '' } = {}) {
    if (!USE_MOCKS) {
      const qs = module && module !== 'ALL' ? `?module=${encodeURIComponent(module)}` : '';
      const data = await apiRequest(`/audit-logs${qs}`);
      let logs = (data.logs || []).map((l) => ({ ...l, id: l._id }));
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        logs = logs.filter(
          (l) =>
            l.actor.toLowerCase().includes(q) ||
            l.action.toLowerCase().includes(q) ||
            l.summary.toLowerCase().includes(q)
        );
      }
      return logs;
    }

    let logs = [...hmsStore.state.auditLogs];
    if (module !== 'ALL') logs = logs.filter((l) => l.module === module);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      logs = logs.filter(
        (l) =>
          l.actor.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q)
      );
    }
    return withDelay(logs);
  },

  async submitSupportRequest(payload, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/support', { method: 'POST', body: payload });
      return data.supportRequest;
    }
    const req = {
      id: hmsStore.nextId('SUP'),
      ...payload,
      submittedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    hmsStore.state.supportRequests.unshift(req);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'SUPPORT_REQUEST_CREATED',
      module: 'Help',
      recordId: req.id,
      summary: `Submitted support request: ${payload.subject}`,
    });
    hmsStore.emit();
    return withDelay(req);
  },

  async logReportExport(reportName, actorName) {
    if (!USE_MOCKS) return;
    hmsStore.appendAudit({
      actor: actorName,
      action: 'REPORT_EXPORTED',
      module: 'Reports',
      recordId: reportName,
      summary: `Exported CSV report: ${reportName}`,
    });
    hmsStore.emit();
  },
};

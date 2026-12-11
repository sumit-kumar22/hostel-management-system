import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

export const COMPLAINT_TRANSITIONS = {
  Submitted: ['Under Review'],
  'Under Review': ['Assigned', 'Closed'],
  Assigned: ['In Progress'],
  'In Progress': ['Waiting for Student', 'Resolved'],
  'Waiting for Student': ['In Progress', 'Closed'],
  Resolved: ['Closed', 'Reopened'],
  Reopened: ['Assigned'],
  Closed: [],
};

export const SLA_INFO = {
  Emergency: 'First response: 15 min | Target: Same day',
  High: 'First response: 4 hrs | Target: 24 hrs',
  Medium: 'First response: 24 hrs | Target: 72 hrs',
  Low: 'First response: 48 hrs | Target: 7 days',
};

export const complaintService = {
  async listComplaints({ currentUser, status = 'ALL', priority = 'ALL', search = '' } = {}) {
    if (!USE_MOCKS) {
      const qs = new URLSearchParams();
      if (status && status !== 'ALL') qs.set('status', status);
      if (priority && priority !== 'ALL') qs.set('priority', priority);
      const data = await apiRequest(`/complaints?${qs.toString()}`);
      let complaints = (data.complaints || []).map((c) => ({
        ...c,
        id: c.ticketNumber || c._id,
        _mongoId: c._id,
        slaLabel: SLA_INFO[c.priority] || '',
      }));
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        complaints = complaints.filter(
          (c) =>
            c.id.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q) ||
            c.location.toLowerCase().includes(q)
        );
      }
      return {
        complaints,
        maintenanceTasks: (data.maintenanceTasks || []).map((t) => ({ ...t, id: t._id })),
      };
    }

    let items = hmsStore.state.complaints.map((c) => {
      const student = hmsStore.state.students.find((s) => s.id === c.studentId);
      const copy = {
        ...c,
        studentName: student?.name || '—',
        allowedNext: COMPLAINT_TRANSITIONS[c.status] || [],
        slaLabel: SLA_INFO[c.priority] || '',
      };
      if (currentUser?.role === 'STUDENT' || currentUser?.role === 'GUARDIAN') {
        delete copy.internalNotes;
      }
      return copy;
    });

    if (currentUser?.role === 'STUDENT') items = items.filter((c) => c.studentId === currentUser.studentId);
    else if (currentUser?.role === 'GUARDIAN') items = items.filter((c) => (currentUser.wardStudentIds || []).includes(c.studentId));
    else if (currentUser?.role === 'WARDEN') items = items.filter((c) => (currentUser.assignedBuildings || []).includes(c.buildingId));
    else if (currentUser?.role === 'MAINTENANCE') items = items.filter((c) => c.assignedTo === currentUser.name || c.status === 'Assigned');

    if (status && status !== 'ALL') items = items.filter((c) => c.status === status);
    if (priority && priority !== 'ALL') items = items.filter((c) => c.priority === priority);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.id.toLowerCase().includes(q) ||
          c.title.toLowerCase().includes(q) ||
          c.location.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q)
      );
    }
    return withDelay({ complaints: items, maintenanceTasks: hmsStore.state.maintenanceTasks });
  },

  async createComplaint({ studentId, category, title, description, location, priority }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/complaints', {
        method: 'POST',
        body: { studentId, category, title, description, location, priority },
      });
      return data.complaint;
    }

    const student = hmsStore.state.students.find((s) => s.id === studentId);
    const id = `CMP-${100 + hmsStore.state.complaints.length + 1}`;
    const newItem = {
      id,
      hostelId: 'H1',
      buildingId: student?.buildingId || 'B1',
      studentId,
      category,
      title: title.trim(),
      description: description.trim(),
      location: location.trim(),
      priority,
      status: 'Submitted',
      assignedTo: null,
      createdAt: new Date().toISOString(),
      dueAt: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
      internalNotes: '',
      history: [{ status: 'Submitted', by: actorName, at: new Date().toISOString(), note: 'Complaint raised' }],
    };
    hmsStore.state.complaints.unshift(newItem);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'COMPLAINT_CREATED',
      module: 'Complaints',
      recordId: id,
      summary: `Raised ${priority} complaint ${id}: ${title}`,
    });
    hmsStore.emit();
    return withDelay(newItem);
  },

  async transitionStatus(complaintId, { nextStatus, assignedTo, note, internalNote, _mongoId }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/complaints/${_mongoId || complaintId}/status`, {
        method: 'PATCH',
        body: { nextStatus, assignedTo, note, internalNote },
      });
      return data.complaint;
    }

    const item = hmsStore.state.complaints.find((c) => c.id === complaintId);
    if (!item) throw new Error('Complaint not found.');
    const allowed = COMPLAINT_TRANSITIONS[item.status] || [];
    if (!allowed.includes(nextStatus)) throw new Error(`Invalid transition from ${item.status} to ${nextStatus}.`);
    if (item.status === 'Under Review' && nextStatus === 'Closed' && (!note || !note.trim())) {
      throw new Error('Closing an invalid or duplicate ticket requires a reason.');
    }
    if (nextStatus === 'Assigned' && !assignedTo && !item.assignedTo) {
      throw new Error('Please assign a maintenance staff member.');
    }

    item.status = nextStatus;
    if (assignedTo) item.assignedTo = assignedTo;
    if (internalNote !== undefined) item.internalNotes = internalNote;
    item.history.push({ status: nextStatus, by: actorName, at: new Date().toISOString(), note: note || `Moved to ${nextStatus}` });

    hmsStore.appendAudit({
      actor: actorName,
      action: 'COMPLAINT_STATUS_CHANGED',
      module: 'Complaints',
      recordId: complaintId,
      summary: `Moved complaint ${complaintId} to ${nextStatus}`,
    });
    hmsStore.emit();
    return withDelay(item);
  },

  async addMaintenanceTask({ title, location, scheduledDate, assignedTo, notes }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/complaints/maintenance-tasks', {
        method: 'POST',
        body: { title, location, scheduledDate, assignedTo, notes },
      });
      return data.task;
    }

    const task = {
      id: hmsStore.nextId('MNT'),
      hostelId: 'H1',
      type: 'Planned Maintenance',
      title: title.trim(),
      location: location.trim(),
      scheduledDate,
      assignedTo: assignedTo || 'Suresh Yadav',
      status: 'Assigned',
      notes: notes || '',
    };
    hmsStore.state.maintenanceTasks.unshift(task);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'MAINTENANCE_SCHEDULED',
      module: 'Maintenance',
      recordId: task.id,
      summary: `Scheduled maintenance: ${task.title}`,
    });
    hmsStore.emit();
    return withDelay(task);
  },
};

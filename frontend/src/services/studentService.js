import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';
import { isMinor } from '../utils/formatters';

export const studentService = {
  async listStudents({ search = '', status = 'ALL', buildingId = 'ALL', academicYear, currentUser } = {}) {
    if (!USE_MOCKS) {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (status && status !== 'ALL') qs.set('status', status);
      if (buildingId && buildingId !== 'ALL') qs.set('buildingId', buildingId);
      if (academicYear) qs.set('academicYear', academicYear);
      const data = await apiRequest(`/students?${qs.toString()}`);
      return data.students.map((s) => ({ ...s, id: s._id || s.id }));
    }

    let items = hmsStore.state.students.map((s) => {
      const guardian = hmsStore.state.guardians.find((g) => g.id === s.guardianId);
      const allocation = hmsStore.state.allocations.find(
        (a) => a.studentId === s.id && a.status === 'Active'
      );
      const room = allocation ? hmsStore.state.rooms.find((r) => r.id === allocation.roomId) : null;
      const bed = allocation ? hmsStore.state.beds.find((b) => b.id === allocation.bedId) : null;
      return {
        ...s,
        guardianName: guardian?.name || '—',
        guardianPhone: guardian?.phone || '—',
        roomCode: room?.code || 'Unallocated',
        bedCode: bed?.code || '—',
        isMinor: isMinor(s.dob),
      };
    });

    if (currentUser?.role === 'STUDENT') {
      items = items.filter((s) => s.id === currentUser.studentId);
    } else if (currentUser?.role === 'GUARDIAN') {
      items = items.filter((s) => (currentUser.wardStudentIds || []).includes(s.id));
    } else if (currentUser?.role === 'WARDEN') {
      items = items.filter((s) => (currentUser.assignedBuildings || []).includes(s.buildingId));
    }

    if (academicYear) items = items.filter((s) => s.academicYear === academicYear);
    if (status && status !== 'ALL') items = items.filter((s) => s.status === status);
    if (buildingId && buildingId !== 'ALL') items = items.filter((s) => s.buildingId === buildingId);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.admissionNo.toLowerCase().includes(q) ||
          s.classCourse.toLowerCase().includes(q) ||
          s.roomCode.toLowerCase().includes(q)
      );
    }
    return withDelay(items);
  },

  async createAdmission(payload, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/admissions', { method: 'POST', body: payload });
      return { ...data.student, id: data.student._id };
    }

    const duplicate = hmsStore.state.students.some(
      (s) => s.admissionNo.toLowerCase() === payload.admissionNo.trim().toLowerCase()
    );
    if (duplicate) throw new Error(`Admission number ${payload.admissionNo} already exists.`);

    const guardianId = hmsStore.nextId('GRD');
    const studentId = hmsStore.nextId('STU');

    hmsStore.state.guardians.push({
      id: guardianId,
      hostelId: 'H1',
      name: payload.guardianName,
      relationship: payload.guardianRelationship,
      phone: payload.guardianPhone,
      email: payload.guardianEmail || '',
      address: payload.address,
      studentIds: [studentId],
    });

    const minor = isMinor(payload.dob);
    const newStudent = {
      id: studentId,
      hostelId: 'H1',
      admissionNo: payload.admissionNo.trim().toUpperCase(),
      name: payload.name.trim(),
      dob: payload.dob,
      genderCategory: payload.genderCategory,
      phone: payload.phone,
      email: payload.email,
      address: payload.address,
      guardianId,
      emergencyContact: `${payload.guardianPhone} (${payload.guardianName})`,
      classCourse: payload.classCourse,
      academicYear: payload.academicYear,
      admissionDate: new Date().toISOString().slice(0, 10),
      status: payload.submitNow ? 'Submitted' : 'Draft',
      buildingId: payload.genderCategory === 'Girls' ? 'B2' : 'B1',
      maskedIdProof: payload.maskedIdProof || 'XXXX-XXXX-0000',
      documentsVerified: false,
      guardianConsentId: null,
      consentStatus: minor ? 'Pending' : 'Not Required (18+)',
      reviewNotes: '',
    };

    hmsStore.state.students.unshift(newStudent);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'ADMISSION_CREATED',
      module: 'Admissions',
      recordId: studentId,
      summary: `Created admission ${newStudent.admissionNo} for ${newStudent.name}`,
    });
    hmsStore.emit();
    return withDelay(newStudent);
  },

  async updateAdmissionStatus(studentId, nextStatus, { notes = '', actorName }) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/admissions/${studentId}/status`, {
        method: 'PATCH',
        body: { status: nextStatus, notes },
      });
      return data.student;
    }

    const student = hmsStore.state.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student record not found.');
    if (nextStatus === 'Active' && isMinor(student.dob) && student.consentStatus !== 'Verified') {
      throw new Error(
        'DPDP Compliance Block: Minor (under 18) cannot be activated without recorded verifiable guardian consent.'
      );
    }
    if (nextStatus === 'Active' && !student.documentsVerified) {
      throw new Error('Documents must be verified before activating student.');
    }
    student.status = nextStatus;
    if (notes) student.reviewNotes = notes;
    hmsStore.appendAudit({
      actor: actorName,
      action: 'ADMISSION_STATUS_UPDATED',
      module: 'Admissions',
      recordId: studentId,
      summary: `Updated ${student.name} (${student.admissionNo}) status to ${nextStatus}`,
    });
    hmsStore.emit();
    return withDelay(student);
  },

  async verifyDocuments(studentId, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/admissions/${studentId}/verify-documents`, {
        method: 'POST',
        body: {},
      });
      return data.student;
    }

    const student = hmsStore.state.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student record not found.');
    student.documentsVerified = true;
    hmsStore.state.documents.forEach((d) => {
      if (d.studentId === studentId) {
        d.status = 'Verified';
        d.reviewer = actorName;
      }
    });
    hmsStore.appendAudit({
      actor: actorName,
      action: 'DOCUMENTS_VERIFIED',
      module: 'Documents',
      recordId: studentId,
      summary: `Verified admission documents for ${student.name}`,
    });
    hmsStore.emit();
    return withDelay(student);
  },

  async recordGuardianConsent(studentId, { method, actorName }) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/consents', {
        method: 'POST',
        body: { studentId, method },
      });
      return data.consent;
    }

    const student = hmsStore.state.students.find((s) => s.id === studentId);
    if (!student) throw new Error('Student not found.');
    const consentId = hmsStore.nextId('CON');
    const consent = {
      id: consentId,
      hostelId: 'H1',
      studentId,
      guardianId: student.guardianId,
      purpose: 'Hostel residence, DPDP child data processing, and emergency medical care',
      status: 'Verified',
      verificationMethod: method || 'Signed Form + Guardian Portal',
      recordedAt: new Date().toISOString(),
      verifiedBy: actorName,
    };
    hmsStore.state.consents.push(consent);
    student.guardianConsentId = consentId;
    student.consentStatus = 'Verified';
    hmsStore.appendAudit({
      actor: actorName,
      action: 'GUARDIAN_CONSENT_RECORDED',
      module: 'Consents',
      recordId: consentId,
      summary: `Recorded verifiable guardian consent for ${student.name}`,
    });
    hmsStore.emit();
    return withDelay(consent);
  },

  async listConsentsForGuardian(wardStudentIds = []) {
    if (!USE_MOCKS) {
      const data = await apiRequest('/students');
      return (data.students || []).map((s) => ({
        student: { ...s, id: s._id },
        consent: s.consentStatus === 'Verified' ? { purpose: 'DPDP child data & hostel residence consent', status: 'Verified' } : null,
      }));
    }

    const list = hmsStore.state.students
      .filter((s) => wardStudentIds.includes(s.id))
      .map((s) => ({
        student: s,
        consent: hmsStore.state.consents.find((c) => c.studentId === s.id) || null,
      }));
    return withDelay(list);
  },
};

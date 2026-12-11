import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileCheck2, Plus, ShieldCheck } from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { studentService } from '../../services/studentService';
import { isMinor } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';
import { isValidEmail, isValidIndianPhone } from '../../utils/validators';

const ADMISSION_DRAFT_KEY = 'hms_draft_admission_v1';

const DEFAULT_ADMISSION_FORM = {
  admissionNo: '',
  name: '',
  dob: '2011-06-15',
  genderCategory: 'Boys',
  phone: '',
  email: '',
  classCourse: 'Class X',
  address: '',
  guardianName: '',
  guardianRelationship: 'Father',
  guardianPhone: '',
  guardianEmail: '',
  maskedIdProof: '',
  submitNow: true,
};

function readAdmissionDraft() {
  if (typeof window === 'undefined' || !window.sessionStorage) return null;
  try {
    const raw = window.sessionStorage.getItem(ADMISSION_DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AdmissionsPage() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const initialDraft = readAdmissionDraft();

  const [students, setStudents] = useState([]);
  const [consents, setConsents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(Boolean(initialDraft?.open));
  const [confirmAction, setConfirmAction] = useState(null);
  const [confirmError, setConfirmError] = useState('');
  const [reviewModal, setReviewModal] = useState(null);
  const [reviewNotes, setReviewNotes] = useState('');

  const [form, setForm] = useState(
    initialDraft?.form ? { ...DEFAULT_ADMISSION_FORM, ...initialDraft.form } : DEFAULT_ADMISSION_FORM
  );
  const [formErrors, setFormErrors] = useState({});

  useEffect(() => {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    try {
      if (createOpen) {
        window.sessionStorage.setItem(ADMISSION_DRAFT_KEY, JSON.stringify({ open: true, form }));
      } else {
        window.sessionStorage.removeItem(ADMISSION_DRAFT_KEY);
      }
    } catch {
      // Ignore storage write errors cleanly
    }
  }, [createOpen, form]);

  const isGuardian = user?.role === ROLES.GUARDIAN;
  const isAdmin = [ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role);

  useEffect(() => {
    let active = true;
    setLoading(true);
    if (isGuardian) {
      studentService.listConsentsForGuardian(user.wardStudentIds || []).then((list) => {
        if (!active) return;
        setConsents(list);
        setLoading(false);
      });
    } else {
      studentService.listStudents({ academicYear, currentUser: user }).then((list) => {
        if (!active) return;
        setStudents(list);
        setLoading(false);
      });
    }
    return () => {
      active = false;
    };
  }, [academicYear, user, version, isGuardian]);

  const validateForm = () => {
    const errs = {};
    if (!form.admissionNo.trim()) errs.admissionNo = 'Admission number is required.';
    if (!form.name.trim()) errs.name = 'Student full name is required.';
    if (!form.dob) errs.dob = 'Date of birth is required.';
    if (!isValidIndianPhone(form.phone)) errs.phone = 'Enter a valid 10-digit Indian mobile number.';
    if (form.email && !isValidEmail(form.email)) errs.email = 'Enter a valid email address.';
    if (!form.guardianName.trim()) errs.guardianName = 'Guardian name is required.';
    if (!isValidIndianPhone(form.guardianPhone)) errs.guardianPhone = 'Valid guardian phone is required.';
    if (!form.address.trim()) errs.address = 'Permanent address is required.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    try {
      await studentService.createAdmission({ ...form, academicYear }, user.name);
      addToast('Admission application saved.', 'success');
      setForm(DEFAULT_ADMISSION_FORM);
      setFormErrors({});
      setCreateOpen(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleCloseCreate = () => {
    setCreateOpen(false);
    setForm(DEFAULT_ADMISSION_FORM);
    setFormErrors({});
  };

  const handleStatusChange = async (studentId, nextStatus, notes = '') => {
    setConfirmError('');
    try {
      await studentService.updateAdmissionStatus(studentId, nextStatus, {
        notes,
        actorName: user.name,
      });
      addToast(`Application moved to ${nextStatus}.`, 'success');
      setConfirmAction(null);
      setReviewModal(null);
      setReviewNotes('');
    } catch (err) {
      setConfirmError(err.message);
      addToast(err.message, 'error');
    }
  };

  const handleVerifyDocs = async (studentId) => {
    try {
      await studentService.verifyDocuments(studentId, user.name);
      addToast('Admission documents marked verified.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRecordConsent = async (studentId, method) => {
    try {
      await studentService.recordGuardianConsent(studentId, { method, actorName: user.name });
      addToast('Verifiable guardian consent recorded.', 'success');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  if (isGuardian) {
    return (
      <div>
        <div className="page-header">
          <div>
            <h1 className="page-title">DPDP Parental / Guardian Consents</h1>
            <p className="page-description">
              Under-18 residents require verifiable parental consent before hostel activation and data processing.
            </p>
          </div>
        </div>
        <DataStateWrapper loading={loading} empty={consents.length === 0}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {consents.map(({ student, consent }) => (
              <div key={student.id} className="card">
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <h2 className="card-title">{student.name} ({student.admissionNo})</h2>
                    <p style={{ margin: '4px 0', fontSize: 13, color: 'var(--text-secondary)' }}>
                      {consent ? consent.purpose : 'Consent for hostel residence, DPDP child data processing, and emergency care.'}
                    </p>
                  </div>
                  <StatusBadge status={consent ? 'Verified' : 'Pending'} label={consent ? 'Consent Verified' : 'Consent Pending'} />
                </div>
                {!consent && (
                  <div style={{ marginTop: 12 }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleRecordConsent(student.id, 'Guardian Portal Sign-Off (Demo)')}
                    >
                      <ShieldCheck size={15} aria-hidden="true" />
                      Grant Verifiable Consent (Demo)
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </DataStateWrapper>
      </div>
    );
  }

  const columns = [
    { key: 'admissionNo', label: 'Admission No', sortable: true, render: (r) => <strong>{r.admissionNo}</strong> },
    {
      key: 'name',
      label: 'Applicant',
      sortable: true,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {r.classCourse} · {r.genderCategory} {isMinor(r.dob) ? '· Under 18' : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'documentsVerified',
      label: 'Documents',
      sortable: true,
      render: (r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <StatusBadge status={r.documentsVerified ? 'Verified' : 'Pending'} label={r.documentsVerified ? 'Verified' : 'Unverified'} />
          {isAdmin && !r.documentsVerified && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleVerifyDocs(r.id)}>
              Verify
            </button>
          )}
        </div>
      ),
    },
    {
      key: 'consentStatus',
      label: 'Guardian Consent',
      sortable: true,
      render: (r) => (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <StatusBadge
            status={r.consentStatus === 'Verified' || r.consentStatus.startsWith('Not Required') ? 'Verified' : 'Pending'}
            label={r.consentStatus}
          />
          {isAdmin && r.consentStatus === 'Pending' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => handleRecordConsent(r.id, 'Signed Form Verified by Admin')}
            >
              Record
            </button>
          )}
        </div>
      ),
    },
    { key: 'status', label: 'Stage', sortable: true, render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Workflow Actions',
      render: (r) =>
        isAdmin ? (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['Submitted', 'Correction Requested', 'Draft'].includes(r.status) && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => handleStatusChange(r.id, 'Approved')}
                >
                  Approve
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setReviewModal(r)}
                >
                  Review
                </button>
              </>
            )}
            {r.status === 'Approved' && (
              <button
                type="button"
                className="btn btn-accent btn-sm"
                onClick={() => {
                  setConfirmError('');
                  setConfirmAction({
                    student: r,
                    nextStatus: 'Active',
                    title: 'Activate Student Account',
                    message: `Activate ${r.name}? Minor accounts require verified guardian consent and verified documents.`,
                  });
                }}
              >
                Activate
              </button>
            )}
          </div>
        ) : (
          <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>Read-only</span>
        ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Admissions & Onboarding</h1>
          <p className="page-description">
            Verify documents, record DPDP minor guardian consent, and approve residents for bed allocation.
          </p>
        </div>
        {isAdmin && (
          <button type="button" className="btn btn-primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} aria-hidden="true" />
            New Admission
          </button>
        )}
      </div>

      <DataStateWrapper loading={loading} empty={students.length === 0}>
        <ResponsiveTable
          columns={columns}
          rows={students}
          renderMobileHeader={(r) => `${r.name} (${r.admissionNo})`}
        />
      </DataStateWrapper>

      {/* New Admission Modal */}
      <Modal
        open={createOpen}
        title="New Student Admission"
        size="lg"
        onClose={handleCloseCreate}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={handleCloseCreate}>
              Cancel
            </button>
            <button type="submit" form="admission-form" className="btn btn-primary">
              Save Admission
            </button>
          </>
        }
      >
        <form id="admission-form" onSubmit={handleCreate} className="form-grid" noValidate>
          <FormField label="Admission Number" htmlFor="adm-no" required error={formErrors.admissionNo}>
            <input
              id="adm-no"
              className="form-control"
              placeholder="e.g. ADM-2026-009"
              value={form.admissionNo}
              onChange={(e) => setForm({ ...form, admissionNo: e.target.value })}
            />
          </FormField>
          <FormField label="Student Full Name" htmlFor="adm-name" required error={formErrors.name}>
            <input
              id="adm-name"
              className="form-control"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </FormField>
          <FormField label="Date of Birth" htmlFor="adm-dob" required error={formErrors.dob} hint={isMinor(form.dob) ? 'Minor (<18): Guardian consent required before activation' : 'Adult (18+)'}>
            <input
              id="adm-dob"
              type="date"
              className="form-control"
              value={form.dob}
              onChange={(e) => setForm({ ...form, dob: e.target.value })}
            />
          </FormField>
          <FormField label="Hostel Wing / Category" htmlFor="adm-cat" required>
            <select
              id="adm-cat"
              className="form-control"
              value={form.genderCategory}
              onChange={(e) => setForm({ ...form, genderCategory: e.target.value })}
            >
              <option value="Boys">Boys (Block A)</option>
              <option value="Girls">Girls (Block B)</option>
            </select>
          </FormField>
          <FormField label="Student Phone" htmlFor="adm-phone" required error={formErrors.phone}>
            <input
              id="adm-phone"
              className="form-control"
              placeholder="+91 98201 00000"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </FormField>
          <FormField label="Student Email" htmlFor="adm-email" error={formErrors.email}>
            <input
              id="adm-email"
              type="email"
              className="form-control"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </FormField>
          <FormField label="Class / Course" htmlFor="adm-class" required>
            <input
              id="adm-class"
              className="form-control"
              value={form.classCourse}
              onChange={(e) => setForm({ ...form, classCourse: e.target.value })}
            />
          </FormField>
          <FormField label="Masked ID Proof (last 4 digits only)" htmlFor="adm-id" hint="Never store full Aadhaar number.">
            <input
              id="adm-id"
              className="form-control"
              placeholder="XXXX-XXXX-1234"
              value={form.maskedIdProof}
              onChange={(e) => setForm({ ...form, maskedIdProof: e.target.value })}
            />
          </FormField>
          <FormField label="Guardian Name" htmlFor="adm-gname" required error={formErrors.guardianName}>
            <input
              id="adm-gname"
              className="form-control"
              value={form.guardianName}
              onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
            />
          </FormField>
          <FormField label="Guardian Phone" htmlFor="adm-gphone" required error={formErrors.guardianPhone}>
            <input
              id="adm-gphone"
              className="form-control"
              placeholder="+91 98201 00001"
              value={form.guardianPhone}
              onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
            />
          </FormField>
          <FormField label="Permanent Address" htmlFor="adm-addr" required fullWidth error={formErrors.address}>
            <textarea
              id="adm-addr"
              className="form-control"
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </FormField>
        </form>
      </Modal>

      {/* Review / Correction / Reject Modal */}
      <Modal
        open={Boolean(reviewModal)}
        title={`Review Admission: ${reviewModal?.name || ''}`}
        onClose={() => setReviewModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReviewModal(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => handleStatusChange(reviewModal.id, 'Rejected', reviewNotes || 'Rejected by admin')}
            >
              Reject
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleStatusChange(reviewModal.id, 'Correction Requested', reviewNotes || 'Correction requested')}
            >
              Request Correction
            </button>
          </>
        }
      >
        <FormField label="Review / Correction Notes" htmlFor="rev-notes" required>
          <textarea
            id="rev-notes"
            className="form-control"
            rows={3}
            placeholder="Specify missing signature, unclear ID proof, or rejection reason..."
            value={reviewNotes}
            onChange={(e) => setReviewNotes(e.target.value)}
          />
        </FormField>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={confirmAction?.title}
        message={confirmAction?.message}
        error={confirmError}
        confirmLabel="Confirm Activation"
        onCancel={() => {
          setConfirmError('');
          setConfirmAction(null);
        }}
        onConfirm={() => handleStatusChange(confirmAction.student.id, confirmAction.nextStatus)}
      />
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { hmsStore } from '../../services/hmsStore';
import { formatDateIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';
import { validateFileUpload } from '../../utils/validators';

export function DocumentsPage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [docs, setDocs] = useState([]);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [docType, setDocType] = useState('Identity Proof (Masked)');
  const [studentId, setStudentId] = useState(user?.studentId || 'STU-1');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    let items = hmsStore.state.documents.map((d) => {
      const st = hmsStore.state.students.find((s) => s.id === d.studentId);
      return { ...d, studentName: st?.name || '—', admissionNo: st?.admissionNo || '—' };
    });
    if (user?.role === ROLES.STUDENT) {
      items = items.filter((d) => d.studentId === user.studentId);
    } else if (user?.role === ROLES.GUARDIAN) {
      items = items.filter((d) => (user.wardStudentIds || []).includes(d.studentId));
    }
    setDocs(items);
  }, [user, version]);

  const handleUpload = (e) => {
    e.preventDefault();
    const err = validateFileUpload(selectedFile);
    if (err) {
      setFileError(err);
      return;
    }
    setFileError('');
    const id = hmsStore.nextId('DOC');
    hmsStore.state.documents.unshift({
      id,
      studentId,
      type: docType,
      fileName: selectedFile.name,
      uploadedBy: user.name,
      uploadedAt: new Date().toISOString(),
      status: 'Submitted',
      reviewer: null,
      retentionUntil: '2030-05-31',
    });
    hmsStore.appendAudit({
      actor: user.name,
      action: 'DOCUMENT_UPLOADED',
      module: 'Documents',
      recordId: id,
      summary: `Uploaded ${docType}: ${selectedFile.name}`,
    });
    hmsStore.emit();
    addToast('Document uploaded to private demo storage.', 'success');
    setUploadOpen(false);
    setSelectedFile(null);
  };

  const handleVerify = (doc) => {
    const target = hmsStore.state.documents.find((d) => d.id === doc.id);
    if (target) {
      target.status = 'Verified';
      target.reviewer = user.name;
      hmsStore.appendAudit({
        actor: user.name,
        action: 'DOCUMENT_VERIFIED',
        module: 'Documents',
        recordId: doc.id,
        summary: `Verified document ${doc.fileName}`,
      });
      hmsStore.emit();
      addToast('Document verified.', 'success');
    }
  };

  const columns = [
    { key: 'type', label: 'Document Type', render: (r) => <strong>{r.type}</strong> },
    {
      key: 'studentName',
      label: 'Student',
      render: (r) => `${r.studentName} (${r.admissionNo})`,
    },
    {
      key: 'fileName',
      label: 'File',
      render: (r) => (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <FileText size={14} aria-hidden="true" />
          {r.fileName}
        </span>
      ),
    },
    { key: 'uploadedAt', label: 'Uploaded', render: (r) => formatDateIST(r.uploadedAt) },
    { key: 'retentionUntil', label: 'Retention Until' },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6 }}>
          {[ROLES.SUPER_ADMIN, ROLES.HOSTEL_ADMIN].includes(user?.role) && r.status !== 'Verified' && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => handleVerify(r)}>
              Verify
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => addToast(`Short-lived signed download link generated for ${r.fileName} (Demo).`, 'info')}
          >
            Download
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Documents & Consent Vault</h1>
          <p className="page-description">
            Private storage with file type/size validation (PDF/JPG/PNG ≤ 5 MB) and masked identity numbers.
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setUploadOpen(true)}>
          <Upload size={16} aria-hidden="true" />
          Upload Document
        </button>
      </div>

      <DataStateWrapper empty={docs.length === 0} emptyTitle="No documents uploaded">
        <ResponsiveTable columns={columns} rows={docs} renderMobileHeader={(r) => r.type} />
      </DataStateWrapper>

      <Modal
        open={uploadOpen}
        title="Upload Document"
        onClose={() => setUploadOpen(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setUploadOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="doc-upload-form" className="btn btn-primary">
              Upload
            </button>
          </>
        }
      >
        <form id="doc-upload-form" onSubmit={handleUpload} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <FormField label="Document Type" htmlFor="doc-type" required>
            <select id="doc-type" className="form-control" value={docType} onChange={(e) => setDocType(e.target.value)}>
              <option>Identity Proof (Masked)</option>
              <option>Guardian Consent Form</option>
              <option>Admission Application Form</option>
              <option>Hostel Agreement</option>
              <option>Check-in Checklist</option>
            </select>
          </FormField>
          {![ROLES.STUDENT, ROLES.GUARDIAN].includes(user?.role) && (
            <FormField label="Student" htmlFor="doc-stu" required>
              <select id="doc-stu" className="form-control" value={studentId} onChange={(e) => setStudentId(e.target.value)}>
                {hmsStore.state.students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.admissionNo})
                  </option>
                ))}
              </select>
            </FormField>
          )}
          <FormField label="Select File (PDF, JPG, PNG · max 5 MB)" htmlFor="doc-file" required error={fileError}>
            <input
              id="doc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              className="form-control"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                setFileError('');
              }}
            />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

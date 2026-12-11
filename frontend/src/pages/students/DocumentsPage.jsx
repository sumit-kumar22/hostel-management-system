import React, { useEffect, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { apiRequest, USE_MOCKS } from '../../services/apiClient';
import { hmsStore } from '../../services/hmsStore';
import { formatDateIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';
import { validateFileUpload } from '../../utils/validators';

const sessionUploadedBlobs = new Map();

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

  const loadDocs = async () => {
    if (!USE_MOCKS) {
      const data = await apiRequest('/documents');
      const stuList = await apiRequest('/students').then((r) => r.students || []);
      const mapped = (data.documents || []).map((d) => {
        const st = stuList.find((s) => String(s._id) === String(d.studentId));
        return {
          ...d,
          id: d._id,
          studentName: st?.name || '—',
          admissionNo: st?.admissionNo || '—',
          uploadedAt: d.createdAt,
        };
      });
      setDocs(mapped);
      return;
    }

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
  };

  useEffect(() => {
    loadDocs().catch((err) => addToast(err.message, 'error'));
  }, [user, version]);

  const handleUpload = async (e) => {
    e.preventDefault();
    const err = validateFileUpload(selectedFile);
    if (err) {
      setFileError(err);
      return;
    }
    setFileError('');

    if (!USE_MOCKS) {
      try {
        const fd = new FormData();
        fd.append('file', selectedFile);
        fd.append('type', docType);
        if (![ROLES.STUDENT, ROLES.GUARDIAN].includes(user?.role)) {
          fd.append('studentId', studentId);
        }
        await apiRequest('/documents', { method: 'POST', body: fd });
        addToast('Document uploaded securely to private storage.', 'success');
        setUploadOpen(false);
        setSelectedFile(null);
        await loadDocs();
      } catch (uploadErr) {
        addToast(uploadErr.message, 'error');
      }
      return;
    }

    const id = hmsStore.nextId('DOC');
    sessionUploadedBlobs.set(id, selectedFile);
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

  const handleDownload = async (doc) => {
    if (!USE_MOCKS) {
      try {
        const linkData = await apiRequest(`/documents/${doc.id}/download-link`);
        const baseOrigin = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1').replace(/\/api\/v1\/?$/, '');
        const fullUrl = `${baseOrigin}${linkData.downloadUrl}`;
        const a = document.createElement('a');
        a.href = fullUrl;
        a.download = doc.fileName || 'document.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        addToast(`Downloading ${doc.fileName}...`, 'success');
      } catch (err) {
        addToast(err.message, 'error');
      }
      return;
    }

    // If user uploaded an actual file during this session, download that exact blob
    const cachedBlob = sessionUploadedBlobs.get(doc.id);
    if (cachedBlob) {
      const url = URL.createObjectURL(cachedBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addToast(`Downloaded ${doc.fileName}.`, 'success');
      return;
    }

    // For seeded demo documents, generate a genuine sample PDF clearly marked DEMO
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    pdf.setFillColor(30, 58, 138);
    pdf.rect(0, 0, 595, 72, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(16);
    pdf.text('VASATIQ HOSTEL MANAGEMENT — DEMO DOCUMENT COPY', 36, 44);

    pdf.setTextColor(180, 83, 9);
    pdf.setFontSize(11);
    pdf.text('WATERMARK: DEMO MODE SAMPLE PDF (NOT AN OFFICIAL LEGAL RECORD)', 36, 98);

    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(12);
    const lines = [
      `Document ID: ${doc.id}`,
      `Document Type: ${doc.type}`,
      `Original File Name: ${doc.fileName}`,
      `Student: ${doc.studentName} (${doc.admissionNo})`,
      `Verification Status: ${doc.status}`,
      `Uploaded On: ${formatDateIST(doc.uploadedAt)}`,
      `Retention Until: ${doc.retentionUntil || '2030-05-31'}`,
      `Generated For Demo Preview By: ${user?.name || 'Authorized User'}`,
    ];
    lines.forEach((line, i) => pdf.text(line, 36, 136 + i * 26));

    const downloadName = doc.fileName.toLowerCase().endsWith('.pdf')
      ? doc.fileName
      : `${doc.fileName.replace(/\.[^.]+$/, '')}-demo.pdf`;
    pdf.save(downloadName);

    hmsStore.appendAudit({
      actor: user?.name || 'User',
      action: 'DOCUMENT_DOWNLOADED',
      module: 'Documents',
      recordId: doc.id,
      summary: `Downloaded demo sample PDF for ${doc.fileName}`,
    });
    hmsStore.emit();
    addToast(`Downloaded ${downloadName} (Demo PDF).`, 'success');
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
            onClick={() => handleDownload(r)}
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

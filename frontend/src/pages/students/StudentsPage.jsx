import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, Search, ShieldCheck } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { studentService } from '../../services/studentService';
import { calculateAgeYears, formatDateIST } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';

export function StudentsPage() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const version = useHmsVersion();
  const [searchParams] = useSearchParams();

  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ALL');
  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await studentService.listStudents({
        search,
        status: statusFilter,
        buildingId: buildingFilter,
        academicYear,
        currentUser: user,
      });
      setStudents(list);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [search, statusFilter, buildingFilter, academicYear, user, version]);

  const columns = [
    {
      key: 'admissionNo',
      label: 'Admission No',
      sortable: true,
      render: (r) => <strong>{r.admissionNo}</strong>,
    },
    {
      key: 'name',
      label: 'Student',
      sortable: true,
      render: (r) => (
        <div>
          <div style={{ fontWeight: 600 }}>{r.name}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {r.classCourse} · {r.isMinor ? `Minor (${calculateAgeYears(r.dob)} yrs)` : 'Adult (18+)'}
          </div>
        </div>
      ),
    },
    {
      key: 'roomCode',
      label: 'Room / Bed',
      sortable: true,
      render: (r) => `${r.roomCode} (${r.bedCode})`,
    },
    {
      key: 'guardianName',
      label: 'Guardian',
      sortable: true,
      render: (r) => (
        <div>
          <div>{r.guardianName}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.guardianPhone}</div>
        </div>
      ),
    },
    {
      key: 'consentStatus',
      label: 'DPDP Consent',
      sortable: true,
      render: (r) => (
        <StatusBadge
          status={r.consentStatus === 'Verified' || r.consentStatus.startsWith('Not Required') ? 'Verified' : 'Pending'}
          label={r.consentStatus}
        />
      ),
    },
    {
      key: 'status',
      label: 'Status',
      sortable: true,
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: 'actions',
      label: 'Details',
      render: (r) => (
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setSelected(r)}>
          <Eye size={14} aria-hidden="true" />
          View
        </button>
      ),
    },
  ];

  const title =
    user?.role === ROLES.STUDENT
      ? 'My Hostel Profile'
      : user?.role === ROLES.GUARDIAN
        ? 'Ward Profile'
        : 'Student Directory';

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-description">
            Academic Year {academicYear} · Scoped strictly to authorized records.
          </p>
        </div>
      </div>

      {![ROLES.STUDENT, ROLES.GUARDIAN].includes(user?.role) && (
        <div className="filter-bar">
          <div className="search-input-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="form-control"
              placeholder="Search name, admission no, room, class..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            aria-label="Filter by student status"
            className="form-control"
            style={{ width: 'auto' }}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Approved">Approved</option>
            <option value="Submitted">Submitted</option>
            <option value="Correction Requested">Correction Requested</option>
            <option value="Checked Out">Checked Out</option>
          </select>
          <select
            aria-label="Filter by building"
            className="form-control"
            style={{ width: 'auto' }}
            value={buildingFilter}
            onChange={(e) => {
              setBuildingFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Blocks</option>
            <option value="B1">Block A (Boys)</option>
            <option value="B2">Block B (Girls)</option>
          </select>
        </div>
      )}

      <DataStateWrapper
        loading={loading}
        error={error}
        empty={students.length === 0}
        emptyTitle="No matching students"
        onRetry={load}
      >
        <ResponsiveTable
          columns={columns}
          rows={students}
          page={page}
          pageSize={8}
          onPageChange={setPage}
          renderMobileHeader={(r) => `${r.name} (${r.admissionNo})`}
        />
      </DataStateWrapper>

      <Modal
        open={Boolean(selected)}
        title={selected ? `${selected.name} (${selected.admissionNo})` : ''}
        onClose={() => setSelected(null)}
        footer={
          <button type="button" className="btn btn-secondary" onClick={() => setSelected(null)}>
            Close
          </button>
        }
      >
        {selected && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <StatusBadge status={selected.status} />
              <span className="badge badge-info">
                <ShieldCheck size={12} aria-hidden="true" />
                {selected.isMinor ? `Minor (${calculateAgeYears(selected.dob)} yrs)` : 'Adult'}
              </span>
              <span className="badge badge-neutral">ID Proof: {selected.maskedIdProof}</span>
            </div>
            <div className="grid grid-cols-2">
              <div><strong>Class / Course:</strong> {selected.classCourse}</div>
              <div><strong>Date of Birth:</strong> {formatDateIST(selected.dob)}</div>
              <div><strong>Room / Bed:</strong> {selected.roomCode} ({selected.bedCode})</div>
              <div><strong>Category:</strong> {selected.genderCategory}</div>
              <div><strong>Phone:</strong> {selected.phone}</div>
              <div><strong>Email:</strong> {selected.email}</div>
              <div><strong>Guardian:</strong> {selected.guardianName} ({selected.guardianPhone})</div>
              <div><strong>DPDP Consent:</strong> {selected.consentStatus}</div>
            </div>
            <div><strong>Address:</strong> {selected.address}</div>
            <div><strong>Emergency Contact:</strong> {selected.emergencyContact}</div>
          </div>
        )}
      </Modal>
    </div>
  );
}

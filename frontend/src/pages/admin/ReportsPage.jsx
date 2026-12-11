import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { adminService } from '../../services/adminService';
import { complaintService } from '../../services/complaintService';
import { feeService } from '../../services/feeService';
import { leaveService } from '../../services/leaveService';
import { structureService } from '../../services/structureService';
import { studentService } from '../../services/studentService';
import { exportToCsv } from '../../utils/csvExport';
import { formatDateTimeIST, formatPaise } from '../../utils/formatters';

export function ReportsPage() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const { addToast } = useToast();

  const [buildingFilter, setBuildingFilter] = useState('ALL');
  const [snapshot, setSnapshot] = useState(null);

  useEffect(() => {
    Promise.all([
      studentService.listStudents({ academicYear, buildingId: buildingFilter, currentUser: user }),
      structureService.getStructureSummary(),
      feeService.getFeeOverview({ currentUser: user }),
      complaintService.listComplaints({ currentUser: user }),
      leaveService.listLeaves({ currentUser: user }),
    ]).then(([students, structure, fees, compData, leaves]) => {
      setSnapshot({
        students,
        rooms: structure.rooms.filter((r) => buildingFilter === 'ALL' || r.buildingId === buildingFilter),
        invoices: fees.invoices,
        complaints: compData.complaints,
        leaves,
        generatedAt: new Date().toISOString(),
      });
    });
  }, [academicYear, buildingFilter, user]);

  if (!snapshot) return <div className="card">Loading reports...</div>;

  const handleExportStudents = async () => {
    exportToCsv(
      `hms-students-${academicYear}.csv`,
      [
        { key: 'admissionNo', label: 'Admission No' },
        { key: 'name', label: 'Student Name' },
        { key: 'classCourse', label: 'Class' },
        { key: 'roomCode', label: 'Room' },
        { key: 'bedCode', label: 'Bed' },
        { key: 'status', label: 'Status' },
        { key: 'consentStatus', label: 'Guardian Consent' },
      ],
      snapshot.students
    );
    await adminService.logReportExport('Students Roster CSV', user.name);
    addToast('Students CSV exported (formula-escaped & audited).', 'success');
  };

  const handleExportDues = async () => {
    exportToCsv(
      `hms-dues-${academicYear}.csv`,
      [
        { key: 'id', label: 'Invoice #' },
        { key: 'studentName', label: 'Student' },
        { key: 'admissionNo', label: 'Admission No' },
        { key: 'status', label: 'Status' },
        { key: 'dueDate', label: 'Due Date' },
        { key: 'balanceFormatted', label: 'Balance Due' },
      ],
      snapshot.invoices.map((i) => ({ ...i, balanceFormatted: formatPaise(i.balancePaise) }))
    );
    await adminService.logReportExport('Fee Dues CSV', user.name);
    addToast('Fee Dues CSV exported (formula-escaped & audited).', 'success');
  };

  const handleExportComplaints = async () => {
    exportToCsv(
      `hms-complaints-${academicYear}.csv`,
      [
        { key: 'id', label: 'Ticket #' },
        { key: 'category', label: 'Category' },
        { key: 'title', label: 'Title' },
        { key: 'priority', label: 'Priority' },
        { key: 'status', label: 'Status' },
        { key: 'assignedTo', label: 'Owner' },
      ],
      snapshot.complaints
    );
    await adminService.logReportExport('Complaints Summary CSV', user.name);
    addToast('Complaints CSV exported (formula-escaped & audited).', 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Reports & CSV Exports</h1>
          <p className="page-description">
            Generated {formatDateTimeIST(snapshot.generatedAt)} · Academic Year: {academicYear} · All exports escape spreadsheet formulas and create an audit log entry.
          </p>
        </div>
        <select aria-label="Filter report by building" className="form-control" style={{ width: 'auto' }} value={buildingFilter} onChange={(e) => setBuildingFilter(e.target.value)}>
          <option value="ALL">All Blocks</option>
          <option value="B1">Block A (Boys)</option>
          <option value="B2">Block B (Girls)</option>
        </select>
      </div>

      <div className="grid grid-cols-3">
        <div className="card">
          <h2 className="card-title">Student & Occupancy Report</h2>
          <p className="card-subtitle">Filter: {buildingFilter === 'ALL' ? 'All Blocks' : buildingFilter}</p>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Students in scope: <strong>{snapshot.students.length}</strong> · Rooms: <strong>{snapshot.rooms.length}</strong>
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportStudents}>
            <Download size={14} aria-hidden="true" /> Export Students CSV
          </button>
        </div>

        <div className="card">
          <h2 className="card-title">Collections & Dues Report</h2>
          <p className="card-subtitle">Authorized roles only</p>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Invoices: <strong>{snapshot.invoices.length}</strong> · Overdue: <strong>{snapshot.invoices.filter((i) => i.status === 'Overdue').length}</strong>
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportDues}>
            <Download size={14} aria-hidden="true" /> Export Dues CSV
          </button>
        </div>

        <div className="card">
          <h2 className="card-title">Complaints & Leave Summary</h2>
          <p className="card-subtitle">Operational SLA tracking</p>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Complaints: <strong>{snapshot.complaints.length}</strong> · Leave records: <strong>{snapshot.leaves.length}</strong>
          </p>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportComplaints}>
            <Download size={14} aria-hidden="true" /> Export Complaints CSV
          </button>
        </div>
      </div>
    </div>
  );
}

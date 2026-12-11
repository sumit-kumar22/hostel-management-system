import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { Download, FileText, Search } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useToast } from '../../context/ToastContext';
import { gateService } from '../../services/gateService';
import { exportToCsv } from '../../utils/csvExport';
import { formatDateTimeIST } from '../../utils/formatters';

const REPORT_TYPES = [
  { key: 'movement_history', label: 'Student Movement History' },
  { key: 'today_entries', label: "Today's Entries" },
  { key: 'today_exits', label: "Today's Exits" },
  { key: 'inside', label: 'Students Inside Hostel' },
  { key: 'outside', label: 'Students Outside Hostel' },
  { key: 'late_returns', label: 'Late Returns' },
  { key: 'invalid_qr', label: 'Invalid QR Attempts' },
  { key: 'blocked_card', label: 'Blocked Card Attempts' },
  { key: 'date_wise', label: 'Date-Wise Entry / Exit' },
  { key: 'guard_activity', label: 'Security Guard Activity' },
];

export function GateReportsPage() {
  const { addToast } = useToast();
  const [searchParams] = useSearchParams();

  const [reportType, setReportType] = useState(searchParams.get('type') || 'movement_history');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ rows: [], total: 0 });
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await gateService.getReports({ reportType, search, from, to, page, limit: 15 });
      setData(res);
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [reportType, search, from, to, page]);

  const isPresenceReport = ['inside', 'outside'].includes(reportType);
  const isLateReport = reportType === 'late_returns';

  const columns = isPresenceReport
    ? [
        { key: 'admissionNo', label: 'Admission No', render: (r) => <strong>{r.admissionNo}</strong> },
        { key: 'name', label: 'Student Name' },
        { key: 'classCourse', label: 'Class' },
        { key: 'currentGateState', label: 'Gate State', render: (r) => <StatusBadge status={r.currentGateState === 'INSIDE' ? 'Active' : 'Issued'} label={r.currentGateState || 'INSIDE'} /> },
      ]
    : isLateReport
      ? [
          { key: 'outpassNumber', label: 'Outpass #', render: (r) => <strong>{r.outpassNumber || r.id}</strong> },
          { key: 'student', label: 'Student', render: (r) => r.studentId?.name || r.studentName || '—' },
          { key: 'destination', label: 'Destination' },
          { key: 'expectedReturnAt', label: 'Expected Return', render: (r) => formatDateTimeIST(r.expectedReturnAt) },
          { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
        ]
      : [
          { key: 'gateEventId', label: 'Event ID', render: (r) => <strong>{r.gateEventId}</strong> },
          {
            key: 'student',
            label: 'Student',
            render: (r) => r.studentId?.name ? `${r.studentId.name} (${r.cardId?.hostelUniqueId || r.studentId.admissionNo})` : 'Unrecognized QR',
          },
          { key: 'eventType', label: 'Event', render: (r) => <StatusBadge status={r.eventType === 'ENTRY' ? 'Active' : r.eventType === 'EXIT' ? 'Issued' : 'Rejected'} label={r.eventType} /> },
          { key: 'verificationStatus', label: 'Status', render: (r) => <span>{r.verificationStatus}{r.denialReason ? ` (${r.denialReason})` : ''}</span> },
          { key: 'guardName', label: 'Guard' },
          { key: 'gateLocation', label: 'Gate' },
          { key: 'timestamp', label: 'Time (IST)', render: (r) => formatDateTimeIST(r.timestamp) },
        ];

  const handleExportCsv = () => {
    const flat = (data.rows || []).map((r) => ({
      id: r.gateEventId || r.admissionNo || r.outpassNumber || r.id,
      student: r.studentId?.name || r.name || r.studentName || 'Unknown',
      event: r.eventType || r.currentGateState || r.status || '',
      reason: r.denialReason || r.destination || r.classCourse || '',
      guard: r.guardName || '',
      time: r.timestamp || r.expectedReturnAt || '',
    }));
    exportToCsv(
      `vasatiq-gate-${reportType}.csv`,
      [
        { key: 'id', label: 'Reference' },
        { key: 'student', label: 'Student' },
        { key: 'event', label: 'Type/State' },
        { key: 'reason', label: 'Details' },
        { key: 'guard', label: 'Guard' },
        { key: 'time', label: 'Timestamp' },
      ],
      flat
    );
    addToast('Gate report CSV exported.', 'success');
  };

  const handleExportPdf = () => {
    const doc = new jsPDF();
    doc.setFontSize(14);
    doc.text(`Vasatiq Smart Gate Report: ${REPORT_TYPES.find((t) => t.key === reportType)?.label}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${formatDateTimeIST(new Date().toISOString())}`, 14, 22);
    let y = 30;
    (data.rows || []).slice(0, 35).forEach((r, idx) => {
      const line = `${idx + 1}. ${r.gateEventId || r.admissionNo || r.outpassNumber || ''} | ${r.studentId?.name || r.name || r.studentName || 'Unknown'} | ${r.eventType || r.currentGateState || r.status || ''} | ${r.denialReason || r.guardName || ''}`;
      doc.text(line.slice(0, 95), 14, y);
      y += 6;
    });
    doc.save(`vasatiq-gate-${reportType}.pdf`);
    addToast('Gate report PDF downloaded.', 'success');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Smart Gate Entry Reports</h1>
          <p className="page-description">
            Entries, exits, inside/outside roster, late returns, invalid/blocked QR attempts, and guard activity.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={14} aria-hidden="true" /> Export CSV
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleExportPdf}>
            <FileText size={14} aria-hidden="true" /> Export PDF
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <select
          aria-label="Select Gate Report Type"
          className="form-control"
          style={{ width: 'auto', minWidth: 220 }}
          value={reportType}
          onChange={(e) => {
            setReportType(e.target.value);
            setPage(1);
          }}
        >
          {REPORT_TYPES.map((rt) => (
            <option key={rt.key} value={rt.key}>
              {rt.label}
            </option>
          ))}
        </select>

        <div className="search-input-wrap">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="form-control"
            placeholder="Search student, guard, event ID, reason..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <input type="date" aria-label="From date" className="form-control" style={{ width: 'auto' }} value={from} onChange={(e) => setFrom(e.target.value)} />
        <input type="date" aria-label="To date" className="form-control" style={{ width: 'auto' }} value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      <DataStateWrapper loading={loading} empty={(data.rows || []).length === 0} emptyTitle="No records for this gate report">
        <ResponsiveTable
          columns={columns}
          rows={(data.rows || []).map((r, i) => ({ ...r, id: r._id || r.id || r.gateEventId || i }))}
          page={page}
          pageSize={15}
          totalCount={data.total}
          onPageChange={setPage}
          renderMobileHeader={(r) => r.gateEventId || r.name || r.outpassNumber || 'Record'}
        />
      </DataStateWrapper>
    </div>
  );
}

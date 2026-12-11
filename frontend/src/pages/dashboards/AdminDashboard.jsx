import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BedDouble,
  CalendarClock,
  IndianRupee,
  Megaphone,
  ShieldAlert,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from '../../components/KpiCard';
import { StatusBadge } from '../../components/StatusBadge';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { adminService } from '../../services/adminService';
import { complaintService } from '../../services/complaintService';
import { feeService } from '../../services/feeService';
import { leaveService } from '../../services/leaveService';
import { noticeService } from '../../services/noticeService';
import { structureService } from '../../services/structureService';
import { studentService } from '../../services/studentService';
import { formatDateTimeIST, formatPaise } from '../../utils/formatters';

const BED_COLORS = {
  Occupied: '#1e3a8a',
  Available: '#15803d',
  'Under Maintenance': '#b45309',
  Reserved: '#1d4ed8',
  Inactive: '#64748b',
};

export function AdminDashboard() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const version = useHmsVersion();

  const [data, setData] = useState(null);

  useEffect(() => {
    let active = true;
    async function load() {
      const [students, structure, feeData, complaintData, leaves, notices, audits] =
        await Promise.all([
          studentService.listStudents({ academicYear, currentUser: user }),
          structureService.getStructureSummary(),
          feeService.getFeeOverview({ currentUser: user }),
          complaintService.listComplaints({ currentUser: user }),
          leaveService.listLeaves({ currentUser: user }),
          noticeService.listNotices(),
          adminService.listAuditLogs(),
        ]);

      if (!active) return;
      setData({
        students,
        structure,
        invoices: feeData.invoices,
        complaints: complaintData.complaints,
        leaves,
        notices,
        audits: audits.slice(0, 6),
        loadedAt: new Date().toISOString(),
      });
    }
    load();
    return () => {
      active = false;
    };
  }, [academicYear, user, version]);

  if (!data) {
    return (
      <div className="card" role="status">
        Loading Admin Dashboard...
      </div>
    );
  }

  const activeStudents = data.students.filter((s) => s.status === 'Active');
  const pendingAdmissions = data.students.filter((s) =>
    ['Submitted', 'Correction Requested', 'Approved'].includes(s.status)
  );

  const beds = data.structure.beds;
  const activeCapBeds = beds.filter((b) => b.status !== 'Inactive');
  const occupiedBeds = beds.filter((b) => b.status === 'Occupied');
  const availableBeds = beds.filter((b) => b.status === 'Available');
  const maintBeds = beds.filter((b) => b.status === 'Under Maintenance');
  const reservedBeds = beds.filter((b) => b.status === 'Reserved');
  const bedOccupancyPct = activeCapBeds.length
    ? Math.round((occupiedBeds.length / activeCapBeds.length) * 100)
    : 0;

  const overdueInvoices = data.invoices.filter((i) => i.status === 'Overdue');
  const overdueTotalPaise = overdueInvoices.reduce((acc, i) => acc + i.balancePaise, 0);

  const pendingLeaves = data.leaves.filter((l) =>
    ['Guardian Pending', 'Warden Pending'].includes(l.status)
  );
  const overdueReturns = data.leaves.filter((l) => l.status === 'Overdue');

  const openComplaints = data.complaints.filter((c) => !['Closed', 'Resolved'].includes(c.status));
  const emergencyHighCount = openComplaints.filter((c) =>
    ['Emergency', 'High'].includes(c.priority)
  ).length;

  const bedChartData = [
    { name: 'Occupied', value: occupiedBeds.length },
    { name: 'Available', value: availableBeds.length },
    { name: 'Reserved', value: reservedBeds.length },
    { name: 'Under Maintenance', value: maintBeds.length },
  ].filter((d) => d.value > 0);

  const complaintPriorityData = ['Emergency', 'High', 'Medium', 'Low'].map((p) => ({
    priority: p,
    count: openComplaints.filter((c) => c.priority === p).length,
  }));

  const asOfLabel = `As of ${formatDateTimeIST(data.loadedAt).split(',')[1]?.trim() || 'now'} IST`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Admin Operations Dashboard</h1>
          <p className="page-description">
            Release 1.0 live overview for Academic Year {academicYear} (only released modules shown).
          </p>
        </div>
        <div className="page-actions">
          <Link to="/app/admissions" className="btn btn-secondary btn-sm">
            Review Admissions ({pendingAdmissions.length})
          </Link>
          <Link to="/app/allocations" className="btn btn-primary btn-sm">
            Allocate Bed
          </Link>
        </div>
      </div>

      {overdueReturns.length > 0 && (
        <div className="alert alert-danger" role="alert" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <ShieldAlert size={18} aria-hidden="true" />
            <div>
              <strong>Overdue Student Return Alert:</strong> {overdueReturns.length} student(s) have not returned by their expected outpass time ({overdueReturns.map((l) => l.studentName).join(', ')}).
            </div>
          </div>
          <Link to="/app/leave?status=Overdue" className="btn btn-danger btn-sm">
            View Overdue
          </Link>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-5">
        <KpiCard
          label="Active Students"
          value={activeStudents.length}
          to="/app/students?status=Active"
          asOf={asOfLabel}
          icon={Users}
          trendDirection="up"
          trendSentiment="good"
          trendText={`${pendingAdmissions.length} in pipeline`}
        />
        <KpiCard
          label="Bed Occupancy"
          value={`${bedOccupancyPct}%`}
          to="/app/rooms"
          asOf={`${occupiedBeds.length}/${activeCapBeds.length} beds`}
          icon={BedDouble}
          iconBg="var(--color-accent-soft)"
          iconColor="var(--color-accent)"
          trendDirection="flat"
          trendSentiment="good"
          trendText={`${availableBeds.length} vacant · ${maintBeds.length} maint`}
        />
        <KpiCard
          label="Overdue Dues"
          value={formatPaise(overdueTotalPaise)}
          to="/app/fees?status=Overdue"
          asOf={asOfLabel}
          icon={IndianRupee}
          iconBg="var(--color-danger-bg)"
          iconColor="var(--color-danger)"
          trendDirection="up"
          trendSentiment={overdueInvoices.length > 0 ? 'bad' : 'good'}
          trendText={`${overdueInvoices.length} overdue invoice(s)`}
        />
        <KpiCard
          label="Pending Leave"
          value={pendingLeaves.length}
          to="/app/leave"
          asOf={asOfLabel}
          icon={CalendarClock}
          iconBg="var(--color-warning-bg)"
          iconColor="var(--color-warning)"
          trendDirection={overdueReturns.length > 0 ? 'up' : 'flat'}
          trendSentiment={overdueReturns.length > 0 ? 'bad' : 'neutral'}
          trendText={`${overdueReturns.length} overdue return`}
        />
        <KpiCard
          label="Open Complaints"
          value={openComplaints.length}
          to="/app/complaints"
          asOf={asOfLabel}
          icon={Wrench}
          iconBg="var(--color-info-bg)"
          iconColor="var(--color-info)"
          trendDirection="down"
          trendSentiment={emergencyHighCount > 0 ? 'bad' : 'good'}
          trendText={`${emergencyHighCount} Emergency / High`}
        />
      </div>

      {/* Charts + Activity */}
      <div className="grid grid-cols-3">
        <div className="card" style={{ minWidth: 0 }}>
          <div className="card-header">
            <div>
              <h2 className="card-title">Bed Allotment Overview</h2>
              <p className="card-subtitle">Total configured beds: {beds.length}</p>
            </div>
            <Link to="/app/rooms" style={{ fontSize: 12, fontWeight: 600 }}>
              View all
            </Link>
          </div>
          <div style={{ width: '100%', minWidth: 0, height: 210 }}>
            <ResponsiveContainer width="100%" height={210} minWidth={200}>
              <PieChart>
                <Pie
                  data={bedChartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={78}
                  paddingAngle={2}
                  isAnimationActive={false}
                >
                  {bedChartData.map((entry) => (
                    <Cell key={entry.name} fill={BED_COLORS[entry.name] || '#64748b'} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center', fontSize: 12 }}>
            {bedChartData.map((d) => (
              <span key={d.name} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: BED_COLORS[d.name] }} />
                {d.name}: <strong>{d.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Open Complaints by Priority</h2>
              <p className="card-subtitle">SLA tracking across all blocks</p>
            </div>
            <Link to="/app/complaints" style={{ fontSize: 12, fontWeight: 600 }}>
              View all
            </Link>
          </div>
          <div style={{ height: 240 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={complaintPriorityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1e3a8a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h2 className="card-title">Recent Activity</h2>
              <p className="card-subtitle">Append-only audit stream</p>
            </div>
            <Link to="/app/audit-logs" style={{ fontSize: 12, fontWeight: 600 }}>
              Audit log
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.audits.map((log) => (
              <div key={log.id} style={{ borderBottom: '1px solid var(--border-light)', paddingBottom: 8 }}>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{log.summary}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', marginTop: 2 }}>
                  <span>{log.actor}</span>
                  <span>{formatDateTimeIST(log.timestamp)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom row: Open Complaints & Pinned Notices */}
      <div className="grid grid-cols-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Priority Complaints Queue</h2>
            <Link to="/app/complaints" style={{ fontSize: 12, fontWeight: 600 }}>
              Manage tickets
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {openComplaints.slice(0, 4).map((c) => (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  padding: 10,
                  borderRadius: 8,
                  background: 'var(--bg-subtle)',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                    {c.id} · {c.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {c.location} · {c.studentName}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <StatusBadge status={c.priority} />
                  <StatusBadge status={c.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Megaphone size={16} aria-hidden="true" />
              <h2 className="card-title">Active Notices & Emergency Info</h2>
            </div>
            <Link to="/app/notices" style={{ fontSize: 12, fontWeight: 600 }}>
              All notices
            </Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {data.notices.slice(0, 3).map((n) => (
              <div key={n.id} style={{ padding: 10, border: '1px solid var(--border-light)', borderRadius: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong style={{ fontSize: 13 }}>{n.title}</strong>
                  {n.pinned && <span className="badge badge-danger">Pinned</span>}
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-secondary)' }}>{n.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

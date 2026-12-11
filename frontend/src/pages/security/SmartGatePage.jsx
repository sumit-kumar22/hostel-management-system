import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  DoorClosed,
  DoorOpen,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { FormField } from '../../components/FormField';
import { KpiCard } from '../../components/KpiCard';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { QrCameraScanner } from '../../components/QrCameraScanner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { gateService } from '../../services/gateService';
import { formatDateTimeIST } from '../../utils/formatters';

export function SmartGatePage() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const version = useHmsVersion();

  const [dashboard, setDashboard] = useState(null);
  const [gateLocation, setGateLocation] = useState('Main Hostel Gate');
  const [scanResult, setScanResult] = useState(null);
  const [lastScannedToken, setLastScannedToken] = useState(null);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const [manualQuery, setManualQuery] = useState('');
  const [manualResults, setManualResults] = useState([]);
  const [isCorrection, setIsCorrection] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');

  const loadDashboard = async () => {
    try {
      const data = await gateService.getDashboard();
      setDashboard(data);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [version]);

  const handleQrScan = async (qrToken) => {
    setVerifying(true);
    try {
      const res = await gateService.verifyQr({ qrToken, gateLocation });
      setScanResult(res);
      setLastScannedToken(qrToken);
      setSelectedStudentId(res.student?.studentId || null);
      await loadDashboard();
    } catch (err) {
      addToast(err.message, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleManualSearch = async (e) => {
    e.preventDefault();
    if (!manualQuery.trim()) return;
    try {
      const res = await gateService.manualSearch(manualQuery);
      setManualResults(res);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleSelectManualStudent = (item) => {
    setLastScannedToken(null);
    setSelectedStudentId(item.studentId);
    if (item.cardStatus !== 'Active' || item.studentStatus !== 'Active') {
      setScanResult({
        access: 'ACCESS DENIED',
        granted: false,
        reason:
          item.cardStatus === 'Blocked'
            ? 'Blocked ID Card'
            : item.studentStatus === 'Checked Out'
              ? 'Student Checked Out'
              : item.studentStatus !== 'Active'
                ? 'Inactive Student'
                : 'Invalid QR',
        verifiedAt: new Date().toISOString(),
      });
    } else {
      setScanResult({
        access: 'ACCESS GRANTED',
        granted: true,
        student: {
          ...item,
          buildingName: 'Assigned Block',
          allowedNextAction: item.currentGateState === 'INSIDE' ? 'EXIT' : 'ENTRY',
          verifiedAt: new Date().toISOString(),
        },
      });
    }
  };

  const handleMovement = async (direction) => {
    if (!lastScannedToken && !selectedStudentId) {
      addToast('Scan a QR card or select a verified student first.', 'error');
      return;
    }
    try {
      const res = await gateService.recordMovement(
        direction,
        {
          qrToken: lastScannedToken || undefined,
          studentId: selectedStudentId || undefined,
          gateLocation,
          isCorrection,
          correctionReason,
        },
        user.name
      );
      addToast(
        `${direction === 'ENTRY' ? 'Entry' : 'Exit'} recorded (${res.event.gateEventId}).`,
        'success'
      );
      setScanResult({ access: 'ACCESS GRANTED', granted: true, student: res.student });
      setIsCorrection(false);
      setCorrectionReason('');
      await loadDashboard();
    } catch (err) {
      setScanResult({
        access: 'ACCESS DENIED',
        granted: false,
        reason: err.message.replace(/^ACCESS DENIED:\s*/i, ''),
        verifiedAt: new Date().toISOString(),
      });
      addToast(err.message, 'error');
      await loadDashboard();
    }
  };

  const eventColumns = [
    { key: 'gateEventId', label: 'Event ID', render: (r) => <strong>{r.gateEventId}</strong> },
    {
      key: 'student',
      label: 'Student',
      render: (r) =>
        r.studentId?.name ? (
          <div>
            <div style={{ fontWeight: 600 }}>{r.studentId.name}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {r.cardId?.hostelUniqueId || r.studentId.admissionNo}
            </div>
          </div>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>Unrecognized QR</span>
        ),
    },
    {
      key: 'eventType',
      label: 'Movement',
      render: (r) => (
        <StatusBadge
          status={r.eventType === 'ENTRY' ? 'Active' : r.eventType === 'EXIT' ? 'Issued' : 'Rejected'}
          label={r.eventType}
        />
      ),
    },
    {
      key: 'verificationStatus',
      label: 'Verification',
      render: (r) => (
        <div>
          <StatusBadge
            status={r.verificationStatus === 'GRANTED' ? 'Approved' : 'Rejected'}
            label={r.verificationStatus}
          />
          {r.denialReason && <div style={{ fontSize: 11, color: 'var(--color-danger)' }}>{r.denialReason}</div>}
        </div>
      ),
    },
    { key: 'guardName', label: 'Guard' },
    { key: 'timestamp', label: 'Time (IST)', render: (r) => formatDateTimeIST(r.timestamp) },
  ];

  const stats = dashboard?.stats || {
    todayEntries: 0,
    todayExits: 0,
    currentlyInside: 0,
    currentlyOutside: 0,
    invalidScansToday: 0,
    lateReturnsCount: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="page-title">Smart Gate Entry & Security Desk</h1>
          <p className="page-description">
            Scan student Hostel ID QR via device camera. Every movement is verified server-side before physical entry/exit.
          </p>
        </div>
        <div className="page-actions">
          <select
            aria-label="Gate Location"
            className="form-control"
            style={{ width: 'auto' }}
            value={gateLocation}
            onChange={(e) => setGateLocation(e.target.value)}
          >
            <option>Main Hostel Gate</option>
            <option>Block A Gate</option>
            <option>Block B Gate</option>
          </select>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-5">
        <KpiCard
          label="Today's Entries"
          value={stats.todayEntries}
          to="/app/security/reports?type=today_entries"
          asOf="Today IST"
          icon={ArrowDownLeft}
          iconBg="var(--color-success-bg)"
          iconColor="var(--color-success)"
        />
        <KpiCard
          label="Today's Exits"
          value={stats.todayExits}
          to="/app/security/reports?type=today_exits"
          asOf="Today IST"
          icon={ArrowUpRight}
          iconBg="var(--color-info-bg)"
          iconColor="var(--color-info)"
        />
        <KpiCard
          label="Currently Inside"
          value={stats.currentlyInside}
          to="/app/security/reports?type=inside"
          asOf="Active residents"
          icon={DoorClosed}
        />
        <KpiCard
          label="Currently Outside"
          value={stats.currentlyOutside}
          to="/app/security/reports?type=outside"
          asOf="Active residents"
          icon={DoorOpen}
          iconBg="var(--color-warning-bg)"
          iconColor="var(--color-warning)"
        />
        <KpiCard
          label="Invalid / Blocked Scans"
          value={stats.invalidScansToday}
          to="/app/security/reports?type=invalid_qr"
          asOf={`${stats.lateReturnsCount} late return(s)`}
          icon={ShieldAlert}
          iconBg="var(--color-danger-bg)"
          iconColor="var(--color-danger)"
        />
      </div>

      {/* Scanner + Live Verification Result */}
      <div className="grid grid-cols-2" style={{ alignItems: 'start' }}>
        <div className="card">
          <h2 className="card-title" style={{ marginBottom: 12 }}>
            Live QR Scanner & Manual Fallback
          </h2>
          <QrCameraScanner onScan={handleQrScan} disabled={verifying} />

          <hr style={{ border: 'none', borderTop: '1px solid var(--border-light)', margin: '16px 0' }} />

          <form onSubmit={handleManualSearch} style={{ display: 'flex', gap: 8 }}>
            <div className="search-input-wrap" style={{ flex: 1 }}>
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                className="form-control"
                placeholder="Manual student search (name or admission no)..."
                value={manualQuery}
                onChange={(e) => setManualQuery(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-secondary">
              Search
            </button>
          </form>

          {manualResults.length > 0 && (
            <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {manualResults.map((m) => (
                <button
                  key={m.studentId}
                  type="button"
                  className="btn btn-secondary"
                  style={{ justifyContent: 'space-between', width: '100%' }}
                  onClick={() => handleSelectManualStudent(m)}
                >
                  <span>
                    <strong>{m.name}</strong> ({m.admissionNo} · {m.hostelUniqueId})
                  </span>
                  <span style={{ fontSize: 12 }}>
                    {m.roomCode} · {m.currentGateState}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Verification Outcome Panel */}
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <h2 className="card-title">Gate Verification Screen</h2>

          {!scanResult && (
            <div
              style={{
                padding: '36px 20px',
                textAlign: 'center',
                borderRadius: 12,
                background: 'var(--bg-subtle)',
                border: '1px dashed var(--border-medium)',
              }}
            >
              <ShieldCheck size={36} style={{ color: 'var(--color-primary)', marginBottom: 8 }} aria-hidden="true" />
              <div style={{ fontWeight: 600 }}>Awaiting ID Card Scan</div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>
                Scan a student QR code or choose a student from manual search.
              </div>
            </div>
          )}

          {scanResult && scanResult.granted && (
            <div
              role="status"
              style={{
                background: '#dcfce7',
                border: '3px solid #15803d',
                borderRadius: 14,
                padding: 18,
                color: '#14532d',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                <CheckCircle2 size={30} style={{ color: '#15803d' }} aria-hidden="true" />
                <div style={{ fontSize: 22, fontWeight: 800, letterSpacing: '0.02em' }}>
                  ACCESS GRANTED
                </div>
              </div>

              <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                {scanResult.student.photoUrl ? (
                  <img
                    src={scanResult.student.photoUrl}
                    alt={scanResult.student.name}
                    style={{ width: 84, height: 96, borderRadius: 10, objectFit: 'cover', border: '2px solid #15803d' }}
                  />
                ) : (
                  <div
                    style={{
                      width: 84,
                      height: 96,
                      borderRadius: 10,
                      background: '#bbf7d0',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: 26,
                      border: '2px solid #15803d',
                    }}
                  >
                    {scanResult.student.name
                      .split(' ')
                      .map((p) => p[0])
                      .slice(0, 2)
                      .join('')}
                  </div>
                )}

                <div style={{ flex: 1, fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>{scanResult.student.name}</div>
                  <div><strong>Hostel ID:</strong> {scanResult.student.hostelUniqueId}</div>
                  <div><strong>Room / Building:</strong> {scanResult.student.roomCode} · {scanResult.student.buildingName}</div>
                  <div><strong>Current Status:</strong> {scanResult.student.currentGateState}</div>
                  <div><strong>Verified At:</strong> {formatDateTimeIST(scanResult.student.verifiedAt)}</div>
                </div>
              </div>
            </div>
          )}

          {scanResult && !scanResult.granted && (
            <div
              role="alert"
              style={{
                background: '#fee2e2',
                border: '3px solid #b91c1c',
                borderRadius: 14,
                padding: 20,
                color: '#7f1d1d',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <XCircle size={32} style={{ color: '#b91c1c' }} aria-hidden="true" />
                <div style={{ fontSize: 22, fontWeight: 800 }}>ACCESS DENIED</div>
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
                Reason: {scanResult.reason}
              </div>
              <div style={{ fontSize: 12 }}>
                Verified at {formatDateTimeIST(scanResult.verifiedAt)}. Do not allow physical entry/exit.
              </div>
            </div>
          )}

          {/* Large Entry & Exit Buttons */}
          <div className="grid grid-cols-2" style={{ gap: 12 }}>
            <button
              type="button"
              className="btn btn-accent"
              style={{ minHeight: 54, fontSize: 15, fontWeight: 700 }}
              disabled={!scanResult?.granted}
              onClick={() => handleMovement('ENTRY')}
            >
              <UserCheck size={18} aria-hidden="true" />
              STUDENT ENTRY
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 54, fontSize: 15, fontWeight: 700 }}
              disabled={!scanResult?.granted}
              onClick={() => handleMovement('EXIT')}
            >
              <DoorOpen size={18} aria-hidden="true" />
              STUDENT EXIT
            </button>
          </div>

          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <input
                type="checkbox"
                checked={isCorrection}
                onChange={(e) => setIsCorrection(e.target.checked)}
              />
              <span>Authorized manual correction (creates audit entry)</span>
            </label>
            {isCorrection && (
              <div style={{ marginTop: 8 }}>
                <FormField label="Correction Reason" htmlFor="gate-corr" required>
                  <input
                    id="gate-corr"
                    className="form-control"
                    placeholder="Explain why sequence override is required..."
                    value={correctionReason}
                    onChange={(e) => setCorrectionReason(e.target.value)}
                  />
                </FormField>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Late Returns Alert */}
      {(dashboard?.lateReturns || []).length > 0 && (
        <div className="alert alert-danger" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>
            <strong>Late Return Alerts ({dashboard.lateReturns.length}):</strong>{' '}
            {dashboard.lateReturns
              .map((l) => `${l.studentId?.name || l.studentName} (${l.outpassNumber || l.id})`)
              .join(', ')}
          </div>
        </div>
      )}

      {/* Recent Gate Activities */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Recent Gate Activities</h2>
        </div>
        <DataStateWrapper
          empty={(dashboard?.recentEvents || []).length === 0}
          emptyTitle="No gate events recorded yet"
          emptyDescription="Scan a student ID card to record the first gate entry or exit."
        >
          <ResponsiveTable
            columns={eventColumns}
            rows={(dashboard?.recentEvents || []).map((e) => ({ ...e, id: e._id || e.gateEventId }))}
            renderMobileHeader={(r) => `${r.gateEventId} · ${r.eventType}`}
          />
        </DataStateWrapper>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FileDown, Plus, ReceiptIndianRupee, RotateCcw, Search } from 'lucide-react';
import { DataStateWrapper } from '../../components/DataStateWrapper';
import { DemoBadge, FormField } from '../../components/FormField';
import { Modal } from '../../components/Modal';
import { ResponsiveTable } from '../../components/ResponsiveTable';
import { StatusBadge } from '../../components/StatusBadge';
import { useAcademicYear } from '../../context/AcademicYearContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useHmsVersion } from '../../hooks/useHmsSubscription';
import { feeService } from '../../services/feeService';
import { hmsStore } from '../../services/hmsStore';
import { formatDateIST, formatDateTimeIST, formatPaise } from '../../utils/formatters';
import { ROLES } from '../../utils/permissions';
import { BrandLogo } from '../../components/BrandLogo';

export function FeesPage() {
  const { user } = useAuth();
  const { academicYear } = useAcademicYear();
  const { addToast } = useToast();
  const version = useHmsVersion();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('invoices');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || 'ALL');
  const [search, setSearch] = useState('');
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const [invoiceModal, setInvoiceModal] = useState(false);
  const [paymentModal, setPaymentModal] = useState(null);
  const [receiptModal, setReceiptModal] = useState(null);
  const [reverseModal, setReverseModal] = useState(null);
  const [reverseReason, setReverseReason] = useState('');

  const [invForm, setInvForm] = useState({
    studentId: 'STU-1',
    category: 'Hostel & Mess',
    description: 'Term 3 Hostel Fee',
    totalRupees: '36000',
    concessionRupees: '0',
    dueDate: '2027-01-15',
  });
  const [payForm, setPayForm] = useState({
    amountRupees: '',
    mode: 'UPI QR at Office (Manual)',
    referenceNo: '',
  });

  const canManageFees = [ROLES.HOSTEL_ADMIN, ROLES.ACCOUNTANT].includes(user?.role);

  useEffect(() => {
    setLoading(true);
    feeService
      .getFeeOverview({ currentUser: user, status: statusFilter, search })
      .then((res) => {
        setOverview(res);
        setLoading(false);
      });
  }, [user, statusFilter, search, version]);

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      await feeService.createInvoice({ ...invForm, academicYear }, user.name);
      addToast('Invoice issued.', 'success');
      setInvoiceModal(false);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    try {
      const res = await feeService.recordManualPayment(
        {
          invoiceId: paymentModal.id,
          invoiceMongoId: paymentModal._mongoId,
          amountRupees: payForm.amountRupees,
          mode: payForm.mode,
          referenceNo: payForm.referenceNo,
        },
        user.name
      );
      addToast(`Payment recorded. Receipt ${res.receipt.receiptNumber} issued.`, 'success');
      setPaymentModal(null);
      setReceiptModal(res.receipt);
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const handleReverseReceipt = async (e) => {
    e.preventDefault();
    try {
      await feeService.reverseReceipt(reverseModal.id, { reason: reverseReason }, user.name);
      addToast(`Receipt ${reverseModal.receiptNumber} reversed and audited.`, 'success');
      setReverseModal(null);
      setReverseReason('');
    } catch (err) {
      addToast(err.message, 'error');
    }
  };

  const invoiceColumns = [
    { key: 'id', label: 'Invoice #', render: (r) => <strong>{r.id}</strong> },
    {
      key: 'studentName',
      label: 'Student',
      render: (r) => (
        <div>
          <div>{r.studentName}</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.admissionNo}</div>
        </div>
      ),
    },
    { key: 'description', label: 'Description' },
    { key: 'netPayablePaise', label: 'Net Payable', render: (r) => formatPaise(r.netPayablePaise) },
    { key: 'balancePaise', label: 'Balance Due', render: (r) => <strong>{formatPaise(r.balancePaise)}</strong> },
    { key: 'dueDate', label: 'Due Date', render: (r) => formatDateIST(r.dueDate) },
    { key: 'status', label: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {canManageFees && r.balancePaise > 0 && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setPaymentModal(r);
                setPayForm({
                  amountRupees: String(r.balancePaise / 100),
                  mode: 'UPI QR at Office (Manual)',
                  referenceNo: `DEMO-${Date.now().toString().slice(-6)}`,
                });
              }}
            >
              Record Payment
            </button>
          )}
          {!canManageFees && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                addToast(`Discrepancy enquiry logged for ${r.id} (Demo). Accounts desk notified.`, 'info')
              }
            >
              Raise Discrepancy
            </button>
          )}
        </div>
      ),
    },
  ];

  const receiptColumns = [
    { key: 'receiptNumber', label: 'Receipt #', render: (r) => <strong>{r.receiptNumber}</strong> },
    { key: 'studentName', label: 'Student', render: (r) => `${r.studentName} (${r.admissionNo})` },
    { key: 'invoiceId', label: 'Invoice #' },
    { key: 'amountPaise', label: 'Amount', render: (r) => formatPaise(r.amountPaise) },
    { key: 'issuedAt', label: 'Issued On', render: (r) => formatDateTimeIST(r.issuedAt) },
    {
      key: 'status',
      label: 'Status',
      render: (r) => <StatusBadge status={r.status === 'Valid' ? 'Paid' : 'Reversed'} label={r.status} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (r) => (
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => setReceiptModal(r)}>
            <FileDown size={14} aria-hidden="true" /> View / Print
          </button>
          {canManageFees && r.status === 'Valid' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReverseModal(r)}>
              <RotateCcw size={14} aria-hidden="true" /> Reverse
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h1 className="page-title">Fees, Invoices & Immutable Receipts</h1>
            <DemoBadge text="Demo Payments Only" />
          </div>
          <p className="page-description">
            Amounts stored as integer paise. Sequential receipts cannot be edited or deleted; corrections use audited reversals.
          </p>
        </div>
        {canManageFees && (
          <button type="button" className="btn btn-primary" onClick={() => setInvoiceModal(true)}>
            <Plus size={16} aria-hidden="true" /> Issue Invoice
          </button>
        )}
      </div>

      <div className="tabs">
        <button type="button" className={`tab-btn ${tab === 'invoices' ? 'active' : ''}`} onClick={() => setTab('invoices')}>
          Invoices ({overview?.invoices.length || 0})
        </button>
        <button type="button" className={`tab-btn ${tab === 'receipts' ? 'active' : ''}`} onClick={() => setTab('receipts')}>
          Receipts ({overview?.receipts.length || 0})
        </button>
        <button type="button" className={`tab-btn ${tab === 'plans' ? 'active' : ''}`} onClick={() => setTab('plans')}>
          Fee Structures ({overview?.feeStructures.length || 0})
        </button>
      </div>

      {tab === 'invoices' && (
        <div className="filter-bar">
          <div className="search-input-wrap">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              className="form-control"
              placeholder="Search invoice #, student, admission no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select aria-label="Filter by invoice status" className="form-control" style={{ width: 'auto' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="ALL">All Statuses</option>
            <option value="Issued">Issued</option>
            <option value="Partially Paid">Partially Paid</option>
            <option value="Overdue">Overdue</option>
            <option value="Paid">Paid</option>
          </select>
        </div>
      )}

      <DataStateWrapper
        loading={loading}
        empty={tab === 'invoices' ? (overview?.invoices.length || 0) === 0 : tab === 'receipts' ? (overview?.receipts.length || 0) === 0 : false}
      >
        {tab === 'invoices' && (
          <ResponsiveTable columns={invoiceColumns} rows={overview?.invoices || []} renderMobileHeader={(r) => `${r.id} · ${r.studentName}`} />
        )}
        {tab === 'receipts' && (
          <ResponsiveTable columns={receiptColumns} rows={overview?.receipts || []} renderMobileHeader={(r) => r.receiptNumber} />
        )}
        {tab === 'plans' && (
          <div className="grid grid-cols-3">
            {(overview?.feeStructures || []).map((fp) => (
              <div key={fp.id} className="card">
                <h2 className="card-title">{fp.name}</h2>
                <p className="card-subtitle">Academic Year {fp.academicYear}</p>
                <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Hostel Fee:</span><strong>{formatPaise(fp.hostelFeePaise)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Mess Fee:</span><strong>{formatPaise(fp.messFeePaise)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Utilities:</span><strong>{formatPaise(fp.utilitiesPaise)}</strong></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Refundable Deposit:</span><strong>{formatPaise(fp.depositPaise)}</strong></div>
                </div>
              </div>
            ))}
          </div>
        )}
      </DataStateWrapper>

      {/* Issue Invoice Modal */}
      <Modal
        open={invoiceModal}
        title="Issue New Invoice"
        onClose={() => setInvoiceModal(false)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setInvoiceModal(false)}>Cancel</button>
            <button type="submit" form="inv-form" className="btn btn-primary">Issue Invoice</button>
          </>
        }
      >
        <form id="inv-form" onSubmit={handleCreateInvoice} className="form-grid">
          <FormField label="Student" htmlFor="inv-stu" required>
            <select id="inv-stu" className="form-control" value={invForm.studentId} onChange={(e) => setInvForm({ ...invForm, studentId: e.target.value })}>
              {hmsStore.state.students.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.admissionNo})</option>
              ))}
            </select>
          </FormField>
          <FormField label="Category" htmlFor="inv-cat" required>
            <select id="inv-cat" className="form-control" value={invForm.category} onChange={(e) => setInvForm({ ...invForm, category: e.target.value })}>
              <option>Admission</option>
              <option>Hostel & Mess</option>
              <option>Deposit</option>
              <option>Utilities</option>
              <option>Laundry</option>
              <option>Other</option>
            </select>
          </FormField>
          <FormField label="Description" htmlFor="inv-desc" required fullWidth>
            <input id="inv-desc" className="form-control" value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} required />
          </FormField>
          <FormField label="Amount (₹)" htmlFor="inv-amt" required>
            <input id="inv-amt" type="number" min={1} className="form-control" value={invForm.totalRupees} onChange={(e) => setInvForm({ ...invForm, totalRupees: e.target.value })} required />
          </FormField>
          <FormField label="Concession / Scholarship (₹)" htmlFor="inv-conc">
            <input id="inv-conc" type="number" min={0} className="form-control" value={invForm.concessionRupees} onChange={(e) => setInvForm({ ...invForm, concessionRupees: e.target.value })} />
          </FormField>
          <FormField label="Due Date" htmlFor="inv-due" required>
            <input id="inv-due" type="date" className="form-control" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} required />
          </FormField>
        </form>
      </Modal>

      {/* Record Manual Payment Modal */}
      <Modal
        open={Boolean(paymentModal)}
        title={`Record Manual Payment (Demo) — ${paymentModal?.id || ''}`}
        onClose={() => setPaymentModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setPaymentModal(null)}>Cancel</button>
            <button type="submit" form="pay-form" className="btn btn-primary">Confirm Payment & Issue Receipt</button>
          </>
        }
      >
        {paymentModal && (
          <form id="pay-form" onSubmit={handleRecordPayment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="alert alert-info">
              <ReceiptIndianRupee size={16} aria-hidden="true" />
              <span>Outstanding Balance: <strong>{formatPaise(paymentModal.balancePaise)}</strong> for {paymentModal.studentName}</span>
            </div>
            <FormField label="Amount Paid (₹)" htmlFor="pay-amt" required>
              <input id="pay-amt" type="number" min={1} max={paymentModal.balancePaise / 100} step="0.01" className="form-control" value={payForm.amountRupees} onChange={(e) => setPayForm({ ...payForm, amountRupees: e.target.value })} required />
            </FormField>
            <FormField label="Payment Mode" htmlFor="pay-mode" required>
              <select id="pay-mode" className="form-control" value={payForm.mode} onChange={(e) => setPayForm({ ...payForm, mode: e.target.value })}>
                <option>UPI QR at Office (Manual)</option>
                <option>Bank Transfer / NEFT (Manual)</option>
                <option>Cheque (Cleared)</option>
                <option>Cash Counter Receipt</option>
              </select>
            </FormField>
            <FormField label="Transaction / Cheque Reference" htmlFor="pay-ref" required>
              <input id="pay-ref" className="form-control" value={payForm.referenceNo} onChange={(e) => setPayForm({ ...payForm, referenceNo: e.target.value })} required />
            </FormField>
          </form>
        )}
      </Modal>

      {/* Receipt Preview / Print Modal */}
      <Modal
        open={Boolean(receiptModal)}
        title={`Official Fee Receipt — ${receiptModal?.receiptNumber || ''}`}
        onClose={() => setReceiptModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReceiptModal(null)}>Close</button>
            <button type="button" className="btn btn-primary" onClick={() => window.print()}>Print / Save PDF</button>
          </>
        }
      >
        {receiptModal && (
          <div style={{ border: '1px dashed var(--border-medium)', padding: 18, borderRadius: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <BrandLogo height={38} />
                <div>
                  <strong style={{ fontSize: 15 }}>Vidya Bhavan School Hostel</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Official Fee Receipt (Demo Copy)</div>
                </div>
              </div>
              <StatusBadge status={receiptModal.status === 'Valid' ? 'Paid' : 'Reversed'} label={receiptModal.status} />
            </div>
            <hr style={{ border: 'none', borderTop: '1px solid var(--border-light)' }} />
            <div className="grid grid-cols-2" style={{ fontSize: 13 }}>
              <div><strong>Receipt No:</strong> {receiptModal.receiptNumber}</div>
              <div><strong>Issued At:</strong> {formatDateTimeIST(receiptModal.issuedAt)}</div>
              <div><strong>Student:</strong> {receiptModal.studentName || '—'}</div>
              <div><strong>Invoice Ref:</strong> {receiptModal.invoiceId}</div>
              <div><strong>Amount Paid:</strong> {formatPaise(receiptModal.amountPaise)}</div>
              <div><strong>Issued By:</strong> {receiptModal.issuedBy}</div>
            </div>
            {receiptModal.adjustmentNote && (
              <div className="alert alert-danger">
                <strong>Reversal Note:</strong> {receiptModal.adjustmentNote}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Reverse Receipt Modal */}
      <Modal
        open={Boolean(reverseModal)}
        title={`Reverse Receipt ${reverseModal?.receiptNumber || ''}`}
        onClose={() => setReverseModal(null)}
        footer={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setReverseModal(null)}>Cancel</button>
            <button type="submit" form="rev-rcp-form" className="btn btn-danger">Confirm Reversal</button>
          </>
        }
      >
        <form id="rev-rcp-form" onSubmit={handleReverseReceipt}>
          <FormField label="Reversal / Adjustment Reason" htmlFor="rcp-reason" required hint="Receipts are never deleted; this creates an immutable reversal entry.">
            <textarea id="rcp-reason" className="form-control" rows={3} value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} required />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}

import { apiRequest, USE_MOCKS } from './apiClient';
import { hmsStore, withDelay } from './hmsStore';

export const feeService = {
  async getFeeOverview({ currentUser, status = 'ALL', search = '' } = {}) {
    if (!USE_MOCKS) {
      const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
      const data = await apiRequest(`/fees/overview${qs}`);
      return {
        feeStructures: (data.feeStructures || []).map((f) => ({ ...f, id: f._id })),
        invoices: (data.invoices || []).map((i) => ({ ...i, _mongoId: i._id })),
        payments: (data.payments || []).map((p) => ({ ...p, id: p._id })),
        receipts: (data.receipts || []).map((r) => ({
          ...r,
          id: r._id,
          studentName: r.studentId?.name || '—',
          admissionNo: r.studentId?.admissionNo || '—',
        })),
        refunds: (data.refunds || []).map((rf) => ({
          ...rf,
          id: rf._id,
          studentName: rf.studentId?.name || '—',
        })),
      };
    }

    let invoices = hmsStore.state.invoices.map((inv) => {
      const student = hmsStore.state.students.find((s) => s.id === inv.studentId);
      const netPayablePaise = Math.max(0, inv.totalPaise - inv.concessionPaise);
      const balancePaise = Math.max(0, netPayablePaise - inv.paidPaise);
      return {
        ...inv,
        studentName: student?.name || '—',
        admissionNo: student?.admissionNo || '—',
        netPayablePaise,
        balancePaise,
      };
    });

    let payments = hmsStore.state.payments.map((p) => {
      const student = hmsStore.state.students.find((s) => s.id === p.studentId);
      return { ...p, studentName: student?.name || '—' };
    });

    let receipts = hmsStore.state.receipts.map((r) => {
      const student = hmsStore.state.students.find((s) => s.id === r.studentId);
      return { ...r, studentName: student?.name || '—', admissionNo: student?.admissionNo || '—' };
    });

    let refunds = hmsStore.state.refunds.map((rf) => {
      const student = hmsStore.state.students.find((s) => s.id === rf.studentId);
      return { ...rf, studentName: student?.name || '—' };
    });

    let discrepancies = (hmsStore.state.discrepancies || []).map((d) => {
      const student = hmsStore.state.students.find((s) => s.id === d.studentId);
      return {
        ...d,
        studentName: student?.name || d.studentName || '—',
        admissionNo: student?.admissionNo || d.admissionNo || '—',
      };
    });

    if (currentUser?.role === 'STUDENT') {
      invoices = invoices.filter((i) => i.studentId === currentUser.studentId);
      payments = payments.filter((p) => p.studentId === currentUser.studentId);
      receipts = receipts.filter((r) => r.studentId === currentUser.studentId);
      refunds = refunds.filter((rf) => rf.studentId === currentUser.studentId);
      discrepancies = discrepancies.filter((d) => d.studentId === currentUser.studentId);
    } else if (currentUser?.role === 'GUARDIAN') {
      const wards = currentUser.wardStudentIds || [];
      invoices = invoices.filter((i) => wards.includes(i.studentId));
      payments = payments.filter((p) => wards.includes(p.studentId));
      receipts = receipts.filter((r) => wards.includes(r.studentId));
      refunds = refunds.filter((rf) => wards.includes(rf.studentId));
      discrepancies = discrepancies.filter((d) => wards.includes(d.studentId));
    }

    if (status && status !== 'ALL') invoices = invoices.filter((i) => i.status === status);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      invoices = invoices.filter(
        (i) =>
          i.id.toLowerCase().includes(q) ||
          i.studentName.toLowerCase().includes(q) ||
          i.admissionNo.toLowerCase().includes(q)
      );
    }

    return withDelay({
      feeStructures: hmsStore.state.feeStructures,
      invoices,
      payments,
      receipts,
      refunds,
      discrepancies,
    });
  },

  async createInvoice({ studentId, category, description, totalRupees, concessionRupees = 0, dueDate, academicYear }, actorName) {
    const totalPaise = Math.round(Number(totalRupees) * 100);
    const concessionPaise = Math.round(Number(concessionRupees || 0) * 100);
    if (!USE_MOCKS) {
      const data = await apiRequest('/fees/invoices', {
        method: 'POST',
        body: { studentId, category, description, totalPaise, concessionPaise, dueDate, academicYear },
      });
      return data.invoice;
    }

    if (totalPaise <= 0) throw new Error('Invoice amount must be greater than zero.');
    if (concessionPaise > totalPaise) throw new Error('Concession cannot exceed total amount.');

    const id = `INV-2026-${String(hmsStore.state.invoices.length + 1).padStart(3, '0')}`;
    const inv = {
      id,
      hostelId: 'H1',
      studentId,
      academicYear: academicYear || '2026-27',
      category,
      description,
      totalPaise,
      concessionPaise,
      paidPaise: 0,
      dueDate,
      status: 'Issued',
      issuedAt: new Date().toISOString(),
    };
    hmsStore.state.invoices.unshift(inv);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'INVOICE_ISSUED',
      module: 'Fees',
      recordId: id,
      summary: `Issued invoice ${id} for ₹${totalRupees}`,
    });
    hmsStore.emit();
    return withDelay(inv);
  },

  async recordManualPayment({ invoiceId, invoiceMongoId, amountRupees, mode, referenceNo }, actorName) {
    const amountPaise = Math.round(Number(amountRupees) * 100);
    if (!USE_MOCKS) {
      return apiRequest('/fees/payments/record', {
        method: 'POST',
        body: { invoiceId: invoiceMongoId || invoiceId, amountPaise, mode, referenceNo },
      });
    }

    const invoice = hmsStore.state.invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new Error('Invoice not found.');
    const netPayable = invoice.totalPaise - invoice.concessionPaise;
    const remaining = netPayable - invoice.paidPaise;
    if (amountPaise <= 0) throw new Error('Payment amount must be greater than ₹0.');
    if (amountPaise > remaining) {
      throw new Error(`Payment exceeds outstanding balance of ₹${(remaining / 100).toFixed(2)}.`);
    }

    const receiptNumber = hmsStore.nextReceiptNumber();
    const paymentId = hmsStore.nextId('PAY');

    const payment = {
      id: paymentId,
      hostelId: 'H1',
      invoiceId,
      studentId: invoice.studentId,
      amountPaise,
      mode,
      referenceNo: referenceNo.trim(),
      status: 'Successful',
      paidAt: new Date().toISOString(),
      recordedBy: actorName,
      receiptId: receiptNumber,
    };

    const receipt = {
      id: receiptNumber,
      receiptNumber,
      hostelId: 'H1',
      paymentId,
      invoiceId,
      studentId: invoice.studentId,
      amountPaise,
      issuedAt: new Date().toISOString(),
      issuedBy: actorName,
      status: 'Valid',
      adjustmentNote: null,
    };

    invoice.paidPaise += amountPaise;
    invoice.status = invoice.paidPaise >= netPayable ? 'Paid' : 'Partially Paid';

    hmsStore.state.payments.unshift(payment);
    hmsStore.state.receipts.unshift(receipt);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'PAYMENT_RECORDED',
      module: 'Fees',
      recordId: receiptNumber,
      summary: `Recorded ₹${amountRupees} (${mode}) against ${invoiceId}, issued receipt ${receiptNumber}`,
    });
    hmsStore.emit();
    return withDelay({ payment, receipt, invoice });
  },

  async reverseReceipt(receiptId, { reason }, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/fees/receipts/${receiptId}/reverse`, {
        method: 'POST',
        body: { reason },
      });
      return data.receipt;
    }

    if (!reason || reason.trim().length < 5) {
      throw new Error('Adjustment/reversal reason is required (receipts are never deleted).');
    }
    const receipt = hmsStore.state.receipts.find((r) => r.id === receiptId);
    if (!receipt || receipt.status === 'Reversed') throw new Error('Valid receipt not found.');
    const payment = hmsStore.state.payments.find((p) => p.id === receipt.paymentId);
    const invoice = hmsStore.state.invoices.find((i) => i.id === receipt.invoiceId);

    receipt.status = 'Reversed';
    receipt.adjustmentNote = `${reason.trim()} (Approved by ${actorName})`;
    if (payment) payment.status = 'Reversed';
    if (invoice) {
      invoice.paidPaise = Math.max(0, invoice.paidPaise - receipt.amountPaise);
      invoice.status = invoice.paidPaise === 0 ? 'Issued' : 'Partially Paid';
    }

    hmsStore.appendAudit({
      actor: actorName,
      action: 'RECEIPT_REVERSED',
      module: 'Fees',
      recordId: receiptId,
      summary: `Reversed receipt ${receiptId}: ${reason.trim()}`,
    });
    hmsStore.emit();
    return withDelay(receipt);
  },

  async requestRefund({ studentId, amountRupees, reason }, actorName) {
    const amountPaise = Math.round(Number(amountRupees || 0) * 100);
    if (!USE_MOCKS) {
      const data = await apiRequest('/fees/refunds', {
        method: 'POST',
        body: { studentId, amountPaise, reason },
      });
      return data.refund;
    }
    if (amountPaise <= 0 || !reason?.trim()) throw new Error('Positive amount and reason required.');
    const refund = {
      id: hmsStore.nextId('RFD'),
      studentId,
      amountPaise,
      reason: reason.trim(),
      status: 'Requested',
      createdAt: new Date().toISOString(),
    };
    hmsStore.state.refunds.unshift(refund);
    hmsStore.appendAudit({
      actor: actorName,
      action: 'REFUND_REQUESTED',
      module: 'Fees',
      recordId: refund.id,
      summary: `Requested refund of ₹${amountRupees}`,
    });
    hmsStore.emit();
    return withDelay(refund);
  },

  async decideRefund(refundId, status, actorName) {
    if (!USE_MOCKS) {
      const data = await apiRequest(`/fees/refunds/${refundId}/decision`, {
        method: 'PATCH',
        body: { status },
      });
      return data.refund;
    }
    const rf = hmsStore.state.refunds.find((r) => r.id === refundId);
    if (!rf) throw new Error('Refund not found.');
    rf.status = status;
    rf.approvedBy = actorName;
    hmsStore.appendAudit({
      actor: actorName,
      action: 'REFUND_UPDATED',
      module: 'Fees',
      recordId: refundId,
      summary: `Marked refund ${refundId} as ${status}`,
    });
    hmsStore.emit();
    return withDelay(rf);
  },

  async raiseDiscrepancy({ invoiceId, category, expectedRupees, reason }, currentUser) {
    if (!invoiceId) throw new Error('Invoice reference is required.');
    if (!category || !category.trim()) throw new Error('Please choose a discrepancy category.');
    if (!reason || reason.trim().length < 10) {
      throw new Error('Please provide a detailed explanation (at least 10 characters).');
    }
    const disputedPaise = expectedRupees !== '' && expectedRupees !== undefined
      ? Math.round(Number(expectedRupees) * 100)
      : null;
    if (disputedPaise !== null && (Number.isNaN(disputedPaise) || disputedPaise < 0)) {
      throw new Error('Expected amount must be a valid non-negative number.');
    }

    if (!USE_MOCKS) {
      return apiRequest('/support', {
        method: 'POST',
        body: {
          subject: `Fee Discrepancy: ${invoiceId} (${category.trim()})`,
          message: `${reason.trim()}${disputedPaise !== null ? ` | Expected amount: ₹${(disputedPaise / 100).toFixed(2)}` : ''}`,
        },
      });
    }

    const invoice = hmsStore.state.invoices.find((i) => i.id === invoiceId);
    if (!invoice) throw new Error('Invoice not found.');

    const record = {
      id: hmsStore.nextId('DSC'),
      invoiceId,
      studentId: invoice.studentId,
      category: category.trim(),
      expectedPaise: disputedPaise,
      reason: reason.trim(),
      status: 'Under Review',
      raisedBy: currentUser?.name || 'Student',
      resolutionNote: '',
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(hmsStore.state.discrepancies)) hmsStore.state.discrepancies = [];
    hmsStore.state.discrepancies.unshift(record);
    hmsStore.appendAudit({
      actor: currentUser?.name || 'Student',
      action: 'FEE_DISCREPANCY_RAISED',
      module: 'Fees',
      recordId: record.id,
      summary: `Raised fee discrepancy (${record.category}) on ${invoiceId}`,
    });
    hmsStore.pushNotification({
      userId: 'USR-4',
      title: `Fee Discrepancy ${record.id}`,
      message: `${record.raisedBy} flagged ${invoiceId}: ${record.category}`,
      link: '/app/fees',
    });
    hmsStore.emit();
    return withDelay(record);
  },

  async decideDiscrepancy(discrepancyId, { status, resolutionNote }, actorName) {
    if (!['Resolved', 'Rejected'].includes(status)) {
      throw new Error('Invalid discrepancy status.');
    }
    if (!resolutionNote || resolutionNote.trim().length < 5) {
      throw new Error('Resolution note must be at least 5 characters.');
    }
    const item = (hmsStore.state.discrepancies || []).find((d) => d.id === discrepancyId);
    if (!item) throw new Error('Discrepancy record not found.');
    item.status = status;
    item.resolutionNote = `${resolutionNote.trim()} (${actorName})`;
    hmsStore.appendAudit({
      actor: actorName,
      action: 'FEE_DISCREPANCY_UPDATED',
      module: 'Fees',
      recordId: discrepancyId,
      summary: `Marked fee discrepancy ${discrepancyId} as ${status}`,
    });
    hmsStore.emit();
    return withDelay(item);
  },
};

import express from 'express';
import { withTransaction } from '../config/db.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { FeeStructure, getNextSequence, Invoice, Payment, Receipt, Refund } from '../models/Finance.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { AppError } from '../utils/errors.js';
import { invoiceSchema, paymentRecordSchema, receiptReverseSchema } from '../validators/schemas.js';

export const feeRouter = express.Router();
feeRouter.use(authenticate);

feeRouter.get(
  '/overview',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };

    if (req.query.status && req.query.status !== 'ALL') {
      query.status = req.query.status;
    }

    const [feeStructures, rawInvoices, payments, receipts, refunds] = await Promise.all([
      FeeStructure.find({ hostelId: req.user.hostelId }).lean(),
      Invoice.find(query).populate('studentId', 'name admissionNo').sort({ issuedAt: -1 }).lean(),
      Payment.find({
        hostelId: req.user.hostelId,
        ...(query.studentId ? { studentId: query.studentId } : {}),
      })
        .populate('studentId', 'name')
        .sort({ paidAt: -1 })
        .lean(),
      Receipt.find({
        hostelId: req.user.hostelId,
        ...(query.studentId ? { studentId: query.studentId } : {}),
      })
        .populate('studentId', 'name admissionNo')
        .sort({ issuedAt: -1 })
        .lean(),
      Refund.find({
        hostelId: req.user.hostelId,
        ...(query.studentId ? { studentId: query.studentId } : {}),
      })
        .populate('studentId', 'name admissionNo')
        .sort({ createdAt: -1 })
        .lean(),
    ]);

    const invoices = rawInvoices.map((inv) => {
      const netPayablePaise = Math.max(0, inv.totalPaise - inv.concessionPaise);
      const balancePaise = Math.max(0, netPayablePaise - inv.paidPaise);
      return {
        ...inv,
        id: inv.invoiceNumber,
        studentName: inv.studentId?.name || '—',
        admissionNo: inv.studentId?.admissionNo || '—',
        netPayablePaise,
        balancePaise,
      };
    });

    res.json({ feeStructures, invoices, payments, receipts, refunds });
  }
);

feeRouter.post(
  '/invoices',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const data = invoiceSchema.parse(req.body);
    if (data.concessionPaise > data.totalPaise) {
      throw new AppError('Concession cannot exceed invoice total.', 400);
    }
    const student = await Student.findById(data.studentId);
    if (!student) throw new AppError('Student not found.', 404);

    const seq = await getNextSequence('invoice_2026');
    const invoiceNumber = `INV-2026-${String(seq).padStart(3, '0')}`;

    const invoice = await Invoice.create({
      invoiceNumber,
      hostelId: student.hostelId,
      studentId: student._id,
      academicYear: data.academicYear,
      category: data.category,
      description: data.description,
      totalPaise: data.totalPaise,
      concessionPaise: data.concessionPaise,
      dueDate: data.dueDate,
      status: 'Issued',
    });

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'INVOICE_ISSUED',
      module: 'Fees',
      recordId: invoiceNumber,
      summary: `Issued invoice ${invoiceNumber} for ${data.totalPaise} paise`,
      ip: req.ip,
    });

    res.status(201).json({ invoice });
  }
);

feeRouter.post(
  '/payments/record',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const data = paymentRecordSchema.parse(req.body);

    const result = await withTransaction(async (session) => {
      const invoice = await Invoice.findById(data.invoiceId).session(session);
      if (!invoice) throw new AppError('Invoice not found.', 404);

      const netPayable = invoice.totalPaise - invoice.concessionPaise;
      const remaining = netPayable - invoice.paidPaise;
      if (data.amountPaise > remaining) {
        throw new AppError('Payment amount exceeds remaining invoice balance.', 400, 'OVERPAYMENT');
      }

      const seq = await getNextSequence('receipt_2026', session);
      const receiptNumber = `RCP-2026-${String(seq).padStart(4, '0')}`;

      const [payment] = await Payment.create(
        [
          {
            hostelId: invoice.hostelId,
            invoiceId: invoice._id,
            studentId: invoice.studentId,
            amountPaise: data.amountPaise,
            mode: data.mode,
            referenceNo: data.referenceNo,
            status: 'Successful',
            recordedBy: req.user.name,
            receiptNumber,
          },
        ],
        { session }
      );

      const [receipt] = await Receipt.create(
        [
          {
            receiptNumber,
            hostelId: invoice.hostelId,
            paymentId: payment._id,
            invoiceId: invoice._id,
            studentId: invoice.studentId,
            amountPaise: data.amountPaise,
            issuedBy: req.user.name,
            status: 'Valid',
          },
        ],
        { session }
      );

      invoice.paidPaise += data.amountPaise;
      invoice.status = invoice.paidPaise >= netPayable ? 'Paid' : 'Partially Paid';
      await invoice.save({ session });

      await recordAudit({
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'PAYMENT_RECORDED',
        module: 'Fees',
        recordId: receiptNumber,
        summary: `Recorded ${data.amountPaise} paise against ${invoice.invoiceNumber}; receipt ${receiptNumber}`,
        ip: req.ip,
        session,
      });

      return { payment, receipt, invoice };
    });

    res.status(201).json(result);
  }
);

feeRouter.post(
  '/receipts/:id/reverse',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const { reason } = receiptReverseSchema.parse(req.body);

    const updated = await withTransaction(async (session) => {
      const receipt = await Receipt.findById(req.params.id).session(session);
      if (!receipt || receipt.status === 'Reversed') {
        throw new AppError('Valid receipt not found.', 404);
      }

      receipt.status = 'Reversed';
      receipt.adjustmentNote = `${reason} (Approved by ${req.user.name})`;
      await receipt.save({ session });

      await Payment.findByIdAndUpdate(receipt.paymentId, { status: 'Reversed' }, { session });

      const invoice = await Invoice.findById(receipt.invoiceId).session(session);
      if (invoice) {
        invoice.paidPaise = Math.max(0, invoice.paidPaise - receipt.amountPaise);
        invoice.status = invoice.paidPaise === 0 ? 'Issued' : 'Partially Paid';
        await invoice.save({ session });
      }

      await recordAudit({
        actor: req.user.name,
        actorUserId: req.user._id,
        action: 'RECEIPT_REVERSED',
        module: 'Fees',
        recordId: receipt.receiptNumber,
        summary: `Reversed receipt ${receipt.receiptNumber}: ${reason}`,
        ip: req.ip,
        session,
      });

      return receipt;
    });

    res.json({ receipt: updated });
  }
);

feeRouter.post(
  '/refunds',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const targetStudentId =
      req.user.role === 'STUDENT' ? req.user.studentId : req.body.studentId;
    const amountPaise = Math.round(Number(req.body.amountPaise || 0));
    if (!targetStudentId || amountPaise <= 0 || !req.body.reason) {
      throw new AppError('Student, positive amount, and reason are required for refund.', 400);
    }

    const refund = await Refund.create({
      hostelId: req.user.hostelId,
      studentId: targetStudentId,
      amountPaise,
      reason: String(req.body.reason).trim(),
      status: 'Requested',
    });

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'REFUND_REQUESTED',
      module: 'Fees',
      recordId: refund._id,
      summary: `Requested refund of ${amountPaise} paise`,
      ip: req.ip,
    });

    res.status(201).json({ refund });
  }
);

feeRouter.patch(
  '/refunds/:id/decision',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const status = req.body.status;
    if (!['Approved', 'Processed', 'Rejected'].includes(status)) {
      throw new AppError('Invalid refund status.', 400);
    }
    const refund = await Refund.findByIdAndUpdate(
      req.params.id,
      { status, approvedBy: req.user.name },
      { new: true }
    );
    if (!refund) throw new AppError('Refund not found.', 404);

    await recordAudit({
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'REFUND_UPDATED',
      module: 'Fees',
      recordId: refund._id,
      summary: `Refund marked ${status}`,
      ip: req.ip,
    });

    res.json({ refund });
  }
);

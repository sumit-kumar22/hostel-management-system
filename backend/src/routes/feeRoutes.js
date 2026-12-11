import crypto from 'node:crypto';
import express from 'express';
import { withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { authenticate, requireRoles } from '../middleware/auth.js';
import { FeeStructure, getNextSequence, Invoice, Payment, Receipt, Refund } from '../models/Finance.js';
import { Student } from '../models/Student.js';
import { recordAudit } from '../utils/audit.js';
import { safeEqual } from '../utils/crypto.js';
import { AppError } from '../utils/errors.js';
import { assertSameHostel, assertStudentOwnershipScope, assertValidObjectId } from '../utils/scope.js';
import {
  invoiceSchema,
  paymentRecordSchema,
  receiptReverseSchema,
  refundCreateSchema,
  refundDecisionSchema,
  webhookPaymentSchema,
} from '../validators/schemas.js';

export const feeRouter = express.Router();
export const feeWebhookRouter = express.Router();

// Server-verified Payment Gateway Webhook (uses cryptographic HMAC signature instead of browser session cookie)
feeWebhookRouter.post('/', async (req, res) => {
  const sigHeader = String(req.get('x-hms-webhook-signature') || '').trim();
  const payloadBytes = req.rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
  const expectedSig = crypto.createHmac('sha256', env.webhookSecret).update(payloadBytes).digest('hex');

  if (!sigHeader || !safeEqual(sigHeader, expectedSig)) {
    throw new AppError('Invalid webhook signature.', 401, 'INVALID_WEBHOOK_SIGNATURE');
  }

  const data = webhookPaymentSchema.parse(req.body);
  if (data.status !== 'captured') {
    return res.json({ ok: true, ignored: true });
  }

  const existingGateway = await Payment.findOne({ gatewayRef: data.gatewayRef }).lean();
  if (existingGateway) {
    return res.status(200).json({ ok: true, duplicate: true, payment: existingGateway });
  }

  const result = await withTransaction(async (session) => {
    const invoice = await Invoice.findById(data.invoiceId).session(session);
    if (!invoice) throw new AppError('Invoice not found.', 404);

    const netPayable = invoice.totalPaise - invoice.concessionPaise;
    const remaining = netPayable - invoice.paidPaise;
    if (remaining <= 0 || data.amountPaise > remaining) {
      throw new AppError('Webhook amount does not match outstanding invoice balance.', 409, 'OVERPAYMENT');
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
          mode: 'Verified Payment Gateway Webhook',
          referenceNo: data.eventId,
          gatewayRef: data.gatewayRef,
          status: 'Successful',
          recordedBy: 'Payment Gateway Webhook',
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
          issuedBy: 'Payment Gateway Webhook',
          status: 'Valid',
        },
      ],
      { session }
    );

    invoice.paidPaise += data.amountPaise;
    invoice.status = invoice.paidPaise >= netPayable ? 'Paid' : 'Partially Paid';
    await invoice.save({ session });

    await recordAudit({
      hostelId: invoice.hostelId,
      actor: 'Payment Gateway Webhook',
      action: 'WEBHOOK_PAYMENT_VERIFIED',
      module: 'Fees',
      recordId: receiptNumber,
      summary: `Verified gateway payment ${data.gatewayRef} (${data.amountPaise} paise) for ${invoice.invoiceNumber}`,
      ip: req.ip,
      session,
    });

    return { payment, receipt, invoice };
  });

  return res.status(201).json({ ok: true, ...result });
});

feeRouter.use(authenticate);

feeRouter.get(
  '/overview',
  requireRoles('SUPER_ADMIN', 'HOSTEL_ADMIN', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN'),
  async (req, res) => {
    const query = { hostelId: req.user.hostelId };
    if (req.user.role === 'STUDENT') query.studentId = req.user.studentId;
    if (req.user.role === 'GUARDIAN') query.studentId = { $in: req.user.wardStudentIds || [] };

    if (typeof req.query.status === 'string' && req.query.status && req.query.status !== 'ALL') {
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
    const student = await Student.findById(data.studentId);
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    // Server-side amount calculation when feeStructureId is provided
    let computedTotalPaise = data.totalPaise;
    if (data.feeStructureId) {
      const structure = await FeeStructure.findById(data.feeStructureId).lean();
      if (!structure) throw new AppError('Fee structure not found.', 404);
      assertSameHostel(structure, req.user);
      computedTotalPaise =
        structure.hostelFeePaise + structure.messFeePaise + structure.utilitiesPaise;
    }
    if (!computedTotalPaise || computedTotalPaise < 100) {
      throw new AppError('Provide either feeStructureId or valid totalPaise >= 100.', 400);
    }
    if (data.concessionPaise > computedTotalPaise) {
      throw new AppError('Concession cannot exceed invoice total.', 400);
    }

    const seq = await getNextSequence('invoice_2026');
    const invoiceNumber = `INV-2026-${String(seq).padStart(3, '0')}`;

    const invoice = await Invoice.create({
      invoiceNumber,
      hostelId: student.hostelId,
      studentId: student._id,
      academicYear: data.academicYear,
      category: data.category,
      description: data.description,
      totalPaise: computedTotalPaise,
      concessionPaise: data.concessionPaise,
      dueDate: data.dueDate,
      status: 'Issued',
    });

    await recordAudit({
      hostelId: student.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'INVOICE_ISSUED',
      module: 'Fees',
      recordId: invoiceNumber,
      summary: `Issued invoice ${invoiceNumber} for ${computedTotalPaise} paise`,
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
      assertSameHostel(invoice, req.user);

      const dupRef = await Payment.findOne({
        hostelId: invoice.hostelId,
        referenceNo: data.referenceNo.trim(),
        status: { $ne: 'Reversed' },
      }).session(session);
      if (dupRef) {
        throw new AppError(
          `Duplicate payment reference number ${data.referenceNo} already recorded.`,
          409,
          'DUPLICATE_PAYMENT_REFERENCE'
        );
      }

      const netPayable = invoice.totalPaise - invoice.concessionPaise;
      const remaining = netPayable - invoice.paidPaise;
      if (remaining <= 0) {
        throw new AppError('Invoice is already fully paid.', 409, 'INVOICE_ALREADY_PAID');
      }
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
            referenceNo: data.referenceNo.trim(),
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
        hostelId: invoice.hostelId,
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

// Explicit refusal if anyone tries to edit or delete an issued receipt
async function blockReceiptMutation(req, _res, next) {
  await recordAudit({
    hostelId: req.user?.hostelId || null,
    actor: `${req.user?.name || 'Unknown'} (${req.user?.role || 'Unknown'})`,
    actorUserId: req.user?._id || null,
    action: 'RECEIPT_TAMPER_BLOCKED',
    module: 'Fees',
    recordId: req.params.id || 'unknown',
    summary: `Blocked ${req.method} attempt on immutable receipt`,
    ip: req.ip,
  });
  return next(
    new AppError(
      'Official receipts are immutable and cannot be edited or deleted. Issue a reversal with reason instead.',
      403,
      'IMMUTABLE_RECEIPT'
    )
  );
}

feeRouter.put('/receipts/:id', blockReceiptMutation);
feeRouter.patch('/receipts/:id', blockReceiptMutation);
feeRouter.delete('/receipts/:id', blockReceiptMutation);

feeRouter.post(
  '/receipts/:id/reverse',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'receipt ID');
    const { reason } = receiptReverseSchema.parse(req.body);

    const updated = await withTransaction(async (session) => {
      const receipt = await Receipt.findById(id).session(session);
      if (!receipt || receipt.status === 'Reversed') {
        throw new AppError('Valid receipt not found.', 404);
      }
      assertSameHostel(receipt, req.user);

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
        hostelId: receipt.hostelId,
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
    const data = refundCreateSchema.parse(req.body);
    const targetStudentId =
      req.user.role === 'STUDENT' ? String(req.user.studentId) : data.studentId;
    const validStudentId = assertValidObjectId(targetStudentId, 'studentId');
    assertStudentOwnershipScope(validStudentId, req.user, 'You can only request refunds for yourself or your ward.');

    const student = await Student.findById(validStudentId).lean();
    if (!student) throw new AppError('Student not found.', 404);
    assertSameHostel(student, req.user);

    const refund = await Refund.create({
      hostelId: student.hostelId,
      studentId: student._id,
      amountPaise: data.amountPaise,
      reason: data.reason,
      status: 'Requested',
    });

    await recordAudit({
      hostelId: student.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'REFUND_REQUESTED',
      module: 'Fees',
      recordId: refund._id,
      summary: `Requested refund of ${data.amountPaise} paise`,
      ip: req.ip,
    });

    res.status(201).json({ refund });
  }
);

feeRouter.patch(
  '/refunds/:id/decision',
  requireRoles('HOSTEL_ADMIN', 'ACCOUNTANT'),
  async (req, res) => {
    const id = assertValidObjectId(req.params.id, 'refund ID');
    const { status } = refundDecisionSchema.parse(req.body);
    const existing = await Refund.findById(id);
    if (!existing) throw new AppError('Refund not found.', 404);
    assertSameHostel(existing, req.user);

    existing.status = status;
    existing.approvedBy = req.user.name;
    await existing.save();

    await recordAudit({
      hostelId: existing.hostelId,
      actor: req.user.name,
      actorUserId: req.user._id,
      action: 'REFUND_UPDATED',
      module: 'Fees',
      recordId: existing._id,
      summary: `Refund marked ${status}`,
      ip: req.ip,
    });

    res.json({ refund: existing });
  }
);

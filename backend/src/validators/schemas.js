import { z } from 'zod';
import { USER_ROLES } from '../models/User.js';
import { BED_STATUSES } from '../models/Structure.js';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format');

const BANNED_PASSWORDS = new Set([
  'demo@1234',
  'password123',
  'password@123',
  'admin@123',
  '1234567890',
  'qwerty@123',
  'hostel@123',
]);

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password must not exceed 128 characters')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one digit')
  .regex(/[^A-Za-z0-9]/, 'Password must include at least one special character')
  .refine((val) => !BANNED_PASSWORDS.has(val.toLowerCase()), 'Password is too common or a seeded default');

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1, 'Identifier is required').max(120),
    password: z.string().min(1, 'Password is required').max(128),
    otp: z.string().trim().regex(/^\d{6}$/).optional(),
  })
  .strict();

export const mfaVerifySchema = z
  .object({
    challengeToken: z.string().trim().min(20).max(200),
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  })
  .strict();

export const mfaConfirmSchema = z
  .object({
    otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordSchema,
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    identifier: z.string().trim().min(1, 'Identifier is required').max(120),
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(10).max(200),
    newPassword: strongPasswordSchema,
  })
  .strict();

export const buildingSchema = z
  .object({
    hostelId: objectIdSchema.optional(),
    name: z.string().trim().min(2).max(120),
    code: z.string().trim().min(2).max(16),
    category: z.enum(['Boys', 'Girls', 'General']),
  })
  .strict();

export const floorSchema = z
  .object({
    buildingId: objectIdSchema,
    name: z.string().trim().min(2).max(80),
    number: z.coerce.number().int().min(-2).max(50),
  })
  .strict();

export const roomSchema = z
  .object({
    buildingId: objectIdSchema,
    floorId: objectIdSchema,
    code: z.string().trim().min(2).max(16),
    type: z.string().trim().min(2).max(60),
    capacity: z.coerce.number().int().min(1).max(12),
    category: z.enum(['Boys', 'Girls', 'General']),
    feePlanCode: z.string().trim().max(32).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();

export const bedStatusSchema = z
  .object({
    status: z.enum(BED_STATUSES),
  })
  .strict();

export const admissionSchema = z
  .object({
    admissionNo: z.string().trim().min(3).max(40),
    name: z.string().trim().min(2).max(120),
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DOB must be YYYY-MM-DD'),
    genderCategory: z.enum(['Boys', 'Girls']),
    phone: z.string().trim().min(10).max(20),
    email: z.string().email().max(120).optional().or(z.literal('')),
    address: z.string().trim().min(5).max(300),
    guardianName: z.string().trim().min(2).max(120),
    guardianRelationship: z.string().trim().min(2).max(60),
    guardianPhone: z.string().trim().min(10).max(20),
    guardianEmail: z.string().email().max(120).optional().or(z.literal('')),
    classCourse: z.string().trim().min(2).max(80),
    academicYear: z.string().trim().min(4).max(20),
    maskedIdProof: z.string().trim().max(40).optional(),
    submitNow: z.boolean().optional(),
  })
  .strict();

export const admissionStatusSchema = z
  .object({
    status: z.enum(['Submitted', 'Correction Requested', 'Approved', 'Rejected', 'Active', 'Checked Out']),
    notes: z.string().max(500).optional(),
  })
  .strict();

export const consentSchema = z
  .object({
    studentId: objectIdSchema,
    method: z.string().trim().min(3).max(100),
  })
  .strict();

export const consentWithdrawSchema = z
  .object({
    reason: z.string().trim().min(5, 'Withdrawal reason must be at least 5 characters').max(400),
  })
  .strict();

export const allocateBedSchema = z
  .object({
    studentId: objectIdSchema,
    bedId: objectIdSchema,
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    checklist: z
      .object({
        idVerified: z.boolean().optional(),
        consentVerified: z.boolean().optional(),
        depositPaid: z.boolean().optional(),
        keysHandedOver: z.boolean().optional(),
        roomConditionNotes: z.string().max(400).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const transferRequestSchema = z
  .object({
    studentId: objectIdSchema.optional(),
    requestedBedId: objectIdSchema,
    reason: z.string().trim().min(5).max(400),
  })
  .strict();

export const transferDecisionSchema = z
  .object({
    approve: z.boolean(),
    notes: z.string().max(400).optional(),
  })
  .strict();

export const checkoutSchema = z
  .object({
    duesCleared: z.boolean(),
    propertyReturned: z.boolean(),
    inspectionNotes: z.string().max(500).optional(),
    depositRefundPaise: z.coerce.number().int().min(0).max(50000000).default(0),
  })
  .strict();

export const invoiceSchema = z
  .object({
    studentId: objectIdSchema,
    feeStructureId: objectIdSchema.optional(),
    academicYear: z.string().trim().min(4).max(20),
    category: z.string().trim().min(2).max(80),
    description: z.string().trim().min(3).max(200),
    totalPaise: z.coerce.number().int().min(100).max(50000000).optional(),
    concessionPaise: z.coerce.number().int().min(0).max(50000000).default(0),
    dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .strict();

export const paymentRecordSchema = z
  .object({
    invoiceId: objectIdSchema,
    amountPaise: z.coerce.number().int().min(1).max(50000000),
    mode: z.string().trim().min(2).max(80),
    referenceNo: z.string().trim().min(3).max(80),
  })
  .strict();

export const webhookPaymentSchema = z
  .object({
    eventId: z.string().trim().min(4).max(100),
    invoiceId: objectIdSchema,
    gatewayRef: z.string().trim().min(4).max(100),
    amountPaise: z.coerce.number().int().min(1).max(50000000),
    status: z.enum(['captured', 'failed']),
  })
  .strict();

export const receiptReverseSchema = z
  .object({
    reason: z.string().trim().min(5, 'Reversal reason must be at least 5 characters').max(400),
  })
  .strict();

export const refundCreateSchema = z
  .object({
    studentId: objectIdSchema.optional(),
    amountPaise: z.coerce.number().int().min(1).max(50000000),
    reason: z.string().trim().min(5).max(400),
  })
  .strict();

export const refundDecisionSchema = z
  .object({
    status: z.enum(['Approved', 'Processed', 'Rejected']),
  })
  .strict();

export const complaintSchema = z
  .object({
    studentId: objectIdSchema.optional(),
    category: z.string().trim().min(2).max(80),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(5).max(2000),
    location: z.string().trim().min(2).max(120),
    priority: z.enum(['Emergency', 'High', 'Medium', 'Low']),
  })
  .strict();

export const complaintTransitionSchema = z
  .object({
    nextStatus: z.string().trim().min(1).max(40),
    assignedTo: z.string().trim().max(120).optional(),
    note: z.string().max(500).optional(),
    internalNote: z.string().max(500).optional(),
  })
  .strict();

export const maintenanceTaskSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    location: z.string().trim().min(2).max(120),
    scheduledDate: z.string().trim().min(4).max(40),
    assignedTo: z.string().trim().max(120).optional(),
    notes: z.string().max(500).optional(),
  })
  .strict();

export const leaveApplySchema = z
  .object({
    studentId: objectIdSchema.optional(),
    type: z.enum(['Day Out', 'Overnight', 'Home Visit', 'Emergency']),
    fromAt: z.string().min(1).max(60),
    expectedReturnAt: z.string().min(1).max(60),
    destination: z.string().trim().min(2).max(160),
    reason: z.string().trim().min(3).max(500),
    accompanyingPerson: z.string().trim().min(2).max(120),
    isEmergencyException: z.boolean().optional(),
  })
  .strict();

export const leaveGuardianDecisionSchema = z
  .object({
    approve: z.boolean(),
    method: z.string().trim().min(2).max(80),
    phoneCalled: z.string().max(30).optional().nullable(),
    notes: z.string().max(500).optional(),
  })
  .strict();

export const leaveWardenDecisionSchema = z
  .object({
    approve: z.boolean(),
    notes: z.string().max(500).optional(),
  })
  .strict();

export const noticeSchema = z
  .object({
    type: z.enum(['general', 'fee', 'mess', 'maintenance', 'holiday', 'rules', 'emergency', 'event']),
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(5).max(3000),
    targetAudience: z.string().max(120).optional(),
    pinned: z.boolean().optional(),
    expiresAt: z.string().max(60).optional().nullable(),
  })
  .strict();

export const staffSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    role: z.enum(USER_ROLES),
    phone: z.string().trim().min(10).max(20),
    email: z.string().email().max(120),
    assignedBuildings: z.array(objectIdSchema).optional(),
    dutyShift: z.string().max(60).optional(),
  })
  .strict();

export const staffRoleUpdateSchema = z
  .object({
    role: z.enum(USER_ROLES),
    assignedBuildings: z.array(objectIdSchema).optional(),
    reason: z.string().trim().min(3).max(300).optional(),
  })
  .strict();

export const staffDeactivateSchema = z
  .object({
    handoverTo: z.string().trim().min(2).max(120),
  })
  .strict();

export const supportRequestSchema = z
  .object({
    subject: z.string().trim().min(3).max(160),
    message: z.string().trim().min(5).max(2000),
  })
  .strict();

export const idCardGenerateSchema = z
  .object({
    studentId: objectIdSchema,
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const idCardBulkSchema = z
  .object({
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const idCardBlockSchema = z
  .object({
    reason: z.string().trim().min(3).max(300),
  })
  .strict();

export const idCardReplaceSchema = z
  .object({
    reason: z.string().trim().min(3).max(300).optional(),
    markLost: z.boolean().optional(),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

export const gateVerifySchema = z
  .object({
    qrToken: z.string().max(200).optional().nullable(),
    gateLocation: z.string().trim().max(80).optional(),
    intendedDirection: z.enum(['ENTRY', 'EXIT']).optional().nullable(),
  })
  .strict();

export const gateMovementSchema = z
  .object({
    qrToken: z.string().max(200).optional().nullable(),
    studentId: objectIdSchema.optional(),
    gateLocation: z.string().trim().max(80).optional(),
    isCorrection: z.boolean().optional(),
    correctionReason: z.string().max(300).optional(),
  })
  .strict();

export const healthRecordSchema = z
  .object({
    bloodGroup: z.string().trim().max(16).optional(),
    allergies: z.string().max(500).optional(),
    conditions: z.string().max(500).optional(),
    medications: z.string().max(500).optional(),
    doctorContact: z.string().max(200).optional(),
    clinicalNotes: z.string().max(2000).optional(),
  })
  .strict();

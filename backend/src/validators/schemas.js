import { z } from 'zod';
import { USER_ROLES } from '../models/User.js';
import { BED_STATUSES } from '../models/Structure.js';

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Identifier is required'),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Identifier is required'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(10),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
});

export const buildingSchema = z.object({
  hostelId: z.string().optional(),
  name: z.string().trim().min(2),
  code: z.string().trim().min(2).max(16),
  category: z.enum(['Boys', 'Girls', 'General']),
});

export const floorSchema = z.object({
  buildingId: z.string().min(1),
  name: z.string().trim().min(2),
  number: z.coerce.number().int().min(-2).max(50),
});

export const roomSchema = z.object({
  buildingId: z.string().min(1),
  floorId: z.string().min(1),
  code: z.string().trim().min(2).max(16),
  type: z.string().trim().min(2),
  capacity: z.coerce.number().int().min(1).max(12),
  category: z.enum(['Boys', 'Girls', 'General']),
  feePlanCode: z.string().optional(),
  notes: z.string().optional(),
});

export const bedStatusSchema = z.object({
  status: z.enum(BED_STATUSES),
});

export const admissionSchema = z.object({
  admissionNo: z.string().trim().min(3),
  name: z.string().trim().min(2),
  dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'DOB must be YYYY-MM-DD'),
  genderCategory: z.enum(['Boys', 'Girls']),
  phone: z.string().trim().min(10),
  email: z.string().email().optional().or(z.literal('')),
  address: z.string().trim().min(5),
  guardianName: z.string().trim().min(2),
  guardianRelationship: z.string().trim().min(2),
  guardianPhone: z.string().trim().min(10),
  guardianEmail: z.string().email().optional().or(z.literal('')),
  classCourse: z.string().trim().min(2),
  academicYear: z.string().trim().min(4),
  maskedIdProof: z.string().trim().optional(),
  submitNow: z.boolean().optional(),
});

export const admissionStatusSchema = z.object({
  status: z.enum(['Submitted', 'Correction Requested', 'Approved', 'Rejected', 'Active', 'Checked Out']),
  notes: z.string().optional(),
});

export const consentSchema = z.object({
  studentId: z.string().min(1),
  method: z.string().trim().min(3),
});

export const allocateBedSchema = z.object({
  studentId: z.string().min(1),
  bedId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  checklist: z
    .object({
      idVerified: z.boolean().optional(),
      consentVerified: z.boolean().optional(),
      depositPaid: z.boolean().optional(),
      keysHandedOver: z.boolean().optional(),
      roomConditionNotes: z.string().optional(),
    })
    .optional(),
});

export const transferRequestSchema = z.object({
  requestedBedId: z.string().min(1),
  reason: z.string().trim().min(5),
});

export const transferDecisionSchema = z.object({
  approve: z.boolean(),
  notes: z.string().optional(),
});

export const checkoutSchema = z.object({
  duesCleared: z.boolean(),
  propertyReturned: z.boolean(),
  inspectionNotes: z.string().optional(),
  depositRefundPaise: z.coerce.number().int().min(0).default(0),
});

export const invoiceSchema = z.object({
  studentId: z.string().min(1),
  academicYear: z.string().trim().min(4),
  category: z.string().trim().min(2),
  description: z.string().trim().min(3),
  totalPaise: z.coerce.number().int().min(100),
  concessionPaise: z.coerce.number().int().min(0).default(0),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const paymentRecordSchema = z.object({
  invoiceId: z.string().min(1),
  amountPaise: z.coerce.number().int().min(1),
  mode: z.string().trim().min(2),
  referenceNo: z.string().trim().min(3),
});

export const receiptReverseSchema = z.object({
  reason: z.string().trim().min(5, 'Reversal reason must be at least 5 characters'),
});

export const complaintSchema = z.object({
  studentId: z.string().optional(),
  category: z.string().trim().min(2),
  title: z.string().trim().min(3),
  description: z.string().trim().min(5),
  location: z.string().trim().min(2),
  priority: z.enum(['Emergency', 'High', 'Medium', 'Low']),
});

export const complaintTransitionSchema = z.object({
  nextStatus: z.string().min(1),
  assignedTo: z.string().optional(),
  note: z.string().optional(),
  internalNote: z.string().optional(),
});

export const leaveApplySchema = z.object({
  studentId: z.string().optional(),
  type: z.enum(['Day Out', 'Overnight', 'Home Visit', 'Emergency']),
  fromAt: z.string().min(1),
  expectedReturnAt: z.string().min(1),
  destination: z.string().trim().min(2),
  reason: z.string().trim().min(3),
  accompanyingPerson: z.string().trim().min(2),
  isEmergencyException: z.boolean().optional(),
});

export const leaveGuardianDecisionSchema = z.object({
  approve: z.boolean(),
  method: z.string().trim().min(2),
  phoneCalled: z.string().optional().nullable(),
  notes: z.string().optional(),
});

export const leaveWardenDecisionSchema = z.object({
  approve: z.boolean(),
  notes: z.string().optional(),
});

export const noticeSchema = z.object({
  type: z.enum(['general', 'fee', 'mess', 'maintenance', 'holiday', 'rules', 'emergency', 'event']),
  title: z.string().trim().min(3),
  body: z.string().trim().min(5),
  targetAudience: z.string().optional(),
  pinned: z.boolean().optional(),
  expiresAt: z.string().optional().nullable(),
});

export const staffSchema = z.object({
  name: z.string().trim().min(2),
  role: z.enum(USER_ROLES),
  phone: z.string().trim().min(10),
  email: z.string().email(),
  assignedBuildings: z.array(z.string()).optional(),
  dutyShift: z.string().optional(),
});

export const staffDeactivateSchema = z.object({
  handoverTo: z.string().trim().min(2),
});

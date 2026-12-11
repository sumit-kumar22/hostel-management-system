import mongoose from 'mongoose';
import { USER_ROLES } from './User.js';

const noticeSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    type: {
      type: String,
      enum: ['general', 'fee', 'mess', 'maintenance', 'holiday', 'rules', 'emergency', 'event'],
      default: 'general',
    },
    title: { type: String, required: true },
    body: { type: String, required: true },
    targetAudience: { type: String, default: 'All Residents & Staff' },
    pinned: { type: Boolean, default: false },
    publishedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null },
    publishedBy: { type: String, required: true },
    acknowledgedByUserIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    link: { type: String, default: '/app/notices' },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const staffSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    name: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true },
    phone: { type: String, required: true },
    email: { type: String, required: true },
    assignedBuildings: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Building' }],
    dutyShift: { type: String, default: 'General' },
    active: { type: Boolean, default: true },
    handoverTo: { type: String, default: null },
  },
  { timestamps: true }
);

const supportRequestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    submittedBy: { type: String, required: true },
    subject: { type: String, required: true },
    message: { type: String, required: true },
    status: { type: String, enum: ['Open', 'Resolved'], default: 'Open' },
  },
  { timestamps: true }
);

export const Notice = mongoose.model('Notice', noticeSchema);
export const Notification = mongoose.model('Notification', notificationSchema);
export const Staff = mongoose.model('Staff', staffSchema);
export const SupportRequest = mongoose.model('SupportRequest', supportRequestSchema);

import mongoose from 'mongoose';

export const COMPLAINT_TRANSITIONS = {
  Submitted: ['Under Review'],
  'Under Review': ['Assigned', 'Closed'],
  Assigned: ['In Progress'],
  'In Progress': ['Waiting for Student', 'Resolved'],
  'Waiting for Student': ['In Progress', 'Closed'],
  Resolved: ['Closed', 'Reopened'],
  Reopened: ['Assigned'],
  Closed: [],
};

const complaintSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true },
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    category: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    location: { type: String, required: true },
    priority: { type: String, enum: ['Emergency', 'High', 'Medium', 'Low'], default: 'Medium' },
    status: {
      type: String,
      enum: Object.keys(COMPLAINT_TRANSITIONS),
      default: 'Submitted',
    },
    assignedTo: { type: String, default: null },
    dueAt: { type: Date, required: true },
    internalNotes: { type: String, default: '' },
    history: [
      {
        status: String,
        by: String,
        at: { type: Date, default: Date.now },
        note: String,
      },
    ],
  },
  { timestamps: true }
);

const maintenanceTaskSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true },
    type: { type: String, default: 'Planned Maintenance' },
    title: { type: String, required: true },
    location: { type: String, required: true },
    scheduledDate: { type: String, required: true },
    assignedTo: { type: String, default: 'Maintenance Team' },
    status: { type: String, enum: ['Assigned', 'In Progress', 'Completed'], default: 'Assigned' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

const leaveApplicationSchema = new mongoose.Schema(
  {
    outpassNumber: { type: String, required: true, unique: true },
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', default: null },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true, index: true },
    type: { type: String, enum: ['Day Out', 'Overnight', 'Home Visit', 'Emergency'], required: true },
    fromAt: { type: Date, required: true },
    expectedReturnAt: { type: Date, required: true },
    destination: { type: String, required: true },
    reason: { type: String, required: true },
    accompanyingPerson: { type: String, required: true },
    isEmergencyException: { type: Boolean, default: false },
    status: {
      type: String,
      enum: [
        'Draft',
        'Submitted',
        'Guardian Pending',
        'Warden Pending',
        'Approved',
        'Rejected',
        'More Information Needed',
        'Cancelled',
        'Exited',
        'Returned',
        'Overdue',
        'Expired',
      ],
      default: 'Guardian Pending',
    },
    guardianApproval: {
      approved: { type: Boolean, default: null },
      method: { type: String, default: null },
      phoneCalled: { type: String, default: null },
      calledAt: { type: Date, default: null },
      notes: { type: String, default: '' },
      by: { type: String, default: null },
    },
    wardenDecision: {
      approved: { type: Boolean, default: null },
      by: { type: String, default: null },
      at: { type: Date, default: null },
      notes: { type: String, default: '' },
    },
    exitedAt: { type: Date, default: null },
    returnedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const Complaint = mongoose.model('Complaint', complaintSchema);
export const MaintenanceTask = mongoose.model('MaintenanceTask', maintenanceTaskSchema);
export const LeaveApplication = mongoose.model('LeaveApplication', leaveApplicationSchema);

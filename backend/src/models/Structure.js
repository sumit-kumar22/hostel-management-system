import mongoose from 'mongoose';

const hostelSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    address: { type: String, default: '' },
    type: { type: String, default: 'School Hostel' },
    grievanceOfficer: { type: String, default: '' },
    safeguardingOfficer: { type: String, default: '' },
  },
  { timestamps: true }
);

const buildingSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    category: { type: String, enum: ['Boys', 'Girls', 'General'], required: true },
    wardenId: { type: mongoose.Schema.Types.ObjectId, ref: 'Staff', default: null },
  },
  { timestamps: true }
);
buildingSchema.index({ hostelId: 1, code: 1 }, { unique: true });

const floorSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', required: true, index: true },
    name: { type: String, required: true, trim: true },
    number: { type: Number, required: true },
  },
  { timestamps: true }
);

const roomSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    buildingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Building', required: true, index: true },
    floorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Floor', required: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    type: { type: String, required: true },
    capacity: { type: Number, required: true, min: 1, max: 12 },
    category: { type: String, enum: ['Boys', 'Girls', 'General'], required: true },
    facilities: [{ type: String }],
    feePlanCode: { type: String, default: 'FP-STD' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);
roomSchema.index({ hostelId: 1, code: 1 }, { unique: true });

export const BED_STATUSES = ['Available', 'Reserved', 'Occupied', 'Under Maintenance', 'Inactive'];

const bedSchema = new mongoose.Schema(
  {
    hostelId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hostel', required: true, index: true },
    roomId: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    status: { type: String, enum: BED_STATUSES, default: 'Available' },
  },
  { timestamps: true }
);
bedSchema.index({ hostelId: 1, code: 1 }, { unique: true });

export function computeRoomStatus(beds) {
  if (!beds || beds.length === 0) return 'Inactive';
  if (beds.every((b) => b.status === 'Inactive')) return 'Inactive';
  if (beds.every((b) => b.status === 'Under Maintenance' || b.status === 'Inactive')) {
    return 'Under Maintenance';
  }
  const activeBeds = beds.filter((b) => b.status !== 'Inactive' && b.status !== 'Under Maintenance');
  const occupiedOrReserved = activeBeds.filter((b) => b.status === 'Occupied' || b.status === 'Reserved');
  if (occupiedOrReserved.length === 0) return 'Vacant';
  if (occupiedOrReserved.length < activeBeds.length) return 'Partially Occupied';
  return 'Full';
}

export const Hostel = mongoose.model('Hostel', hostelSchema);
export const Building = mongoose.model('Building', buildingSchema);
export const Floor = mongoose.model('Floor', floorSchema);
export const Room = mongoose.model('Room', roomSchema);
export const Bed = mongoose.model('Bed', bedSchema);

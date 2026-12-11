import { connectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { Allocation } from '../models/Allocation.js';
import { Counter, FeeStructure, Invoice, Payment, Receipt } from '../models/Finance.js';
import { CardReplacementHistory, QRVerificationToken, StudentIDCard } from '../models/Gate.js';
import { Notice, Staff } from '../models/Governance.js';
import { Complaint, LeaveApplication } from '../models/Operations.js';
import { Bed, Building, Floor, Hostel, Room } from '../models/Structure.js';
import { Consent, Guardian, Student } from '../models/Student.js';
import { User } from '../models/User.js';
import { generateOpaqueToken, hashPassword, sha256 } from '../utils/security.js';

export async function seedDatabase() {
  const existingHostel = await Hostel.findOne({ code: 'VBSH' });
  if (existingHostel) return { skipped: true };

  const hostel = await Hostel.create({
    name: 'Vidya Bhavan School Hostel',
    code: 'VBSH',
    address: 'Plot 14, Education Enclave, Pune 411004',
    type: 'School Hostel (Classes VI-XII)',
    grievanceOfficer: 'Mrs. Kavita Rao (grievance@vidyabhavan.edu.in)',
    safeguardingOfficer: 'Mr. Rajesh Kulkarni (+91 98201 11003)',
  });

  const [blockA, blockB] = await Building.insertMany([
    { hostelId: hostel._id, name: 'Block A (Boys)', code: 'BLK-A', category: 'Boys' },
    { hostelId: hostel._id, name: 'Block B (Girls)', code: 'BLK-B', category: 'Girls' },
  ]);

  const [flA0, flB0] = await Floor.insertMany([
    { hostelId: hostel._id, buildingId: blockA._id, name: 'Ground Floor', number: 0 },
    { hostelId: hostel._id, buildingId: blockB._id, name: 'Ground Floor', number: 0 },
  ]);

  const [roomA101, roomB101] = await Room.insertMany([
    {
      hostelId: hostel._id,
      buildingId: blockA._id,
      floorId: flA0._id,
      code: 'A-101',
      type: 'Double Sharing',
      capacity: 2,
      category: 'Boys',
      facilities: ['Study Table', 'Cupboard', 'Ceiling Fan'],
    },
    {
      hostelId: hostel._id,
      buildingId: blockB._id,
      floorId: flB0._id,
      code: 'B-101',
      type: 'Double Sharing',
      capacity: 2,
      category: 'Girls',
      facilities: ['Study Table', 'Cupboard', 'Ceiling Fan'],
    },
  ]);

  const [bedA1, bedA2, bedB1, bedB2] = await Bed.insertMany([
    { hostelId: hostel._id, roomId: roomA101._id, code: 'A-101-1', status: 'Occupied' },
    { hostelId: hostel._id, roomId: roomA101._id, code: 'A-101-2', status: 'Available' },
    { hostelId: hostel._id, roomId: roomB101._id, code: 'B-101-1', status: 'Available' },
    { hostelId: hostel._id, roomId: roomB101._id, code: 'B-101-2', status: 'Available' },
  ]);

  const guardian = await Guardian.create({
    hostelId: hostel._id,
    name: 'Anil Sharma',
    relationship: 'Father',
    phone: '+91 98201 33001',
    email: 'guardian@hms.demo',
    address: '42, Shivaji Nagar, Nashik',
  });

  const student = await Student.create({
    hostelId: hostel._id,
    admissionNo: 'ADM-2026-001',
    name: 'Aarav Sharma',
    dob: '2011-05-14',
    genderCategory: 'Boys',
    phone: '+91 98201 22001',
    email: 'student@hms.demo',
    address: '42, Shivaji Nagar, Nashik',
    guardianId: guardian._id,
    emergencyContact: '+91 98201 33001',
    classCourse: 'Class X - Science',
    academicYear: '2026-27',
    admissionDate: '2026-06-01',
    status: 'Active',
    buildingId: blockA._id,
    maskedIdProof: 'XXXX-XXXX-4821',
    documentsVerified: true,
    consentStatus: 'Verified',
  });

  guardian.studentIds.push(student._id);
  await guardian.save();

  const consent = await Consent.create({
    hostelId: hostel._id,
    studentId: student._id,
    guardianId: guardian._id,
    purpose: 'Hostel residence, DPDP child data processing, and emergency care',
    status: 'Verified',
    verificationMethod: 'Signed Form',
    verifiedBy: 'Priya Nair',
  });
  student.guardianConsentId = consent._id;
  await student.save();

  await Allocation.create({
    hostelId: hostel._id,
    studentId: student._id,
    roomId: roomA101._id,
    bedId: bedA1._id,
    academicYear: '2026-27',
    startDate: '2026-06-01',
    status: 'Active',
  });

  await FeeStructure.create({
    hostelId: hostel._id,
    code: 'FP-STD',
    name: 'Standard Double Sharing Plan',
    academicYear: '2026-27',
    hostelFeePaise: 4500000,
    messFeePaise: 2400000,
    depositPaise: 1000000,
    utilitiesPaise: 300000,
  });

  const invoice = await Invoice.create({
    invoiceNumber: 'INV-2026-001',
    hostelId: hostel._id,
    studentId: student._id,
    academicYear: '2026-27',
    category: 'Hostel & Mess',
    description: 'Term 2 Hostel + Mess Fee',
    totalPaise: 3600000,
    concessionPaise: 0,
    paidPaise: 2000000,
    dueDate: '2026-12-20',
    status: 'Partially Paid',
  });

  const payment = await Payment.create({
    hostelId: hostel._id,
    invoiceId: invoice._id,
    studentId: student._id,
    amountPaise: 2000000,
    mode: 'Bank Transfer / NEFT (Manual)',
    referenceNo: 'NEFT88492011',
    status: 'Successful',
    recordedBy: 'Meera Joshi',
    receiptNumber: 'RCP-2026-0001',
  });

  await Receipt.create({
    receiptNumber: 'RCP-2026-0001',
    hostelId: hostel._id,
    paymentId: payment._id,
    invoiceId: invoice._id,
    studentId: student._id,
    amountPaise: 2000000,
    issuedBy: 'Meera Joshi',
    status: 'Valid',
  });

  const defaultPassHash = await hashPassword('Demo@1234');
  await User.insertMany([
    {
      hostelId: hostel._id,
      name: 'Vikram Deshmukh',
      email: 'super@hms.demo',
      phone: '+919820111001',
      identifier: 'super@hms.demo',
      passwordHash: defaultPassHash,
      role: 'SUPER_ADMIN',
      assignedBuildings: [blockA._id, blockB._id],
      mfaEnabled: true,
    },
    {
      hostelId: hostel._id,
      name: 'Priya Nair',
      email: 'admin@hms.demo',
      phone: '+919820111002',
      identifier: 'admin@hms.demo',
      passwordHash: defaultPassHash,
      role: 'HOSTEL_ADMIN',
      assignedBuildings: [blockA._id, blockB._id],
      mfaEnabled: true,
    },
    {
      hostelId: hostel._id,
      name: 'Rajesh Kulkarni',
      email: 'warden@hms.demo',
      phone: '+919820111003',
      identifier: 'warden@hms.demo',
      passwordHash: defaultPassHash,
      role: 'WARDEN',
      assignedBuildings: [blockA._id],
    },
    {
      hostelId: hostel._id,
      name: 'Meera Joshi',
      email: 'accounts@hms.demo',
      phone: '+919820111004',
      identifier: 'accounts@hms.demo',
      passwordHash: defaultPassHash,
      role: 'ACCOUNTANT',
      assignedBuildings: [blockA._id, blockB._id],
      mfaEnabled: true,
    },
    {
      hostelId: hostel._id,
      name: 'Suresh Yadav',
      email: 'maint@hms.demo',
      phone: '+919820111005',
      identifier: 'maint@hms.demo',
      passwordHash: defaultPassHash,
      role: 'MAINTENANCE',
      assignedBuildings: [blockA._id, blockB._id],
    },
    {
      hostelId: hostel._id,
      name: 'Ramesh Pawar',
      email: 'guard@hms.demo',
      phone: '+919820111006',
      identifier: 'guard@hms.demo',
      passwordHash: defaultPassHash,
      role: 'SECURITY',
      assignedBuildings: [blockA._id, blockB._id],
    },
    {
      hostelId: hostel._id,
      name: 'Aarav Sharma',
      email: 'student@hms.demo',
      phone: '+919820122001',
      identifier: 'ADM-2026-001',
      passwordHash: defaultPassHash,
      role: 'STUDENT',
      studentId: student._id,
      assignedBuildings: [blockA._id],
    },
    {
      hostelId: hostel._id,
      name: 'Anil Sharma',
      email: 'guardian@hms.demo',
      phone: '+919820133001',
      identifier: 'guardian@hms.demo',
      passwordHash: defaultPassHash,
      role: 'GUARDIAN',
      wardStudentIds: [student._id],
      assignedBuildings: [blockA._id],
    },
  ]);

  await Staff.insertMany([
    {
      hostelId: hostel._id,
      name: 'Priya Nair',
      role: 'HOSTEL_ADMIN',
      phone: '+91 98201 11002',
      email: 'admin@hms.demo',
      assignedBuildings: [blockA._id, blockB._id],
      dutyShift: 'General',
    },
    {
      hostelId: hostel._id,
      name: 'Rajesh Kulkarni',
      role: 'WARDEN',
      phone: '+91 98201 11003',
      email: 'warden@hms.demo',
      assignedBuildings: [blockA._id],
      dutyShift: 'Residential Warden (Block A)',
    },
  ]);

  await Notice.create({
    hostelId: hostel._id,
    type: 'emergency',
    title: 'Annual Fire Safety Drill — Block A & B',
    body: 'Mandatory evacuation drill at 11:00 AM Saturday.',
    pinned: true,
    publishedBy: 'Priya Nair',
  });

  await Complaint.create({
    ticketNumber: 'CMP-101',
    hostelId: hostel._id,
    buildingId: blockA._id,
    studentId: student._id,
    category: 'Wi-Fi',
    title: 'Wi-Fi dropping in Room A-101',
    description: 'Frequent disconnects during evening study hours.',
    location: 'Block A, Room A-101',
    priority: 'High',
    status: 'Submitted',
    dueAt: new Date(Date.now() + 24 * 3600 * 1000),
    internalNotes: 'Pending switch inspection',
    history: [{ status: 'Submitted', by: 'Aarav Sharma', note: 'Ticket raised' }],
  });

  await LeaveApplication.create({
    outpassNumber: 'LVE-201',
    hostelId: hostel._id,
    buildingId: blockA._id,
    studentId: student._id,
    type: 'Home Visit',
    fromAt: new Date(Date.now() + 24 * 3600 * 1000),
    expectedReturnAt: new Date(Date.now() + 72 * 3600 * 1000),
    destination: 'Nashik',
    reason: 'Weekend family visit',
    accompanyingPerson: 'Anil Sharma (Father)',
    status: 'Guardian Pending',
  });

  await Counter.insertMany([
    { _id: 'invoice_2026', seq: 1 },
    { _id: 'receipt_2026', seq: 1 },
    { _id: 'complaint_2026', seq: 1 },
    { _id: 'leave_2026', seq: 1 },
    { _id: 'idcard_2026', seq: 1 },
    { _id: 'gate_event_2026', seq: 0 },
  ]);

  const seedQrToken = `VSQ.${generateOpaqueToken(20)}`;
  const seedCard = await StudentIDCard.create({
    hostelId: hostel._id,
    studentId: student._id,
    hostelUniqueId: 'VAS-2026-0001',
    cardNumber: 'CRD-2026-0001',
    academicYear: '2026-27',
    issueDate: '2026-06-01',
    expiryDate: '2027-05-31',
    status: 'Active',
    issuedBy: 'Priya Nair',
  });
  await QRVerificationToken.create({
    hostelId: hostel._id,
    cardId: seedCard._id,
    studentId: student._id,
    tokenHash: sha256(seedQrToken),
    qrToken: seedQrToken,
    status: 'Active',
    expiresAt: new Date('2027-05-31T23:59:59Z'),
  });
  await CardReplacementHistory.create({
    hostelId: hostel._id,
    studentId: student._id,
    newCardId: seedCard._id,
    action: 'Issued',
    reason: 'Initial seeded ID card',
    performedBy: 'Priya Nair',
  });

  return {
    skipped: false,
    hostel,
    blockA,
    blockB,
    roomA101,
    bedA1,
    bedA2,
    bedB1,
    bedB2,
    student,
    invoice,
    seedCard,
    seedQrToken,
  };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seedDev.js')) {
  if (!env.allowDevSeed || env.nodeEnv === 'production') {
    console.error('Refusing to run dev seed outside development with ALLOW_DEV_SEED=true.');
    process.exit(1);
  }
  connectDB()
    .then(() => seedDatabase())
    .then((res) => {
      console.log('Seed complete:', res.skipped ? 'Already seeded' : 'Seeded initial data');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

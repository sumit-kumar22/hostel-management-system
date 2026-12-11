import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Allocation } from '../src/models/Allocation.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { QRVerificationToken, StudentIDCard } from '../src/models/Gate.js';
import { Bed, Building, Floor, Room } from '../src/models/Structure.js';
import { Guardian, Student } from '../src/models/Student.js';
import { seedDatabase } from '../src/utils/seedDev.js';

let mongod;
let app;
let seed;

async function loginAs(identifier, password = 'Demo@1234') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ identifier, password });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(res.body)}`);
  return { agent, csrfToken: res.body.csrfToken, user: res.body.user };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Allocation.syncIndexes(),
    Student.syncIndexes(),
    Bed.syncIndexes(),
    StudentIDCard.syncIndexes(),
    QRVerificationToken.syncIndexes(),
  ]);
  seed = await seedDatabase();
  app = createApp();
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('Student Hostel ID Card & Smart Gate Entry (15 Test Cases)', () => {
  it('1. Valid active student: Access granted & zero PII in QR token', async () => {
    assert.ok(seed.seedQrToken.startsWith('VSQ.'));
    assert.equal(seed.seedQrToken.includes(seed.student.phone), false);
    assert.equal(seed.seedQrToken.includes(seed.student.admissionNo), false);

    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken, gateLocation: 'Main Hostel Gate' });

    assert.equal(res.status, 200);
    assert.equal(res.body.granted, true);
    assert.equal(res.body.access, 'ACCESS GRANTED');
    assert.equal(res.body.student.hostelUniqueId, 'VAS-2026-0001');
    assert.equal(res.body.student.roomCode, 'A-101');
    assert.equal(res.body.student.phone, undefined);
    assert.equal(res.body.student.address, undefined);
  });

  it('2. Invalid QR: Access denied', async () => {
    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: 'VSQ.FAKE_OR_TAMPERED_TOKEN' });

    assert.equal(res.status, 200);
    assert.equal(res.body.granted, false);
    assert.equal(res.body.access, 'ACCESS DENIED');
    assert.equal(res.body.reason, 'Invalid QR');
  });

  it('3. Expired card: Access denied', async () => {
    await StudentIDCard.findByIdAndUpdate(seed.seedCard._id, { expiryDate: '2020-01-01' });
    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken });

    assert.equal(res.body.granted, false);
    assert.equal(res.body.reason, 'Expired ID Card');

    // Restore valid expiry
    await StudentIDCard.findByIdAndUpdate(seed.seedCard._id, { expiryDate: '2027-05-31' });
  });

  it('4. Blocked card: Access denied', async () => {
    const admin = await loginAs('admin@hms.demo');
    const blk = await admin.agent
      .post(`/api/v1/id-cards/${seed.seedCard._id}/block`)
      .set('x-csrf-token', admin.csrfToken)
      .send({ reason: 'Disciplinary hold' });
    assert.equal(blk.status, 200);

    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken });

    assert.equal(res.body.granted, false);
    assert.equal(res.body.reason, 'Blocked ID Card');

    // Reactivate card + token for subsequent tests
    await StudentIDCard.findByIdAndUpdate(seed.seedCard._id, { status: 'Active' });
    await QRVerificationToken.updateMany({ cardId: seed.seedCard._id }, { status: 'Active', revokedAt: null });
  });

  it('5. Inactive student: Access denied', async () => {
    await Student.findByIdAndUpdate(seed.student._id, { status: 'Approved' });
    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken });

    assert.equal(res.body.granted, false);
    assert.equal(res.body.reason, 'Inactive Student');

    await Student.findByIdAndUpdate(seed.student._id, { status: 'Active' });
  });

  it('6. No active room allocation: Access denied', async () => {
    await Allocation.updateMany({ studentId: seed.student._id }, { status: 'Closed' });
    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken });

    assert.equal(res.body.granted, false);
    assert.equal(res.body.reason, 'No Active Room Allocation');

    await Allocation.updateMany({ studentId: seed.student._id }, { status: 'Active' });
  });

  it('7. Checked-out student: Access denied', async () => {
    await Student.findByIdAndUpdate(seed.student._id, { status: 'Checked Out' });
    const guard = await loginAs('guard@hms.demo');
    const res = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.seedQrToken });

    assert.equal(res.body.granted, false);
    assert.equal(res.body.reason, 'Student Checked Out');

    await Student.findByIdAndUpdate(seed.student._id, { status: 'Active' });
  });

  it('8 & 9. Lost card old QR denied; Replaced card new QR verified successfully', async () => {
    const admin = await loginAs('admin@hms.demo');
    const oldToken = seed.seedQrToken;

    const repRes = await admin.agent
      .post(`/api/v1/id-cards/${seed.seedCard._id}/replace`)
      .set('x-csrf-token', admin.csrfToken)
      .send({ reason: 'Student lost card in city' });
    assert.equal(repRes.status, 201);
    const newToken = repRes.body.card.qrToken;
    assert.notEqual(newToken, oldToken);

    const guard = await loginAs('guard@hms.demo');

    // 8. Old QR must fail
    const oldScan = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: oldToken });
    assert.equal(oldScan.body.granted, false);
    assert.equal(oldScan.body.reason, 'Invalid QR');

    // 9. New QR must succeed
    const newScan = await guard.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: newToken });
    assert.equal(newScan.body.granted, true);
    assert.equal(newScan.body.access, 'ACCESS GRANTED');

    seed.activeToken = newToken;
    seed.activeCardId = repRes.body.card.id;
  });

  it('10 & 11. Duplicate entry and duplicate exit prevented; valid exit -> entry succeeds', async () => {
    const guard = await loginAs('guard@hms.demo');

    // Student starts INSIDE -> 10. Duplicate entry prevented
    const dupEntry = await guard.agent
      .post('/api/v1/gate/entry')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.activeToken, gateLocation: 'Main Gate' });
    assert.equal(dupEntry.status, 409);

    // Valid EXIT succeeds
    const exitOk = await guard.agent
      .post('/api/v1/gate/exit')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.activeToken, gateLocation: 'Main Gate' });
    assert.equal(exitOk.status, 201);
    assert.equal(exitOk.body.event.eventType, 'EXIT');

    // 11. Duplicate exit prevented
    const dupExit = await guard.agent
      .post('/api/v1/gate/exit')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.activeToken, gateLocation: 'Main Gate' });
    assert.equal(dupExit.status, 409);

    // Valid ENTRY succeeds
    const entryOk = await guard.agent
      .post('/api/v1/gate/entry')
      .set('x-csrf-token', guard.csrfToken)
      .send({ qrToken: seed.activeToken, gateLocation: 'Main Gate' });
    assert.equal(entryOk.status, 201);
    assert.equal(entryOk.body.event.eventType, 'ENTRY');
  });

  it('12. Unauthorized user denied access to Gate Scanner & ID Card admin actions', async () => {
    const acct = await loginAs('accounts@hms.demo');
    const gateForbidden = await acct.agent
      .post('/api/v1/gate/verify-qr')
      .set('x-csrf-token', acct.csrfToken)
      .send({ qrToken: seed.activeToken });
    assert.equal(gateForbidden.status, 403);

    const stu = await loginAs('ADM-2026-001');
    const blockForbidden = await stu.agent
      .post(`/api/v1/id-cards/${seed.activeCardId}/block`)
      .set('x-csrf-token', stu.csrfToken)
      .send({ reason: 'Self unblock/block' });
    assert.equal(blockForbidden.status, 403);
  });

  it("13. Student attempts to access another student's ID card: Access denied", async () => {
    const guardian = await Guardian.findOne();
    const otherStudent = await Student.create({
      hostelId: seed.hostel._id,
      admissionNo: 'ADM-2026-888',
      name: 'Other Student',
      dob: '2010-01-01',
      genderCategory: 'Boys',
      phone: '+919820199888',
      address: 'Pune',
      guardianId: guardian._id,
      emergencyContact: '+919820133001',
      classCourse: 'Class XI',
      academicYear: '2026-27',
      admissionDate: '2026-06-01',
      status: 'Active',
      buildingId: seed.blockA._id,
    });

    const stu = await loginAs('ADM-2026-001');
    const otherRes = await stu.agent.get(`/api/v1/id-cards/student/${otherStudent._id}`);
    assert.equal(otherRes.status, 403);

    // Own card access succeeds
    const ownRes = await stu.agent.get('/api/v1/id-cards/my-card');
    assert.equal(ownRes.status, 200);
    assert.equal(ownRes.body.card.hostelUniqueId, 'VAS-2026-0001');
  });

  it('14. Gate movements appear in Admin reports', async () => {
    const admin = await loginAs('admin@hms.demo');
    const repRes = await admin.agent.get('/api/v1/gate/reports?reportType=movement_history');
    assert.equal(repRes.status, 200);
    assert.ok(repRes.body.total >= 2);
    assert.ok(repRes.body.rows.some((r) => r.eventType === 'EXIT' || r.eventType === 'ENTRY'));
  });

  it('15. Authorized correction creates an audit record', async () => {
    const admin = await loginAs('admin@hms.demo');
    const corrRes = await admin.agent
      .post('/api/v1/gate/entry')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        qrToken: seed.activeToken,
        gateLocation: 'Main Gate',
        isCorrection: true,
        correctionReason: 'Guard forgot to scan return earlier',
      });
    assert.equal(corrRes.status, 201);

    const audit = await AuditLog.findOne({ action: 'GATE_MOVEMENT_CORRECTION' });
    assert.ok(audit);
    assert.ok(audit.summary.includes('Guard forgot to scan return earlier'));
  });
});

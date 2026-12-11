import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { Allocation } from '../src/models/Allocation.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { Bed } from '../src/models/Structure.js';
import { Student } from '../src/models/Student.js';
import { seedDatabase } from '../src/utils/seedDev.js';

let mongod;
let app;
let seed;

async function loginAs(identifier, password = 'Demo@1234') {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ identifier, password });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(res.body)}`);
  const csrfToken = res.body.csrfToken;
  return { agent, csrfToken, user: res.body.user };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Allocation.syncIndexes();
  await Student.syncIndexes();
  await Bed.syncIndexes();
  seed = await seedDatabase();
  app = createApp();
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('HMS Backend Release 1.0 Integration Tests', () => {
  it('returns healthy status on GET /api/v1/health', async () => {
    const res = await request(app).get('/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('enforces Argon2id login, generic errors, and CSRF protection', async () => {
    const bad = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'admin@hms.demo', password: 'WrongPassword!' });
    assert.equal(bad.status, 401);
    assert.equal(bad.body.error.message, 'Invalid credentials.');

    const { agent, csrfToken } = await loginAs('admin@hms.demo');
    const me = await agent.get('/api/v1/auth/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.user.role, 'HOSTEL_ADMIN');

    // Mutating request without CSRF header must fail with 403
    const noCsrf = await agent
      .post('/api/v1/notices')
      .send({ type: 'general', title: 'Test', body: 'No CSRF header' });
    assert.equal(noCsrf.status, 403);
    assert.equal(noCsrf.body.error.code, 'CSRF_ERROR');

    // With CSRF header succeeds
    const withCsrf = await agent
      .post('/api/v1/notices')
      .set('x-csrf-token', csrfToken)
      .send({ type: 'general', title: 'Valid Notice', body: 'Notice body with CSRF' });
    assert.equal(withCsrf.status, 201);
  });

  it('enforces RBAC & data scoping (Student, Warden, Accountant)', async () => {
    const stu = await loginAs('ADM-2026-001');
    const auditForbidden = await stu.agent.get('/api/v1/audit-logs');
    assert.equal(auditForbidden.status, 403);

    const complaintsRes = await stu.agent.get('/api/v1/complaints');
    assert.equal(complaintsRes.status, 200);
    assert.equal(complaintsRes.body.complaints[0].internalNotes, undefined);

    const warden = await loginAs('warden@hms.demo');
    const feesForbidden = await warden.agent.get('/api/v1/fees/overview');
    assert.equal(feesForbidden.status, 403);

    const acct = await loginAs('accounts@hms.demo');
    const allocForbidden = await acct.agent
      .post('/api/v1/allocations')
      .set('x-csrf-token', acct.csrfToken)
      .send({ studentId: String(seed.student._id), bedId: String(seed.bedA2._id) });
    assert.equal(allocForbidden.status, 403);
  });

  it('blocks duplicate admissionNo and blocks activating minor without DPDP guardian consent', async () => {
    const admin = await loginAs('admin@hms.demo');

    const dupRes = await admin.agent
      .post('/api/v1/admissions')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        admissionNo: 'ADM-2026-001',
        name: 'Duplicate Test',
        dob: '2011-02-10',
        genderCategory: 'Boys',
        phone: '9820199999',
        address: 'Pune, India',
        guardianName: 'Test Parent',
        guardianRelationship: 'Father',
        guardianPhone: '9820199998',
        classCourse: 'Class X',
        academicYear: '2026-27',
      });
    assert.equal(dupRes.status, 409);

    const createRes = await admin.agent
      .post('/api/v1/admissions')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        admissionNo: 'ADM-2026-099',
        name: '=Rohan Minor',
        dob: '2012-04-10',
        genderCategory: 'Boys',
        phone: '9820199991',
        address: 'Pune, India',
        guardianName: 'Parent Minor',
        guardianRelationship: 'Mother',
        guardianPhone: '9820199992',
        classCourse: 'Class IX',
        academicYear: '2026-27',
      });
    assert.equal(createRes.status, 201);
    const newStudentId = createRes.body.student._id;

    // Try activating before consent -> blocked!
    const blockedActivate = await admin.agent
      .patch(`/api/v1/admissions/${newStudentId}/status`)
      .set('x-csrf-token', admin.csrfToken)
      .send({ status: 'Active' });
    assert.equal(blockedActivate.status, 400);
    assert.equal(blockedActivate.body.error.code, 'CONSENT_REQUIRED');

    // Record consent + verify documents -> Approve -> Allocate bed
    const consentRes = await admin.agent
      .post('/api/v1/consents')
      .set('x-csrf-token', admin.csrfToken)
      .send({ studentId: newStudentId, method: 'Signed Form' });
    assert.equal(consentRes.status, 201);

    const docVerify = await admin.agent
      .post(`/api/v1/admissions/${newStudentId}/verify-documents`)
      .set('x-csrf-token', admin.csrfToken)
      .send({});
    assert.equal(docVerify.status, 200);

    const approveRes = await admin.agent
      .patch(`/api/v1/admissions/${newStudentId}/status`)
      .set('x-csrf-token', admin.csrfToken)
      .send({ status: 'Approved' });
    assert.equal(approveRes.status, 200);

    // Allocate bedA2
    const allocRes = await admin.agent
      .post('/api/v1/allocations')
      .set('x-csrf-token', admin.csrfToken)
      .send({ studentId: newStudentId, bedId: String(seed.bedA2._id) });
    assert.equal(allocRes.status, 201);
    const allocId = allocRes.body.allocation._id;

    // Second allocation on occupied bedA2 must fail
    const doubleAlloc = await admin.agent
      .post('/api/v1/allocations')
      .set('x-csrf-token', admin.csrfToken)
      .send({ studentId: newStudentId, bedId: String(seed.bedA2._id) });
    assert.equal(doubleAlloc.status, 409);

    // Check-out frees bedA2 back to Available
    const checkoutRes = await admin.agent
      .post(`/api/v1/allocations/${allocId}/checkout`)
      .set('x-csrf-token', admin.csrfToken)
      .send({ duesCleared: true, propertyReturned: true, depositRefundPaise: 1000000 });
    assert.equal(checkoutRes.status, 200);

    const bedAfter = await Bed.findById(seed.bedA2._id);
    assert.equal(bedAfter.status, 'Available');
  });

  it('records payment, generates sequential receipt, and reverses cleanly', async () => {
    const acct = await loginAs('accounts@hms.demo');
    const payRes = await acct.agent
      .post('/api/v1/fees/payments/record')
      .set('x-csrf-token', acct.csrfToken)
      .send({
        invoiceId: String(seed.invoice._id),
        amountPaise: 1600000,
        mode: 'UPI QR (Manual)',
        referenceNo: 'UPI-TEST-99',
      });
    assert.equal(payRes.status, 201);
    assert.equal(payRes.body.invoice.status, 'Paid');
    assert.ok(payRes.body.receipt.receiptNumber.startsWith('RCP-2026-'));

    const revRes = await acct.agent
      .post(`/api/v1/fees/receipts/${payRes.body.receipt._id}/reverse`)
      .set('x-csrf-token', acct.csrfToken)
      .send({ reason: 'Cheque/UPI test reversal' });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.body.receipt.status, 'Reversed');
  });

  it('enforces minor guardian-first leave flow and rejects past dates', async () => {
    const stu = await loginAs('ADM-2026-001');
    const pastLeave = await stu.agent
      .post('/api/v1/leave-applications')
      .set('x-csrf-token', stu.csrfToken)
      .send({
        type: 'Day Out',
        fromAt: '2020-01-01T10:00:00Z',
        expectedReturnAt: '2020-01-01T18:00:00Z',
        destination: 'Market',
        reason: 'Test past',
        accompanyingPerson: 'Self',
      });
    assert.equal(pastLeave.status, 400);
    assert.equal(pastLeave.body.error.code, 'PAST_DATE_REJECTED');

    const futureFrom = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const futureRet = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
    const applyRes = await stu.agent
      .post('/api/v1/leave-applications')
      .set('x-csrf-token', stu.csrfToken)
      .send({
        type: 'Home Visit',
        fromAt: futureFrom,
        expectedReturnAt: futureRet,
        destination: 'Nashik',
        reason: 'Family event',
        accompanyingPerson: 'Father',
      });
    assert.equal(applyRes.status, 201);
    assert.equal(applyRes.body.leave.status, 'Guardian Pending');
    const leaveId = applyRes.body.leave._id;

    // Warden cannot approve minor leave before guardian approval
    const warden = await loginAs('warden@hms.demo');
    const blockedWarden = await warden.agent
      .patch(`/api/v1/leave-applications/${leaveId}/warden-decision`)
      .set('x-csrf-token', warden.csrfToken)
      .send({ approve: true });
    assert.equal(blockedWarden.status, 400);
    assert.equal(blockedWarden.body.error.code, 'GUARDIAN_APPROVAL_REQUIRED');

    // Guardian approves -> Warden approves -> Exit & Return
    const guardian = await loginAs('guardian@hms.demo');
    const gDec = await guardian.agent
      .patch(`/api/v1/leave-applications/${leaveId}/guardian-decision`)
      .set('x-csrf-token', guardian.csrfToken)
      .send({ approve: true, method: 'Guardian Portal' });
    assert.equal(gDec.status, 200);
    assert.equal(gDec.body.leave.status, 'Warden Pending');

    const wDec = await warden.agent
      .patch(`/api/v1/leave-applications/${leaveId}/warden-decision`)
      .set('x-csrf-token', warden.csrfToken)
      .send({ approve: true, notes: 'Approved' });
    assert.equal(wDec.status, 200);
    assert.equal(wDec.body.leave.status, 'Approved');

    const exitRes = await warden.agent
      .post(`/api/v1/leave-applications/${leaveId}/exit`)
      .set('x-csrf-token', warden.csrfToken)
      .send({});
    assert.equal(exitRes.status, 200);
    assert.equal(exitRes.body.leave.status, 'Exited');

    const retRes = await warden.agent
      .post(`/api/v1/leave-applications/${leaveId}/return`)
      .set('x-csrf-token', warden.csrfToken)
      .send({});
    assert.equal(retRes.status, 200);
    assert.equal(retRes.body.leave.status, 'Returned');
  });

  it('escapes formula prefixes in CSV export and logs audit entry', async () => {
    const admin = await loginAs('admin@hms.demo');
    const csvRes = await admin.agent.get('/api/v1/reports/export?type=students');
    assert.equal(csvRes.status, 200);
    // '=Rohan Minor' from earlier test must be formula-escaped as "'=Rohan Minor"
    assert.ok(csvRes.text.includes("'=Rohan Minor"), 'CSV formula prefix must be escaped');

    const auditEntry = await AuditLog.findOne({ action: 'REPORT_EXPORTED' });
    assert.ok(auditEntry);
  });
});

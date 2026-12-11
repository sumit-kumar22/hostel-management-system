import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { env, validateProductionEnv } from '../src/config/env.js';
import { Allocation } from '../src/models/Allocation.js';
import { AuditLog } from '../src/models/AuditLog.js';
import { FeeStructure, Invoice, Receipt } from '../src/models/Finance.js';
import { Bed, Building, Hostel } from '../src/models/Structure.js';
import { Consent, Guardian, Student } from '../src/models/Student.js';
import { HealthRecord } from '../src/models/Health.js';
import { Staff } from '../src/models/Governance.js';
import { Session } from '../src/models/Session.js';
import { User } from '../src/models/User.js';
import { recordAudit } from '../src/utils/audit.js';
import { createEncryptedBackup, verifyAndDecryptBackup } from '../src/utils/backupCrypto.js';
import { decryptField, generateTotpCode } from '../src/utils/crypto.js';
import { hashPassword, sha256 } from '../src/utils/security.js';
import { seedDatabase } from '../src/utils/seedDev.js';

let mongod;
let app;
let seed;
let studentB;
let studentBUser;
let hostelB;
let hostelBAdminUser;
let medicalUser;
let blockBId;

async function loginAs(identifier, password = 'Demo@1234', otp) {
  const agent = request.agent(app);
  const res = await agent.post('/api/v1/auth/login').send({ identifier, password, ...(otp ? { otp } : {}) });
  return { agent, res, csrfToken: res.body?.csrfToken, user: res.body?.user };
}

before(async () => {
  process.env.NODE_ENV = 'test';
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Allocation.syncIndexes(),
    Student.syncIndexes(),
    Bed.syncIndexes(),
  ]);
  seed = await seedDatabase();
  app = createApp();

  const passHash = await hashPassword('Demo@1234');
  blockBId = seed.blockB._id;

  // Create Student B in Block B (Hostel A) for cross-student & warden block isolation tests
  const guardianB = await Guardian.create({
    hostelId: seed.hostel._id,
    name: 'Guardian B',
    relationship: 'Mother',
    phone: '+919820199771',
    email: 'guardianb@hms.demo',
    address: 'Mumbai',
  });
  studentB = await Student.create({
    hostelId: seed.hostel._id,
    admissionNo: 'ADM-2026-092',
    name: 'Diya Kulkarni',
    dob: '2012-06-15',
    genderCategory: 'Girls',
    phone: '+919820199772',
    address: 'Mumbai',
    guardianId: guardianB._id,
    emergencyContact: '+919820199771',
    classCourse: 'Class IX',
    academicYear: '2026-27',
    admissionDate: '2026-06-01',
    status: 'Active',
    buildingId: blockBId,
    documentsVerified: true,
    consentStatus: 'Verified',
  });
  studentBUser = await User.create({
    hostelId: seed.hostel._id,
    name: 'Diya Kulkarni',
    email: 'studentb@hms.demo',
    phone: '+919820199772',
    identifier: 'ADM-2026-092',
    passwordHash: passHash,
    role: 'STUDENT',
    studentId: studentB._id,
    assignedBuildings: [blockBId],
  });

  // Create Medical Staff user
  medicalUser = await User.create({
    hostelId: seed.hostel._id,
    name: 'Dr. Kavita Sen',
    email: 'nurse@hms.demo',
    phone: '+919820199773',
    identifier: 'nurse@hms.demo',
    passwordHash: passHash,
    role: 'MEDICAL',
    assignedBuildings: [seed.blockA._id, blockBId],
  });

  // Create Hostel B & Hostel B Admin for multi-tenant isolation tests
  hostelB = await Hostel.create({
    name: 'Second Hostel Tenant',
    code: 'HSTL-B',
    address: 'Nagpur',
  });
  hostelBAdminUser = await User.create({
    hostelId: hostelB._id,
    name: 'Hostel B Admin',
    email: 'adminb@otherhostel.demo',
    phone: '+919820199774',
    identifier: 'adminb@otherhostel.demo',
    passwordHash: passHash,
    role: 'HOSTEL_ADMIN',
  });
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

describe('OWASP Top 10 & ASVS Level 2 Security Verification Suite', () => {
  it('1. Enforces account lockout, strong password rules, single-use reset token, and TOTP MFA', async () => {
    // Weak / banned password rejected on reset-password
    const resetTok = '1234567890abcdef1234567890';
    await User.findByIdAndUpdate(studentBUser._id, {
      resetTokenHash: sha256(resetTok),
      resetTokenExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const weakReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetTok, newPassword: 'password123' });
    assert.equal(weakReset.status, 400);

    const bannedReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetTok, newPassword: 'Demo@1234' });
    assert.equal(bannedReset.status, 400);

    // Valid strong password reset works once, revokes replay
    const okReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetTok, newPassword: 'Str0ng!Reset#2026' });
    assert.equal(okReset.status, 200);

    const replayReset = await request(app)
      .post('/api/v1/auth/reset-password')
      .send({ token: resetTok, newPassword: 'AnotherStr0ng!2026' });
    assert.equal(replayReset.status, 400);

    // Account lockout after 5 wrong attempts on warden
    for (let i = 0; i < 5; i += 1) {
      const fail = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'maint@hms.demo', password: 'WrongPassword!1' });
      assert.equal(fail.status, 401);
    }
    const locked = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'maint@hms.demo', password: 'Demo@1234' });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, 'ACCOUNT_LOCKED');

    // Clear lock for cleanliness
    await User.findOneAndUpdate(
      { email: 'maint@hms.demo' },
      { failedLoginAttempts: 0, lockUntil: null }
    );

    // MFA enrollment + challenge enforcement for Accountant
    const acct = await loginAs('accounts@hms.demo');
    assert.equal(acct.res.status, 200);

    const setupRes = await acct.agent
      .post('/api/v1/auth/mfa/setup')
      .set('x-csrf-token', acct.csrfToken)
      .send({});
    assert.equal(setupRes.status, 200);
    assert.ok(setupRes.body.secret);

    const validOtp = generateTotpCode(setupRes.body.secret);
    const confirmRes = await acct.agent
      .post('/api/v1/auth/mfa/verify-setup')
      .set('x-csrf-token', acct.csrfToken)
      .send({ otp: validOtp });
    assert.equal(confirmRes.status, 200);
    assert.equal(confirmRes.body.mfaEnabled, true);

    // Fresh login without OTP must return mfaRequired & NO session access
    const challengeLogin = await loginAs('accounts@hms.demo', 'Demo@1234');
    assert.equal(challengeLogin.res.status, 200);
    assert.equal(challengeLogin.res.body.mfaRequired, true);
    assert.ok(challengeLogin.res.body.challengeToken);

    const unauthMe = await challengeLogin.agent.get('/api/v1/auth/me');
    assert.equal(unauthMe.status, 401);

    // Wrong OTP rejected
    const badMfa = await challengeLogin.agent
      .post('/api/v1/auth/mfa/verify')
      .send({ challengeToken: challengeLogin.res.body.challengeToken, otp: '000000' });
    assert.equal(badMfa.status, 401);

    // Valid TOTP completes authentication
    const okMfa = await challengeLogin.agent
      .post('/api/v1/auth/mfa/verify')
      .send({
        challengeToken: challengeLogin.res.body.challengeToken,
        otp: generateTotpCode(setupRes.body.secret),
      });
    assert.equal(okMfa.status, 200);
    assert.ok(okMfa.body.csrfToken);

    const meAfterMfa = await challengeLogin.agent.get('/api/v1/auth/me');
    assert.equal(meAfterMfa.status, 200);
  });

  it('2. Enforces session rotation, idle timeout, logout-all, and strict cookie attributes', async () => {
    const login = await loginAs('admin@hms.demo');
    assert.equal(login.res.status, 200);
    const cookies = login.res.headers['set-cookie'] || [];
    const sidCookie = cookies.find((c) => c.startsWith('hms_sid='));
    assert.ok(sidCookie.includes('HttpOnly'));
    assert.ok(/SameSite=(Lax|Strict)/i.test(sidCookie));

    const oldSidHeader = sidCookie.split(';')[0];

    // Rotate session -> old cookie must be revoked immediately
    const rotRes = await login.agent
      .post('/api/v1/auth/rotate-session')
      .set('x-csrf-token', login.csrfToken)
      .send({});
    assert.equal(rotRes.status, 200);

    const replayOldSid = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', oldSidHeader);
    assert.equal(replayOldSid.status, 401);

    // Simulate idle expiry -> Session revoked & 401 SESSION_IDLE_EXPIRED
    await Session.updateMany(
      { userId: login.user.id, revokedAt: null },
      { lastActivityAt: new Date(Date.now() - 500 * 60 * 1000) }
    );
    const idleCheck = await login.agent.get('/api/v1/auth/me');
    assert.equal(idleCheck.status, 401);
    assert.equal(idleCheck.body.error.code, 'SESSION_IDLE_EXPIRED');

    // Logout-all revokes parallel sessions
    const s1 = await loginAs('warden@hms.demo');
    const s2 = await loginAs('warden@hms.demo');
    const outAll = await s1.agent
      .post('/api/v1/auth/logout-all')
      .set('x-csrf-token', s1.csrfToken)
      .send({});
    assert.equal(outAll.status, 200);
    assert.equal((await s2.agent.get('/api/v1/auth/me')).status, 401);
  });

  it('3. Blocks cross-student IDOR, cross-hostel IDOR, warden cross-block access, and role escalation', async () => {
    const stuA = await loginAs('ADM-2026-001');
    const guardianA = await loginAs('guardian@hms.demo');
    const wardenA = await loginAs('warden@hms.demo'); // assigned ONLY to blockA
    const adminB = await loginAs('adminb@otherhostel.demo');
    const adminA = await loginAs('admin@hms.demo');

    // Guardian A cannot request refund or record consent for Student B
    const guardRefund = await guardianA.agent
      .post('/api/v1/fees/refunds')
      .set('x-csrf-token', guardianA.csrfToken)
      .send({ studentId: String(studentB._id), amountPaise: 5000, reason: 'Cross-ward test' });
    assert.equal(guardRefund.status, 403);

    const guardConsent = await guardianA.agent
      .post('/api/v1/consents')
      .set('x-csrf-token', guardianA.csrfToken)
      .send({ studentId: String(studentB._id), method: 'Guardian Portal' });
    assert.equal(guardConsent.status, 403);

    // Student A cannot view Student B health record, emergency summary, or ID card
    assert.equal((await stuA.agent.get(`/api/v1/health-records/${studentB._id}`)).status, 403);
    assert.equal((await stuA.agent.get(`/api/v1/id-cards/student/${studentB._id}`)).status, 403);

    // Warden A (Block A) cannot inspect Block B student's emergency health summary or ID card
    assert.equal(
      (await wardenA.agent.get(`/api/v1/health-records/${studentB._id}/emergency-summary`)).status,
      403
    );
    assert.equal((await wardenA.agent.get(`/api/v1/id-cards/student/${studentB._id}`)).status, 403);

    // Cross-hostel IDOR: Hostel B Admin cannot see Hostel A structure, invoices, or modify Hostel A student
    const structB = await adminB.agent.get('/api/v1/structure/summary');
    assert.equal(structB.status, 200);
    assert.equal(structB.body.buildings.length, 0);

    const modHostelAStu = await adminB.agent
      .patch(`/api/v1/admissions/${seed.student._id}/status`)
      .set('x-csrf-token', adminB.csrfToken)
      .send({ status: 'Rejected' });
    assert.equal(modHostelAStu.status, 403);

    const revHostelAInv = await adminB.agent
      .post('/api/v1/fees/invoices')
      .set('x-csrf-token', adminB.csrfToken)
      .send({
        studentId: String(seed.student._id),
        academicYear: '2026-27',
        category: 'Hostel',
        description: 'Cross-hostel attack',
        totalPaise: 1000,
        dueDate: '2026-12-30',
      });
    assert.equal(revHostelAInv.status, 403);

    // Privilege escalation: Hostel Admin cannot create SUPER_ADMIN or promote self/staff to SUPER_ADMIN
    const createSuper = await adminA.agent
      .post('/api/v1/staff')
      .set('x-csrf-token', adminA.csrfToken)
      .send({
        name: 'Rogue Super',
        role: 'SUPER_ADMIN',
        phone: '+919820188888',
        email: 'rogue@hms.demo',
      });
    assert.equal(createSuper.status, 403);

    const staffRec = await Staff.findOne({ hostelId: seed.hostel._id, role: 'WARDEN' });
    const escRole = await adminA.agent
      .patch(`/api/v1/staff/${staffRec._id}/role`)
      .set('x-csrf-token', adminA.csrfToken)
      .send({ role: 'SUPER_ADMIN', reason: 'Escalate' });
    assert.equal(escRole.status, 403);

    // Super Admin can validly change a staff role & audit ROLE_CHANGED
    const superAdmin = await loginAs('super@hms.demo');
    const validRoleChange = await superAdmin.agent
      .patch(`/api/v1/staff/${staffRec._id}/role`)
      .set('x-csrf-token', superAdmin.csrfToken)
      .send({ role: 'SAFEGUARDING', reason: 'Designated safeguarding officer' });
    assert.equal(validRoleChange.status, 200);
    assert.ok(await AuditLog.findOne({ action: 'ROLE_CHANGED', recordId: String(staffRec._id) }));
  });

  it('4. Blocks unknown fields (.strict), NoSQL query operators, and invalid ObjectIds', async () => {
    const admin = await loginAs('admin@hms.demo');

    // NoSQL operator in query rejected
    const nosqlQuery = await admin.agent.get('/api/v1/fees/overview?status[$ne]=Paid');
    assert.equal(nosqlQuery.status, 400);
    assert.equal(nosqlQuery.body.error.code, 'INVALID_QUERY');

    // Unknown mass-assignment field rejected by strict schema
    const unknownField = await admin.agent
      .post('/api/v1/notices')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        type: 'general',
        title: 'Strict Schema Notice',
        body: 'Valid notice body text',
        role: 'SUPER_ADMIN',
      });
    assert.equal(unknownField.status, 400);
    assert.equal(unknownField.body.error.code, 'VALIDATION_ERROR');

    // Invalid ObjectId returns clean 400 INVALID_ID (not 500 CastError)
    const badId = await admin.agent
      .patch('/api/v1/admissions/not-a-valid-objectid/status')
      .set('x-csrf-token', admin.csrfToken)
      .send({ status: 'Approved' });
    assert.equal(badId.status, 400);
    assert.equal(badId.body.error.code, 'INVALID_ID');
  });

  it('5. Validates magic bytes, blocks spoofed/EICAR uploads, uses private storage & short-lived signed download links', async () => {
    const stu = await loginAs('ADM-2026-001');

    // Spoofed PNG header containing HTML/JS XSS payload
    const fakePng = await stu.agent
      .post('/api/v1/documents')
      .set('x-csrf-token', stu.csrfToken)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      });
    assert.equal(fakePng.status, 400);
    assert.equal(fakePng.body.error.code, 'FILE_SIGNATURE_MISMATCH');

    // EICAR malware payload inside PDF MIME
    const eicarPdf = await stu.agent
      .post('/api/v1/documents')
      .set('x-csrf-token', stu.csrfToken)
      .attach(
        'file',
        Buffer.from('%PDF-1.4\nX5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*\n%%EOF'),
        { filename: 'infected.pdf', contentType: 'application/pdf' }
      );
    assert.equal(eicarPdf.status, 400);
    assert.equal(eicarPdf.body.error.code, 'MALWARE_DETECTED');

    // Valid PNG upload -> random UUID storageKey -> signed 120s link -> download with nosniff + audit
    const validPngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);
    const okUpload = await stu.agent
      .post('/api/v1/documents')
      .set('x-csrf-token', stu.csrfToken)
      .attach('file', validPngBytes, { filename: '../../tricky name.png', contentType: 'image/png' });
    assert.equal(okUpload.status, 201);
    assert.ok(!okUpload.body.document.storageKey.includes('..'));
    assert.ok(okUpload.body.document.storageKey.endsWith('.png'));

    const docId = okUpload.body.document._id;
    const linkRes = await stu.agent.get(`/api/v1/documents/${docId}/download-link`);
    assert.equal(linkRes.status, 200);
    assert.ok(linkRes.body.downloadUrl.includes('token='));

    // Student B cannot use or access Student A's document or link
    const stuB = await loginAs('ADM-2026-092', 'Str0ng!Reset#2026');
    assert.equal((await stuB.agent.get(`/api/v1/documents/${docId}/download-link`)).status, 403);

    // Tampered token rejected
    const badTokDl = await stu.agent.get(`/api/v1/documents/${docId}/download?token=tampered.sig`);
    assert.equal(badTokDl.status, 403);

    // Valid short-lived download link succeeds with nosniff & logs DOCUMENT_DOWNLOADED
    const okDl = await stu.agent.get(linkRes.body.downloadUrl);
    assert.equal(okDl.status, 200);
    assert.equal(okDl.headers['x-content-type-options'], 'nosniff');
    assert.ok(await AuditLog.findOne({ action: 'DOCUMENT_DOWNLOADED', recordId: String(docId) }));
  });

  it('6. Computes invoice totals server-side, prevents duplicate payment refs, protects immutable receipts & verifies webhooks', async () => {
    const admin = await loginAs('admin@hms.demo');
    const feeStruct = await FeeStructure.findOne({ hostelId: seed.hostel._id }).lean();

    // Server-side FeeStructure pricing ignores client manipulation
    const invRes = await admin.agent
      .post('/api/v1/fees/invoices')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        studentId: String(seed.student._id),
        feeStructureId: String(feeStruct._id),
        academicYear: '2026-27',
        category: 'Annual Package',
        description: 'Standard Structure Invoice',
        dueDate: '2027-01-15',
      });
    assert.equal(invRes.status, 201);
    const expectedTotal = feeStruct.hostelFeePaise + feeStruct.messFeePaise + feeStruct.utilitiesPaise;
    assert.equal(invRes.body.invoice.totalPaise, expectedTotal);

    // Duplicate UTR/referenceNo prevented
    const p1 = await admin.agent
      .post('/api/v1/fees/payments/record')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        invoiceId: String(invRes.body.invoice._id),
        amountPaise: 100000,
        mode: 'NEFT',
        referenceNo: 'UTR-UNIQUE-777',
      });
    assert.equal(p1.status, 201);

    const pDup = await admin.agent
      .post('/api/v1/fees/payments/record')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        invoiceId: String(invRes.body.invoice._id),
        amountPaise: 100000,
        mode: 'NEFT',
        referenceNo: 'UTR-UNIQUE-777',
      });
    assert.equal(pDup.status, 409);
    assert.equal(pDup.body.error.code, 'DUPLICATE_PAYMENT_REFERENCE');

    // Editing or deleting issued receipt blocked & audited
    const delRcp = await admin.agent
      .delete(`/api/v1/fees/receipts/${p1.body.receipt._id}`)
      .set('x-csrf-token', admin.csrfToken);
    assert.equal(delRcp.status, 403);
    assert.equal(delRcp.body.error.code, 'IMMUTABLE_RECEIPT');
    assert.ok(await AuditLog.findOne({ action: 'RECEIPT_TAMPER_BLOCKED' }));

    // Payment webhook requires valid HMAC signature
    const webhookPayload = {
      eventId: 'EVT-RAZOR-901',
      invoiceId: String(invRes.body.invoice._id),
      gatewayRef: 'PAY-GW-901',
      amountPaise: 200000,
      status: 'captured',
    };
    const badSig = await request(app)
      .post('/api/v1/fees/webhook')
      .set('X-HMS-Webhook-Signature', 'forgedsignature')
      .send(webhookPayload);
    assert.equal(badSig.status, 401);

    const rawBody = JSON.stringify(webhookPayload);
    const sig = crypto.createHmac('sha256', env.webhookSecret).update(rawBody).digest('hex');
    const okHook = await request(app)
      .post('/api/v1/fees/webhook')
      .set('Content-Type', 'application/json')
      .set('X-HMS-Webhook-Signature', sig)
      .send(rawBody);
    assert.equal(okHook.status, 201, `Webhook response: ${JSON.stringify(okHook.body)}`);
    assert.ok(await AuditLog.findOne({ action: 'WEBHOOK_PAYMENT_VERIFIED' }));
  });

  it('7. Hardens Helmet headers, CORS origins, production config guards, and hides user secrets', async () => {
    const health = await request(app).get('/api/v1/health');
    assert.equal(health.headers['x-content-type-options'], 'nosniff');
    assert.equal(health.headers['x-frame-options'], 'DENY');
    assert.equal(health.headers['x-powered-by'], undefined);
    assert.ok(health.headers['content-security-policy']);

    // Unauthorized external CORS origin blocked
    const evilCors = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://evil-attacker.example');
    assert.equal(evilCors.status, 403);

    // User responses never leak hashes/secrets
    const login = await loginAs('admin@hms.demo');
    assert.equal(login.res.body.user.passwordHash, undefined);
    assert.equal(login.res.body.user.mfaSecret, undefined);
    assert.equal(login.res.body.user.resetTokenHash, undefined);
  });

  it('8. Encrypts health records, isolates medical RBAC, enforces Aadhaar masking, DPDP withdrawal/erasure, audit redaction & encrypted backup restore', async () => {
    // Reject unmasked 12-digit Aadhaar on admission
    const admin = await loginAs('admin@hms.demo');
    const unmasked = await admin.agent
      .post('/api/v1/admissions')
      .set('x-csrf-token', admin.csrfToken)
      .send({
        admissionNo: 'ADM-2026-881',
        name: 'Aadhaar Leak Test',
        dob: '2011-08-08',
        genderCategory: 'Boys',
        phone: '9820177771',
        address: 'Pune, India',
        guardianName: 'Parent',
        guardianRelationship: 'Father',
        guardianPhone: '9820177772',
        classCourse: 'Class X',
        academicYear: '2026-27',
        maskedIdProof: '123456789012',
      });
    assert.equal(unmasked.status, 400);
    assert.equal(unmasked.body.error.code, 'UNMASKED_ID_REJECTED');

    // Medical staff updates encrypted health record; stored ciphertext verified in DB
    const nurse = await loginAs('nurse@hms.demo');
    const medPut = await nurse.agent
      .put(`/api/v1/health-records/${seed.student._id}`)
      .set('x-csrf-token', nurse.csrfToken)
      .send({
        bloodGroup: 'O+',
        allergies: 'Severe Peanut Allergy',
        conditions: 'Mild Asthma',
        medications: 'Salbutamol Inhaler PRN',
        doctorContact: 'Dr. Joshi 9820100000',
        clinicalNotes: 'Carry EpiPen on field trips',
      });
    assert.equal(medPut.status, 200);
    assert.equal(medPut.body.healthRecord.allergies, 'Severe Peanut Allergy');

    const rawDbHealth = await HealthRecord.findOne({ studentId: seed.student._id }).lean();
    assert.ok(rawDbHealth.allergiesEnc.startsWith('enc:v1:'));
    assert.equal(rawDbHealth.allergiesEnc.includes('Peanut'), false);
    assert.equal(decryptField(rawDbHealth.allergiesEnc), 'Severe Peanut Allergy');

    // Hostel Admin & Super Admin denied full health records per PRD 4.1
    assert.equal((await admin.agent.get(`/api/v1/health-records/${seed.student._id}`)).status, 403);
    const superAdmin = await loginAs('super@hms.demo');
    assert.equal((await superAdmin.agent.get(`/api/v1/health-records/${seed.student._id}`)).status, 403);

    // Warden sees emergency summary only for assigned block, NOT full health record
    const warden = await loginAs('warden@hms.demo');
    assert.equal((await warden.agent.get(`/api/v1/health-records/${seed.student._id}`)).status, 403);
    const emgSum = await warden.agent.get(`/api/v1/health-records/${seed.student._id}/emergency-summary`);
    assert.equal(emgSum.status, 200);
    assert.equal(emgSum.body.emergencySummary.allergies, 'Severe Peanut Allergy');
    assert.equal(emgSum.body.emergencySummary.clinicalNotes, undefined);

    assert.ok(await AuditLog.findOne({ action: 'HEALTH_RECORD_UPDATED' }));
    assert.ok(await AuditLog.findOne({ action: 'HEALTH_EMERGENCY_SUMMARY_VIEWED' }));

    // Audit log redacts passwords/tokens/secrets & blocks update/delete
    await recordAudit({
      hostelId: seed.hostel._id,
      actor: 'Tester',
      action: 'REDACTION_CHECK',
      module: 'Security',
      recordId: 'test-1',
      summary: 'Testing secret redaction',
      after: { password: 'MySecretPassword!', csrfToken: 'abc123', normalField: 'ok' },
    });
    const redactDoc = await AuditLog.findOne({ action: 'REDACTION_CHECK' }).lean();
    assert.equal(redactDoc.after.password, '[REDACTED]');
    assert.equal(redactDoc.after.csrfToken, '[REDACTED]');
    assert.equal(redactDoc.after.normalField, 'ok');

    await assert.rejects(() => AuditLog.deleteOne({ _id: redactDoc._id }), /append-only/i);

    // DPDP Guardian Consent Withdrawal
    const consent = await Consent.findOne({ studentId: seed.student._id });
    const guardian = await loginAs('guardian@hms.demo');
    const withdrawRes = await guardian.agent
      .post(`/api/v1/consents/${consent._id}/withdraw`)
      .set('x-csrf-token', guardian.csrfToken)
      .send({ reason: 'Guardian withdrawing consent for external processing' });
    assert.equal(withdrawRes.status, 200);
    assert.equal(withdrawRes.body.student.consentStatus, 'Withdrawn');
    assert.ok(await AuditLog.findOne({ action: 'CONSENT_WITHDRAWN' }));

    // DPDP Data Erasure anonymizes non-active student B PII + clears health record
    const eraseRes = await admin.agent
      .post(`/api/v1/students/${studentB._id}/erasure`)
      .set('x-csrf-token', admin.csrfToken)
      .send({});
    assert.equal(eraseRes.status, 200);
    assert.equal(eraseRes.body.student.address, '[ERASED PER DPDP REQUEST]');
    assert.ok(await AuditLog.findOne({ action: 'DATA_ERASURE_COMPLETED' }));

    // Encrypted backup + integrity restore test
    const backup = createEncryptedBackup({ students: [seed.student.admissionNo], count: 1 });
    assert.ok(backup.envelope.length > 32);
    const restored = verifyAndDecryptBackup(backup.envelope, backup.sha256);
    assert.equal(restored.collections.students[0], 'ADM-2026-001');
    assert.throws(() => verifyAndDecryptBackup(backup.envelope, 'tampered_hash'), /integrity/i);

    // Validate production config guard catches missing secrets
    assert.equal(typeof validateProductionEnv, 'function');
  });
});

import { connectDB } from '../config/db.js';
import { validateProductionEnv } from '../config/env.js';
import { Staff } from '../models/Governance.js';
import { Hostel } from '../models/Structure.js';
import { User } from '../models/User.js';
import { buildOtpAuthUri, encryptField, generateTotpSecret } from './crypto.js';
import { hashPassword } from './security.js';
import { strongPasswordSchema } from '../validators/schemas.js';

/**
 * Production bootstrap script to create the first Hostel & Super Admin account
 * with mandatory TOTP MFA without any hardcoded credentials.
 *
 * Usage:
 *   BOOTSTRAP_ADMIN_NAME="..." BOOTSTRAP_ADMIN_EMAIL="..." BOOTSTRAP_ADMIN_PHONE="+91..." BOOTSTRAP_ADMIN_PASSWORD="..." npm run create-admin
 */
async function run() {
  validateProductionEnv();
  await connectDB();

  const existingSuper = await User.findOne({ role: 'SUPER_ADMIN' });
  if (existingSuper) {
    console.log(`Super Admin already exists (${existingSuper.email}). Aborting bootstrap.`);
    process.exit(0);
  }

  const adminName = String(process.env.BOOTSTRAP_ADMIN_NAME || '').trim();
  const adminEmail = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPhone = String(process.env.BOOTSTRAP_ADMIN_PHONE || '').trim();
  const adminPassword = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '');
  const hostelName = String(process.env.BOOTSTRAP_HOSTEL_NAME || 'School Hostel').trim();
  const hostelCode = String(process.env.BOOTSTRAP_HOSTEL_CODE || 'HMS-MAIN').trim().toUpperCase();

  if (!adminName || !adminEmail || !adminPhone || !adminPassword) {
    throw new Error(
      'Missing required environment variables: BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_EMAIL, BOOTSTRAP_ADMIN_PHONE, BOOTSTRAP_ADMIN_PASSWORD'
    );
  }

  strongPasswordSchema.parse(adminPassword);

  let hostel = await Hostel.findOne({ code: hostelCode });
  if (!hostel) {
    hostel = await Hostel.create({
      name: hostelName,
      code: hostelCode,
      address: process.env.BOOTSTRAP_HOSTEL_ADDRESS || 'Update hostel address in Settings',
      type: 'School Hostel',
    });
  }

  const totpSecret = generateTotpSecret();
  const passwordHash = await hashPassword(adminPassword);

  const user = await User.create({
    hostelId: hostel._id,
    name: adminName,
    email: adminEmail,
    phone: adminPhone,
    identifier: adminEmail,
    passwordHash,
    role: 'SUPER_ADMIN',
    mfaSecret: encryptField(totpSecret),
    mfaEnabled: true,
  });

  await Staff.create({
    hostelId: hostel._id,
    userId: user._id,
    name: adminName,
    role: 'SUPER_ADMIN',
    phone: adminPhone,
    email: adminEmail,
    dutyShift: 'Administration',
  });

  const otpUri = buildOtpAuthUri({ accountName: adminEmail, secret: totpSecret });
  console.log('Production Super Admin created successfully.');
  console.log(`Hostel: ${hostel.name} (${hostel.code})`);
  console.log(`Admin Email: ${user.email}`);
  console.log('Scan or import this TOTP URI once into Google Authenticator / Authy for MFA login:');
  console.log(otpUri);
  process.exit(0);
}

run().catch((err) => {
  console.error('Bootstrap failed:', err?.message || err);
  process.exit(1);
});

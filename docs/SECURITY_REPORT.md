# Security Audit & Hardening Report — VASATIQ Hostel Management System

**Standards Applied:** `docs/PRD.md` (v2.1 — School Hostel in India, Under-18 Minor Data), OWASP Top 10 (2021), OWASP ASVS Level 2  
**Git Branch:** `security/hardening-owasp-asvs-l2` (branched from `main`)  
**Completion Date:** 11 December 2026  

> **Architecture & Mock-Mode Warning:**  
> A separate Express + MongoDB backend exists under `backend/`, **however** the local dev frontend still runs in `VITE_USE_MOCKS=true` mock mode because no live MongoDB daemon (`127.0.0.1:27017`) or `backend/.env` is currently configured on this machine. **Frontend checks (`permissions.js`, `validators.js`) are UI convenience only and provide zero security.** Security guarantees apply **only** when the hardened `backend/` API server handles requests against authenticated MongoDB storage with `VITE_USE_MOCKS=false`.

---

## Part A: Initial Security Findings (Identified Prior to Fixes)

| ID | Severity | Category | File(s) Affected | Problem Identified | Post-Fix Status |
|---|---|---|---|---|---|
| **SEC-CRIT-01** | **Critical** | Cross-Hostel Multi-Tenant IDOR | `feeRoutes.js`, `studentRoutes.js`, `allocationRoutes.js`, `complaintRoutes.js`, `leaveRoutes.js`, `idCardRoutes.js`, `gateRoutes.js`, `structureRoutes.js`, `governanceRoutes.js` | Multiple `findById(...)` queries, `GET /structure/summary`, and `GET /audit-logs` lacked `hostelId: req.user.hostelId` filtering. | **Fixed** |
| **SEC-CRIT-02** | **Critical** | Cross-Student & Cross-Block Broken Access Control | `feeRoutes.js`, `studentRoutes.js`, `allocationRoutes.js`, `complaintRoutes.js`, `leaveRoutes.js`, `idCardRoutes.js` | `GUARDIAN` could submit refunds for arbitrary `studentId`; `WARDEN` lacked `assignedBuildings` enforcement on transfer decisions, complaints, leave exit/return, and ID card views. | **Fixed** |
| **SEC-CRIT-03** | **Critical** | Missing MFA Enforcement (`SUPER_ADMIN`, `HOSTEL_ADMIN`, `ACCOUNTANT`) | `authRoutes.js`, `User.js`, `crypto.js` | `mfaEnabled` was an unchecked flag; no TOTP secret enrollment, login challenge, or mandatory production block existed. | **Fixed** |
| **SEC-CRIT-04** | **Critical** | Unencrypted Health Data, Missing Medical RBAC & DPDP Consent Withdrawal / Erasure | `Health.js` *(new)*, `healthRoutes.js` *(new)*, `Student.js`, `studentRoutes.js` | No encrypted health storage or strict `MEDICAL`-only clinical access existed; Wardens lacked emergency-only summary isolation; consent withdrawal & DPDP erasure endpoints were absent. | **Fixed** |
| **SEC-CRIT-05** | **Critical** | Vulnerable Dependencies (`mongodb`, `zod`, `minimatch`) | `backend/package.json`, `backend/package-lock.json` | `npm audit` reported 4 critical (`mongodb`), 1 high (`zod`), and 2 moderate (`minimatch`) advisories. | **Fixed (Runtime = 0 vulns)** |
| **SEC-HIGH-01** | **High** | No Account Lockout & Weak Password Policy | `authRoutes.js`, `User.js`, `schemas.js` | No per-account lockout/backoff after brute-force attempts; reset passwords only checked `min(8)`; no authenticated password change flow. | **Fixed** |
| **SEC-HIGH-02** | **High** | Missing Session Rotation, Idle Expiry, `logout-all` & Prod Cookie Guard | `auth.js`, `authRoutes.js`, `Session.js`, `env.js` | No idle timeout, no `/rotate-session`, no `/logout-all`, plain `!==` CSRF check instead of `timingSafeEqual`, and non-forced `cookieSecure` in production. | **Fixed** |
| **SEC-HIGH-03** | **High** | NoSQL Query Injection & Unvalidated Routes / Unknown Fields | `app.js`, `validators/schemas.js`, `errorHandler.js` | `req.query` (`?status[$ne]=Paid`) was unsanitized; 10+ endpoints bypassed Zod; schemas allowed unknown keys; bad `:id` caused `CastError` 500s. | **Fixed** |
| **SEC-HIGH-04** | **High** | Insecure Upload Checks & Missing Short-Lived Signed Links | `studentRoutes.js` | Uploads only checked client MIME header, kept user extensions (`evil.html`), lacked magic-byte & EICAR/XSS scans, and lacked expiring download tokens & audit logs. | **Fixed** |
| **SEC-HIGH-05** | **High** | Money Integrity (Client Totals, Duplicate UTR, Webhook Auth & Receipt Immutability) | `feeRoutes.js`, `Finance.js`, `app.js` | Invoices didn't compute totals server-side from `FeeStructure`; duplicate offline `referenceNo` allowed; no HMAC-verified gateway webhook; `PUT`/`PATCH`/`DELETE /receipts/:id` lacked explicit block. | **Fixed** |
| **SEC-HIGH-06** | **High** | Missing Global API Rate Limit, Exposed Schema Fields & Weak Startup Checks | `app.js`, `User.js`, `env.js`, `server.js` | Non-auth routes lacked rate limits; sensitive fields lacked `select: false`; production mode didn't fail fast without strong secrets/auth URI/dev-seed disabled. | **Fixed** |
| **SEC-MED-01** | **Medium** | Audit Trail Gaps & Accidental Secret Logging Risk | `AuditLog.js`, `audit.js`, routes | Missing login failure, lockout, logout, MFA, role change, document download, health access, and consent withdrawal events; no payload secret redaction helper. | **Fixed** |
| **SEC-MED-02** | **Medium** | Unknown-Field Rejection (`.strict`) & Role Escalation Prevention | `validators/schemas.js`, `governanceRoutes.js` | Schemas needed `.strict()`; no guarded `PATCH /staff/:id/role` existed to block `HOSTEL_ADMIN` -> `SUPER_ADMIN` escalation or self-promotion. | **Fixed** |
| **SEC-MED-03** | **Medium** | Unmasked National ID Risk & Encrypted Backup Verification Gap | `Student.js`, `studentRoutes.js`, `backupCrypto.js` *(new)* | Raw 12-digit Aadhaar strings were not explicitly rejected/masked; no AES-256-GCM encrypted backup + integrity restore utility existed. | **Fixed** |
| **SEC-LOW-01** | **Low** | Helmet CSP/HSTS, CORS Method/Header Allowlist & JSON Body Limit | `app.js` | Default Helmet omitted explicit CSP/HSTS; JSON limit was `1mb` instead of `100kb`; CORS omitted explicit method/header allowlists. | **Fixed** |
| **SEC-LOW-02** | **Low** | Git Upload & `.env` Exclusion | `.gitignore` | Added `backend/uploads/`, `uploads/`, and `.env.*` (`!.env.example`). | **Fixed** |
| **SEC-LOW-03** | **Low** | Frontend Production Mock Guard | `frontend/src/services/apiClient.js` | Production builds no longer implicitly default `VITE_USE_MOCKS=true` without explicit opt-in and console security warning. | **Fixed** |

---

## Part B: Remediation Details & Exact File Changes

| Security Area | Exact Files Changed / Added | Fix Implemented | Verified Result |
|---|---|---|---|
| **1. Login & MFA** | `backend/src/routes/authRoutes.js`, `backend/src/models/User.js`, `backend/src/utils/crypto.js`, `backend/src/validators/schemas.js` | Argon2id (`19456` KiB, `t=2, p=1`); 5-attempt account lockout (`15` min) with generic error; per-route auth rate limiter (`25` req/15m); `strongPasswordSchema` (min 10 chars, mixed case, digit, symbol, banned defaults rejected); single-use 15m reset token; authenticated `/change-password`; RFC 6238 TOTP MFA enrollment (`/mfa/setup`, `/mfa/verify-setup`), login challenge (`/mfa/verify`), and production block if Admin/Accountant lacks MFA. | **PASS** (`security.test.js` #1, `hms.test.js` #2) |
| **2. Sessions & CSRF** | `backend/src/middleware/auth.js`, `backend/src/models/Session.js`, `backend/src/routes/authRoutes.js`, `backend/src/config/env.js` | `HttpOnly` + `SameSite` (`Strict` in prod, `Lax` in dev) + forced `Secure` in prod; SHA-256 hashed tokens in MongoDB; idle inactivity timeout (`120` min default); `POST /auth/rotate-session`; `POST /auth/logout-all`; constant-time `safeEqual` CSRF header check; zero tokens in `localStorage`. | **PASS** (`security.test.js` #2, `hms.test.js` #2) |
| **3. Access Control & Ownership** | `backend/src/utils/scope.js`, `studentRoutes.js`, `allocationRoutes.js`, `feeRoutes.js`, `complaintRoutes.js`, `leaveRoutes.js`, `structureRoutes.js`, `governanceRoutes.js`, `idCardRoutes.js`, `gateRoutes.js`, `healthRoutes.js` | Tenant scoping (`hostelId: req.user.hostelId`) on every query/mutation; student & ward ownership enforcement (`STUDENT`, `GUARDIAN`); warden block scoping (`assignedBuildings`); maintenance assignment scoping; dedicated `PATCH /staff/:id/role` blocking self-promotion & non-SuperAdmin `SUPER_ADMIN` assignment; cross-student & cross-hostel isolation verified. | **PASS** (`security.test.js` #3, #8; `hms.test.js` #3; `idCardGate.test.js` #12, #13) |
| **4. Input & Injection Defense** | `backend/src/validators/schemas.js`, `backend/src/app.js`, `backend/src/middleware/errorHandler.js` | Strict `.strict()` Zod schemas across all routes (rejecting unexpected fields); `req.body` operator stripping + `req.query`/`req.params` `$`/`.`/`[$` blocking (`400 INVALID_QUERY`); ObjectId validation (`400 INVALID_ID` instead of `CastError` 500s); CSV formula escaping preserved (`buildCsv`). | **PASS** (`security.test.js` #4; `hms.test.js` #7) |
| **5. Secure File Handling** | `backend/src/routes/studentRoutes.js` | Multer `memoryStorage()` with `5 MB` cap; magic-byte verification (PDF/JPEG/PNG); active JS/HTML polyglot & EICAR malware signature rejection; UUID storage filenames ignoring `originalname`; `GET /documents/:id/download-link` 120s HMAC-signed token; `X-Content-Type-Options: nosniff` + `Cache-Control: no-store` + audit logs. | **PASS** (`security.test.js` #5) |
| **6. Money & Webhook Integrity** | `backend/src/routes/feeRoutes.js`, `backend/src/models/Finance.js`, `backend/src/app.js` | `FeeStructure` server-side total calculation when `feeStructureId` supplied; duplicate `(hostelId, referenceNo)` payment prevention; `Receipt` model query-level immutability + explicit `403 IMMUTABLE_RECEIPT` route block on `PUT`/`PATCH`/`DELETE`; raw-body HMAC-SHA256 verified `/api/v1/fees/webhook` mounted prior to user auth. | **PASS** (`security.test.js` #6; `hms.test.js` #5) |
| **7. API & Headers** | `backend/src/app.js`, `backend/src/config/env.js`, `backend/src/server.js`, `backend/src/models/User.js` | Helmet CSP (`default-src 'self'`), `HSTS` in prod, `X-Frame-Options: DENY`, `x-powered-by` disabled; strict `cors()` origin/method/header allowlist; global API rate limiter; `100kb` JSON body limit; `select: false` on secrets/hashes; fail-fast `validateProductionEnv()`. | **PASS** (`security.test.js` #7) |
| **8. Sensitive Data & DPDP Compliance** | `backend/src/utils/crypto.js`, `backend/src/models/Health.js`, `backend/src/routes/healthRoutes.js`, `backend/src/models/Student.js`, `backend/src/routes/studentRoutes.js`, `backend/src/utils/backupCrypto.js` | AES-256-GCM field encryption (`enc:v1:...`) for health records & identity references; strict `MEDICAL` full RBAC vs `WARDEN` assigned-block emergency summary only; full 12-digit Aadhaar rejection + `XXXX-XXXX-1234` masking; `POST /consents/:id/withdraw`; `POST /students/:id/erasure`; AES-256-GCM + SHA-256 encrypted backup/restore verification. | **PASS** (`security.test.js` #8) |
| **9. Secrets & Git History** | `.gitignore`, `backend/.env.example`, `frontend/dist/assets/*.js` | Zero live secrets found in code, git commit history (`main` baseline initialized cleanly), or Vite bundle (`Select-String` verified). No leaked secrets require rotation. *(Dev seed `Demo@1234` is strictly disabled when `NODE_ENV=production`).* | **PASS** (Verified clean) |
| **10 & 11. Dependencies** | `backend/package.json`, `backend/package-lock.json` | Updated `minimatch` (`npm audit fix`), `mongoose` (`^9.x`), and `zod` (`^4.x`). Production audit (`npm audit --omit=dev`) reports **`0 vulnerabilities`** (`backend` & `frontend`). Dev-only `mongodb-memory-server` carries 3 transitive advisories (`mongodb-memory-server@12.0.0` major available, test-only). | **PASS** (`0` prod vulnerabilities) |
| **12. Audit Logging** | `backend/src/models/AuditLog.js`, `backend/src/utils/audit.js`, routes | Added append-only pre-hooks covering `updateMany`, `findOneAndDelete`, `findByIdAndDelete`, `findByIdAndUpdate`; automatic redaction of `password`/`token`/`secret`/`csrf`/`mfa` keys; full audit events for login, failures, lockouts, logouts, resets, MFA, role changes, payments/reversals, receipt tamper blocks, CSV exports, document downloads, consent withdrawal, erasure, and health record views/updates. | **PASS** (`security.test.js` #8) |

---

## Part C: Automated Verification Results

1. **Backend Test Suites (`Set-Location backend; npm test` — MongoMemoryServer):**
   - `HMS Backend Release 1.0 Integration Tests`: **7 / 7 Passed**
   - `Student Hostel ID Card & Smart Gate Entry (15 Test Cases)`: **13 / 13 Passed**
   - `OWASP Top 10 & ASVS Level 2 Security Verification Suite` (`backend/tests/security.test.js`): **8 / 8 Passed**
   - **Total: 28 / 28 Passed (0 failed, 0 skipped, 0 Mongoose warnings).**
2. **Dependency Security Audit:**
   - `backend`: `npm audit --omit=dev` -> **`found 0 vulnerabilities`**. Full audit (including devDependencies) -> `3` critical advisories strictly inside dev-only `mongodb-memory-server`.
   - `frontend`: `npm audit` -> **`found 0 vulnerabilities`**.
3. **Frontend Build & Lint Verification:**
   - `npm run lint`: **`0` errors** (`10` existing hook/fast-refresh warnings).
   - `npm run build`: **Passed** (`2368` modules built; bundle secret scan returned `0` secret matches).

---

## Part D: Remaining Open Items & Human / Infrastructure Responsibilities

Software fixes inside code **cannot** replace production infrastructure, operations, or legal governance. Before admitting real minor students or handling live money, a human administrator/operator must complete:

1. **Disable Mock Mode & Run Live Backend API:** Set `VITE_USE_MOCKS=false` in frontend production `.env`, point `VITE_API_BASE_URL` to the deployed HTTPS backend URL, and verify full live E2E integration against a real MongoDB instance (still `Not Tested` locally because MongoDB is not running on port `27017`).
2. **Hosting, TLS & Secret Management:**
   - Provision HTTPS with valid TLS certificates (`ENFORCE_HTTPS=true`, `COOKIE_SECURE=true`, explicit `CORS_ORIGIN=https://<your-domain>`).
   - Generate and store 64-char random secrets in the host's secret manager (`DATA_ENCRYPTION_KEY`, `FILE_TOKEN_SECRET`, `WEBHOOK_SIGNING_SECRET`) and set `ALLOW_DEV_SEED=false`, `NODE_ENV=production`.
3. **Database Hardening (`MongoDB`):**
   - Enable `--auth` / SCRAM-SHA-256 authentication on MongoDB Atlas or self-hosted MongoDB.
   - Create a dedicated least-privilege application user with **only `readWrite` on `hms_db`** (never `root` or `dbAdminAnyDatabase`).
   - Restrict MongoDB network ingress to private VPC / backend egress IP allowlist only, enable TLS in transit, and enable encryption at rest.
4. **Private Object Storage & OS Malware Scanning:**
   - Configure private S3-compatible bucket (AES/KMS encrypted, public access blocked) for `uploads/` documents across stateless restarts, and optionally connect ClamAV/cloud AV scanning before storing files.
5. **Automated Off-Site Encrypted Backups & Quarterly Restore Drill:**
   - Schedule daily encrypted `mongodump --archive --gzip` backups using KMS/AES-256 (`backupCrypto.js` format or cloud backup vault) and run documented quarterly restore drills.
6. **Legal, DPDP Act 2023 & Child-Protection Governance:**
   - Have legal counsel review `Privacy` & `Terms` pages, consent forms, and data retention periods (`Student.retentionUntil`, health records, safeguarding logs).
   - Appoint formal **Safeguarding Officer** & **Grievance Officer** contacts, and build out the remaining PRD v2.1 Release 1.0 school-hostel modules (`Night Roll Call`, `Assisted Mode`, `Authorized Pickup Persons`, `Safeguarding Triage`, `Bulk Import`, `Deposit Ledger`).

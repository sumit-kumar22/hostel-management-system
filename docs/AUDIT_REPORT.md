# Hostel Management System (HMS) — Strict QA & Code Review Audit Report

**Audit Date:** 11 December 2026  
**Audit Baseline:** `docs/PRD.md` (Version **2.1**, 10 December 2026 — school hostel in India, residents under 18) + Approved Change Request `docs/CHANGE_REQUEST_QR_GATE.md` (**CR-001**: Student Hostel ID Card & QR Smart Gate Entry)  
**Audit Mode:** Strictly read-only inspection & test execution. **No source code was modified.**

---

## 1. Detected Project Phase & Environment

- **Detected Phase:** **Phase 1 + Phase 2 (Both Frontend and Backend exist)** in separate directories (`frontend/` and `backend/`), each with its own `package.json` and `.env.example`.
- **Runtime / Database Reality:**
  - Frontend ESLint (`npm run lint`): **0 errors**, **10 warnings** (`LINT_EXIT=0`).
  - Frontend Vite Production Build (`npm run build`): **Passed** (`2368` modules transformed, `BUILD_EXIT=0`).
  - Frontend `npm audit`: **0 vulnerabilities**.
  - Backend Automated Integration Tests (`npm test`): **20/20 tests passed across 2 suites** (`hms.test.js` + `idCardGate.test.js`, `TEST_EXIT=0`) using `mongodb-memory-server` (standalone in-memory MongoDB, **not** a replica set).
  - Backend `npm audit`: **7 vulnerabilities** (**4 critical** `mongodb` driver, **1 high** `zod <4.6.6`, **2 moderate** `minimatch`/`nodemon`).
  - Local Persistent MongoDB (`127.0.0.1:27017`): **`TcpTestSucceeded: False`** (no local `mongod.exe` installed/running, and `backend/.env` / `frontend/.env` do not exist).
  - Live Browser Inspection (`http://localhost:5173/`): **Could not execute** (`Chrome DevToolsActivePort ENOENT` and no `playwright` binary installed).

---

## 2. Executive Summary (Requirement Counts)

*All 50 Release 1.0 + CR-001 requirements audited from `docs/PRD.md` (v2.1):*

| Status | Count | Meaning |
|---|---|---|
| **Done** | **9** | Verified working via code + executed build/tests |
| **Partial** | **16** | Partially implemented, missing sub-features, or failing live API edge cases |
| **Broken** | **6** | Implemented but crashes, uses fake toasts, or fails live dependency/DB checks |
| **Missing** | **16** | Required by `docs/PRD.md` (v2.1 Release 1.0) and not implemented |
| **Not Verified** | **3** | Cannot be tested in current environment (live Chrome UI/360px/keyboard, replica-set ACID rollback) |
| **Total Audited** | **50** | *(Release 1.1 / 1.2 deferred items listed separately in Section 4)* |

---

## 3. Section-by-Section PRD Requirement Audit Table

| ID | Requirement (`docs/PRD.md`) | Status | Evidence | Fix needed |
|---|---|---|---|---|
| **REQ-01** | §8/§9 Separate `frontend/` & `backend/` with own `package.json` & `.env.example` | **Done** | `frontend/package.json`, `frontend/.env.example`, `backend/package.json`, `backend/.env.example` | Create actual `.env` files for deployment |
| **REQ-02** | §5.1 Login (email/phone/admission ID), logout, role landing, rate limit, generic errors | **Partial** | `backend/src/routes/authRoutes.js:48-96`, `frontend/src/pages/public/LoginPage.jsx` | Hide Quick Demo Role buttons & switcher when `!USE_MOCKS` / prod (`BUG-08`) |
| **REQ-03** | §5.1 Argon2id password hashing (`>=19 MiB`, 2 iter, 1 parallel) | **Done** | `backend/src/utils/security.js:6-13`, verified via `hms.test.js` login test | None |
| **REQ-04** | §5.1 `HttpOnly`, `Secure`, `SameSite` cookies + CSRF + session rotation | **Partial** | `authRoutes.js:24-40` (`hms_sid`, `hms_csrf`), `middleware/auth.js:26-34` | Add token/session rotation on refresh and enforce `Secure` in prod |
| **REQ-05** | §5.1 Admin-provisioned account invites & 24h first-login activation flow | **Missing** | No `accountInvites` model, `/auth/invites`, `/auth/activate`, or activation UI | Implement invite generation, 24h token verification & password setup flow |
| **REQ-06** | §5.1 Password reset (15-min single-use token) | **Partial** | `authRoutes.js:110-149`, `ResetPasswordPage.jsx`, `ForgotPasswordPage.jsx` | Token is hashed & saved in DB but never delivered/logged for dev/email |
| **REQ-07** | §5.1 MFA for Super Admin, Hostel Admin & Accountant | **Missing** | `User.js:25` (`mfaEnabled` flag only); `authRoutes.js` performs no MFA check | Add TOTP/OTP enrollment & challenge step at login for privileged roles |
| **REQ-08** | §5.2 Role-based Dashboards (Admin, Warden, Student, Guardian, Safeguarding) | **Partial** | `AdminDashboard.jsx`, `WardenDashboard.jsx`, `StudentDashboard.jsx`, `GuardianDashboard.jsx` | Fix hardcoded `"Block A (Boys)"` (`WardenDashboard.jsx:47`), add Safeguarding dashboard, wire `ComplaintsPage` URL query params |
| **REQ-09** | §4/§5.15 Safeguarding Officer role & confidential incident isolation | **Missing** | Absent from `backend/src/models/User.js:3-12` and `frontend/src/utils/permissions.js:6-14` | Add `SAFEGUARDING_OFFICER` role, dashboard, and confidential case isolation |
| **REQ-10** | §5.3 Student & admission records, statuses, duplicate `admissionNo` block | **Partial** | `studentRoutes.js:108-175`, `AdmissionsPage.jsx`, `StudentsPage.jsx` | Add student photo upload, multiple guardians, student deactivation, academic year rollover |
| **REQ-11** | §5.3/§13.1 Block minor (`<18`) activation/allocation without verifiable guardian consent | **Done** | `studentRoutes.js:187-196`, `allocationRoutes.js:51-57`, tested in `hms.test.js:121-155` | None for collection/gating |
| **REQ-12** | §5.3 Offline consent storage & guardian consent withdrawal workflow | **Missing** | No `POST /consents/:id/withdraw` route or UI; offline scan linkage missing in `AdmissionsPage.jsx` | Add consent withdrawal workflow triggering minor review/check-out & audit log |
| **REQ-13** | §5.3 Authorized pickup persons (max 5, photo/masked ID) & handover block | **Missing** | No `authorizedPickups` model, API, or handover verification block in `leaveRoutes.js` | Implement `AuthorizedPickup` model, CRUD UI, and gate/warden handover check |
| **REQ-14** | §5.4 Hostel→Building→Floor→Room→Bed & calculated room status | **Partial** | `Structure.js:65-75` (`computeRoomStatus`), `StructurePage.jsx`, `RoomsPage.jsx` | Add edit/deactivate endpoints & UI for buildings, floors, and rooms |
| **REQ-15** | §5.4 Bed Waiting List for approved students | **Missing** | No `bedWaitlist` model, `/bed-waitlist` route, or waitlist UI | Implement category-scoped Bed Waiting List + auto-notification on bed release |
| **REQ-16** | §5.5 Allocation, transfer, check-in checklist & check-out | **Partial** | `Allocation.js:35-42` partial unique indexes; `allocationRoutes.js`, `AllocationsPage.jsx` | Fix `AllocationsPage.jsx:69` populated ID bug (`BUG-05`), add interactive check-in checkboxes, student checkout request, and allocation notifications |
| **REQ-17** | §5.6 Fee discrepancies, refunds, instalments, late fees | **Broken** | `FeesPage.jsx:150` (fake discrepancy toast), `FeesPage.jsx:258` (`hmsStore` hardcoded students), missing Refunds UI tab | Fix `FeesPage` student dropdown (`BUG-01`), persist discrepancies, add Refunds UI tab, instalments & late-fee rules |
| **REQ-18** | §5.6 Security Deposit Ledger (separate from fee invoices) | **Missing** | No `depositLedgerEntries` model, `/deposits` API, or ledger UI | Add immutable Security Deposit Ledger & link to check-out deductions/refunds |
| **REQ-19** | §5.6 Integer paise, unique sequential receipts & immutable reversals | **Done** | `Finance.js`, `feeRoutes.js:107-222`, tested in `hms.test.js:187-209` | Add `/receipts/:id/download` server PDF endpoint |
| **REQ-20** | §5.7 Optional Mess Rebate on approved leave (`Exited`→`Returned`) | **Missing** | No `messRebates` model, `/mess-rebates` route, or rebate calculation UI | Implement configurable mess rebate calculation & Accountant credit posting |
| **REQ-21** | §5.8 Complaints state machine, hidden internal notes, SLA & planned maint | **Broken** | `complaintRoutes.js` passes backend rules, **but `ComplaintsPage.jsx:80,96` crashes live API calls (`BUG-02`)**; missing photo upload, 3-day auto-close & escalation jobs | Fix `_mongoId` & `'STU-1'` fallback in `ComplaintsPage.jsx`; add photo upload & background SLA jobs |
| **REQ-22** | §5.9 Leave, minor guardian-first, phone log, exit/return, transition table | **Broken** | `leaveRoutes.js` passes backend tests, **but `LeavePage.jsx:71,90` sends `outpassNumber` instead of `_id` (`BUG-03`)**; missing `More Info`, `Cancelled`, `Expired`, auto-overdue job | Fix `_mongoId` in `LeavePage.jsx`; add `More Info`/`Cancelled`/`Expired` & overdue job |
| **REQ-23** | §5.9 Vacation / bulk leave & Emergency unreachable-guardian dual sign-off override | **Missing** | No `/bulk-vacation` or `/emergency-override` endpoints or UI | Implement vacation batch leave and dual-signoff emergency override path |
| **REQ-24** | §5.10 Night Roll Call & Missing-Student Alert (Release 1.0) | **Missing** | No `rollCallSessions`/`rollCallEntries` models, `/roll-calls` API, or UI | Implement nightly Warden roll call & 15-min missing-student alert escalation |
| **REQ-25** | §5.12 Notices (types, pin, acknowledge, expiry, targeting) | **Partial** | `NoticesPage.jsx`, `governanceRoutes.js:19-64` | Enforce server-side `targetAudience` & `expiresAt` filtering; add scheduling & attachments |
| **REQ-26** | §5.13 Documents private storage, MIME/size check & secure download | **Broken** | Backend Multer exists (`studentRoutes.js:23-311`), **but `DocumentsPage.jsx:29-108` bypasses backend & fakes download (`BUG-04`)** | Create `documentService.js` wired to `/api/v1/documents` & real file download |
| **REQ-27** | §5.14 Emergency Medical Info Summary (allergies, conditions, contacts) | **Missing** | No `emergencyMedicalSummaries` model, `/emergency-medical` API, or Warden/Student summary UI | Implement consent-gated Emergency Medical Summary with view audit logging |
| **REQ-28** | §5.17 Staff management, handover & session revocation | **Partial** | `StaffPage.jsx`, `governanceRoutes.js:86-140` | Provision linked `User` login when creating `Staff` |
| **REQ-29** | §5.18 In-app Notifications on domain events | **Partial** | `Notification` model & `AppLayout.jsx` dropdown exist, **but backend never creates notifications on events** | Emit `Notification` records on invoices, leaves, complaints, allocations & alerts |
| **REQ-30** | §5.19 Reports, formula-escaped CSV, PDF export & audit logs | **Partial** | `governanceRoutes.js:143-220` passes CSV escape test; `ReportsPage.jsx` runs client-side with hardcoded `'B1'`/`'B2'` (`BUG-07`, `BUG-09`) & lacks PDF/date filters | Wire `ReportsPage.jsx` to `/api/v1/reports/export`, add date filters & PDF export |
| **REQ-31** | §5.20 Assisted Mode (Warden submits leave/complaints/concerns for phone-less students) | **Missing** | No `submittedBy`/`submittedFor`/`submissionChannel` fields or Warden assisted UI | Add assisted-submission fields to models/routes & Warden assisted forms |
| **REQ-32** | §5.20 Bulk Import (Excel/CSV students, rooms, opening fees + preview + error CSV) | **Missing** | No `bulkImportJobs` model, `/imports/*` routes, or import wizard UI | Build Excel/CSV parser, dry-run preview, duplicate check & error CSV export |
| **REQ-33** | §12 Dependency security (`npm audit`) & Mongoose error handling | **Broken** | `backend` `npm audit` reports **7 vulns (4 critical, 1 high, 2 moderate)**; `errorHandler.js` omits `CastError` (`BUG-06`) | Upgrade `mongoose`, `zod`, `nodemon`; handle `CastError` as `400` |
| **REQ-34** | §10/§11 Database schemas, `/api/v1` pagination & common error format | **Partial** | `errorHandler.js` format & partial unique indexes exist; **list routes lack `?page=&limit=`**, `academicYears` collection missing | Implement server pagination on all list endpoints & `AcademicYear` model |
| **REQ-35** | §13 DPDP Act 2023 (consent, masked IDs, correction/erasure, grievance) | **Partial** | Minor consent gate & masked IDs exist; **no data correction/erasure request workflow or profile-read audit** | Add DPDP correction/erasure request flow & log sensitive reads |
| **REQ-36** | §5.21 System Settings & Configurable Rules | **Missing** | `SettingsPage.jsx` only displays profile & "Reset Mock Demo Data"; no `systemSettings` model/API | Build `SystemSettings` model, audited `/api/v1/settings` API & rules UI |
| **REQ-37** | §5.18 Always-visible Emergency page (112, 1098, contacts, fire) & Help desk | **Done** | `EmergencyPage.jsx`, `HelpPage.jsx`, `governanceRoutes.js:244-256` | None |
| **REQ-38** | §4.1 Role & Permission Matrix enforcement (frontend + backend) | **Partial** | `hms.test.js` verifies Student/Warden/Accountant; **`GET /allocations` omits `ACCOUNTANT`, Warden building check missing on mutations (`BUG-08`)** | Fix `allocationRoutes.js:14` & add Warden building check on complaint/leave mutations |
| **REQ-39** | §6 Portal Pages & Navigation completeness (Release 1.0) | **Partial** | Core routes exist (`AppRouter.jsx`); missing `/app/notifications`, `/app/receipts`, Accountant overview, Maintenance detail/evidence | Add missing portal views per PRD §6 |
| **REQ-40** | §8 Frontend ESLint & Vite production build | **Done** | `npm run lint` (`0` errors, `10` warnings) & `npm run build` (`2368` modules, `exit 0`) | Fix 10 ESLint warnings and code-split `>500 kB` bundle |
| **REQ-41** | §7 UI/UX design tokens, states, pagination & WCAG CSS rules | **Partial** | `tokens.css`, `global.css` (`44px` mobile targets, reduced motion, `.mobile-cards`), `DataStateWrapper.jsx` | Remove fake buttons (`BUG-01`, `BUG-04`); verify live browser rendering |
| **REQ-42** | §10/§15 Persistent MongoDB connection & live backend server | **Broken** | `127.0.0.1:27017` refused (`mongod.exe` not installed); `backend/.env` missing | Install MongoDB or configure MongoDB Atlas URI in `backend/.env` |
| **REQ-43** | §5.15 Basic Safety / Ragging Incident Reporting (moved to 1.0 in v2.1) | **Missing** | No `incidents` model, `/incidents` API, or reporting page | Implement `Incident` model, confidential reporting & Safeguarding triage |
| **REQ-44** | §14 Frontend automated unit & E2E test suite | **Missing** | Zero test files in `frontend/`; no `test` script in `frontend/package.json` | Add Vitest + React Testing Library & Playwright tests |
| **REQ-45** | §14 Backend automated integration test suite | **Done** | `backend/tests/hms.test.js` & `idCardGate.test.js` pass **20/20** (`npm test`) | Add concurrent race, transfer, and guardian cross-ward assertions |
| **REQ-46** | CR-001 Student Hostel ID Card, Revocable QR & Smart Gate Entry | **Done** | `Gate.js`, `idCardRoutes.js`, `gateRoutes.js`, `SmartGatePage.jsx`, `IdCardsAdminPage.jsx`, `MyIdCardPage.jsx`, `GateReportsPage.jsx`, **15/15 tests pass** | Test live camera QR scanning & PDF layout in real browser |
| **REQ-47** | §3.2/§20 Exclusion compliance (No GPS, no face recognition, no AI surveillance) | **Done** | Verified zero GPS, face recognition, or AI surveillance code anywhere | Keep excluded in future phases |
| **REQ-48** | §7/§14 Live browser rendering, console errors & 360px/768px/1366px responsive check | **Not Verified** | Chrome DevTools `DevToolsActivePort ENOENT`; Playwright unavailable | Run manual/Playwright cross-viewport browser QA |
| **REQ-49** | §7 Live keyboard navigation & screen-reader focus order check | **Not Verified** | Static HTML semantics (`skip-link`, `:focus-visible`, `role="dialog"`) verified only in code | Run live keyboard Tab/Shift+Tab & axe/NVDA audit |
| **REQ-50** | §10.1 Multi-document ACID transaction rollback on MongoDB replica set | **Not Verified** | `db.js:24-29` falls back to non-transactional mode on standalone `MongoMemoryServer` | Re-run tests against `MongoMemoryReplSet` or MongoDB Atlas |

---

## 4. Deferred Releases Status (Not Counted as Release 1.0 Defects)

| PRD Section | Feature | Target Release | Current State |
|---|---|---|---|
| §5.7 / §4.1 | Mess Menu, Meal Attendance, Hygiene Feedback, Mess Manager role | **Release 1.1** | Intentionally hidden (`RELEASE_MODULES.MESS = false`) |
| §5.10 / §5.11 | Full Daily Attendance, Visitor Desk, Restricted Visitors | **Release 1.1** | Deferred (Smart Gate QR added early via CR-001) |
| §5.12 | Events & Reminders | **Release 1.1** | Deferred |
| §5.3 / §6 | Full Guardian Self-Service Portal (OTP/link leave approvals) | **Release 1.1** | Preview `GuardianDashboard.jsx` exists for Release 1.0 consent/leave |
| §5.14 / §5.16 | Full Health Records (Infirmary visits, medicines, camps) & Inventory | **Release 1.2** | Intentionally hidden (`HEALTH = false`, `INVENTORY = false`) |
| §5.6 / §5.18 | Online Payment Gateway (Razorpay), SMS/WhatsApp/Email | **Later** | Manual payments & in-app notifications only |

---

## 5. Bug Report (Ranked by Severity)

### Critical

- **BUG-01: Persistent MongoDB unavailable & backend `.env` unconfigured**
  - **Module:** Database / Deployment (`backend/src/config/env.js:7`, `backend/.env.example`)
  - **Steps to Reproduce:** Run `Test-NetConnection 127.0.0.1 -Port 27017` or `node backend/src/server.js`.
  - **Expected:** Connects to configured MongoDB URI and starts listening on port 5000.
  - **Actual:** `127.0.0.1:27017` connection refused (`TcpTestSucceeded: False`); `mongod.exe` not installed; `backend/.env` missing.
  - **Fix:** Create `backend/.env` with a MongoDB Atlas replica-set URI (or install local MongoDB) and run `npm run seed`.

- **BUG-02: `FeesPage.jsx` uses mock `hmsStore` students & fake "Raise Discrepancy" button**
  - **Module:** Fees (`frontend/src/pages/fees/FeesPage.jsx:150-151, 258`)
  - **Steps to Reproduce:** Set `VITE_USE_MOCKS=false`, log in as Accountant/Admin, open "Issue Invoice" modal -> student dropdown; or log in as Student and click "Raise Discrepancy".
  - **Expected:** Student dropdown loads MongoDB `_id`s from `studentService`; Discrepancy submits to backend.
  - **Actual:** Line 258 reads `hmsStore.state.students` (`'STU-1'` string IDs that fail MongoDB ObjectId lookup); line 150 only fires a toast without saving anything.
  - **Fix:** Load students via `studentService.listStudents()` and implement a real `FeeDiscrepancy` endpoint + modal.

- **BUG-03: `ComplaintsPage.jsx` crashes live API updates with `CastError` & hardcodes `'STU-1'`**
  - **Module:** Complaints (`frontend/src/pages/operations/ComplaintsPage.jsx:80, 96`)
  - **Steps to Reproduce:** Set `VITE_USE_MOCKS=false`, open a complaint ticket (`id` = `'CMP-101'`), and click "Apply Status Update", or raise complaint as Admin (`user.studentId === null`).
  - **Expected:** Sends `detailModal._mongoId` to `PATCH /api/v1/complaints/:id/status`; Admin selects student when raising a complaint.
  - **Actual:** Sends `'CMP-101'` to `Complaint.findById('CMP-101')` -> unhandled `CastError` (`500 INTERNAL_ERROR`); Admin sends `'STU-1'` -> `500`.
  - **Fix:** Pass `detailModal._mongoId || detailModal.id`, add student selector when Staff/Admin creates a complaint, and handle `CastError` in `errorHandler.js`.

- **BUG-04: `LeavePage.jsx` sends `outpassNumber` instead of Mongo `_id` on Warden/Guardian decisions**
  - **Module:** Leave & Outpass (`frontend/src/pages/operations/LeavePage.jsx:71, 90, 173-189`)
  - **Steps to Reproduce:** Set `VITE_USE_MOCKS=false`, click "Warden Approve", "Reject", or "Log Phone Confirm" on any leave row.
  - **Expected:** Sends `r._mongoId` to `PATCH /api/v1/leave-applications/:id/warden-decision` or `/guardian-decision`.
  - **Actual:** Passes `r.id` (`'LVE-201'`), causing `LeaveApplication.findById('LVE-201')` to crash with HTTP `500`.
  - **Fix:** Pass `r._mongoId || r.id` and populate `studentId.guardianId` in `backend/src/routes/leaveRoutes.js:18`.

### High

- **BUG-05: `DocumentsPage.jsx` completely bypasses backend API & uses fake download toast**
  - **Module:** Documents (`frontend/src/pages/students/DocumentsPage.jsx:29-108`)
  - **Steps to Reproduce:** Set `VITE_USE_MOCKS=false`, upload a PDF or click "Download".
  - **Expected:** Uploads multipart `FormData` to `POST /api/v1/documents` and downloads via `GET /api/v1/documents/:id/download`.
  - **Actual:** Mutates `hmsStore.state.documents` only; Download button only shows an info toast.
  - **Fix:** Implement `documentService.js` calling `/api/v1/documents` and wire `DocumentsPage.jsx`.

- **BUG-06: `AllocationsPage.jsx` duplicate-student filter fails in live API mode**
  - **Module:** Allocations (`frontend/src/pages/structure/AllocationsPage.jsx:69`, `frontend/src/services/allocationService.js:7-16`)
  - **Steps to Reproduce:** Set `VITE_USE_MOCKS=false`, open "Allocate Bed & Check-In" modal.
  - **Expected:** Students with active allocations are excluded from `eligibleStudents`.
  - **Actual:** Backend populates `a.studentId` as `{ _id, name, admissionNo }`, so `a.studentId === s.id` evaluates `false`, allowing already-allocated students in the dropdown.
  - **Fix:** Normalize `studentId: a.studentId?._id || a.studentId` in `allocationService.listAllocations()`.

- **BUG-07: Unhandled Mongoose `CastError` returns HTTP `500` instead of `400`**
  - **Module:** Backend Error Handling (`backend/src/middleware/errorHandler.js:12-65`)
  - **Steps to Reproduce:** Request `PATCH /api/v1/admissions/invalid-id/status` or `GET /api/v1/documents/invalid-id/download`.
  - **Expected:** `400 BAD_REQUEST` (`INVALID_ID`).
  - **Actual:** Falls through to `500 INTERNAL_ERROR`.
  - **Fix:** Add `if (err?.name === 'CastError')` handler returning `400`.

- **BUG-08: Missing Warden building-scope enforcement on complaint/leave mutations & missing Accountant read on allocations**
  - **Module:** RBAC & Scoping (`backend/src/routes/complaintRoutes.js:95`, `leaveRoutes.js:193,217`, `allocationRoutes.js:14`)
  - **Steps to Reproduce:** Block A Warden sends `PATCH /api/v1/complaints/:blockBId/status` or `POST /api/v1/leave-applications/:blockBId/exit`; Accountant requests `GET /api/v1/allocations`.
  - **Expected:** Warden blocked (`403`) outside `assignedBuildings`; Accountant allowed read (`200`) on `GET /allocations` per PRD §4.1.
  - **Actual:** Warden can mutate Block B complaints/leave exits; Accountant receives `403` on `GET /allocations`.
  - **Fix:** Add `assignedBuildings` checks in `complaintRoutes.js` & `leaveRoutes.js`; add `'ACCOUNTANT'` to `GET /allocations`.

- **BUG-09: Backend `npm audit` reports 4 Critical + 1 High + 2 Moderate vulnerabilities**
  - **Module:** Dependencies (`backend/package.json`)
  - **Steps to Reproduce:** Run `cd backend && npm audit`.
  - **Expected:** Zero critical/high vulnerabilities.
  - **Actual:** `mongodb` driver CVEs (`GHSA-qmhq-mh7j-xr7c`, `GHSA-77w5-j825-v4qm`, `GHSA-c5cf-gf4q-92vj`), `zod <4.6.6` (`GHSA-mrhx-c7xc-m3w5`), `minimatch` via `nodemon`.
  - **Fix:** Upgrade `mongoose` (v9+), `zod` (v4.6.7+), and `nodemon` and re-run `npm test`.

- **BUG-10: Demo Login & Demo Role Switcher exposed unconditionally**
  - **Module:** Auth / Deployment (`frontend/src/pages/public/LoginPage.jsx:88-115`, `frontend/src/layouts/AppLayout.jsx:297-318`)
  - **Steps to Reproduce:** Build production bundle (`npm run build`) with `VITE_USE_MOCKS=false` and visit `/login`.
  - **Expected:** Quick Demo Role login buttons and Demo Role Switcher are hidden when mock mode is off (`PRD §15`).
  - **Actual:** Always rendered in UI.
  - **Fix:** Conditionally render demo login/switcher only when `USE_MOCKS` is `true` and `import.meta.env.DEV` is `true`.

### Medium

- **BUG-11: Hardcoded `'B1'`/`'B2'` building filter values & client-only CSV reports**
  - **Module:** Students / Reports / Warden Dashboard (`StudentsPage.jsx:135`, `ReportsPage.jsx:44-103`, `WardenDashboard.jsx:47`)
  - **Steps to Reproduce:** In live API mode (`VITE_USE_MOCKS=false`), filter by Block A/B or export CSV on `ReportsPage`.
  - **Expected:** Building dropdown loads MongoDB ObjectIds from `structureService`; CSV export calls `GET /api/v1/reports/export` so backend logs `REPORT_EXPORTED`.
  - **Actual:** Filters by `'B1'`/`'B2'` (empty results) and exports in browser without hitting backend audit log.
  - **Fix:** Load buildings dynamically and stream CSV from `/api/v1/reports/export`.

- **BUG-12: `withTransaction` silently degrades without replica set & unpaginated backend list endpoints**
  - **Module:** Database / API (`backend/src/config/db.js:24-29`, `backend/src/routes/*.js`)
  - **Steps to Reproduce:** Run against standalone MongoDB or query `GET /api/v1/students?page=2&limit=5`.
  - **Expected:** Atomic multi-doc rollback verified; APIs paginate cleanly.
  - **Actual:** Standalone MongoDB runs `fn(null)` non-atomically; list endpoints ignore `page`/`limit`.
  - **Fix:** Test with `MongoMemoryReplSet` in CI/tests and add `page`/`limit`/`total` pagination across list routes.

### Low

- **BUG-13: 10 ESLint warnings & duplicate logo asset (`>500 kB` main JS bundle)**
  - **Module:** Frontend Code Quality (`frontend/`)
  - **Steps to Reproduce:** Run `cd frontend && npm run lint && npm run build`.
  - **Actual:** 6 `react-hooks/exhaustive-deps` warnings, 3 `react-refresh/only-export-components` warnings, 1 `idCards`/`GateReports` hook warning, `1,435.78 kB` JS chunk, duplicate `vasatiq-logo.png` in `src/assets/` and `public/`.
  - **Fix:** Wrap `load` callbacks in `useCallback`, move non-component exports out of context files, lazy-load `jspdf`/`recharts` pages via `React.lazy`.

---

## 6. Security & Privacy Problems Summary

1. **Missing MFA for Privileged Roles (`PRD §5.1`):** `SUPER_ADMIN`, `HOSTEL_ADMIN`, and `ACCOUNTANT` log in with password only.
2. **Backend Dependency CVEs:** 4 critical (`mongodb`) + 1 high (`zod`) vulnerabilities found via `npm audit`.
3. **No Session/Token Rotation:** `hms_sid` session token remains static for `12` hours (`SESSION_TTL_HOURS`) without rotation.
4. **Demo UI Exposure:** Quick Demo Role login & Demo Role Switcher are not gated off when `VITE_USE_MOCKS=false`.
5. **NoSQL Query Operator Stripping Gaps:** `app.js:43-48` strips `$`/`.` on `req.body` only, not `req.query`.
6. **Warden Cross-Block Mutation Gap:** `complaintRoutes.js` & `leaveRoutes.js` lack `assignedBuildings` checks on status/exit/return updates.
7. **DPDP Consent Withdrawal & Erasure Missing:** No workflow to withdraw minor consent or submit data correction/erasure requests, and profile reads are not audit-logged.
8. **Secrets Check:** **PASS** — no hardcoded database URIs, API keys, or production passwords found in source code; demo hashes/passwords exist only inside dev-guarded `seedDev.js` (`ALLOW_DEV_SEED=true` & `NODE_ENV !== 'production'`).

---

## 7. Missing From PRD Itself (Recommendations for an Indian School Hostel)

Even `docs/PRD.md` (v2.1) omits several practical realities of residential schools in India:
1. **Pocket Money / Imprest / Tuck-Shop Ledger:** Parents deposit cash/UPI imprest for weekly stationery/snacks; wardens/accountants need a per-student imprest ledger with receipts.
2. **Laundry & Linen Tracking:** Weekly wash count, lost uniform/bedsheet tracking, and dhobi handover logs (`laundry` is currently only a fee category).
3. **Roommate / Bunk / Floor Placement Rules for Minors:** Placing junior classes (VI–VIII) on lower bunks / ground floor near the warden's room, and keeping medical-risk students (e.g., epilepsy) off top bunks.
4. **Evening Prep / Study Hour & Sports Attendance:** Residential schools track mandatory evening study attendance separately from night roll call.
5. **Hostel Holiday & Mess Closure Calendar:** Master calendar driving bulk vacation leave windows and automatic mess rebate eligibility days.
6. **Separation of Duties (Multi-Role Conflict Rule):** Preventing a user who holds dual roles (e.g., Admin + Accountant) from self-approving their own receipt reversals or deposit deductions.
7. **Offline Paper-Register Reconciliation:** PRD §16 mentions "paper fallback at gate" for weak internet, yet defines no batch reconciliation screen to upload offline gate/roll-call slips once connectivity returns.
8. **Parent Call-Back / Routine Communication Log:** Structured log of routine parent check-in calls beyond emergency/leave confirmations.

---

## 8. Priority-Ordered Fix Plan (Small Batches)

- **Batch 1 — Database, Security & CVEs (Critical):**
  1. Provision MongoDB Atlas (replica set) or local MongoDB + create `backend/.env` & `frontend/.env`; verify `npm run seed` and `MongoMemoryReplSet` transaction tests.
  2. Upgrade `mongoose`, `zod`, and `nodemon` in `backend/package.json` until `npm audit` shows 0 critical/high issues.
  3. Gate Demo Login / Demo Role Switcher behind `USE_MOCKS && import.meta.env.DEV`; strip `$`/`.` on `req.query` in `app.js`.
- **Batch 2 — Fix Live Frontend ↔ Backend Integration Bugs (Critical/High):**
  4. Fix `BUG-01` (`FeesPage`), `BUG-02` (`ComplaintsPage`), `BUG-03` (`LeavePage`), `BUG-04` (`DocumentsPage`), `BUG-05` (`AllocationsPage`), `BUG-07` (`CastError` in `errorHandler.js`), `BUG-08` (Warden scope + Accountant `/allocations`), `BUG-09` (`ReportsPage` CSV), `BUG-11` (dynamic building dropdowns).
  5. Run full-stack smoke test with `VITE_USE_MOCKS=false` against live backend + MongoDB.
- **Batch 3 — Missing PRD v2.1 Release 1.0 Core Safety & Consent Workflows (High):**
  6. Implement **Safeguarding Officer** role + **Basic Safety/Ragging Incident Reporting** + **Emergency Medical Summary**.
  7. Implement **Authorized Pickup Persons** (photo/ID check + hard block) + **Consent Withdrawal** + **Emergency Unreachable-Guardian Leave Override**.
  8. Implement **Night Roll Call & Missing-Student Alert** + **Assisted Mode** (`submittedBy`/`submittedFor`/`submissionChannel`).
- **Batch 4 — Missing PRD v2.1 Admin, Auth & Finance Workflows (High/Medium):**
  9. Implement **MFA** for Super Admin/Admin/Accountant, **Account Invites & First-Login Activation**, and **Session Rotation**.
  10. Implement **Bulk Excel/CSV Import** (students, rooms, opening balances), **Bed Waiting List**, **Security Deposit Ledger**, **Mess Rebate**, **Vacation/Bulk Leave**, **Refunds UI tab**, and **System Settings**.
- **Batch 5 — Background Jobs, Pagination, Tests & Browser QA (Medium):**
  11. Add `backend/src/jobs/` (overdue leave alerts, 3-day complaint auto-close, missing-student escalation) + server pagination (`?page=&limit=`) + event-driven `Notification` creation.
  12. Add frontend Vitest/Playwright suite, resolve 10 ESLint warnings + code-split JS bundle, and execute live Chrome responsive (`360px`–`1920px`) & WCAG keyboard QA.

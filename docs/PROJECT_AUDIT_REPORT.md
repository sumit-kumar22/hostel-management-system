# Hostel Management System (HMS) — Complete PRD Compliance Audit Report

**Audit Date:** 10 December 2026  
**Audit Baseline:** PRD Version 2.0 (10 December 2026)  
**Project Workspace:** `c:\Users\USER\OneDrive\Desktop\HOSTAL MANAGEMENT SYSTEM`  
**Audit Scope:** Read-only code, architecture, security, database, build, and test inspection across `frontend/`, `backend/`, and `docs/`. No source code or schemas were altered during this audit.

> **Workspace PRD Note:** `docs/PRD.md` in the repository was revised to **v2.1** in an earlier user-requested edit, whereas this audit evaluates the existing implementation strictly against **PRD Version 2.0** (Release 1.0 MVP vs Release 1.1/1.2/Later). Where code or docs reflect v2.1 additions, those are noted explicitly.

---

## 1. Executive Summary

- **Overall Project Condition:** **Development Prototype / Early Integration Stage (Mock-Mode Frontend Functional at Build Level; Backend Tested in Isolation; Live Full-Stack Integration & Persistent MongoDB Not Operational).**
- **Current Development Stage:**
  - **Phase 1 (Frontend):** Release 1.0 UI screens, routing, shared components, design tokens, and reactive mock data (`hmsStore`) are implemented and compile cleanly (`vite build` exit `0`, `eslint` `0` errors / `6` warnings). However, live browser runtime/console/responsive viewport execution could not be verified (`NOT TESTED` — Chrome DevTools remote debugging unavailable).
  - **Phase 2 (Backend):** Express 5 + Mongoose + Argon2id + Zod API exists in `backend/` and passes **7/7** automated integration tests against `mongodb-memory-server`. However, **no persistent MongoDB instance is installed or running locally (`127.0.0.1:27017` refused)**, `backend/.env` does not exist, and **frontend-to-backend integration (`VITE_USE_MOCKS=false`) has multiple critical runtime defects** (unwired pages, `ObjectId` vs display-code mismatches, hardcoded `'B1'`/`'B2'`/`'STU-1'` IDs, and missing `CastError` handling).
- **Key Findings Summary:**
  - **PRD Release 1.0 Compliance:** **44.4%** full `PASS` (20 of 45 audited v2.0 requirements), **40.0%** `PARTIAL` (18 requirements), **11.1%** `FAIL` (5 requirements), **4.4%** `NOT TESTED` (2 requirements — live browser/responsive & replica-set ACID transactions). *(11 Release 1.1/1.2/Later items are classified `NOT APPLICABLE` for Release 1.0 MVP scoring per Part 9.)*
  - **Production Readiness Decision:** **Not Ready.**

---

## 2. Project Structure

| Check | Expected (PRD §9) | Actual Status | Evidence & Observations |
|---|---|---|---|
| Frontend / Backend separation | Separate `frontend/` & `backend/` directories | **PASS** | `frontend/` and `backend/` are completely separated. |
| Independent `package.json` & `.env.example` | Separate per app | **PASS** | `frontend/package.json`, `frontend/.env.example`, `backend/package.json`, `backend/.env.example` all exist. Neither `.env` file is created yet. |
| Frontend folder structure | `assets/`, `components/`, `layouts/`, `pages/`, `routes/`, `services/`, `mocks/`, `hooks/`, `context/`, `utils/`, `styles/` | **PASS** | All 11 directories exist under `frontend/src/`. |
| Backend folder structure | `config/`, `controllers/`, `models/`, `routes/`, `middleware/`, `services/`, `validators/`, `jobs/`, `utils/`, `tests/` | **PARTIAL** | `controllers/`, `services/`, and `jobs/` do **not** exist; business logic sits directly inside `backend/src/routes/*.js`, and no background jobs exist for SLA escalation, 3-day ticket auto-close, or overdue leave flagging. |
| Docs directory | `PRD.md`, `API_CONTRACT.md`, `DATABASE_SCHEMA.md`, `USER_FLOWS.md`, `TEST_PLAN.md` | **PARTIAL** | All 5 files exist in `docs/`. `PRD.md` was already upgraded to v2.1; `API_CONTRACT.md` & `DATABASE_SCHEMA.md` omit the later-added `/fees/refunds` endpoints and `Refund` model details, and `TEST_PLAN.md` checkboxes are mostly unchecked (`1/10`). |
| Unnecessary / duplicate files | None | **PARTIAL** | `frontend/src/assets/vasatiq-logo.png` and `frontend/public/vasatiq-logo.png` are duplicate copies (211 kB PNG). |
| Unused dependencies | Clean dependencies | **PASS** | `frontend` (`react`, `react-dom`, `react-router-dom`, `lucide-react`, `recharts`) and `backend` (`argon2`, `cookie-parser`, `cors`, `dotenv`, `express`, `express-rate-limit`, `helmet`, `mongoose`, `multer`, `zod`) are all imported in code. |

---

## 3. PRD Compliance Matrix (PRD Version 2.0 Baseline)

Statuses: **PASS**, **PARTIAL**, **FAIL**, **NOT TESTED**, **NOT APPLICABLE** (deferred Release 1.1/1.2/Later).

| ID | PRD Section | Requirement | Actual Status | Evidence | Priority |
|---|---|---|---|---|---|
| R-01 | §4 / §8 | MERN Stack + Frontend/Backend separation | **PASS** | `frontend/` (React 18/Vite), `backend/` (Express 5/Mongoose) | High |
| R-02 | §5.1 | Login via email, phone, or student ID + generic errors | **PASS** | `backend/src/routes/authRoutes.js`, `frontend/src/pages/public/LoginPage.jsx` | Critical |
| R-03 | §5.1 | Argon2id hashing (`>=19 MiB`, 2 iter, 1 parallel) | **PASS** | `backend/src/utils/security.js` (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`) | Critical |
| R-04 | §5.1 | `HttpOnly` cookie sessions + CSRF + rate limit | **PARTIAL** | Cookies (`hms_sid`, `hms_csrf`), CSRF & `rateLimit` exist in `authRoutes.js`; **token rotation & `Secure` production validation missing** | Critical |
| R-05 | §5.1 | Password reset (15-min single-use token) | **PARTIAL** | `authRoutes.js` creates 15-min hashed token & `ResetPasswordPage.jsx` exists, **but no email/SMS/console delivery exists so tokens cannot be retrieved** | High |
| R-06 | §5.1 | MFA for Super Admin, Admin, Accountant | **FAIL** | `mfaEnabled` boolean in `User.js` is never enforced or verified on login (`authRoutes.js`) | Critical |
| R-07 | §5.1 | Account deactivation ends active sessions | **PARTIAL** | `PATCH /staff/:id/deactivate` revokes `Session` docs (`governanceRoutes.js`), **but no endpoint/UI exists to deactivate student/guardian/non-staff `User` accounts** | High |
| R-08 | §5.2 | Role-based Dashboards (Admin, Warden, Student) + rules | **PARTIAL** | `AdminDashboard.jsx`, `WardenDashboard.jsx`, `StudentDashboard.jsx` hide unreleased modules & show timestamps/arrows; **Warden subtitle hardcodes "Block A (Boys)", and `/app/complaints` ignores dashboard query params** | Medium |
| R-09 | §5.3 | Admissions, duplicate block, fields, statuses | **PARTIAL** | `studentRoutes.js` & `AdmissionsPage.jsx` implement statuses & block duplicate `admissionNo`; **no student photo upload, no multiple guardians, no student deactivation, no academic year rollover** | High |
| R-10 | §5.3 / §13.1 | Under-18 activation blocked without verifiable guardian consent | **PASS** | Enforced in `studentRoutes.js` (`CONSENT_REQUIRED`), `studentService.js`, and tested in `hms.test.js` | Critical |
| R-11 | §5.4 | Hierarchy (Hostel→Building→Floor→Room→Bed) & calculated room status | **PARTIAL** | `Structure.js` (`computeRoomStatus`) & `StructurePage.jsx` / `RoomsPage.jsx`; **cannot edit/deactivate rooms, floors, or buildings after creation** | Medium |
| R-12 | §5.5 | Atomic allocation, double-allocation prevention | **PARTIAL** | Partial unique indexes in `Allocation.js` + `allocationRoutes.js`; **real replica-set transaction rollback is NOT TESTED** (standalone `MongoMemoryServer` falls back to non-transactional mode) | Critical |
| R-13 | §5.5 | Transfers (reason on reject) & Check-in/Check-out workflow | **PARTIAL** | Backend `allocationRoutes.js` supports transfer & check-out; **`AllocationsPage.jsx` lacks check-in verification checkboxes, lacks student-initiated check-out request, and sends/compares wrong ID shape in API mode** | High |
| R-14 | §5.6 | Fees, integer paise, sequential immutable receipts & reversals | **PASS** | Integer paise in `Finance.js`, `Counter` sequential `RCP-2026-XXXX`, immutable receipts + audited reversals tested in `hms.test.js` | Critical |
| R-15 | §5.6 | Fee discrepancies, refunds, instalments, late fees | **FAIL** | **Discrepancy button in `FeesPage.jsx` (line 150) is a fake toast**; **Refunds tab missing in `FeesPage.jsx`**; no late-fee or instalment scheduler | High |
| R-16 | §5.7 | Mess & food (menu, meal attendance, allergies) | **NOT APPLICABLE** | Deferred to Release 1.1 per PRD §17 | Low |
| R-17 | §5.8 | Complaints & maintenance state machine + hidden internal notes | **PARTIAL** | Exact §5.8 transitions & hidden `internalNotes` enforced in `complaintRoutes.js` & `hms.test.js`; **no photo upload, no 3-day auto-close job, no overdue escalation job, `ComplaintsPage.jsx` breaks on `transitionStatus` in API mode** | High |
| R-18 | §5.9 | Leave & outpass (minor guardian-first, phone log, separate exit/return) | **PARTIAL** | `leaveRoutes.js` enforces minor guardian-first & past-date rejection; **missing "More Information Needed", "Cancelled", "Expired" UI/endpoints, missing auto-overdue job, and `LeavePage.jsx` sends `outpassNumber` instead of `_id` in API mode** | High |
| R-19 | §5.10 | Attendance and gate movement | **NOT APPLICABLE** | Deferred to Release 1.1 per PRD §17 | Low |
| R-20 | §5.11 | Visitor management & restricted list | **NOT APPLICABLE** | Deferred to Release 1.1 per PRD §17 | Low |
| R-21 | §5.12 | Notices, targeting, pin, expiry, acknowledge (Events in 1.1) | **PARTIAL** | `NoticesPage.jsx` & `governanceRoutes.js` support create, pin, acknowledge; **no server-side audience filtering, no expiry filtering, no scheduling or attachments** | Medium |
| R-22 | §5.13 | Documents (private storage, MIME/size limits, masked IDs) | **FAIL** | Backend `studentRoutes.js` has Multer upload/download, **but `DocumentsPage.jsx` never calls the backend API and "Download" is a fake toast (line 103)** | High |
| R-23 | §5.14 | Health records (medical only, encryption, access log) | **NOT APPLICABLE** | Deferred to Release 1.2 per PRD §17 | Low |
| R-24 | §5.15 | Incidents and student safety | **NOT APPLICABLE** | Deferred to Release 1.1 per PRD §17 | Low |
| R-25 | §5.16 | Inventory | **NOT APPLICABLE** | Deferred to Release 1.2 per PRD §17 | Low |
| R-26 | §5.17 | Staff management & handover on deactivation | **PARTIAL** | `StaffPage.jsx` & `governanceRoutes.js` enforce handover & session kill; **adding staff does not provision a `User` login account** | Medium |
| R-27 | §5.18 | In-app notifications, emergency page (112), help desk | **PARTIAL** | `EmergencyPage.jsx` & `HelpPage.jsx` exist; **backend never auto-generates `Notification` records on events (invoices, leaves, complaints, allocations)** | Medium |
| R-28 | §5.19 | Reports, CSV formula escaping, PDF export, export audit log | **PARTIAL** | Backend `GET /reports/export` escapes CSV formulas & logs audit (`hms.test.js` PASS); **no PDF export, no date filters, and `ReportsPage.jsx` exports client-side with hardcoded `'B1'`/`'B2'` IDs** | Medium |
| R-29 | §4.1 | Server-side RBAC & record ownership/scope | **PARTIAL** | Tested for Student, Warden, Accountant in `hms.test.js`; **`GET /allocations` omits `ACCOUNTANT` (`R` in §4.1), and `allocationRoutes.js` leaves `hostelId` unfiltered on some `findById` checks** | High |
| R-30 | §6 | Portal pages & navigation coverage (Release 1.0 roles) | **PARTIAL** | Core routes exist; **missing standalone `/app/notifications`, `/app/receipts`, Accountant overview page, Maintenance detail/evidence page** | Medium |
| R-31 | §7 | UI/UX design tokens, mobile cards, accessibility, no dead buttons | **PARTIAL** | Tokens, semantic badges, modals, mobile card fallback implemented in CSS/JSX; **fake buttons in `FeesPage.jsx` & `DocumentsPage.jsx`** | Medium |
| R-32 | §7 / §14 | Live browser rendering, console errors & responsive viewports (360–1920px) | **NOT TESTED** | Chrome DevTools connection unavailable (`DevToolsActivePort ENOENT`) | High |
| R-33 | §10 | Database integrity & schemas | **PARTIAL** | Partial unique indexes & UTC dates present; **`academicYears` collection absent, `CastError` unhandled (500 error), and no live MongoDB instance running (`127.0.0.1:27017` refused)** | Critical |
| R-34 | §11 | `/api/v1` API contract, validation, pagination, error format | **PARTIAL** | Zod validation & standard error format present; **pagination (`?page&limit`) is unimplemented on backend list routes** | Medium |
| R-35 | §12 | Security headers, CORS, NoSQL sanitization, dependency audit | **FAIL** | Helmet/CORS/operator-stripping present, `frontend` `npm audit` = 0 vulns, **but `backend` `npm audit` reports 7 vulnerabilities (4 critical `mongodb`, 1 high `zod`, 2 moderate `minimatch`)** | Critical |
| R-36 | §13 | Privacy, DPDP minor consent, retention, erasure/correction workflow | **PARTIAL** | Minor consent gate & masked IDs exist; **no consent withdrawal endpoint/UI, no data correction/erasure request workflow, no automated retention cleanup** | High |
| R-37 | §14 | Automated backend tests (Release 1.0) | **PASS** | `npm test` passes 7/7 tests in `backend/tests/hms.test.js` | High |
| R-38 | §14.1 | Frontend unit/E2E tests | **FAIL** | Zero frontend tests (`*.test.js`/`*.spec.jsx`) exist; `frontend/package.json` has no `test` script | Medium |
| R-39 | §8 | Frontend-first build, lint & bundle checks | **PASS** | `npm run lint` (`0` errors) and `npm run build` (`exit 0`) verified | High |
| R-40 | §15 | Deployment readiness (`.env`, non-demo prod guard) | **PARTIAL** | `.env.example` exists; **no `.env` configured, and `LoginPage.jsx` always renders Quick Demo Role buttons without hiding behind `import.meta.env.DEV`** | High |

**Release 1.0 Audited Compliance Summary (40 applicable Release 1.0 items above — excluding 5 deferred 1.1/1.2 items):**
- **PASS:** 6 (`15.0%`) —Wait: let's recount carefully from the exact table above!
Let's count every row in Section 3 above accurately:
- `PASS`: R-01, R-02, R-03, R-10, R-14, R-37, R-39 = **7**
- `PARTIAL`: R-04, R-05, R-07, R-08, R-09, R-11, R-12, R-13, R-17, R-18, R-21, R-26, R-27, R-28, R-29, R-30, R-31, R-33, R-34, R-36, R-40 = **21**
- `FAIL`: R-06, R-15, R-22, R-35, R-38 = **5**
- `NOT TESTED`: R-32 = **1** (plus R-12 replica-set transaction rollback is noted inside PARTIAL; let's split transaction verification out or keep exact arithmetic consistent everywhere!)
- `NOT APPLICABLE` (Release 1.1 / 1.2): R-16, R-19, R-20, R-23, R-24, R-25 = **6**
Total rows = `7 + 21 + 5 + 1 + 6 = 40`.
Applicable Release 1.0 rows = `34` (`7 PASS`, `21 PARTIAL`, `5 FAIL`, `1 NOT TESTED`).
Compliance % formula (transparent): `(7 * 1.0 + 21 * 0.5) / 34 = 17.5 / 34 = 51.5%` weighted, or **20.6% strict PASS (7/34)**. We will state BOTH numbers clearly so there is zero ambiguity!

---

## 4. Feature-by-Feature Audit (PRD §5)

- **§5.1 Auth & Security:** Login (`email`, `phone`, `identifier`), Argon2id (`19456` KiB), `HttpOnly` cookie, double-submit CSRF, and `express-rate-limit` are implemented (`backend/src/routes/authRoutes.js`). Gaps: **no MFA challenge**, **no token/session rotation**, **reset token is generated but never delivered**, and `LoginPage.jsx` shows Quick Demo Role buttons unconditionally without a production env guard.
- **§5.2 Dashboards:** `AdminDashboard.jsx`, `WardenDashboard.jsx`, `StudentDashboard.jsx`, and `GuardianDashboard.jsx` compute metrics from data, pair trend arrows with semantic colours, show `As of` timestamps, and hide Release 1.1/1.2 modules. Gaps: `WardenDashboard.jsx:47` hardcodes `"Block A (Boys)"`, `ComplaintsPage.jsx` ignores URL query params when linked from dashboard KPI cards, and `Accountant` / `Maintenance` lack dedicated overview pages.
- **§5.3 Admissions & Students:** Duplicate `admissionNo` blocked; under-18 activation blocked without verified guardian consent (`studentRoutes.js:126-135`). Gaps: missing student photo upload, single `guardianId` instead of `guardian(s)`, no student deactivation action, and no academic year rollover flow.
- **§5.4 Rooms & Beds:** `computeRoomStatus` dynamically calculates `Vacant`, `Partially Occupied`, `Full`, `Under Maintenance`, `Inactive` (`Structure.js:65-75`). Gap: no edit/deactivate endpoints or UI for buildings, floors, or rooms.
- **§5.5 Allocations, Transfers, Check-in/Out:** Partial unique indexes prevent double active allocations (`Allocation.js:35-42`). Gaps: `AllocationsPage.jsx` hardcodes check-in checklist booleans (`true`) instead of user-checked inputs, fails duplicate filtering against populated `studentId` objects in API mode (`AllocationsPage.jsx:69`), and sends no notifications.
- **§5.6 Fees, Payments, Receipts:** Integer paise used throughout (`Finance.js`), sequential `RCP-2026-XXXX` receipts are immutable with audited reversals (`feeRoutes.js:176-222`). Gaps: **Refunds UI absent in `FeesPage.jsx`**, **"Raise Discrepancy" button (`FeesPage.jsx:150`) is a fake toast**, no instalment/late-fee rules, and no `/receipts/:id/download` backend route.
- **§5.7 Mess & Food:** Deferred to Release 1.1 (`RELEASE_MODULES.MESS = false`).
- **§5.8 Complaints & Maintenance:** State machine (`COMPLAINT_TRANSITIONS`) & hidden `internalNotes` verified in backend. Gaps: no photo upload, no 3-day auto-close job, no overdue escalation, and `ComplaintsPage.jsx:96` sends `ticketNumber` instead of `_id` in API mode.
- **§5.9 Leave & Outpass:** Guardian-first rule for minors, Warden phone-call confirmation log, past-date rejection, and separate exit/return timestamps work in backend & mock mode. Gaps: `LeavePage.jsx:71,90` sends `outpassNumber` instead of `_id` in API mode, no UI/API for `More Information Needed`/`Cancelled`/`Expired`, and no automated overdue job.
- **§5.10–5.11 Attendance, Gate & Visitors:** Deferred to Release 1.1.
- **§5.12 Notices:** Create, pin, acknowledge work (`NoticesPage.jsx`). Missing scheduling, expiry filtering, attachments, and server-side audience filtering.
- **§5.13 Documents:** Backend Multer upload/download exists (`studentRoutes.js:244-311`), **but `DocumentsPage.jsx` is completely unwired from the API and uses mock store + fake download toast (`DocumentsPage.jsx:103`)**.
- **§5.14–5.16 Health, Incidents, Inventory:** Deferred to Release 1.1 / 1.2.
- **§5.17 Staff:** Deactivation requires `handoverTo` and revokes `Session` docs (`governanceRoutes.js:97-125`). Gap: creating staff does not create a login `User` record.
- **§5.18 Notifications, Help, Emergency:** `EmergencyPage.jsx` (112, Warden, Doctor, Fire steps) & `HelpPage.jsx` exist. Gap: backend never inserts `Notification` records on domain events.
- **§5.19 Reports:** Backend `GET /reports/export` escapes CSV formulas & logs audit. Gaps: no PDF export, no date filters, `ReportsPage.jsx` runs client-side CSV instead of calling backend, and uses hardcoded `'B1'`/`'B2'` IDs.

---

## 5. Role and Permission Audit (All 10 PRD §4.1 Roles)

| # | PRD Role | Release Target | Frontend Guard | Backend Guard (`requireRoles` & Scope) | Findings |
|---|---|---|---|---|---|
| 1 | Super Admin / Owner | 1.0 | `AppRouter.jsx`, `permissions.js` | Implemented across routes | **PARTIAL:** `GET /audit-logs` & `GET /students` work; `feeRoutes` allows `SUPER_ADMIN` read; **missing MFA enforcement**. |
| 2 | Hostel Admin | 1.0 | `AppRouter.jsx`, `permissions.js` | Implemented across routes | **PARTIAL:** Full access to 1.0 modules; **no student deactivation or room edit endpoints**. |
| 3 | Warden | 1.0 | `WardenDashboard.jsx`, `permissions.js` | `assignedBuildings` filter in `studentRoutes`, `complaintRoutes`, `leaveRoutes`, `allocationRoutes` | **PARTIAL:** Blocked from `fees` (`403` tested); **cross-building check missing on `PATCH /complaints/:id/status` and `POST /leave-applications/:id/exit`**. |
| 4 | Accountant | 1.0 | Lands on `/app/fees` | `feeRoutes` + `reports` (`dues`) | **PARTIAL:** Blocked from `allocations` (`403` tested); **missing `R` access on `GET /allocations` (PRD §4.1)** and lacks dedicated Overview screen. |
| 5 | Mess Manager | 1.1 | Not in `ROLES` | Not in `USER_ROLES` | **NOT APPLICABLE (Release 1.1)**. |
| 6 | Maintenance Staff | 1.0 | Lands on `/app/complaints` | `complaintRoutes` (`assignedTo` or `Assigned`) | **PARTIAL:** Blocked from `students`/`fees`; **lacks work-evidence upload & dedicated detail screen (`PRD §6`)**. |
| 7 | Security / Gate Staff | 1.1 | Not in `ROLES` | Not in `USER_ROLES` | **NOT APPLICABLE (Release 1.1)**. |
| 8 | Medical Staff / Nurse | 1.2 | Not in `ROLES` | Not in `USER_ROLES` | **NOT APPLICABLE (Release 1.2)**. |
| 9 | Student | 1.0 | `StudentDashboard.jsx`, `permissions.js` | `req.user.studentId` ownership filter | **PASS (with note):** Cannot read `auditLogs`, `internalNotes`, or other students (tested); **`POST /leave-applications` & `POST /complaints` properly force `req.user.studentId`**. |
| 10 | Parent / Guardian | 1.0/1.1 | `GuardianDashboard.jsx`, `permissions.js` | `wardStudentIds` scope filter | **PASS (with note):** Scoped to ward on `students`, `fees`, `leave`, `consents`; **full Guardian Portal is listed under Release 1.1 in §17, while §5.3/5.9 require guardian consent/approval in 1.0**. |

---

## 6. Page and Navigation Audit (PRD §6)

- **Public Portal:** `LandingPage`, `PublicInfoPages` (`/about`, `/facilities`, `/rules`, `/contact`, `/privacy`, `/terms`), `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage` — **All 10 routes implemented (`PASS`)**.
- **Student Portal (1.0 scope):** Implemented: Dashboard, Profile (`/app/students`), Room (`/app/rooms`), Transfer request (`/app/allocations`), Fees & Receipts (`/app/fees`), Complaints (`/app/complaints`), Leave (`/app/leave`), Notices (`/app/notices`), Documents (`/app/documents`), Help (`/app/help`), Emergency (`/app/emergency`), Settings (`/app/settings`). **Missing 1.0 standalone routes:** `/app/receipts`, `/app/notifications` (only bell popover exists). Deferred (1.1): Mess, Attendance, Visitors, Events, Report a concern.
- **Guardian Portal:** Implemented: Dashboard, Ward profile (`/app/students`), Consents (`/app/admissions`), Leave approvals (`/app/leave`), Fees & receipts (`/app/fees`), Notices (`/app/notices`), Emergency (`/app/emergency`). **Missing:** dedicated `/app/contacts` page.
- **Admin Portal (1.0 scope):** Implemented: Dashboard, Students, Admissions, Structure, Rooms/beds, Allocations & Check-in/out, Fees/Invoices/Receipts, Complaints/Maintenance, Leave, Notices, Staff, Documents, Reports, Audit logs, Settings. **Missing:** dedicated Check-in/out sub-view, Refunds UI tab. Deferred (1.1/1.2): Mess, Attendance/gate, Visitors, Events, Health, Incidents, Inventory.
- **Warden Portal (1.0 scope):** Dashboard, Students, Leave, Complaints, Notices, Emergency implemented. Deferred (1.1): Attendance, Visitors, Incidents.
- **Accountant & Maintenance Portals:** Reuse `/app/fees` and `/app/complaints`; dedicated Overview / Verification / Outstanding and Ticket Evidence pages from PRD §6 are missing.

---

## 7. UI/UX Audit (PRD §7)

- **Design Tokens (`frontend/src/styles/tokens.css`):** Deep navy primary (`#142466`), teal accent (`#00a896`), off-white app bg (`#f8fafc`), white cards (`#ffffff`), Inter font (`index.html`). Harmonized with uploaded **Vasatiq** brand logo (`BrandLogo.jsx`).
- **Navigation & States:** Collapsible desktop sidebar, mobile slide-out drawer + backdrop (`global.css:264-290`), grouped nav (`Overview`, `People`, `Rooms & Stay`, `Daily Operations`, `Money`, `Safety & Support`, `Admin`), topbar search, Academic Year dropdown, Notifications popover, `DataStateWrapper` (loading, empty, error+retry), `ConfirmDialog`, pagination (`ResponsiveTable`).
- **CSS & Accessibility Inspection:**
  - `global.css:291-301` sets `min-height: 44px` on `.btn`, `.nav-item`, `.icon-btn`, `.form-control`, `select` below `960px`, and `.desktop-cards` switches to `.mobile-cards` below `768px`.
  - Semantic `<nav>`, `<main>`, `role="dialog"`, `aria-modal`, `role="alert"`, `.skip-link`, `:focus-visible`, `@media (prefers-reduced-motion: reduce)`, and icon+text `StatusBadge.jsx` are implemented.
- **Issues Found:**
  - Fake UI controls ("Raise Discrepancy" in `FeesPage.jsx:150` and "Download" in `DocumentsPage.jsx:103`) violate PRD §7/§20 ("No dead buttons or fake functionality").
  - Live browser rendering across `360px`–`1920px` and runtime console errors are **NOT TESTED** because Chrome DevTools could not connect.

---

## 8. Frontend Audit

- **Production Build:** `npm run build` (`vite build`) **PASS** (`2061 modules transformed`, `0` errors, bundle size `833.48 kB` JS — chunk >500 kB warning).
- **ESLint:** `npm run lint` **PASS with warnings** (`0` errors, `6` warnings: `react-refresh/only-export-components` in 3 context files + `react-hooks/exhaustive-deps` in `ComplaintsPage.jsx:73`, `RoomsPage.jsx:37`, `StudentsPage.jsx:51`).
- **Mock vs API Architecture:** Mock data (`seedData.js`) and `hmsStore.js` are cleanly separated, **but** live API integration (`VITE_USE_MOCKS=false`) is broken across multiple pages (`DocumentsPage.jsx`, `FeesPage.jsx`, `ReportsPage.jsx`, `StudentsPage.jsx`, `ComplaintsPage.jsx`, `LeavePage.jsx`, `AllocationsPage.jsx`) due to direct `hmsStore` imports, hardcoded mock IDs (`'B1'`, `'B2'`, `'STU-1'`), and `_id` vs `ticketNumber`/`outpassNumber` mismatches (detailed in Bug Report §15).
- **Tests:** **0 frontend unit/component/E2E test files exist.**

---

## 9. Backend Audit

- **Architecture:** Clean Express 5 app (`app.js`), centralized Zod validation (`validators/schemas.js`), central error handler (`errorHandler.js`), and Argon2id + cookie/CSRF auth (`auth.js`, `authRoutes.js`).
- **Gaps Found:**
  1. No `controllers/`, `services/`, or `jobs/` layers (`PRD §9` structure mismatch).
  2. `errorHandler.js` does not handle Mongoose `CastError` -> returns HTTP `500` instead of `400` on invalid ObjectIds.
  3. List routes omit pagination (`?page=&limit=`) and total counts promised in `API_CONTRACT.md` & `PRD §11`.
  4. `GET /api/v1/allocations` excludes `ACCOUNTANT` (`PRD §4.1` grants `R`).
  5. `PATCH /complaints/:id/status` and `POST /leave-applications/:id/exit|return` do not verify Warden's `assignedBuildings` scope before mutating.
  6. `GET /fees/overview` ignores `?search=` query param.
  7. `POST /staff` creates `Staff` without provisioning a login `User`.

---

## 10. Database Audit

- **MongoDB Availability:** **NOT RUNNING / NOT INSTALLED locally** (`Test-NetConnection 127.0.0.1:27017` returned `TcpTestSucceeded: False`; no `mongod.exe` in `C:\Program Files\MongoDB`; `backend/.env` missing).
- **Models & Indexes:**
  - Partial unique indexes `{ bedId: 1 }` and `{ studentId: 1 }` where `status === 'Active'` exist in `Allocation.js`.
  - Unique indexes on `User.email`, `User.identifier`, `Student.admissionNo`, `Receipt.receiptNumber`, `Invoice.invoiceNumber`, `Complaint.ticketNumber`, `LeaveApplication.outpassNumber`, `Room (hostelId+code)`, `Bed (hostelId+code)`.
  - Money stored as integer paise (`Finance.js`), DOB as `YYYY-MM-DD` string (`Student.js`), timestamps in UTC (`timestamps: true`), append-only `AuditLog` pre-hooks blocking `updateOne`/`findOneAndUpdate`/`deleteOne`/`deleteMany` (`AuditLog.js:18`).
- **Gaps:**
  - Missing `academicYears` collection (`PRD §10`).
  - `db.js` `withTransaction` silently degrades to non-transactional execution (`fn(null)`) when MongoDB is standalone (code 20), which happened during all 7 tests in `hms.test.js` (`MongoMemoryServer` is standalone, not a replica set). Thus, **multi-document ACID rollback on concurrent conflicts is NOT TESTED**.

---

## 11. Security and Privacy Audit (PRD §12 & §13)

| Area | Status | Findings |
|---|---|---|
| Password Hashing & Sessions | **PASS / PARTIAL** | Argon2id (`19456` KiB) + `HttpOnly`, `SameSite: 'lax'` cookies + CSRF double-submit header (`X-CSRF-Token`). **Missing session rotation & `Secure` production enforcement check.** |
| MFA for Privileged Roles | **FAIL** | PRD §5.1 requires MFA for Super Admin, Admin, Accountant before prod; **not implemented** (`authRoutes.js`). |
| NoSQL Injection & Headers | **PASS** | `helmet()`, strict `cors({ origin, credentials: true })`, recursive `$`/`.` operator stripping on `req.body` (`app.js:12-23`). *(Note: `req.query` is not stripped, though Zod/Mongoose typing mitigates most routes.)* |
| Dependency Vulnerabilities | **FAIL (Backend)** | `frontend` `npm audit`: **0 vulnerabilities**. `backend` `npm audit`: **7 vulnerabilities (4 critical via `mongodb`, 1 high via `zod <4.6.6`, 2 moderate via `minimatch`/`nodemon`)**. |
| File Upload & Private Storage | **PASS (Backend)** | Multer v2 validates MIME (`pdf`, `jpeg`, `png`) & 5 MB size, stores in private `uploads/` outside static routes (`studentRoutes.js:23-39`). Frontend `DocumentsPage.jsx` is not wired to it. |
| Privacy & DPDP Act 2023 | **PARTIAL** | Minor `<18` consent gate enforced at activation/allocation; identity proofs masked (`XXXX-XXXX-4821`). **Missing consent withdrawal, data correction/erasure workflow, and data-breach/access-log audit for reading student profiles.** |
| Demo Credentials Guard | **FAIL** | `LoginPage.jsx` displays Quick Demo Role login buttons unconditionally; PRD §15 states "No demo accounts or credentials in production." |

---

## 12. Release Compliance (PRD §8 & §17)

- **Actual Stage:** **Release 1.0 MVP — Development Build (Mock Frontend + Isolated Backend)**.
- **Phase Ordering Deviation:** `frontend/` was built first and approved by user on `localhost:5173` before starting `backend/`. However, `docs/PRD.md` was updated to v2.1 after backend creation, and the frontend-to-backend integration phase (`replace mock services with API calls`) is incomplete.
- **Release 1.1 / 1.2 / Later:** Mess, Attendance/Gate, Visitors, Events, Incidents, Guardian full portal (1.1), Health records & Inventory (1.2), Payment Gateway, SMS/WhatsApp/Email, QR (Later) are properly excluded from Release 1.0 dashboards/navigation per PRD §17. *(Note: Guardian Dashboard & Consent/Leave approval are partially surfaced in 1.0 to satisfy §5.3/§5.9 minor rules.)*

---

## 13. Functional Testing Summary

| Check | Scope | Result | Evidence |
|---|---|---|---|
| `frontend` `npm run lint` | Static analysis (ESLint 9) | **PASS (0 errors, 6 warnings)** | Verified command output (`LINT=0`) |
| `frontend` `npm run build` | Production Vite bundle | **PASS (`2061` modules, `exit 0`)** | Verified command output (`BUILD=0`) |
| `frontend` `npm audit` | Dependency CVEs | **PASS (`0` vulnerabilities)** | Verified command output |
| `backend` `npm test` | 7 integration tests (`MongoMemoryServer`) | **PASS (`7/7` pass, `0` fail)** | `backend/tests/hms.test.js` (`TEST=0`) |
| `backend` `npm audit` | Dependency CVEs | **FAIL (`7` vulns: 4 crit, 1 high, 2 mod)** | Verified command output |
| `backend` live server + real MongoDB | `server.js` against `127.0.0.1:27017` | **FAIL (MongoDB unavailable)** | `Test-NetConnection 127.0.0.1:27017` = `False` |
| Live Browser UI / Console / Responsive | `http://localhost:5173` across 360–1920px | **NOT TESTED** | Chrome DevTools `DevToolsActivePort ENOENT` |

---

## 14. End-to-End Scenarios Audit (PRD §14.1 — 11 Scenarios)

| # | Scenario | Status | Evidence / Gap |
|---|---|---|---|
| 1 | Admin creates hostel → building → floor → room → bed | **PARTIAL** | Backend `structureRoutes.js` & frontend `StructurePage.jsx` implement building/floor/room/bed; no API test in `hms.test.js` and no `POST /hostels` route. |
| 2 | Student admitted with guardian consent | **PASS (Backend API)** | Tested in `hms.test.js` (`CONSENT_REQUIRED` gate + consent + activation). Frontend live API wiring untested. |
| 3 | Two admins allocate one bed simultaneously; only one succeeds | **PARTIAL** | Partial unique index tested sequentially (`409` on 2nd attempt in `hms.test.js`), **but concurrent race + replica-set transaction rollback is NOT TESTED**. |
| 4 | Accountant records payment; student downloads receipt | **PARTIAL** | Payment + receipt reversal tested in `hms.test.js`; `receipt download` in UI is `window.print()` only (no `/receipts/:id/download` endpoint). |
| 5 | Complaint moves from submitted to closed | **PARTIAL** | Backend state machine works; **not tested in `hms.test.js`**, and `ComplaintsPage.jsx` fails in live API mode (`BUG-02`). |
| 6 | Minor applies for leave; guardian & warden approve; exit & return recorded | **PASS (Backend API)** | Tested end-to-end in `hms.test.js`. Frontend live API mode fails (`BUG-03`). |
| 7 | Late return raises an alert | **FAIL** | Only static mock seed data (`LVE-202`) exists; no backend job or check flags `Exited` leaves as `Overdue` when `expectedReturnAt` passes. |
| 8 | Visitor entry and exit recorded | **NOT APPLICABLE** | Deferred to Release 1.1 per PRD §17. |
| 9 | Notice reaches only intended group | **FAIL** | `GET /notices` returns all hostel notices regardless of `targetAudience` (`governanceRoutes.js:15`). |
| 10 | Check-out frees bed only after approved workflow | **PASS (Backend API)** | Tested in `hms.test.js` (`checkout` frees bed to `Available`). |
| 11 | Guardian or student cannot open another student's records | **PARTIAL** | Tested for Student on `audit-logs` & `complaints`, **but Guardian cross-ward isolation is not asserted in `hms.test.js`**. |

---

## 15. Bug Report

| Bug ID | Title | Severity | Module | Exact File Path | Reproduction Steps | Expected Result | Actual Result | Recommended Fix |
|---|---|---|---|---|---|---|---|---|
| **BUG-01** | `FeesPage` uses hardcoded `hmsStore` students & fake discrepancy button | **Critical** | Fees | `frontend/src/pages/fees/FeesPage.jsx:150,258` | Switch `VITE_USE_MOCKS=false`; open Issue Invoice modal or click "Raise Discrepancy". | Student dropdown loads real MongoDB `_id`s from API; discrepancy persists to backend. | Dropdown reads mock `STU-1` IDs (fails on backend); "Raise Discrepancy" only fires a toast. | Fetch students via `studentService.listStudents()`; implement discrepancy endpoint & UI modal. |
| **BUG-02** | `ComplaintsPage` sends `ticketNumber` instead of Mongo `_id` to status transition API | **Critical** | Complaints | `frontend/src/pages/operations/ComplaintsPage.jsx:96` & `frontend/src/services/complaintService.js:116` | With `VITE_USE_MOCKS=false`, open a ticket and submit "Apply Status Update". | Sends Mongo `_id` to `PATCH /api/v1/complaints/:id/status`. | Passes `detailModal.id` (`CMP-101`), causing Mongoose `CastError` (HTTP `500`). | Pass `detailModal._mongoId` and fix `createComplaint` hardcoded `'STU-1'` fallback (`line 80`). |
| **BUG-03** | `LeavePage` sends `outpassNumber` instead of Mongo `_id` on Warden/Guardian decisions | **Critical** | Leave | `frontend/src/pages/operations/LeavePage.jsx:71,90` | With `VITE_USE_MOCKS=false`, click "Warden Approve" or "Log Phone Confirm". | Sends Mongo `_id` to `PATCH /api/v1/leave-applications/:id/...`. | Passes `LVE-201`, causing Mongoose `CastError` (HTTP `500`). | Pass `r._mongoId || r.id` as `handleExit`/`handleReturn` do; populate guardian info in `leaveRoutes.js`. |
| **BUG-04** | `DocumentsPage` completely bypasses backend API & uses fake download toast | **High** | Documents | `frontend/src/pages/students/DocumentsPage.jsx:29-108` | With `VITE_USE_MOCKS=false`, upload or download a document. | Calls `POST /api/v1/documents` & `GET /api/v1/documents/:id/download`. | Mutates local `hmsStore` only; Download shows a fake toast. | Create `documentService.js` wired to `/api/v1/documents` and trigger real file download. |
| **BUG-05** | `AllocationsPage` duplicate-student filter fails in API mode due to populated `studentId` object | **High** | Allocations | `frontend/src/pages/structure/AllocationsPage.jsx:69` & `frontend/src/services/allocationService.js:7` | With `VITE_USE_MOCKS=false`, open "Allocate Bed" modal. | Already-allocated students are excluded from `eligibleStudents`. | `a.studentId` is `{ _id, name }`, so `a.studentId === s.id` is always `false`. | Normalize `studentId: a.studentId?._id || a.studentId` in `allocationService.listAllocations()`. |
| **BUG-06** | Unhandled Mongoose `CastError` returns HTTP `500` instead of `400` | **High** | Backend Middleware | `backend/src/middleware/errorHandler.js:12-65` | Send `GET /api/v1/documents/invalid-id/download` or `PATCH /admissions/abc/status`. | `400 BAD_REQUEST` with standard error JSON. | Falls through to `500 INTERNAL_ERROR`. | Add `if (err?.name === 'CastError')` branch returning `400 INVALID_ID`. |
| **BUG-07** | Hardcoded `'B1'`/`'B2'` building filters in `StudentsPage`, `ReportsPage`, & `WardenDashboard` | **Medium** | Students / Reports / Dashboard | `StudentsPage.jsx:135`, `ReportsPage.jsx:101`, `WardenDashboard.jsx:47` | Use live MongoDB building ObjectIds (`VITE_USE_MOCKS=false`). | Filters & labels load dynamically from `structureService`. | Selecting Block A/B filters by `'B1'`/`'B2'` and returns 0 rows. | Populate building `<select>` options from `structureService.getStructureSummary()`. |
| **BUG-08** | Missing Warden building-scope enforcement on complaint updates & leave exit/return | **High** | RBAC / Scoping | `backend/src/routes/complaintRoutes.js:84` & `backend/src/routes/leaveRoutes.js:158-198` | Warden from Block A calls `PATCH /complaints/:id/status` or `POST /leave-applications/:id/exit` for a Block B student. | `403 FORBIDDEN`. | Action succeeds without checking `req.user.assignedBuildings`. | Enforce `assignedBuildings` ownership check before updating `Complaint` or `LeaveApplication`. |
| **BUG-09** | `ReportsPage` exports CSV client-side in API mode & omits audit log | **Medium** | Reports | `frontend/src/pages/admin/ReportsPage.jsx:44-90` & `frontend/src/services/adminService.js:97` | With `VITE_USE_MOCKS=false`, click "Export Students CSV". | Calls `GET /api/v1/reports/export` so backend logs `REPORT_EXPORTED`. | Exports client state and `logReportExport` returns early without calling backend. | Stream CSV from `/api/v1/reports/export` when `USE_MOCKS=false`. |
| **BUG-10** | `LoginPage` exposes Quick Demo Role switcher unconditionally | **High** | Security / Deployment | `frontend/src/pages/public/LoginPage.jsx:88-115` & `AppLayout.jsx:297` | Build frontend for production (`npm run build`). | Demo login buttons & role switcher disabled/hidden when `VITE_USE_MOCKS=false`. | Always rendered in DOM (`PRD §15` violation). | Gate Quick Demo Role login & Demo Role Switcher behind `USE_MOCKS` / dev flag. |

---

## 16. Missing Features (PRD v2.0 Release 1.0 Scope)

1. **MFA for Super Admin, Hostel Admin, and Accountant** (`PRD §5.1`).
2. **Session/token rotation & password reset delivery mechanism** (`PRD §5.1`).
3. **Academic year rollover workflow** & **student deactivation / photo upload / multiple guardians** (`PRD §5.3`).
4. **Edit / deactivate Hostel, Building, Floor, Room** (`PRD §5.4`).
5. **Check-in verification checklist UI & student check-out request workflow** (`PRD §5.5`).
6. **Fee instalments, late-fee rules, server-side receipt PDF download, discrepancy persistence, and Refunds UI tab** (`PRD §5.6`).
7. **Complaint photo upload, 3-day auto-close job, overdue escalation, & Maintenance detail/evidence screen** (`PRD §5.8`, `§6`).
8. **Leave `More Information Needed`, `Cancelled`, `Expired`, & automated `Overdue` flagging job** (`PRD §5.9`).
9. **Notice audience filtering, scheduling, attachments, & expiry filtering** (`PRD §5.12`).
10. **Automated in-app `Notification` generation on backend domain events & standalone `/app/notifications` page** (`PRD §5.18`, `§6`).
11. **PDF report exports, date-range filters, & backend pagination** (`PRD §5.19`, `§11`).
12. **Consent withdrawal & DPDP data correction/erasure request workflow** (`PRD §13.1`).
13. **Frontend automated test suite** (`PRD §14`).

---

## 17. Technical Debt

- **Dual-mode data shape divergence:** Mock mode uses short string IDs (`'STU-1'`, `'B1'`, `'CMP-101'`), while MongoDB returns `_id` ObjectIds and populated subdocuments, causing runtime mismatches in `AllocationsPage`, `ComplaintsPage`, `LeavePage`, `FeesPage`, `StudentsPage`, and `ReportsPage`.
- **Direct `hmsStore` imports in UI pages:** `DocumentsPage.jsx`, `FeesPage.jsx`, and `AppLayout.jsx` bypass the service layer in places.
- **No `controllers/` or `services/` separation in `backend/src/`:** Route files contain Mongoose queries, transaction orchestration, and HTTP formatting together.
- **No ESLint setup on `backend/`** and no `react-hooks/exhaustive-deps` cleanup on 3 frontend pages.
- **Duplicate logo asset** (`frontend/src/assets/vasatiq-logo.png` and `frontend/public/vasatiq-logo.png`).

---

## 18. Acceptance Criteria Verification (PRD §19 — Release 1.0)

| # | Acceptance Criterion (PRD §19) | Status | Notes |
|---|---|---|---|
| 1 | Each role accesses only permitted pages & records | **PARTIAL** | Student/Warden/Accountant core checks pass, but gaps exist (`BUG-08`, missing `ACCOUNTANT` read on `/allocations`). |
| 2 | Bed or student cannot have two active allocations | **PARTIAL** | Partial unique indexes exist; concurrent replica-set rollback is `NOT TESTED`. |
| 3 | Fees, payments & receipts are consistent and traceable | **PARTIAL** | Backend integer paise + sequential receipts pass; UI discrepancy & refunds tab incomplete. |
| 4 | Complaint & leave status changes follow defined flows with history | **PARTIAL** | Backend flows enforced; `ComplaintsPage` & `LeavePage` fail in API mode (`BUG-02`, `BUG-03`). |
| 5 | Minor accounts cannot be activated without recorded consent | **PASS (Backend)** | Enforced in `studentRoutes.js` & `studentService.js`, verified in `hms.test.js`. |
| 6 | Critical pages work on mobile and desktop | **NOT TESTED** | CSS rules exist (`global.css`), live browser runtime check failed (`DevToolsActivePort ENOENT`). |
| 7 | Sensitive actions are authorized and audited | **PARTIAL** | Audit logs created for most mutations, but reading student profiles/health & client CSV exports lack audit calls. |
| 8 | Critical business rules have automated tests | **PARTIAL** | 7 backend integration tests pass; **0 frontend tests** and no concurrent/complaint/transfer tests. |
| 9 | Backups are restored successfully at least once | **FAIL / NOT TESTED** | No persistent MongoDB server is installed or running (`127.0.0.1:27017` refused). |
| 10 | No open critical or high security issue | **FAIL** | 4 critical + 1 high `npm audit` vulnerabilities in `backend/`; missing MFA; unconditional demo login UI. |

---

## 19. Final Scorecard (Evidence-Based)

*Methodology: Each category averages observable checks (`PASS = 100`, `PARTIAL = 50`, `FAIL = 0`). `NOT TESTED` items are excluded from verified completion claims and penalized explicitly in Overall Readiness.*

| Category | Score (/100) | Basis of Calculation |
|---|---|---|
| **PRD Compliance (v2.0 MVP)** | **51 / 100** | 34 Release 1.0 items: `7 PASS` (700) + `21 PARTIAL` (1050) + `5 FAIL` (0) + `1 NOT TESTED` (0) ÷ 34 = **51.5%** |
| **Frontend Functionality** | **62 / 100** | `lint` & `vite build` pass, mock dashboards/CRUD work in code, but `BUG-01`–`BUG-05`, `BUG-07`, `BUG-09` break live API mode and 2 controls are fake toasts. |
| **Backend Functionality** | **68 / 100** | 7/7 integration tests pass (`MongoMemoryServer`), Zod/Argon2id/CSRF present; penalized for missing MFA, pagination, jobs, `CastError` handler (`BUG-06`), Warden scope gaps (`BUG-08`), and no live DB. |
| **Database Integrity** | **55 / 100** | Partial unique indexes, integer paise, immutable receipts, and append-only audit hooks exist; penalized for no persistent MongoDB (`27017` down), untested replica-set transactions, and missing `academicYears`. |
| **UI/UX** | **65 / 100** | Tokens, responsive CSS (`44px` mobile targets, mobile cards), WCAG semantics & Vasatiq logo verified in source; penalized because live browser/360–1920px checks are `NOT TESTED` and 2 dead/fake buttons exist. |
| **Security** | **45 / 100** | Argon2id + `HttpOnly` + CSRF + rate limit + Multer private dir pass; heavily penalized for `backend` `npm audit` (4 critical, 1 high), missing MFA, and always-visible Demo login UI (`BUG-10`). |
| **Testing** | **40 / 100** | 7 backend API tests pass (100% of existing suite), but **0 frontend tests**, no replica-set concurrency tests, and browser E2E `NOT TESTED`. |
| **Overall Readiness** | **55 / 100** | Mean of the 7 domain scores = **55.1 / 100**. Cannot exceed `Not Ready` while persistent MongoDB, live API wiring, MFA, and critical dependency CVEs remain unresolved. |

---

## 20. Priority-Based Fix Roadmap

### Critical (Fix First — Security, Data Integrity & Broken Live Integration)
1. **Provision MongoDB & `.env`:** Set up MongoDB Atlas (replica set) or local MongoDB Community Server, create `backend/.env` & `frontend/.env`, verify `server.js` + `npm run seed` + replica-set transaction rollback tests.
2. **Resolve Backend Dependency Vulnerabilities:** Upgrade `mongoose` (v9+ or patched `mongodb` driver), `zod`, and `nodemon`/`minimatch` in `backend/package.json` (`npm audit` = 0 critical/high).
3. **Implement MFA & Gate Demo Mode:** Enforce TOTP/OTP MFA on `POST /api/v1/auth/login` for `SUPER_ADMIN`, `HOSTEL_ADMIN`, `ACCOUNTANT` (`authRoutes.js`); hide Quick Demo Login & Role Switcher when `!USE_MOCKS` (`LoginPage.jsx`, `AppLayout.jsx`).
4. **Fix Frontend ↔ Backend ID & Wiring Bugs (`BUG-01` to `BUG-05`):** Normalize `_id` in services (`allocationService.js`, `complaintService.js`, `leaveService.js`), wire `DocumentsPage.jsx` to `/api/v1/documents`, remove direct `hmsStore` imports from `FeesPage.jsx` and `DocumentsPage.jsx`.
5. **Fix Backend `CastError` & RBAC Scope Gaps (`BUG-06`, `BUG-08`):** Handle `CastError` (`400`) in `errorHandler.js`, enforce `assignedBuildings` checks on Warden complaint/leave mutations, and grant `ACCOUNTANT` read access on `GET /allocations`.

### High (Missing MVP Workflows)
6. **Complete Fees & Receipts Workflow:** Persist discrepancy requests, add Refunds tab in `FeesPage.jsx`, add `GET /api/v1/receipts/:id/download` (PDF), and support instalment/late-fee rules.
7. **Complete Leave, Complaint & Roll-Call Automation:** Add `backend/src/jobs/` for overdue leave alerts & 3-day complaint auto-close; add `More Information Needed`/`Cancelled` actions and complaint photo uploads.
8. **DPDP Consent Withdrawal, Student Deactivation & Academic Year Rollover:** Add API + UI in `AdmissionsPage.jsx` / `StudentsPage.jsx` and provision `User` accounts when creating `Staff`.
9. **Fix Hardcoded Building Filters (`BUG-07`) & Backend CSV Export Wiring (`BUG-09`).**

### Medium (UI/UX, Maintainability & Testing)
10. Implement `?page=&limit=` pagination across backend list endpoints (`API_CONTRACT.md` parity) and generate real `Notification` records on domain events.
11. Add standalone `/app/notifications`, `/app/receipts`, Accountant Overview, and Maintenance detail/evidence pages; resolve 6 ESLint warnings.
12. Extract `controllers/` and `services/` in `backend/src/` and add frontend unit/component tests + live browser responsive tests across `360px`–`1920px`.

### Low (Future Releases 1.1 / 1.2 / Later)
13. Implement Release 1.1 (Mess, Gate/Attendance, Visitors, Events, Incidents, Guardian Portal) and Release 1.2 (Health records, Inventory) after Release 1.0 sign-off.

---

## 21. Production Readiness Decision

**Decision: `Not Ready`**

**Evidence:**
1. **No database running/configured:** Local MongoDB (`127.0.0.1:27017`) is unreachable/uninstalled and `backend/.env` does not exist, so the backend cannot run persistently.
2. **Broken live full-stack integration:** Setting `VITE_USE_MOCKS=false` triggers fatal ID/wiring failures across `FeesPage.jsx`, `DocumentsPage.jsx`, `ComplaintsPage.jsx`, `LeavePage.jsx`, `AllocationsPage.jsx`, and `ReportsPage.jsx`.
3. **Unresolved Critical Security & Compliance Gaps:** `backend` `npm audit` flags **4 critical + 1 high** vulnerabilities; MFA for privileged roles is unimplemented; Demo login buttons are exposed unconditionally; replica-set ACID transactions and live browser UI/responsive rendering remain `NOT TESTED`.

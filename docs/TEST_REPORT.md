# Hostel Management System (VASATIQ) — QA Execution & Browser Test Report

**Test Date:** 11 December 2026  
**Target Reference:** `docs/PRD.md` (Version 2.1, School Hostel in India) + Approved QR Gate / Student ID Card Change Request  
**Application Tested:** Frontend Vite Dev Server (`http://localhost:5173/`) + Backend Automated Suite (`backend/tests/*.test.js`)  
**Browser Engine:** Google Chrome (Headless via `playwright-core`) across `1366×820`, `768×1024`, and `360×800` viewports  
**Mode During Live Browser Run:** **Phase 1 Mock Mode (`VITE_USE_MOCKS` active — in-memory `hmsStore`)** because no local MongoDB daemon or running Express API server was present on `127.0.0.1:27017` / `backend/.env`.

---

## 1. Test Summary

| Metric | Count |
|---|---:|
| **Total Tests Tracked** | **209** |
| **Passed** | **188** |
| **Failed** | **9** |
| **Not Tested** | **12** |
| **Browser Console Errors Observed** | **0** |
| **Uncaught Page Exceptions Observed** | **0** |
| **HTTP `>= 400` Network Responses (Mock Mode)** | **0** |

### Final Verdict: **NOT READY FOR PRODUCTION**

**Blocking Reasons:**
1. **No Live Database / API Persistence in Runtime Environment:** Persistent MongoDB is not running locally (`127.0.0.1:27017` `TcpTestSucceeded: False`) and `backend/.env` is missing, so the live app runs 100% on volatile in-memory mock data (`hmsStore`). All created/updated records disappear on browser refresh (`F5`).
2. **Broken Session & Mid-Form Refresh Persistence (Tests `#132`, `#186`):** Pressing `F5` / refreshing the page on any authenticated route—even halfway through filling out an admission form—wipes `AuthContext` state, logs the user out to `/login`, and discards all entered form fields.
3. **Fake / Non-Functional Actions in Student Portal (`#150`, `#151`):** Student `Raise Discrepancy` (`FeesPage.jsx`) and Document `Download` (`DocumentsPage.jsx`) only trigger informational toasts without opening a form, saving a record, or downloading a real file.
4. **Blank Chart on `360px` Mobile Viewport (`#192`):** The `Bed Allotment Overview` Recharts donut chart renders `0` SVG paths (a blank white box) on `360px` mobile screens.
5. **Major PRD v2.1 Release 1.0 Gaps Untested / Unbuilt (`#201`–`#208`):** 8 major PRD v2.1 Release 1.0 capabilities (Safeguarding Officer role & incident triage, Night Roll Call & missing-student alerts, Warden Assisted Mode, Bulk Excel/CSV Import, Authorized Pickup Person handover checks, Bed Waiting List / Deposit Ledger / Mess Rebates, First-Login Invite Activation & MFA, Vacation/Bulk Leave & Emergency Unreachable-Guardian Override) plus Release 1.1/1.2 modules (`#209`) are not built in the UI.

---

## 2. Build, Lint & Backend Test Checks (CLI Verification)

| Check | Command | Exit Code | Result | Details |
|---|---|---:|---|---|
| Frontend Lint | `Set-Location frontend; npm run lint` | `0` | **Passed** | `0` errors, `10` warnings (`react-refresh/only-export-components` in 3 context files; `react-hooks/exhaustive-deps` in 7 page components). |
| Frontend Build | `Set-Location frontend; npm run build` | `0` | **Passed** | `2368` modules transformed (`vite v7.3.8`). Warning: main JS chunk `dist/assets/index-DKcQrq5L.js` is `1,435.78 kB` (`> 500 kB`). |
| Backend Tests (Unsandboxed) | `Set-Location backend; npm test` | `0` | **Passed** | `20/20` tests passed across 2 suites (`HMS Backend Release 1.0 Integration Tests`: 7/7; `Student Hostel ID Card & Smart Gate Entry`: 15 scenarios in 13 test blocks: 13/13) using `MongoMemoryServer`. *(Note: fails with `connect EACCES 127.0.0.1` inside restricted sandbox due to loopback port bind restrictions).* |
| Local MongoDB Port | `Test-NetConnection 127.0.0.1 -Port 27017` | `—` | **Failed** | `TcpTestSucceeded: False`. Local MongoDB server is not installed/running and `backend/.env` is absent. |

---

## 3. Mock-Only vs Backend-Implemented Status

| Area | Live Browser UI (`http://localhost:5173/`) | Backend Code (`backend/`) |
|---|---|---|
| Public Portal, Auth & Session | Mock in-memory demo users (`VITE_USE_MOCKS`); password check only enforces `>= 4` chars in mock mode; reset password simulated. | Real Express routes, Argon2id hashing, HttpOnly cookie sessions & CSRF (`MongoMemoryServer` tests pass 7/7). |
| Admissions, Students, Rooms, Allocations, Check-In/Out | 100% volatile in-memory `hmsStore`; wiped on `F5`. Document upload/download (`DocumentsPage.jsx`) never calls backend API. | Mongoose models, partial unique indexes (`one active allocation per student/bed`), DPDP minor consent checks implemented. |
| Fees, Invoices, Receipts & Discrepancy | 100% in-memory `hmsStore`. Invoice payment & sequential receipts work in UI; `Raise Discrepancy` is a fake toast. | Integer paise invoice/payment/receipt/reversal logic tested in `hms.test.js`; discrepancy endpoint not wired in UI. |
| Complaints, Leave & Notices | 100% in-memory `hmsStore`. Full status transitions work in mock UI. | Express routes implemented (`CastError` & API-mode ID mismatches statically noted in `AUDIT_REPORT.md` remain unverified live). |
| Student Hostel ID Card & Smart Gate Entry | In-memory mock QR generation, PDF download (`VAS-2026-0001.pdf` via `jspdf`), QR verification, `ACCESS GRANTED` / `ACCESS DENIED` & duplicate movement guard work in mock UI. | Real REST routes & atomic gate movement checks tested (`13/13` tests in `idCardGate.test.js`). |
| Reports CSV Export | Client-side CSV generation (`hms-students-2026-27.csv`) in mock mode. | Server-side CSV export with formula-injection escaping tested in `hms.test.js`. |
| Unbuilt PRD Modules (Visitors, Mess, Events, Health, Inventory, Roll Call, Safeguarding, Assisted Mode, Bulk Import, Waitlist, Deposit Ledger) | **Not present in UI.** | **Not present / untested.** |

---

## 4. Complete Test Results Table (`#1`–`#209`)

| No. | Module | Role | Test | Result | Problem / Observation |
|---:|---|---|---|---|---|
| 1 | Public Portal | Public | Open `/` | Passed | — |
| 2 | Public Portal | Public | Open `/about` | Passed | — |
| 3 | Public Portal | Public | Open `/facilities` | Passed | — |
| 4 | Public Portal | Public | Open `/rules` | Passed | — |
| 5 | Public Portal | Public | Open `/contact` | Passed | — |
| 6 | Public Portal | Public | Open `/privacy` | Passed | — |
| 7 | Public Portal | Public | Open `/terms` | Passed | — |
| 8 | Public Portal | Public | Open `/login` | Passed | — |
| 9 | Public Portal | Public | Open `/forgot-password` | Passed | — |
| 10 | Public Portal | Public | Open `/reset-password` | Passed | — |
| 11 | Auth Guard | Public | Unauthenticated `/app/dashboard` redirects to `/login` | Passed | — |
| 12 | Auth | Public | Wrong/short password shows generic error | Passed | Returned: `Invalid credentials. Please check your login details.` |
| 13 | Auth | Public | Forgot password shows confirmation | Passed | Returned demo dispatch notice (single-use reset link, 15 min) |
| 14 | Auth & Landing | Super Admin / Owner | Login lands on `/app/dashboard` | Passed | H1: `Admin Operations Dashboard` |
| 15 | Page: Dashboard | Super Admin / Owner | Navigate to `/app/dashboard` | Passed | — |
| 16 | Page: Students | Super Admin / Owner | Navigate to `/app/students` | Passed | — |
| 17 | Page: Admissions | Super Admin / Owner | Navigate to `/app/admissions` | Passed | — |
| 18 | Page: Documents | Super Admin / Owner | Navigate to `/app/documents` | Passed | — |
| 19 | Page: Student ID Cards | Super Admin / Owner | Navigate to `/app/id-cards` | Passed | — |
| 20 | Page: QR Gate Scanner | Super Admin / Owner | Navigate to `/app/security/dashboard` | Passed | — |
| 21 | Page: Gate Entry Reports | Super Admin / Owner | Navigate to `/app/security/reports` | Passed | — |
| 22 | Page: Hostel Structure | Super Admin / Owner | Navigate to `/app/structure` | Passed | — |
| 23 | Page: Rooms & Beds | Super Admin / Owner | Navigate to `/app/rooms` | Passed | — |
| 24 | Page: Allocations & Check-In/Out | Super Admin / Owner | Navigate to `/app/allocations` | Passed | — |
| 25 | Page: Complaints & Maintenance | Super Admin / Owner | Navigate to `/app/complaints` | Passed | — |
| 26 | Page: Leave & Outpass | Super Admin / Owner | Navigate to `/app/leave` | Passed | — |
| 27 | Page: Notices | Super Admin / Owner | Navigate to `/app/notices` | Passed | — |
| 28 | Page: Fees, Invoices & Receipts | Super Admin / Owner | Navigate to `/app/fees` | Passed | — |
| 29 | Page: Emergency Info | Super Admin / Owner | Navigate to `/app/emergency` | Passed | — |
| 30 | Page: Help & Rules | Super Admin / Owner | Navigate to `/app/help` | Passed | — |
| 31 | Page: Staff & Roles | Super Admin / Owner | Navigate to `/app/staff` | Passed | — |
| 32 | Page: Reports & Exports | Super Admin / Owner | Navigate to `/app/reports` | Passed | — |
| 33 | Page: Audit Logs | Super Admin / Owner | Navigate to `/app/audit-logs` | Passed | — |
| 34 | Page: Settings | Super Admin / Owner | Navigate to `/app/settings` | Passed | — |
| 35 | Auth | Super Admin / Owner | Logout redirects to `/login` | Passed | — |
| 36 | Auth & Landing | Hostel Admin | Login lands on `/app/dashboard` | Passed | H1: `Admin Operations Dashboard` |
| 37 | Page: Dashboard | Hostel Admin | Navigate to `/app/dashboard` | Passed | — |
| 38 | Page: Students | Hostel Admin | Navigate to `/app/students` | Passed | — |
| 39 | Page: Admissions | Hostel Admin | Navigate to `/app/admissions` | Passed | — |
| 40 | Page: Documents | Hostel Admin | Navigate to `/app/documents` | Passed | — |
| 41 | Page: Student ID Cards | Hostel Admin | Navigate to `/app/id-cards` | Passed | — |
| 42 | Page: QR Gate Scanner | Hostel Admin | Navigate to `/app/security/dashboard` | Passed | — |
| 43 | Page: Gate Entry Reports | Hostel Admin | Navigate to `/app/security/reports` | Passed | — |
| 44 | Page: Hostel Structure | Hostel Admin | Navigate to `/app/structure` | Passed | — |
| 45 | Page: Rooms & Beds | Hostel Admin | Navigate to `/app/rooms` | Passed | — |
| 46 | Page: Allocations & Check-In/Out | Hostel Admin | Navigate to `/app/allocations` | Passed | — |
| 47 | Page: Complaints & Maintenance | Hostel Admin | Navigate to `/app/complaints` | Passed | — |
| 48 | Page: Leave & Outpass | Hostel Admin | Navigate to `/app/leave` | Passed | — |
| 49 | Page: Notices | Hostel Admin | Navigate to `/app/notices` | Passed | — |
| 50 | Page: Fees, Invoices & Receipts | Hostel Admin | Navigate to `/app/fees` | Passed | — |
| 51 | Page: Emergency Info | Hostel Admin | Navigate to `/app/emergency` | Passed | — |
| 52 | Page: Help & Rules | Hostel Admin | Navigate to `/app/help` | Passed | — |
| 53 | Page: Staff & Roles | Hostel Admin | Navigate to `/app/staff` | Passed | — |
| 54 | Page: Reports & Exports | Hostel Admin | Navigate to `/app/reports` | Passed | — |
| 55 | Page: Audit Logs | Hostel Admin | Navigate to `/app/audit-logs` | Passed | — |
| 56 | Page: Settings | Hostel Admin | Navigate to `/app/settings` | Passed | — |
| 57 | Auth | Hostel Admin | Logout redirects to `/login` | Passed | — |
| 58 | Auth & Landing | Warden | Login lands on `/app/warden/dashboard` | Passed | H1: `Warden Block Dashboard` |
| 59 | Page: Dashboard | Warden | Navigate to `/app/warden/dashboard` | Passed | — |
| 60 | Page: Students | Warden | Navigate to `/app/students` | Passed | — |
| 61 | Page: Admissions | Warden | Navigate to `/app/admissions` | Passed | — |
| 62 | Page: Gate Entry Reports | Warden | Navigate to `/app/security/reports` | Passed | — |
| 63 | Page: Rooms & Beds | Warden | Navigate to `/app/rooms` | Passed | — |
| 64 | Page: Allocations & Check-In/Out | Warden | Navigate to `/app/allocations` | Passed | — |
| 65 | Page: Complaints & Maintenance | Warden | Navigate to `/app/complaints` | Passed | — |
| 66 | Page: Leave & Outpass | Warden | Navigate to `/app/leave` | Passed | — |
| 67 | Page: Notices | Warden | Navigate to `/app/notices` | Passed | — |
| 68 | Page: Emergency Info | Warden | Navigate to `/app/emergency` | Passed | — |
| 69 | Page: Help & Rules | Warden | Navigate to `/app/help` | Passed | — |
| 70 | Page: Reports & Exports | Warden | Navigate to `/app/reports` | Passed | — |
| 71 | Page: Settings | Warden | Navigate to `/app/settings` | Passed | — |
| 72 | Auth | Warden | Logout redirects to `/login` | Passed | — |
| 73 | Auth & Landing | Accountant | Login lands on `/app/fees` | Passed | H1: `Fees, Invoices & Immutable Receipts` |
| 74 | Page: Dashboard | Accountant | Navigate to `/app/fees` | Passed | Note: `Dashboard` & `Fees` share same route `/app/fees` |
| 75 | Page: Students | Accountant | Navigate to `/app/students` | Passed | — |
| 76 | Page: Rooms & Beds | Accountant | Navigate to `/app/rooms` | Passed | — |
| 77 | Page: Notices | Accountant | Navigate to `/app/notices` | Passed | — |
| 78 | Page: Fees, Invoices & Receipts | Accountant | Navigate to `/app/fees` | Passed | — |
| 79 | Page: Emergency Info | Accountant | Navigate to `/app/emergency` | Passed | — |
| 80 | Page: Help & Rules | Accountant | Navigate to `/app/help` | Passed | — |
| 81 | Page: Reports & Exports | Accountant | Navigate to `/app/reports` | Passed | — |
| 82 | Page: Settings | Accountant | Navigate to `/app/settings` | Passed | — |
| 83 | Auth | Accountant | Logout redirects to `/login` | Passed | — |
| 84 | Auth & Landing | Maintenance Staff | Login lands on `/app/complaints` | Passed | H1: `Complaints & Planned Maintenance` |
| 85 | Page: Dashboard | Maintenance Staff | Navigate to `/app/complaints` | Passed | Note: `Dashboard` & `Complaints` share `/app/complaints` |
| 86 | Page: Rooms & Beds | Maintenance Staff | Navigate to `/app/rooms` | Passed | — |
| 87 | Page: Complaints & Maintenance | Maintenance Staff | Navigate to `/app/complaints` | Passed | — |
| 88 | Page: Notices | Maintenance Staff | Navigate to `/app/notices` | Passed | — |
| 89 | Page: Emergency Info | Maintenance Staff | Navigate to `/app/emergency` | Passed | — |
| 90 | Page: Help & Rules | Maintenance Staff | Navigate to `/app/help` | Passed | — |
| 91 | Page: Settings | Maintenance Staff | Navigate to `/app/settings` | Passed | — |
| 92 | Auth | Maintenance Staff | Logout redirects to `/login` | Passed | — |
| 93 | Auth & Landing | Security Guard | Login lands on `/app/security/dashboard` | Passed | H1: `Smart Gate Entry & Security Desk` |
| 94 | Page: Dashboard | Security Guard | Navigate to `/app/security/dashboard` | Passed | Note: `Dashboard` & `QR Gate Scanner` share `/app/security/dashboard` |
| 95 | Page: QR Gate Scanner | Security Guard | Navigate to `/app/security/dashboard` | Passed | — |
| 96 | Page: Gate Entry Reports | Security Guard | Navigate to `/app/security/reports` | Passed | — |
| 97 | Page: Emergency Info | Security Guard | Navigate to `/app/emergency` | Passed | — |
| 98 | Page: Help & Rules | Security Guard | Navigate to `/app/help` | Passed | — |
| 99 | Page: Settings | Security Guard | Navigate to `/app/settings` | Passed | — |
| 100 | Auth | Security Guard | Logout redirects to `/login` | Passed | — |
| 101 | Auth & Landing | Student | Login lands on `/app/student/dashboard` | Passed | H1: `Welcome, Aarav Sharma` |
| 102 | Page: Dashboard | Student | Navigate to `/app/student/dashboard` | Passed | — |
| 103 | Page: My Profile | Student | Navigate to `/app/students` | Passed | — |
| 104 | Page: Documents | Student | Navigate to `/app/documents` | Passed | — |
| 105 | Page: My Hostel ID Card | Student | Navigate to `/app/my-id-card` | Passed | — |
| 106 | Page: My Room & Beds | Student | Navigate to `/app/rooms` | Passed | — |
| 107 | Page: Transfer Request | Student | Navigate to `/app/allocations` | Passed | — |
| 108 | Page: Complaints & Maintenance | Student | Navigate to `/app/complaints` | Passed | — |
| 109 | Page: Leave & Outpass | Student | Navigate to `/app/leave` | Passed | — |
| 110 | Page: Notices | Student | Navigate to `/app/notices` | Passed | — |
| 111 | Page: Fees, Invoices & Receipts | Student | Navigate to `/app/fees` | Passed | — |
| 112 | Page: Emergency Info | Student | Navigate to `/app/emergency` | Passed | — |
| 113 | Page: Help & Rules | Student | Navigate to `/app/help` | Passed | — |
| 114 | Page: Settings | Student | Navigate to `/app/settings` | Passed | — |
| 115 | Auth | Student | Logout redirects to `/login` | Passed | — |
| 116 | Auth & Landing | Parent / Guardian | Login lands on `/app/guardian/dashboard` | Passed | H1: `Parent / Guardian Portal` |
| 117 | Page: Dashboard | Parent / Guardian | Navigate to `/app/guardian/dashboard` | Passed | — |
| 118 | Page: Ward Profile | Parent / Guardian | Navigate to `/app/students` | Passed | — |
| 119 | Page: Consents | Parent / Guardian | Navigate to `/app/admissions` | Passed | — |
| 120 | Page: Documents | Parent / Guardian | Navigate to `/app/documents` | Passed | — |
| 121 | Page: Rooms & Beds | Parent / Guardian | Navigate to `/app/rooms` | Passed | — |
| 122 | Page: Allocations & Check-In/Out | Parent / Guardian | Navigate to `/app/allocations` | Passed | — |
| 123 | Page: Complaints & Maintenance | Parent / Guardian | Navigate to `/app/complaints` | Passed | — |
| 124 | Page: Leave Approvals | Parent / Guardian | Navigate to `/app/leave` | Passed | — |
| 125 | Page: Notices | Parent / Guardian | Navigate to `/app/notices` | Passed | — |
| 126 | Page: Fees, Invoices & Receipts | Parent / Guardian | Navigate to `/app/fees` | Passed | — |
| 127 | Page: Emergency Info | Parent / Guardian | Navigate to `/app/emergency` | Passed | — |
| 128 | Page: Help & Rules | Parent / Guardian | Navigate to `/app/help` | Passed | — |
| 129 | Page: Settings | Parent / Guardian | Navigate to `/app/settings` | Passed | — |
| 130 | Auth | Parent / Guardian | Logout redirects to `/login` | Passed | — |
| 131 | Role Guard | Student | Direct URL `/app/audit-logs` blocked | Passed | Redirected to `/login` (note: full reload also clears mock auth state) |
| 132 | Session Persistence | Hostel Admin | Logged-in user remains authenticated after page refresh (`F5`) | **Failed** | **Page refresh wipes `AuthContext` state and logs user out to `/login`** |
| 133 | Dashboard Consistency | Hostel Admin | Active Students KPI equals Students table count | Passed | `KPI=5` vs `Rows=5` |
| 134 | Table Search | Hostel Admin | Students search filters rows to `Aarav` | Passed | — |
| 135 | Table Sorting | Hostel Admin | Tables support column sorting | **Failed** | **No sortable column headers (`th button` / `th[aria-sort]`) in `ResponsiveTable.jsx`** |
| 136 | Reports Export | Hostel Admin | Export Students CSV downloads `.csv` file | Passed | Downloaded `hms-students-2026-27.csv` |
| 137 | Form Validation | Hostel Admin | Empty admission submission blocked | Passed | `6` validation errors shown |
| 138 | Form Validation | Hostel Admin | Invalid student & guardian phone numbers rejected | Passed | Both 10-digit Indian phone errors rendered |
| 139 | Double-Click Submit | Hostel Admin | Double-clicking `Save Admission` creates only `1` record | Passed | Created rows = `1` |
| 140 | Minor Consent Rule | Hostel Admin | Minor cannot activate without guardian consent (clean error UX) | **Failed** | **DPDP toast fired properly, but `Confirm Activation` modal stayed open over the screen blocking interaction** |
| 141 | Admission Workflow | Hostel Admin | Verify docs & consent activates minor student | Passed | — |
| 142 | Allocation Workflow | Hostel Admin | Bed allocated to `QA Minor Student` | Passed | — |
| 143 | Double Allocation Guard | Hostel Admin | Already-allocated student cannot be allocated a second bed | Passed | Excluded from eligible unallocated dropdown |
| 144 | Check-Out Workflow | Hostel Admin | Check-out completes & frees bed | Passed | — |
| 145 | Fees Workflow | Hostel Admin | Invoice -> Payment -> Sequential Receipt works | Passed | Receipt modal opened (`RCP-2026-0004`) |
| 146 | Double Payment Guard | Hostel Admin | Paid invoice cannot be paid twice | Passed | `Record Payment` button hidden once status is `Paid` |
| 147 | Notices Workflow | Hostel Admin | Notice publish & acknowledge works | Passed | — |
| 148 | Student Room View | Student | Student dashboard displays assigned room `A-101` & bed `A-101-1` | Passed | — |
| 149 | Student ID Card PDF | Student | Student views QR ID Card & downloads PDF | Passed | Downloaded `VAS-2026-0001.pdf` |
| 150 | Fees Discrepancy | Student | `Raise Discrepancy` opens form & saves record | **Failed** | **Fake button: only shows info toast without opening form or persisting record** |
| 151 | Documents Download | Student | Document `Download` downloads actual file | **Failed** | **Fake button: displays signed-link toast without downloading any file** |
| 152 | Complaints Submit | Student | Raise complaint with long text succeeds | Passed | — |
| 153 | Leave Validation | Student | Past date rejected | Passed | — |
| 154 | Leave Apply | Student | Minor leave enters `Guardian Pending` state | Passed | — |
| 155 | Leave Guardian Step | Parent / Guardian | Guardian approves minor leave -> moves to `Warden Pending` | Passed | — |
| 156 | Leave Full Cycle | Warden | Warden approve -> `Mark Exited` -> `Mark Returned` completes | Passed | — |
| 157 | Complaint Full Cycle | Student & Warden | `Submitted -> Under Review -> Assigned -> In Progress -> Resolved -> Closed` | Passed | — |
| 158 | Smart Gate QR Verify | Security Guard | Valid QR shows `ACCESS GRANTED` | Passed | — |
| 159 | Smart Gate Duplicate Guard | Security Guard | Duplicate `EXIT` blocked with `ACCESS DENIED` | Passed | — |
| 160 | Smart Gate Invalid QR | Security Guard | Invalid QR returns `ACCESS DENIED (Invalid QR)` | Passed | — |
| 161 | Table Pagination | Hostel Admin | Audit Logs `Next` button switches to Page 2 | Passed | `Showing 11–20 of 27`, `Page 2 of 3` |
| 162 | Responsive `mobile-360` | Hostel Admin | No horizontal overflow on `/app/dashboard` at `360px` | Passed | — |
| 163 | Responsive `mobile-360` | Hostel Admin | No horizontal overflow on `/app/students` at `360px` | Passed | — |
| 164 | Responsive `mobile-360` | Hostel Admin | No horizontal overflow on `/app/fees` at `360px` | Passed | — |
| 165 | Responsive `mobile-360` | Hostel Admin | No horizontal overflow on `/app/id-cards` at `360px` | Passed | — |
| 166 | Responsive `mobile-360` | Hostel Admin | No horizontal overflow on `/app/security/dashboard` at `360px` | Passed | — |
| 167 | Responsive `tablet-768` | Hostel Admin | No horizontal overflow on `/app/dashboard` at `768px` | Passed | — |
| 168 | Responsive `tablet-768` | Hostel Admin | No horizontal overflow on `/app/students` at `768px` | Passed | — |
| 169 | Responsive `tablet-768` | Hostel Admin | No horizontal overflow on `/app/fees` at `768px` | Passed | — |
| 170 | Responsive `tablet-768` | Hostel Admin | No horizontal overflow on `/app/id-cards` at `768px` | Passed | — |
| 171 | Responsive `tablet-768` | Hostel Admin | No horizontal overflow on `/app/security/dashboard` at `768px` | Passed | — |
| 172 | Responsive `desktop-1366` | Hostel Admin | No horizontal overflow on `/app/dashboard` at `1366px` | Passed | — |
| 173 | Responsive `desktop-1366` | Hostel Admin | No horizontal overflow on `/app/students` at `1366px` | Passed | — |
| 174 | Responsive `desktop-1366` | Hostel Admin | No horizontal overflow on `/app/fees` at `1366px` | Passed | — |
| 175 | Responsive `desktop-1366` | Hostel Admin | No horizontal overflow on `/app/id-cards` at `1366px` | Passed | — |
| 176 | Responsive `desktop-1366` | Hostel Admin | No horizontal overflow on `/app/security/dashboard` at `1366px` | Passed | — |
| 177 | Visual Assets | Hostel Admin | All `<img>` assets load cleanly (no broken images) | Passed | — |
| 178 | Dashboard Charts | Hostel Admin | Recharts donut & bar charts render SVG geometry on `1366px` | Passed | `svgs=2, paths=[4,3]` |
| 179 | Topbar Notifications | Hostel Admin | Notification bell button opens notification popover | Passed | — |
| 180 | Topbar Academic Year | Hostel Admin | Academic Year selector switches year options | Passed | — |
| 181 | Topbar Quick Search | Hostel Admin | Quick search navigates on Enter | Passed | Navigated `/app/dashboard` -> `/app/students?q=Aarav` |
| 182 | Sidebar SOS | Hostel Admin | Sidebar `SOS` button navigates to Emergency Info (`/app/emergency`) | Passed | — |
| 183 | Sidebar Support | Hostel Admin | Sidebar `Support` button navigates to Help & Rules (`/app/help`) | Passed | — |
| 184 | Form Validation | Hostel Admin | Admissions validates phone alongside malformed email | **Failed** | **Native HTML5 `<input type="email">` popup blocks React `onSubmit`, hiding `.form-error` phone errors** |
| 185 | Accessibility (Keyboard) | Hostel Admin | Pressing `Escape` closes open modal dialog | Passed | — |
| 186 | Form & Session Resilience | Hostel Admin | Page refresh mid-form preserves session/draft | **Failed** | **Mid-form refresh logs user out to `/login` & loses typed draft** |
| 187 | Reports Module | Hostel Admin | Reports & Exports renders interactive report actions | Passed | `Export Students CSV`, `Export Dues CSV`, `Export Complaints CSV` |
| 188 | Cross-Student Isolation | Student | Student cannot view other students on Profile/Students view | Passed | Only own record (`Aarav Sharma`) visible |
| 189 | Cross-Student Isolation | Student | Student cannot view other students fees or receipts | Passed | Scoped strictly to `Aarav Sharma` |
| 190 | Cross-Student Isolation | Student | Student cannot view other students leave records | Passed | Scoped strictly to `Aarav Sharma` |
| 191 | Responsive UI (`360px`) | Hostel Admin | Mobile `360px` topbar quick search input width `>= 120px` | Passed | Width `137px` in DOM, **but placeholder visually clips to `"Quick"` beside `2026-27` selector** (`mobile-360-extra-check.png`) |
| 192 | Responsive Charts (`360px`) | Hostel Admin | Dashboard charts render visible SVG paths on `360px` mobile | **Failed** | **Donut chart (`Bed Allotment Overview`) has `paths=0` (blank white space on `360px`)** |
| 193 | Responsive Navigation (`360px`) | Hostel Admin | Mobile menu button opens sidebar navigation drawer | Passed | — |
| 194 | CLI Build Verification | System | Frontend `npm run lint` | Passed | `0` errors, `10` hook/fast-refresh warnings |
| 195 | CLI Build Verification | System | Frontend `npm run build` | Passed | `2368` modules built; 1 large chunk warning (`1,435.78 kB`) |
| 196 | CLI Backend Verification | System | Backend `npm test` (`MongoMemoryServer` integration tests) | Passed | `20/20` tests pass across 2 suites unsandboxed (`EACCES` in sandbox) |
| 197 | Environment & Database | System | Local MongoDB daemon (`127.0.0.1:27017`) & live API connectivity | **Failed** | **No local MongoDB running (`TcpTestSucceeded: False`) and `backend/.env` absent** |
| 198 | Frontend <-> Backend API | All Roles | End-to-end live API integration against persistent MongoDB | **Not Tested** | Persistent MongoDB & Express server not running locally; UI ran in Mock Mode (`VITE_USE_MOCKS`) |
| 199 | Fresh Install Check | System | Clean `npm ci` dependency installation | **Not Tested** | `node_modules` already existed; avoided mutating workspace during read-only QA |
| 200 | Smart Gate Camera Scan | Security Guard | Live physical device camera QR scanning (`getUserMedia`) | **Not Tested** | No webcam hardware in headless Chromium; tested via QR token verification & manual search |
| 201 | Safeguarding Officer Portal | Safeguarding Officer | Confidential incident/ragging triage & POCSO isolation (PRD v2.1 R1.0) | **Not Tested** | Role and module not implemented in frontend/backend |
| 202 | Night Roll Call | Warden / Admin | Bedtime roll call & `Unaccounted / Missing` alert workflow (PRD v2.1 R1.0) | **Not Tested** | Module not implemented |
| 203 | Warden Assisted Mode | Warden | Submit leave/complaints/concerns for phone-less students (`submittedBy` tracking) | **Not Tested** | Assisted Mode not implemented |
| 204 | Bulk Excel/CSV Import | Hostel Admin | Import students/rooms/opening fees with preview & error CSV (PRD v2.1 R1.0) | **Not Tested** | Module not implemented |
| 205 | Authorized Pickup Handover | Warden / Gate | Guardian-approved pickup list & mandatory photo/ID handover block (PRD v2.1 R1.0) | **Not Tested** | Module not implemented |
| 206 | Waitlist, Deposit & Rebates | Admin / Accountant | Bed waiting list, security deposit ledger & optional mess rebate (PRD v2.1 R1.0) | **Not Tested** | Modules not implemented |
| 207 | Account Activation & Consent Withdrawal | Admin / Guardian | First-login 24h invite activation, MFA setup & DPDP consent withdrawal (PRD v2.1 R1.0) | **Not Tested** | Workflows not implemented |
| 208 | Vacation & Emergency Leave Override | Admin / Warden | Block-wide bulk leave & unreachable-guardian dual sign-off override (PRD v2.1 R1.0) | **Not Tested** | Workflows not implemented |
| 209 | Release 1.1 / 1.2 Modules | Mess / Medical / Gate | Visitor entry/exit, Mess menu & attendance, Events, Health records, Inventory (`PRD §17`) | **Not Tested** | Deferred to Release 1.1/1.2; Mess Manager & Medical Staff roles and pages not yet built |

---

## 5. Detailed Failure Reports (`#1`–`#9`)

### Failure 1 — Local MongoDB & Live Backend API Unavailable (`#197`)
- **Severity:** **Critical**
- **Steps to Reproduce:**
  1. Check port `27017` on localhost (`Test-NetConnection 127.0.0.1 -Port 27017`) and inspect `backend/.env`.
  2. Start `frontend` (`npm run dev`) and open `http://localhost:5173/`.
- **Expected Result:** Local MongoDB runs on `27017`, Express API connects and persists real CRUD operations, and frontend communicates with `/api/v1`.
- **Actual Result:** `TcpTestSucceeded: False` on `127.0.0.1:27017`; `backend/.env` does not exist. The frontend displays `"Phase 1 Demo (Mock Data)"` and stores every action in volatile browser memory (`hmsStore`).
- **Evidence:** CLI output from `Test-NetConnection` (`TcpTestSucceeded: False`); `admin-dashboard-loaded-1366.png` showing `Phase 1 Demo (Mock Data)` banner.

### Failure 2 — Page Refresh (`F5`) Logs User Out & Loses Unsaved Form / App Data (`#132`, `#186`)
- **Severity:** **High**
- **Steps to Reproduce:**
  1. Log in as Hostel Admin -> open `Admissions & Onboarding` -> click `+ New Admission`.
  2. Fill in student name `"Unsaved Draft Student"`, or simply navigate to `/app/students`.
  3. Press browser refresh (`F5` / `page.reload()`).
- **Expected Result:** Authenticated session remains active across page refreshes, and mid-form work either stays intact or prompts cleanly.
- **Actual Result:** Refresh clears `AuthContext` state immediately, redirects to `/login`, logs the user out, and destroys all typed inputs and mock-mode edits.
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-refresh-logout.png`

### Failure 3 — Fake "Raise Discrepancy" Action in Fees (`#150`)
- **Severity:** **High**
- **Steps to Reproduce:**
  1. Log in as Student (`Aarav Sharma`).
  2. Navigate to `Fees, Invoices & Receipts` (`/app/fees`).
  3. Click `Raise Discrepancy` on any invoice row (`INV-2026-006`).
- **Expected Result:** Opens a discrepancy modal/form requiring discrepancy reason/notes, persists the request, updates UI/notifications, and logs an audit entry.
- **Actual Result:** Only pops a toast (`"Discrepancy enquiry logged for INV-2026-006 (Demo). Accounts desk notified."`) with no form, no input captured, and no state or backend persistence (`frontend/src/pages/fees/FeesPage.jsx`).
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-fake-discrepancy.png`

### Failure 4 — Fake Document "Download" Button (`#151`)
- **Severity:** **High**
- **Steps to Reproduce:**
  1. Log in as Student (or Hostel Admin).
  2. Navigate to `Documents` (`/app/documents`).
  3. Click `Download` on `aarav_sharma_consent_signed.pdf`.
- **Expected Result:** Downloads the actual document file via secure authenticated endpoint / blob response.
- **Actual Result:** Fires a fake toast (`"Short-lived signed download link generated for aarav_sharma_consent_signed.pdf (Demo)."`) without triggering any browser file download (`frontend/src/pages/students/DocumentsPage.jsx`).
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-fake-doc-download.png`

### Failure 5 — `Bed Allotment Overview` Donut Chart Renders Blank on `360px` Mobile (`#192`)
- **Severity:** **High**
- **Steps to Reproduce:**
  1. Set viewport to `360×800`.
  2. Log in as Hostel Admin and wait for `/app/dashboard` to finish loading.
  3. Scroll to `Bed Allotment Overview`.
- **Expected Result:** Recharts donut chart renders visible colored bed-status arcs (`Occupied`, `Available`, `Reserved`, `Under Maintenance`).
- **Actual Result:** The chart container displays an empty blank white rectangle (`svgs=2, paths=[0,3]` — `0` `<path>` elements inside the donut SVG), while the `Open Complaints by Priority` bar chart renders normally right below it.
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\mobile-360-_app_dashboard.png`

### Failure 6 — DPDP Minor Activation Block Leaves Confirm Modal Stuck Open (`#140`)
- **Severity:** **Medium**
- **Steps to Reproduce:**
  1. As Hostel Admin on `/app/admissions`, create and approve a minor applicant without recording guardian consent (`ADM-2026-905`).
  2. Click `Activate` on the row -> click `Confirm Activation` in the confirmation modal.
- **Expected Result:** Activation is blocked with clear DPDP consent feedback inline inside the modal or the confirmation modal closes so the user can proceed to click `Record Consent`.
- **Actual Result:** The red DPDP error toast appears at bottom-right, **but the `Activate Student Account` modal remains open** in the center of the screen blocking interaction until `Cancel` is clicked.
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-minor-consent-modal-stuck.png`

### Failure 7 — Data Tables Lack Column Sorting (`#135`)
- **Severity:** **Medium**
- **Steps to Reproduce:**
  1. Log in as Hostel Admin -> open `Students` (`/app/students`), `Admissions`, `Fees`, or `Audit Logs`.
  2. Attempt to sort any table by clicking column headers (`ADMISSION NO`, `STUDENT`, `STATUS`).
- **Expected Result:** Sortable headers (`aria-sort` / clickable sort triggers) allow ascending/descending sorting per PRD QA expectations.
- **Actual Result:** `ResponsiveTable.jsx` renders static plain `<th>` text with zero sort controls (`sortHeaders = 0`).
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-no-table-sort.png`

### Failure 8 — Native HTML5 Email Popup Blocks Custom React Form Validation (`#184`)
- **Severity:** **Low**
- **Steps to Reproduce:**
  1. Open `Admissions & Onboarding` -> `+ New Admission`.
  2. Enter `123` for `Student Phone`, `123` for `Guardian Phone`, and `bad-email` for `Student Email`.
  3. Click `Save Admission`.
- **Expected Result:** Inline `.form-error` validation messages appear simultaneously for all invalid fields (`Student Email`, `Student Phone`, `Guardian Phone`).
- **Actual Result:** Browser native HTML5 `<input type="email">` tooltip (`Please include an '@' in the email address`) intercepts submission before React `onSubmit` runs, hiding custom `.form-error` phone errors until email syntax is corrected.
- **Screenshot:** `C:\Users\USER\.gemini\antigravity\brain\097fe9cb-e51c-4af4-94fc-edfc524d67bd\scratch\qa-runner\screenshots\fail-html5-email-suppress.png`

---

## 6. Visual & UX Polish Issues Observed in Screenshots

1. **Mobile `360px` Topbar Search Input Clipped (`mobile-360-extra-check.png`):** Between the hamburger icon and `2026-27` Academic Year selector, the Quick Search placeholder truncates to `"Quick"` and touches the left edge of the year `<select>`.
2. **Toast Stack Overlapping Primary Controls (`smart-gate-1366.png`, `fail-fake-discrepancy.png`):** When multiple actions run in succession, bottom-right toasts stack vertically (`6`–`7` deep) and obscure right-side buttons such as `STUDENT EXIT` on Smart Gate and table `Actions` buttons.
3. **Login Quick-Demo Button Overflow (`fail-refresh-logout.png`):** On `/login`, the `Super Admin / Owner` demo row text `Vikram Deshmukh (super@hms.demo)` touches the right pill border.
4. **Duplicate Sidebar Destinations (`#74`, `#85`, `#94`):** For Accountant (`Dashboard` and `Fees`), Maintenance (`Dashboard` and `Complaints`), and Security Guard (`Dashboard` and `QR Gate Scanner`), two sidebar entries route to the exact same page URL.
5. **Known Static Code Bugs Awaiting Live Backend Test (`#198`):** Once MongoDB is connected, verify and fix existing code-level integration defects already identified in `docs/AUDIT_REPORT.md` (`DocumentsPage.jsx` bypassing `api`, `AllocationsPage.jsx` `a.studentId === s.id`, `ComplaintsPage.jsx` `STU-1` fallback & `detailModal.id`, `LeavePage.jsx` `leaveId` vs `_mongoId`, `WardenDashboard.jsx` hardcoded `"Block A (Boys)"`, and `backend` `CastError` 500s on invalid ObjectIds).

---

## 7. Production Readiness Decision

**Status: NOT READY**

1. **Core Functionality in Mock Mode:** Happy-path mock workflows for Admissions, Allocations, Check-Out, Fees/Receipts, Leave approvals, Complaints lifecycle, Notices, PDF Student ID Card, and Smart Gate QR `ACCESS GRANTED` / `ACCESS DENIED` execute cleanly with `0` console/page errors.
2. **Why Not Ready:**
   - Persistent database (`MongoDB`) and live Express API integration are offline/unverified in runtime (`VITE_USE_MOCKS` mode only).
   - Refreshing (`F5`) logs every user out and loses all in-memory data/form drafts (`#132`, `#186`).
   - Fake toast-only buttons exist in Fees (`Raise Discrepancy`, `#150`) and Documents (`Download`, `#151`).
   - Mobile `360px` dashboard donut chart renders blank (`#192`).
   - Major PRD v2.1 Release 1.0 school-hostel safety features (`Safeguarding Officer`, `Night Roll Call`, `Assisted Mode`, `Authorized Pickup Handover`, `Bulk Import`, `Deposit Ledger`, `Bed Waitlist`, `First-Login Activation & MFA`, `Consent Withdrawal`) are not built yet (`#201`–`#208`).

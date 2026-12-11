# Hostel Management System (HMS)
## Product Requirements Document

| Item | Value |
|---|---|
| Version | 2.1 (revised from 2.0) |
| Date | 10 December 2026 |
| Project type | Full-stack web application |
| Stack | MongoDB, Express.js, React.js, Node.js (MERN) |
| Strategy | Frontend first, backend second |
| Status | Draft for hostel review |

**Working assumption:** this is a school hostel in India, so many residents are under 18. For a college hostel, see section 13.3.

Values marked **(proposed)** are suggested defaults. The hostel must confirm them before launch.

---

## 1. Summary

HMS is a role-based, responsive web application that runs hostel operations in one place: admissions, guardian consent, authorized pickups, rooms/beds and waitlists, fees and security deposits, mess, leave (including vacation and emergency paths), night roll call and gate movement, complaints, visitors, notices, documents, emergency medical summaries and full health records, safety incidents and inventory.

**Vision:** a reliable, secure and easy platform where students, guardians and staff manage hostel life together, including assisted workflows for younger students without personal phones.

### 1.1 Goals
- Digitize admission, onboarding, consent, account activation, allocation, check-in and check-out.
- Prevent bed allocation conflicts and manage waitlists transparently.
- Make dues, security deposits, mess rebates, payments and receipts traceable.
- Give every complaint an owner, a status and a history, including warden-assisted submissions.
- Make leave, authorized pickups, night roll call and gate movement of students accountable, with guardian involvement for minors.
- Enable immediate reporting of safety/ragging incidents and access to emergency medical summaries.
- Publish notices and emergency information quickly.
- Protect personal, financial and health data.

### 1.2 Success measures (proposed)

| Measure | Target |
|---|---|
| Active students with complete profiles & verified consent | 95% |
| Double-allocated beds | 0 |
| Complaints with owner within 24 hours | 95% |
| Median complaint resolution (non-emergency) | 72 hours or less |
| Payments reconciled with a receipt | 100% |
| Leave requests decided within 24 hours | 90% |
| Night roll calls completed on schedule | 99% |
| Urgent notices acknowledged within 24 hours | 80% |

## 2. Problem Statement

Paper registers, spreadsheets, calls and chat groups cause: unclear bed availability, unverified handovers, disputed fee and deposit records, lost receipts, forgotten complaints, missed mess updates, untracked leave, inconsistent visitor entries, late discovery of absent students and unreliable management reports.

## 3. Scope

### 3.1 Included
Authentication, account provisioning and permissions; student, guardian and authorized pickup records; verifiable guardian consent lifecycle; hostel, building, floor, room, bed and waiting list management; admission, bulk Excel/CSV import, allocation, transfer, check-in and check-out; fees, receipts, mess rebates and security deposit ledger; mess; leave, vacation/bulk leave and outpass; night roll call, attendance and gate logs; complaints and maintenance; assisted mode for students without phones; visitors; notices and events; documents; emergency medical info and full health records; safety/ragging incidents; inventory; staff management; configurable settings; reports; audit logs; help and emergency information.

### 3.2 Not included
Native mobile apps, biometric hardware, smart locks and IoT, face recognition, GPS tracking, full accounting/ERP, payroll, food ordering, AI surveillance or disciplinary scoring, automated medical or legal decisions.

## 4. Users and Roles

| Role | Main responsibilities | Must not |
|---|---|---|
| Super Admin / Owner | Branches, admins, policies, system settings, audit review | Get automatic access to full health records, confidential safeguarding cases, or private documents without permission |
| Hostel Admin | Admissions, bulk imports, rooms, allocation, waitlists, notices, staff, reports, operational settings | Change audit logs |
| Warden | Assigned block: students, night roll call, assisted submissions, leave, authorized pickup checks, complaints, basic incidents | See other blocks or finance without permission |
| Safeguarding Officer | Confidential safety/ragging/harassment/POCSO incident triage, missing-student & emergency leave override sign-off, legal escalation | Edit fee invoices/receipts or alter audit logs |
| Accountant | Invoices, offline payments, reconciliation, receipts, refunds, deposit ledger, mess rebates, dues | Change allocation or approve leave |
| Mess Manager | Menu, meal timings, meal attendance, mess feedback, allergy flags | See unrelated student data |
| Maintenance Staff | Assigned tickets, work notes, completion evidence | See more student data than the task needs |
| Security / Gate Staff | Visitor and student entry/exit, approved leave & authorized pickup handover check | See fees, health records or private documents |
| Medical Staff / Nurse | Full health records, infirmary visits, health camps | See fee records |
| Student | Own profile, room, fees, leave, complaints, mess, notices, emergency info | Edit payment status, approvals or others' data |
| Parent / Guardian | Consent, leave approval, authorized pickup list, own ward's dues, receipts, notices | See any other student |

One person may hold more than one role (for example, a senior Warden or Principal may also be designated Safeguarding Officer). Permissions are checked on the server for both role and ownership/scope.

### 4.1 Permission matrix
**F** = full, **S** = own or assigned scope, **R** = read within scope, **–** = none.

| Module | Super | Admin | Warden | Safeguard | Accts | Mess | Maint | Gate | Medical | Student | Guardian |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Student profiles | F | F | R | R (case) | R | – | – | R (ID, photo) | R | S | S |
| Consents | R | F | R | R | – | – | – | – | – | R | S |
| Authorized pickups | R | F | R (check) | R | – | – | – | R (check) | – | R | S |
| Rooms, beds & waitlist | F | F | R | – | R | – | – | – | – | R | R |
| Bulk import | F | F | – | – | S (fees) | – | – | – | – | – | – |
| Fees, deposits & rebates | R | F | – | – | F | – | – | – | – | S | S |
| Leave & vacation | R | F | S (assist/approve) | S (override) | – | – | – | R (exit/return) | – | S | S (approve) |
| Night roll call | R | F | S | R (alerts) | – | – | – | – | – | – | – |
| Attendance and gate | R | F | S | – | – | R (meals) | – | S | – | R | R |
| Mess menu & feedback | R | F | R | – | – | F | – | – | – | S (feedback) | R |
| Complaints | R | F | S (assist) | – | – | S (mess) | S | – | – | S | R |
| Visitors | R | F | S | – | – | – | – | S | – | S | R |
| Emergency medical info | – | R (emergency) | R (emergency) | R (case) | – | R (allergies) | – | – | F | R | R |
| Full health records | – | – | – | – | – | – | – | – | F | R | R |
| Incidents & safety | R (non-confidential) | S | S (assist/report) | F | – | – | – | S (report) | S (report) | S (report) | – |
| Notices & events | F | F | S | S | R | R | R | R | R | R | R |
| Documents | R | F | R (admissions) | S (case) | R (receipts) | – | – | – | S (medical) | S | S |
| Inventory | R | F | S | – | – | S | R | – | S | – | – |
| Reports | R | F | S | S (safety) | S (finance) | S (mess) | – | – | S (medical) | – | – |
| Settings | F | S (ops) | – | – | S (fee rules) | – | – | – | – | – | – |
| Audit logs | R | R | – | R (safety) | – | – | – | – | – | – | – |

## 5. Functional Requirements

### 5.1 Authentication, account provisioning and security
- Login with email, phone or student/admission ID plus password; logout; role-based landing page.
- **No open self-registration:** accounts for students, guardians and staff are created by Hostel Admin or Super Admin (individually during admission/staff onboarding or via bulk import).
- **First-login activation flow:**
  1. Admin triggers account invite (single or batch); system creates an inactive/pending-activation user and generates a single-use invite token valid for **24 hours (proposed)** (or temporary one-time passcode delivered via printed slip/SMS/email).
  2. User opens the activation link, verifies identity (admission ID / phone / date of birth), sets a password, confirms contact details and acknowledges the Privacy & Terms notice.
  3. Super Admin, Hostel Admin and Accountant must complete MFA setup before production use.
  4. For younger students without personal phones or emails, login credentials are optional; their operations can be managed via **Assisted Mode** (section 5.20) and their guardian.
- Password reset with a single-use token that expires in **15 minutes (proposed)**.
- Hash passwords with **Argon2id** (minimum 19 MiB memory, 2 iterations, parallelism 1). Use bcrypt only if Argon2id is unavailable (cost 10 or more, 72-byte input limit).
- Server-side sessions or short-lived tokens with rotation, delivered in `HttpOnly`, `Secure`, `SameSite` cookies, with CSRF protection. No auth tokens in `localStorage`.
- Rate limiting and generic error messages on login, activation and reset.
- Deactivating an account ends its active sessions immediately.

### 5.2 Dashboards
**Student:** room and bed, dues and deposit balance, next due date, latest receipt, leave status, open complaints, notices, emergency medical summary, emergency contacts, quick actions.

**Admin:** active students, **bed** occupancy (not only room occupancy), vacant and maintenance beds, bed waiting list count, overdue dues, pending leave, open complaints by priority, night roll call status & unaccounted alerts, open safety incidents, recent activity, upcoming events.

**Warden:** pending leave, night roll call status & missing/late students, open and overdue complaints, assisted-submission shortcut, incidents in assigned block.

**Safeguarding Officer:** confidential & open incidents, missing-student alerts, emergency leave overrides awaiting sign-off.

Rules:
- Every number links to the filtered list behind it.
- Every number shows its period or "as of" time.
- Trend colour shows good or bad, not up or down (fewer complaints is good, so green). Always pair colour with an arrow and text.
- Hide widgets for modules that are not yet released. Never show invented data.

### 5.3 Admission, student, guardian and authorized pickup records
- Fields: admission number, name, date of birth, gender/room category where necessary, contact, address, guardian(s) and relationship, emergency contact, class/course, academic year, admission date, status, optional photo.
- Statuses: Draft, Submitted, Correction Requested, Approved, Rejected, Active, Checked Out.
- Admin can add, review, approve, reject or request correction, verify documents, activate and deactivate.
- **Verifiable Guardian Consent (Release 1.0, before Guardian Portal):**
  - For any student under 18, activation is blocked until verifiable guardian consent is recorded.
  - **Collection:** Signed physical consent form collected at admission/check-in (or emailed scan), paired with guardian identity verification (phone confirmation + guardian ID check).
  - **Verification:** Admin records verification method (`signed_form`, `phone_plus_form`, `email_otp`), verifier name/ID, timestamp, consent purpose/version and uploads the signed scan to private document storage.
  - **Storage:** Immutable consent record linked to student, guardian and document ID with retention date.
  - **Withdrawal:** Guardian submits a written/email/in-person withdrawal request to the Hostel Office or Data Grievance Officer. Admin verifies guardian identity, logs withdrawal reason and timestamp, updates consent status to `Withdrawn`, triggers mandatory review/check-out for the minor resident (since processing cannot continue without consent) and records an audit entry.
- **Authorized Pickup Persons (mandatory for minors):**
  - Guardian registers up to **5 (proposed)** authorized pickup persons at admission (or updates via verified guardian request): full name, relationship, phone, photo, masked government ID type/last 4 digits, active/revoked status.
  - At leave exit or student pickup, Warden/Gate Staff must select the pickup person from the guardian-approved list and confirm **photo + physical ID check**.
  - **Hard block:** System blocks handover to anyone not on the active guardian-approved list (unless an approved Emergency Override is logged). Every handover is logged with student ID, pickup person ID, verifier ID, ID-check flag and timestamp.
- Block duplicate admission numbers. Validate phone, email, file type and size.
- **Academic year:** selectable across the app. Year rollover promotes, renews or checks out students without losing history.

### 5.4 Hostel, room, bed and waiting list management
- Hierarchy: Hostel → Building → Floor → Room → Bed.
- Room: code, type, capacity, gender/category restriction, facilities, fee plan, notes.
- Bed status: Available, Reserved, Occupied, Under Maintenance, Inactive.
- Room status (Vacant, Partially Occupied, Full, Under Maintenance, Inactive) is **calculated** from its beds, not typed by hand.
- **Bed Waiting List:** When no eligible bed is available, Approved students can be added to a category-scoped waiting list ordered by priority/admission date **(proposed)**. When a bed becomes `Available` (via check-out or new room), Admin is notified and can allocate directly from the waitlist.
- Search and filter by building, floor, type and status. View allocation history.

### 5.5 Allocation, transfer, check-in and check-out
1. Admin selects an approved student (or picks next eligible student from the Bed Waiting List).
2. System lists eligible beds (status `Available`, matching category, capacity).
3. Admin selects bed and start date.
4. Server validates consent, uniqueness and eligibility, and creates the allocation in one database transaction.
5. Student and guardian are notified.

- **Transfer:** request with reason → warden/admin review → old allocation closes and new one opens in the same transaction. Rejection needs a reason.
- **Check-in:** identity, documents, verifiable consent, emergency medical summary, authorized pickups, fee/deposit rule, key and property handover, room condition checklist.
- **Check-out:** request → dues and property check → room inspection → damage notes → security deposit ledger settlement/refund → close allocation → free the bed (notifying waitlist). History is kept.

### 5.6 Fees, invoices, payments, receipts and security deposit ledger
- Categories: admission, hostel, deposit, mess, utilities, laundry, fines where policy permits, other.
- **Invoice status:** Draft, Issued, Partially Paid, Paid, Overdue, Cancelled.
- **Payment status:** Initiated, Under Verification, Successful, Failed, Reversed.
- **Refund status:** Requested, Approved, Processed, Rejected.
- Support part payments, instalments, concessions/scholarships, mess rebate credits and late-fee rules.
- **Security Deposit Ledger:** Track each student's refundable security deposit separately from recurring fee invoices:
  - Entries: `Deposit Collected` (linked to receipt), `Damage / Arrears Deduction` (requires inspection/invoice reference and Admin/Accountant approval), `Refund Processed` (mode, reference, date, approver).
  - Net refundable deposit balance is computed from immutable ledger entries; never overwrite historical entries.
- Receipts have a unique sequential number and are never edited or deleted; corrections use a reversal or adjustment with reason and approver.
- Store money as integer paise.
- Online gateway (for example Razorpay) comes later: verify signed webhooks on the server, use idempotency keys, never trust a frontend success message.
- Never store card numbers, CVV, UPI PIN or banking passwords.
- Students and guardians can view, download and raise a discrepancy.

### 5.7 Mess, food and optional leave rebate
- Daily/weekly menu, timings, changes, closures and holidays.
- Feedback and complaints on quality and hygiene; recurring-issue report.
- **Meal attendance (Release 1.1):** staff mark present per meal (QR later). Any "mess attendance %" must use this data, with eligible students (not on approved leave) as the base.
- **Optional Mess Rebate (configurable in Settings):**
  - Disabled or enabled per hostel policy. When enabled, students on approved leave for at least **3 consecutive full days (proposed)** qualify for a daily mess rebate at the configured per-day rate **(proposed)**.
  - Rebate days are calculated strictly from recorded `Exited` to `Returned` timestamps (capped by approved leave dates) and posted as an approved credit/adjustment on the student's next fee invoice or fee ledger by the Accountant.
- Show allergy flags to the mess manager, not full health records.

### 5.8 Complaints and maintenance
- **Complaint:** raised by a student (or by a Warden in **Assisted Mode** for students without phones). **Maintenance request:** work item raised by staff or created from a complaint. **Planned maintenance:** scheduled work such as generator or RO service.
- Categories: water, electricity, Wi-Fi, washroom, cleaning, furniture, fan/AC, plumbing, pest control, mess, security, other.
- Student (or assisting Warden): category, title, description, location, optional photo → ticket number → track → confirm or reopen. Record `submittedBy`, `submittedFor` and `submissionChannel`.

| From | Allowed next status |
|---|---|
| Submitted | Under Review |
| Under Review | Assigned, Closed (invalid or duplicate, reason required) |
| Assigned | In Progress |
| In Progress | Waiting for Student, Resolved |
| Waiting for Student | In Progress, Closed |
| Resolved | Closed, Reopened |
| Reopened | Assigned |

- Reopen window: 3 days; auto-close after that **(proposed)**.

| Priority | First response | Target resolution **(proposed)** |
|---|---|---|
| Emergency | 15 minutes | Same day |
| High | 4 hours | 24 hours |
| Medium | 24 hours | 72 hours |
| Low | 48 hours | 7 days |

- Overdue tickets escalate. Internal notes are hidden from students. Emergency tickets show phone contacts; a ticket never replaces a call.

### 5.9 Leave, vacation leave, emergency path and outpass
- Fields: type (`Day Out`, `Overnight`, `Home Visit`, `Vacation`, `Emergency`), from, expected return, destination, reason, accompanying / authorized pickup person, `submittedBy`, `submittedFor`, `submissionChannel` (`self` or `assisted`).
- **Leave status transition table:**

| From | Allowed next status | Condition / Actor |
|---|---|---|
| Draft | Submitted, Cancelled | Student or assisting Warden |
| Submitted | Guardian Pending, Warden Pending, More Information Needed, Cancelled | Minor → Guardian Pending; 18+ → Warden Pending |
| More Information Needed | Submitted, Cancelled | Student or assisting Warden updates details |
| Guardian Pending | Warden Pending, Emergency Override Pending, Rejected, Cancelled | Guardian/phone confirm → Warden Pending; unreachable in emergency → Emergency Override Pending |
| Emergency Override Pending | Approved, Rejected | Requires dual sign-off (Warden + Hostel Admin or Safeguarding Officer) |
| Warden Pending | Approved, Rejected, More Information Needed, Cancelled | Warden/Admin; rejection requires reason |
| Approved | Exited, Cancelled, Expired | Exited requires authorized pickup & ID check for minors; Expired if not exited within grace window **(proposed)** |
| Exited | Returned, Overdue | Overdue auto-flagged if past `expectedReturn` + grace **(proposed)** |
| Overdue | Returned | Late return recorded with reason |

- For minors, guardian approval is required before warden approval. In Release 1.0 the warden confirms by phone (or verified signed/email request) and records the time, number called and result. One-time link/OTP/portal approval starts in Release 1.1 / SMS integration.
- **Emergency Leave Path (Guardian Unreachable):**
  - Triggered only for documented medical or urgent family emergencies when the guardian cannot be reached after **at least 2 call attempts over 15 minutes (proposed)**.
  - Warden logs call timestamps, numbers dialed, secondary emergency contact attempt and emergency reason, then requests **Emergency Override**.
  - Approval requires **dual sign-off** (Warden + Hostel Admin or Safeguarding Officer **(proposed)**).
  - Student may only depart with an **authorized pickup person** (with ID check) or accompanied by **hostel/medical staff** (e.g., to hospital). High-priority alerts remain active until guardian acknowledgement is logged.
- **Vacation / Bulk Leave:**
  - Admin or Warden can define a scheduled vacation period (e.g., term break) and create/batch-process `Vacation` leave requests for a selected block, class or student group, while still enforcing per-student guardian confirmation, authorized pickup verification and individual exit/return timestamps.
- Reject past or invalid dates unless an authorized emergency exception is recorded.
- Approval does not mean the student has left. Exit and return are recorded separately.
- A student not back by the expected time is flagged `Overdue` and the warden, safeguarding officer and guardian are alerted.

### 5.10 Night roll call, attendance and gate movement
- **Night Roll Call (Release 1.0):**
  - Conducted nightly by the Warden per building/floor (default **9:30 PM IST (proposed)**).
  - Each active resident is marked: `Present`, `On Approved Leave`, `Sick Bay / Infirmary`, or `Unaccounted / Missing`.
  - **Missing-Student Alert:** Saving a roll call with any `Unaccounted / Missing` student immediately triggers a critical alert to Warden, Hostel Admin and Safeguarding Officer, starts a **15-minute (proposed)** escalation timer, and requires documented follow-up (room/campus check, guardian phone call, police alert if unresolved).
- **Daily Attendance & Gate Movement (Release 1.1):**
  - Modes: staff roll call, gate entry/exit log; QR later.
  - Record student, event, time, staff/device, authorized pickup person (if minor exit) and source.
- Corrections need a reason and create an audit entry.
- **No GPS or face recognition.**

### 5.11 Visitor management
- Pre-registration, approval, ID check, entry, exit, search.
- For minors, only guardian-approved visitors (or authorized pickup persons) may meet the student.
- **Restricted visitor list** (shown as "Blacklisted" on the reference screen): reason, approving admin, review date; visible only to authorized staff.
- Collect minimum data; never show visitor phone numbers to unrelated students.

### 5.12 Notices, events and reminders
- Notice types: general, fee, mess, maintenance, holiday, rules, emergency, event.
- Target hostel, building, floor, role or group; schedule, expire, pin, attach, acknowledge.
- **Events (Release 1.1):** title, date, time, venue, audience, reminder (committee meetings, fire drills, room inspections, health camps, awareness sessions).

### 5.13 Documents
- Identity proof, admission form, student ID, signed guardian consent, authorized pickup ID proof, agreement, receipts, checklists.
- Private storage, short-lived download links, type and size limits (PDF/JPG/PNG, max **5 MB (proposed)**), malware scan where available.
- Record uploader, date, verification status, reviewer and retention date.
- Do not store a full Aadhaar number unless there is a confirmed legal basis; mask identity numbers.

### 5.14 Emergency medical summary and full health records
- **Emergency Medical Info (Release 1.0):**
  - Critical allergies (food/drug), known emergency conditions (asthma, diabetes, epilepsy, etc.), blood group (optional) and emergency doctor/guardian contact.
  - Collected only with guardian consent for minors.
  - Wardens and Hostel Admin see only this read-only **Emergency Medical Summary** during emergencies or roll call; every view is logged.
- **Full Health Records (Release 1.2):**
  - Infirmary visits, medicines given, detailed clinical notes, health camps.
  - Encrypted sensitive fields; restricted to Medical Staff / Nurse (plus Student/Guardian read within scope). Wardens and Admins cannot view full clinical details; Mess Manager sees allergy flags only.

### 5.15 Incidents and student safety (Release 1.0 basic reporting)
- Types: injury, illness, ragging or bullying, harassment, theft, property damage, missing student, fire, rule violation.
- Fields: time, place, people involved, description, evidence, immediate actions, guardian informed, status, `submittedBy`, `submittedFor` (supports **Assisted Mode**), `confidential` flag.
- **Confidential reporting & Safeguarding Officer workflow:** Students (or assisting staff) may mark a safety/ragging/harassment concern as confidential. Confidential reports are visible **only** to the **Safeguarding Officer** (and explicitly assigned case handlers), never to general staff or other residents.
- Legal escalation: The Safeguarding Officer manages legal escalation. Suspected sexual offences against a child must be reported immediately to the police or Special Juvenile Police Unit (SJPU) as required by the **POCSO Act**; the app must never delay or replace this statutory duty.

### 5.16 Inventory
- Items (beds, mattresses, fans, cupboards, kitchen and cleaning stock), quantity, location, condition.
- Issue and return to students or rooms, low-stock alerts, link to maintenance and check-out damage deductions in the security deposit ledger.

### 5.17 Staff management
- Staff profile, role (including Safeguarding Officer designation), assigned buildings, duty shifts, active status, handover on deactivation (immediately terminating active sessions). Payroll is excluded.

### 5.18 Notifications, help and emergency
- In-app notifications for notices, invoices, payments, leave, emergency overrides, complaints, allocation, waitlist offers, night roll call missing-student alerts, visitors and overdue returns.
- SMS/WhatsApp/email later. Until then, urgent guardian alerts are made by phone by staff and logged.
- Always-visible emergency page: hostel, warden, safeguarding officer, medical, security, Childline (1098) and police/ambulance (112) numbers, fire and evacuation instructions.
- The app does not dispatch emergency services.
- Help: rules, FAQs, office contacts, support request form.

### 5.19 Reports
- Students, occupancy & waitlist, admissions/check-outs, collections, dues, security deposit ledger, mess rebates, complaints, resolution time, leave, night roll call/attendance, visitors, mess, incidents (restricted to Safeguarding Officer / authorized scope), inventory.
- Date and building filters; CSV/PDF for authorized users; show generation time and filters.
- Escape spreadsheet formulas (`=`, `+`, `-`, `@`, tab, CR) in CSV exports; log every export.

### 5.20 Assisted Mode & Bulk Import (Release 1.0)
- **Assisted Mode (for students without personal phones):**
  - Wardens can submit **Leave requests**, **Complaints**, and **Safety Concerns / Incidents** on behalf of a student in their assigned block.
  - UI requires selecting the student and logs `submittedBy` (Warden), `submittedFor` (Student), `submissionChannel: 'assisted'` and timestamp; student and guardian records display that the entry was submitted by the Warden on the student's behalf.
- **Bulk Import from Excel / CSV (`.xlsx` / `.csv`):**
  - Supported entities in Release 1.0: **Students (with Guardians & Consent metadata)**, **Rooms & Beds**, and **Opening Fee Balances / Deposit Balances**.
  - Flow: Download template → Upload file → **Dry-run Preview** (summary of valid vs invalid rows) → **Validation & Duplicate Checks** (duplicate admission numbers, duplicate room/bed codes, invalid phone/email/DOB, invalid amounts, minor guardian missing) → Confirm Import → Downloadable **Error Report CSV** (formula-escaped) for failed rows + audit log entry.

### 5.21 System Settings & Configurable Rules
All configurable rules are managed in the Settings module and every change writes an immutable audit log (before/after, actor, timestamp).

| Rule / Setting | Default **(proposed)** | Who can edit |
|---|---|---|
| Hostel branches, academic years & rollover status | Active year `2026-27` | Super Admin, Hostel Admin |
| Minor age threshold | 18 years (fixed by Indian law — read-only) | System / Legal (locked) |
| First-login invite expiry | 24 hours | Super Admin |
| Password reset token expiry | 15 minutes | Super Admin |
| MFA enforcement roles | Super Admin, Hostel Admin, Accountant | Super Admin |
| Complaint priority SLAs & reopen auto-close window | Emergency 15m/same day; 3-day reopen | Super Admin, Hostel Admin |
| Night roll call scheduled time & escalation delay | 9:30 PM IST; 15-min missing escalation | Super Admin, Hostel Admin |
| Day-out curfew / return cut-off time | 7:00 PM IST | Super Admin, Hostel Admin |
| Overdue leave alert grace period | 15 minutes past expected return | Super Admin, Hostel Admin |
| Max authorized pickup persons per minor | 5 persons | Super Admin, Hostel Admin |
| Emergency unreachable-guardian override policy | Min 2 call attempts / 15 min + dual sign-off | Super Admin, Safeguarding Officer |
| Mess leave rebate enabled, min consecutive days & daily rate | Disabled by default; 3+ full days; ₹100/day | Super Admin, Hostel Admin, Accountant |
| Default security deposit & late-fee rules | ₹10,000 deposit; late fee configurable | Super Admin, Accountant |
| Bed waitlist ordering rule | FIFO by approval date (or distance priority) | Super Admin, Hostel Admin |
| Bulk import mode | Strict batch (all valid or skip invalid w/ error CSV) | Super Admin, Hostel Admin |
| Data retention periods | Per Section 13.2 | Super Admin |
| Safeguarding Officer & Data Grievance Officer contacts | Named staff contact & email | Super Admin |

## 6. Pages and Navigation

| Portal | Pages |
|---|---|
| Public / Auth | Landing, About, Facilities, Rules, Contact, Login, First-Login Activation, Forgot password, Reset password, Privacy, Terms |
| Student | Dashboard, Profile, Room, Transfer request, Fees & Deposit Ledger, Receipts, Mess (1.1), Complaints, Leave, Night Roll Call status, Authorized Pickups (read), Notices, Events (1.1), Documents, Report a concern / Incident, Emergency Medical Summary, Notifications, Help, Emergency, Settings |
| Guardian (1.1 full portal; 1.0 consent/leave via office) | Dashboard, Ward profile, Consents, Authorized Pickups, Leave approvals, Fees, Deposit Ledger & receipts, Notices, Contacts |
| Admin | Dashboard, Students, Admissions & Consents, Bulk Import, Hostel structure, Rooms/beds & Waitlist, Allocations, Check-in/out, Fee structures, Invoices/payments/rebates, Security Deposit Ledger, Mess (1.1), Complaints, Maintenance, Leave & Vacation Leave, Night Roll Call, Attendance/gate (1.1), Visitors (1.1), Notices, Events (1.1), Staff/roles & Account Invites, Documents, Emergency Medical Summary, Health (1.2 medical only), Incidents (non-confidential), Inventory (1.2), Reports, Audit logs, Settings |
| Warden | Dashboard, Students, Assisted Submission (Leave/Complaint/Concern), Night Roll Call, Leave & Emergency Override, Authorized Pickup Handover Check, Complaints, Emergency Medical Summary, Incidents, Notices, Emergency |
| Safeguarding Officer | Safeguarding Dashboard, Confidential & Safety Incidents, Missing-Student Alerts, Emergency Leave Override Sign-Off, Legal/POCSO Escalation Log, Emergency |
| Accountant | Overview, Invoices, Verification, Receipts, Refunds, Security Deposit Ledger, Mess Rebates, Outstanding, Fee Reports |
| Mess (1.1) | Menu, Meal attendance, Allergy flags, Feedback |
| Maintenance | Assigned tickets, Detail, Updates, Evidence |
| Security (1.1) | Visitor desk, Approved leave & Authorized Pickup desk, Student exit/return, Emergency |
| Medical (1.2; 1.0 summary) | Emergency Medical Summaries (1.0), Full Health Records (1.2), Infirmary visits (1.2), Camps (1.2) |

## 7. UI/UX Requirements
- Clean SaaS-style dashboard: deep navy/indigo primary, teal/blue accent, off-white background, white cards, Inter or Manrope.
- Desktop: collapsible sidebar and top bar with search, academic year, notifications and profile.
- Mobile: drawer or bottom navigation, cards instead of wide tables, touch targets of at least 44 px, no horizontal scrolling.
- Group sidebar items (People, Rooms & Waitlist, Daily Operations, Money & Deposits, Safety & Roll Call, Admin & Imports) so it does not become a long flat list.
- Every data page: loading, empty, error, success, validation and disabled states; confirmation for sensitive actions; pagination.
- Accessibility target: WCAG 2.2 AA. Semantic HTML, labels, keyboard use, visible focus, contrast, reduced motion, no colour-only status.
- No dead buttons or placeholder links.
- Use reference screens for ideas only; do not copy another product's branding or exact design.

## 8. Development Strategy

### Phase 1: Frontend only
React, Vite, React Router, one consistent CSS approach, reusable components, one chart library, Lucide icons. Mock data in separate files behind a service layer.

1. Setup, routing, design tokens, shared components.
2. Public, login, first-login activation and password reset screens.
3. **Release 1.0 screens first**, for all roles that release needs; review with real users.
4. Later-release screens when that release is planned.
5. Mock role switching, assisted mode, forms, bulk import preview, filters, tables, dialogs and states.
6. Responsive, accessibility and console checks.
7. Draft `API_CONTRACT.md`, `DATABASE_SCHEMA.md` and `USER_FLOWS.md`.

**Exit gate:** routes and navigation work, forms validate, states exist, no console errors, mobile usable, contract drafted, stakeholders approve. Mock payments and approvals are clearly labelled Demo.

### Phase 2: Backend, after approval of that release
- Node.js 26 LTS (24 LTS also acceptable), Express 5, MongoDB with Mongoose.
- Zod (or Joi) validation, Argon2id, controlled uploads with private object storage, central error handling, structured logs.
- Build order:
  1. Auth, first-login activation, sessions/CSRF and RBAC/scoping permissions
  2. System settings and hostel structure (buildings, floors, rooms, beds)
  3. Students, guardians, verifiable consent lifecycle, authorized pickups and bulk import
  4. Allocation, transfers, check-in/out and bed waiting list
  5. Fees, manual payments, sequential receipts, refunds, mess rebates and security deposit ledger
  6. Complaints, maintenance and assisted mode
  7. Leave (including vacation/bulk leave and emergency unreachable-guardian override) and night roll call + missing-student alerts
  8. Emergency medical summaries and safety/ragging incident reporting + Safeguarding Officer desk
  9. Notices and in-app notifications
  10. Reports (formula-escaped CSV/PDF) and append-only audit logs
- Test each module, then replace mock services with API calls.

Backend must not start before frontend approval. The two stay in separate directories.

## 9. Project Structure
```text
hostel-management-system/
├── frontend/
│   └── src/
│       ├── assets/  components/  layouts/  pages/  routes/
│       ├── services/  mocks/  hooks/  context/  utils/  styles/
│       ├── App.jsx
│       └── main.jsx
├── backend/              # create in Phase 2
│   ├── src/
│   │   └── config/  controllers/  models/  routes/  middleware/
│   │       services/  validators/  jobs/  utils/
│   ├── tests/
│   └── server.js
├── docs/
│   ├── PRD.md  API_CONTRACT.md  DATABASE_SCHEMA.md
│   └── USER_FLOWS.md  TEST_PLAN.md
├── .gitignore
└── README.md
```
Each app has its own `package.json` and `.env.example`.

## 10. Database Design

| Area | Collections |
|---|---|
| Identity | users, accountInvites, sessions, students, guardians, authorizedPickups, staff, consents |
| Structure | hostels, buildings, floors, rooms, beds, academicYears, bedWaitlist |
| Stay | admissionApplications, allocations, transferRequests, checkInOutRecords |
| Money | feeStructures, invoices, payments, receipts, refunds, depositLedgerEntries, messRebates, counters |
| Daily | complaints, complaintUpdates, maintenanceTasks, leaveApplications, rollCallSessions, rollCallEntries, attendanceLogs, gateEvents, visitors, restrictedVisitors |
| Mess | messMenus, mealAttendance, messFeedback |
| Safety | emergencyMedicalSummaries, healthRecords, infirmaryVisits, incidents |
| Other | bulkImportJobs, systemSettings, inventoryItems, inventoryMovements, notices, events, documents, notifications, auditLogs, supportRequests |

### 10.1 Integrity rules
- Partial unique index on `allocations.bedId` where status is active.
- Partial unique index on `allocations.studentId` where status is active.
- Use transactions for allocation, transfer, check-out, deposit ledger updates and payment posting (needs a replica set; MongoDB Atlas provides one).
- Unique admission number, receipt number, room code per hostel and gateway payment reference.
- Store `submittedBy`, `submittedFor` and `submissionChannel` on assisted records (leave, complaints, incidents).
- Include `hostelId` in scoped records so multiple branches need no redesign.
- Store timestamps in UTC; display in Asia/Kolkata by default. Store date of birth as a date without time.
- Audit logs and deposit ledger entries are append-only: actor, action, record, before/after, time, IP.

## 11. API Plan
Base path: `/api/v1`

| Group | Example endpoints |
|---|---|
| Auth | `POST /auth/login`, `/auth/logout`, `/auth/invites`, `/auth/activate`, `/auth/forgot-password`, `/auth/reset-password`, `GET /auth/me` |
| People | `/students`, `/guardians`, `/staff`, `/consents`, `POST /consents/:id/withdraw`, `/authorized-pickups` |
| Imports | `GET /imports/templates/:type`, `POST /imports/preview`, `POST /imports/commit`, `GET /imports/:id/errors.csv` |
| Structure | `/hostels`, `/buildings`, `/floors`, `/rooms`, `/beds`, `/bed-waitlist` |
| Stay | `/admissions`, `/allocations`, `POST /allocations/:id/transfer`, `POST /allocations/:id/checkout` |
| Fees | `/fee-structures`, `/invoices`, `POST /payments/record`, `/receipts/:id/download`, `/receipts/:id/reverse`, `/refunds`, `/deposits`, `/mess-rebates` |
| Complaints | `/complaints`, `PATCH /complaints/:id/status`, `/maintenance-tasks` |
| Leave | `/leave-applications`, `POST /leave-applications/bulk-vacation`, `PATCH /leave-applications/:id/decision`, `POST /leave-applications/:id/emergency-override`, `POST /leave-applications/:id/handover` |
| Roll Call & Gate | `/roll-calls`, `/roll-calls/:id/entries`, `/attendance` (1.1), `/gate-events` (1.1), `/visitors` (1.1) |
| Mess | `/mess/menus` (1.1), `/mess/feedback` (1.1), `/mess/attendance` (1.1) |
| Safety | `/emergency-medical`, `/incidents`, `/health-records` (1.2) |
| Other | `/notices`, `/events` (1.1), `/documents`, `/notifications`, `/inventory` (1.2), `/dashboard`, `/settings`, `/reports/*`, `/audit-logs`, `/support` |

Each endpoint must define schemas, permissions, validation, pagination and a common error format.

## 12. Security and Reliability
- HTTPS, security headers (Helmet), strict CORS, rate limits.
- Server-side role and ownership checks on every protected endpoint.
- Validation and protection against NoSQL injection, XSS and CSRF.
- Secrets in environment variables or a secrets manager; none in code or logs.
- Safe uploads and private storage; dependency vulnerability checks.
- Safe error messages without stack traces.
- Health-check endpoint, monitoring, log retention, deployment rollback.

### 12.1 Non-functional targets (proposed)

| Area | Target |
|---|---|
| Availability | 99.5% monthly |
| Page load (mid-range phone, 4G) | Largest content under 2.5 s |
| API response | 95% under 500 ms for normal reads |
| Backups | Daily; restore test every quarter |
| Recovery | Lose at most 24 h of data; restore within 4 h |
| Browsers | Current Chrome, Edge, Firefox, Safari |
| Language | English first; Hindi and regional languages later |
| Poor connectivity | Clear retry; no duplicate submission |

## 13. Privacy and Legal
This section is a product checklist, not legal advice. Have a qualified person review it.

### 13.1 Digital Personal Data Protection Act, 2023 and Rules, 2025
- The main duties apply from about **May 2027**. Build them in now.
- Anyone under 18 is a child. Obtain and record **verifiable parental/guardian consent** before processing a child's data.
- The exemption for educational institutions is limited (tracking and behavioural monitoring for education or child safety). Do not treat it as a blanket exemption.
- No targeted advertising to children.
- Give a clear notice of what is collected and why; allow access, correction, erasure requests and consent withdrawal (defined operationally in section 5.3 for Release 1.0).
- Keep a grievance contact and a data-breach response and notification process.

### 13.2 Retention (proposed, confirm with legal)

| Data | Keep for |
|---|---|
| Visitor, roll call and gate logs | 1 year |
| Emergency medical info & health records | Stay plus 1 year |
| Fee, deposit ledger and receipt records | As tax and audit law requires |
| Consents & withdrawal logs | Stay plus 3 years |
| Confidential safeguarding / incident records | As child-protection / legal counsel requires |
| Security and audit logs | At least 1 year |

### 13.3 Anti-ragging
- **College or university hostel:** follow the UGC anti-ragging regulations (2009, as amended): committee and squad contacts, student and parent undertakings (store the reference number), and the helpline 1800-180-5522.
- **School hostel:** follow the school board and state child-protection and anti-bullying rules, with immediate Safeguarding Officer triage and Childline (1098) / police (112) / SJPU escalation where required.

## 14. Testing
- **Frontend:** routes, responsive layout, forms, filters, pagination, modals, role visibility, assisted mode indicators, bulk import preview, UI states, keyboard and screen reader checks.
- **Backend:** business rules, API integration, permissions, validation, indexes, concurrent allocation, duplicate payment, uploads, audit logs.

### 14.1 End-to-end scenarios
1. Admin creates hostel → building → floor → room → bed.
2. Admin invites a new student/staff user; user completes first-login activation and password setup.
3. Student is admitted with offline verifiable guardian consent (signed form + verification); consent withdrawal blocks further minor processing and triggers review.
4. Admin runs Excel/CSV bulk import for students, rooms and opening fee balances, inspects validation preview and downloads error report for invalid rows.
5. Two admins try to allocate one bed at once; only one succeeds; an extra approved student joins the Bed Waiting List and is allocated when a bed frees up.
6. Accountant records a payment and security deposit; student downloads the receipt; check-out settles deposit deductions/refunds in the deposit ledger and frees the bed.
7. Complaint goes from submitted to closed, including a Warden-assisted submission for a student without a phone.
8. Minor applies for leave (or Warden submits via assisted mode); guardian confirms by phone; Warden approves; handover is blocked for an unlisted person and allowed only after photo/ID verification of an authorized pickup person; exit and return are recorded.
9. Emergency leave when guardian is unreachable after documented attempts requires Warden + Admin/Safeguarding dual sign-off and authorized/staff-accompanied departure.
10. Admin schedules vacation bulk leave for a block; qualifying return triggers optional mess rebate calculation.
11. Night roll call marks one student `Unaccounted / Missing` → triggers immediate alert to Warden, Admin and Safeguarding Officer.
12. Student or Warden submits a confidential ragging/safety incident → only the Safeguarding Officer can view confidential details; Warden views only emergency medical summary (allergies/conditions) during emergencies.
13. Notice reaches only the intended group; Settings update creates an audit log entry.
14. A guardian or student cannot open another student's records.

## 15. Deployment
- Environments: local, staging, production, each with separate secrets.
- Frontend: Vercel or Netlify. Backend: Render, Railway or similar. Database: MongoDB Atlas. Files: S3-compatible private storage or equivalent.
- Restrict database network access. No demo accounts or credentials in production.

## 16. Risks

| Risk | Mitigation |
|---|---|
| Double allocation | Unique indexes, transactions and waitlist |
| Wrong fee or deposit status | Server verification, immutable deposit ledger, reconciliation, audit |
| Unverified student pickup / handover | Guardian-approved pickup list + mandatory photo/ID check + hard block |
| Data leak, especially children's data & confidential incidents | Server permissions, Safeguarding Officer isolation, minimum data, logged access |
| Guardian without a smartphone or unreachable in emergency | Offline signed consent + phone confirmation log + dual sign-off emergency path |
| Students without personal phones | Warden Assisted Mode + school-ID / office workflows |
| Weak internet | Light pages, retry, paper fallback at gate |
| Staff keep using registers | Bulk Excel/CSV import, training, pilot in one block |
| Frontend-first mismatch with backend | Contract and schema drafted in Phase 1 |
| Scope too large | Staged releases and approved change requests |

## 17. Releases

| Release | Contents |
|---|---|
| **1.0 (MVP)** | Auth, account invites & first-login activation, roles (incl. Safeguarding Officer); students, guardians, offline verifiable consent & withdrawal; authorized pickup persons & handover checks; admission, document verification & bulk Excel/CSV import; rooms, beds & waiting list; allocation, check-in/out; fees, manual payments, receipts, refunds, optional mess rebate & security deposit ledger; complaints & maintenance; **Assisted Mode** (warden submits leave/complaints/concerns); leave, vacation/bulk leave & emergency unreachable-guardian override; **night roll call & missing-student alerts**; **basic safety/ragging incident reporting & Safeguarding Officer triage**; **emergency medical summary**; notices & in-app notifications; emergency page; configurable **Settings**; admin, warden, safeguarding & student dashboards; basic reports; audit logs; staff management |
| **1.1** | Gate staff screens, daily/meal attendance, visitors, mess menu & meal attendance, events, guardian self-service portal (with OTP/link leave approval) |
| **1.2** | Full health records (infirmary visits, medicines, camps), inventory |
| **Later** | Payment gateway, SMS/WhatsApp/email, QR gate, advanced analytics, multi-branch screens, more languages, meal planning |

## 18. Roadmap
1. Confirm policies, roles, fields and proposed values (section 21).
2. Wireframes and design system.
3. Frontend 1.0, QA and approval.
4. Backend 1.0 and integration.
5. Security review, restore test, pilot in one block.
6. Deployment, training and handover.
7. Repeat for 1.1 and 1.2.

## 19. Acceptance Criteria (per release, for modules in that release)
1. Each role (including Safeguarding Officer isolation) can access only permitted pages and records.
2. A bed or student cannot have two active allocations.
3. Fees, payments, deposit ledger, mess rebates and receipts are consistent and traceable.
4. Complaint and leave status changes follow the defined transition tables with history.
5. Minor accounts cannot be activated without recorded verifiable consent, and consent withdrawal is supported.
6. Minor handovers are blocked for anyone not on the guardian-approved authorized pickup list.
7. Assisted submissions record both `submittedBy` and `submittedFor`; night roll call missing students trigger immediate alerts.
8. Bulk imports validate rows, check duplicates and export formula-safe error reports.
9. Critical pages work on mobile and desktop.
10. Sensitive actions are authorized and audited; critical business rules have automated tests; backups restore cleanly; no open critical or high security issue.

## 20. Product Rules
- Frontend first, with mock data; backend only after approval.
- Never trust frontend role checks or payment success.
- Never expose another student's, pickup person's or visitor's data.
- Never add GPS tracking, face recognition or AI surveillance.
- No fake functionality or dead buttons.
- Keep code modular, readable, documented and tested.
- A feature is complete only when its workflow is implemented and tested.

## 21. Decisions Needed from the Hostel
1. Confirm school hostel age range (Classes VI–XII or different) and hostel branches.
2. Confirm fee cycle, security deposit amount, late-fee policy, refund rules and whether mess leave rebates are enabled (and minimum leave days / daily rate).
3. Confirm leave cut-off times, night roll call time, missing-student escalation delay and emergency override dual sign-off approvers.
4. Confirm max authorized pickup persons per minor and acceptable government ID types for handover verification.
5. Confirm bulk import commit policy (all-or-nothing vs partial commit of valid rows with error CSV).
6. Name the designated **Safeguarding Officer** and **Data Grievance Officer** (and whether one person holds multiple roles).
7. Confirm retention periods (especially for confidential incident/POCSO records and consent withdrawals) and uptime target.

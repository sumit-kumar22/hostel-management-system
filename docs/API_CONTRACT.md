# HMS API Contract (v1) — Phase 2 Blueprint

Base path: `/api/v1`

All protected endpoints require an `HttpOnly`, `Secure`, `SameSite` session cookie (with CSRF token header `X-CSRF-Token` for state-changing requests) and enforce server-side RBAC + ownership/building scoping per PRD Section 4.1.

## Standard Error Format
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message without stack trace",
    "details": []
  }
}
```

## Pagination Query Params
`?page=1&limit=20&search=...&sort=-createdAt`

---

## 1. Auth (`/auth`)
| Method | Endpoint | Roles | Request / Notes |
|---|---|---|---|
| POST | `/auth/login` | Public | `{ identifier, password }` → Sets session cookie; rate-limited; generic error message |
| POST | `/auth/logout` | Authenticated | Destroys server session and clears cookie |
| POST | `/auth/forgot-password` | Public | `{ identifier }` → 15-min single-use token |
| POST | `/auth/reset-password` | Public | `{ token, newPassword }` → Argon2id hash |
| GET | `/auth/me` | Authenticated | Returns current user profile, role, assigned buildings |

## 2. People & Admissions (`/students`, `/admissions`, `/consents`, `/documents`, `/staff`)
- `GET /students` (Super, Admin, Warden[block], Accts[read], Student[self], Guardian[ward])
- `POST /admissions` (Admin, Super) — blocks duplicate `admissionNo`
- `PATCH /admissions/:id/status` (Admin, Super) — enforces DPDP minor consent & verified documents before `Active`
- `POST /consents` (Admin, Super, Guardian[ward]) — records verifiable parental consent for `<18`
- `POST /documents` / `GET /documents/:id/download` — signed short-lived private storage URL, MIME & size validated
- `GET /staff`, `POST /staff`, `PATCH /staff/:id/deactivate` (Super, Admin) — requires `handoverTo`, revokes active sessions

## 3. Structure & Allocations (`/hostels`, `/buildings`, `/floors`, `/rooms`, `/beds`, `/allocations`)
- `GET /rooms` — returns calculated `derivedStatus` computed from beds
- `PATCH /beds/:id/status` — rejects changes if bed has an active allocation
- `POST /allocations` — MongoDB transaction checking bed availability, category match, consent, and active uniqueness
- `POST /allocations/:id/transfer` & `PATCH /transfer-requests/:id/decision` — atomic close + open inside transaction
- `POST /allocations/:id/checkout` — requires dues & property checks, records inspection & deposit refund, frees bed

## 4. Fees & Receipts (`/fee-structures`, `/invoices`, `/payments`, `/receipts`)
- `GET /invoices` — stores money as integer paise (`totalPaise`, `concessionPaise`, `paidPaise`)
- `POST /invoices` (Admin, Accountant)
- `POST /payments/record` (Admin, Accountant) — atomic invoice update + sequential `RCP-YYYY-XXXX` receipt generation
- `POST /receipts/:id/reverse` (Admin, Accountant) — immutable reversal with `reason` and `approverId`

## 5. Complaints & Maintenance (`/complaints`, `/maintenance-tasks`)
- `GET /complaints` — strips `internalNotes` for Student and Guardian roles
- `POST /complaints` (Student, Admin)
- `PATCH /complaints/:id/status` — validates state machine transitions (PRD Section 5.8)

## 6. Leave & Outpass (`/leave-applications`)
- `POST /leave-applications` — rejects past dates unless authorized emergency exception
- `PATCH /leave-applications/:id/guardian-decision` (Guardian[ward], Warden[phone-log])
- `PATCH /leave-applications/:id/warden-decision` (Warden[block], Admin) — blocks minor approval without guardian approval
- `POST /leave-applications/:id/exit` & `/return` — separate gate/warden timestamps

## 7. Notices, Reports & Audit (`/notices`, `/notifications`, `/reports/*`, `/audit-logs`)
- `GET /notices`, `POST /notices`, `POST /notices/:id/acknowledge`
- `GET /reports/export?type=students|dues|complaints` — formula-escaped CSV, creates audit log entry
- `GET /audit-logs` (Super, Admin — read-only)

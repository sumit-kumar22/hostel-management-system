# HMS User Flows (Release 1.0 MVP)

1. **Admission & DPDP Minor Activation**
   - Admin creates Admission (`Draft`/`Submitted`) → verifies Documents → records Verifiable Guardian Consent (or Guardian grants it in Guardian Portal) → Approves → Activates Student (system blocks activation if under-18 student lacks verified consent).
2. **Hostel Structure & Conflict-Free Bed Allocation**
   - Admin defines Building → Floor → Room (auto-generates Beds). Room status is derived from its beds.
   - Admin selects an Approved student → picks eligible Available bed matching gender category → completes Check-in checklist → Allocation becomes `Active` and Bed becomes `Occupied` atomically.
3. **Room Transfer & Check-Out**
   - Student requests transfer with reason → Admin/Warden approves (closes old allocation, frees old bed, opens new allocation, marks new bed `Occupied`) or rejects with reason.
   - Admin initiates Check-out → verifies dues clearance & property return → records room inspection & deposit refund → closes allocation and frees bed.
4. **Fees, Manual Payment & Immutable Receipt**
   - Accountant/Admin issues Invoice (stored in integer paise) → records Manual Payment → system generates sequential Receipt (`RCP-2026-XXXX`). Corrections require an audited Reversal with reason.
5. **Complaints & SLA Workflow**
   - Student submits complaint → Warden/Admin reviews (`Under Review`) → assigns to Maintenance (`Assigned`) → Maintenance works (`In Progress` / `Waiting for Student`) → `Resolved` → Student confirms `Closed` or `Reopened`.
6. **Minor Leave & Outpass Workflow**
   - Student submits Leave (past dates rejected unless emergency exception) → `Guardian Pending` → Guardian approves in Guardian Portal OR Warden logs phone call confirmation → `Warden Pending` → Warden approves → Warden marks `Exited` and `Returned` separately; late returns raise `Overdue` alerts.

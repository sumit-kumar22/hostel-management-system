# HMS Test Plan (Phase 1 Frontend & Phase 2 Readiness)

## Phase 1 Frontend Verification Checklist
- [x] **Build & Lint:** Vite production build passes with zero errors.
- [ ] **Role Access & Scoping:** Verify each demo role (`Super Admin`, `Hostel Admin`, `Warden`, `Accountant`, `Maintenance`, `Student`, `Guardian`) lands on its expected page and cannot see restricted modules or other students' data.
- [ ] **Admission & DPDP Consent:** Verify duplicate admission numbers are blocked, and activating an under-18 student without verified guardian consent fails with an explicit error.
- [ ] **Room & Bed Derived Status:** Verify toggling a bed between `Available`, `Under Maintenance`, and `Inactive` automatically updates the room's calculated status (`Vacant`, `Partially Occupied`, `Full`, `Under Maintenance`).
- [ ] **Allocation & Check-Out:** Allocate an `Approved` student to an eligible `Available` bed, verify bed becomes `Occupied`, then run Check-out and verify bed returns to `Available`.
- [ ] **Fees & Receipts:** Record a partial/full manual payment, inspect sequential receipt, and verify receipt reversal restores invoice balance and creates an audit log entry.
- [ ] **Complaints State Machine:** Verify valid transitions (`Submitted` → `Under Review` → `Assigned` → `In Progress` → `Resolved` → `Closed`/`Reopened`) and confirm `internalNotes` are hidden for `Student` and `Guardian`.
- [ ] **Leave & Minor Guardian Gate:** Verify past dates are blocked, and Warden cannot approve a minor's leave until Guardian approval or phone confirmation is recorded.
- [ ] **CSV Export Safety:** Verify CSV export escapes `=`, `+`, `-`, `@` prefixes and writes a `REPORT_EXPORTED` entry to Audit Logs.
- [ ] **Mobile Responsiveness:** Check `< 768px` viewport renders mobile card views without horizontal overflow and maintains `>= 44px` touch targets.

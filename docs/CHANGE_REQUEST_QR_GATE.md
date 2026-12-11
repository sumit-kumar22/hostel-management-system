# Change Request CR-001: Student Hostel ID Card & QR-Based Smart Gate Entry

| Item | Value |
|---|---|
| Change Request ID | CR-001 |
| Date | 10 December 2026 |
| Status | Approved by Product Owner |
| Original PRD Reference | `docs/PRD.md` (QR gate previously classified under "Later Releases" in Section 17) |
| Scope | Add Digital Student Hostel ID Cards, Revocable QR Verification Tokens, Smart Gate Entry (Security Guard Dashboard), Gate Movement Recording, and Gate Reports |

## Reason for Change
The hostel requires an integrated digital Student Hostel ID Card and QR-based physical gate verification workflow inside the existing **Vasatiq Hostel Management System** without modifying or deleting existing PRD v2.0/v2.1 modules.

## Summary of Additions
1. **Student Hostel ID Card (`StudentIDCard`, `QRVerificationToken`, `CardReplacementHistory`):**
   - Unique Hostel ID (`VAS-2026-XXXX`), student photograph, admission number, course/class, hostel/building/floor/room/bed, academic year, issue/expiry dates, card status (`Active`, `Blocked`, `Lost`, `Replaced`, `Expired`), front & back card views, PDF download, print, generate/bulk-generate, block, lost-card replacement, and QR regeneration.
2. **Revocable Opaque QR Verification:**
   - QR payload contains **only** a random revocable token (`VSQ.<random-hex>`) — zero PII (no passwords, phones, addresses, DOB, or Aadhaar).
   - Verified server-side via SHA-256 hash lookup (`QRVerificationToken`); blocking, replacing, or regenerating immediately revokes old tokens.
3. **Smart Gate Entry & Security Guard Portal (`SECURITY` role, `GateEvent`):**
   - Device camera QR scanner (`jsqr`) + controlled manual student search fallback.
   - Server-side 10-point verification returning `ACCESS GRANTED` (green) or `ACCESS DENIED` (red with exact reason).
   - Explicit `STUDENT ENTRY` and `STUDENT EXIT` recording with atomic duplicate-movement & invalid-sequence prevention; authorized manual corrections require a reason and write an `AuditLog` entry.
   - A QR scan is a verification aid for the guard, never an automatic physical door lock.
4. **Gate Entry Reports:**
   - Today's Entries/Exits, Students Inside/Outside, Late Returns, Invalid QR Attempts, Blocked Card Attempts, Student Movement History, Date-wise Entry/Exit, and Security Guard Activity with search, filters, pagination, and CSV/PDF export.

# HMS Database Schema (MongoDB / Mongoose) — Phase 2 Blueprint

All scoped records include `hostelId` for multi-branch readiness. Timestamps are stored in UTC (`Date`) and formatted in `Asia/Kolkata` in the UI. Monetary amounts are stored as integer **paise**. Date of birth is stored as an ISO date string (`YYYY-MM-DD`) without time.

## Collections & Key Indexes (Release 1.0)

### Identity & Access
- **`users`**: `{ _id, hostelId, name, email, phone, identifier, passwordHash (Argon2id), role, assignedBuildingIds[], studentId?, wardStudentIds[], mfaEnabled, active, createdAt }`
- **`sessions`**: `{ _id, userId, tokenHash, expiresAt, revokedAt, ip }` (TTL index on `expiresAt`)
- **`students`**: `{ _id, hostelId, admissionNo (unique), name, dob, genderCategory, phone, email, address, guardianId, emergencyContact, classCourse, academicYear, admissionDate, status, buildingId, maskedIdProof, documentsVerified, consentStatus }`
- **`guardians`**: `{ _id, hostelId, name, relationship, phone, email, address, studentIds[] }`
- **`consents`**: `{ _id, hostelId, studentId, guardianId, purpose, status, verificationMethod, recordedAt, verifiedBy }`
- **`staff`**: `{ _id, hostelId, userId, name, role, phone, email, assignedBuildings[], dutyShift, active, handoverTo }`

### Hostel Structure & Stay
- **`hostels`**, **`buildings`**, **`floors`**, **`rooms`** (`{ hostelId, buildingId, floorId, code (unique per hostel), type, capacity, category, facilities[], feePlanId }`)
- **`beds`**: `{ _id, hostelId, roomId, code, status ('Available'|'Reserved'|'Occupied'|'Under Maintenance'|'Inactive') }`
- **`allocations`**: `{ _id, hostelId, studentId, roomId, bedId, academicYear, startDate, endDate, status ('Active'|'Closed'|'Checked Out'), checkInChecklist, checkOutDetails }`
  - **Partial Unique Index 1:** `{ bedId: 1 }` where `status === 'Active'` (prevents double-allocated beds)
  - **Partial Unique Index 2:** `{ studentId: 1 }` where `status === 'Active'` (prevents double-allocated students)
- **`transferRequests`**: `{ _id, hostelId, studentId, fromBedId, requestedBedId, reason, status, reviewedBy, decisionNotes }`

### Money
- **`feeStructures`**: `{ _id, hostelId, name, academicYear, hostelFeePaise, messFeePaise, depositPaise, utilitiesPaise }`
- **`invoices`**: `{ _id, hostelId, studentId, academicYear, category, description, totalPaise, concessionPaise, paidPaise, dueDate, status }`
- **`payments`**: `{ _id, hostelId, invoiceId, studentId, amountPaise, mode, referenceNo, status, paidAt, recordedBy, receiptId }`
- **`receipts`**: `{ _id, receiptNumber (unique), hostelId, paymentId, invoiceId, studentId, amountPaise, issuedAt, issuedBy, status, adjustmentNote }` (immutable; never updated/deleted except setting `status: 'Reversed'` with `adjustmentNote`)
- **`counters`**: `{ _id (e.g. 'receipt_2026'), seq }`

### Operations, Notices & Audit
- **`complaints`**: `{ _id, hostelId, buildingId, studentId, category, title, description, location, priority, status, assignedTo, internalNotes, history[] }`
- **`maintenanceTasks`**: `{ _id, hostelId, type, title, location, scheduledDate, assignedTo, status, notes }`
- **`leaveApplications`**: `{ _id, hostelId, buildingId, studentId, type, fromAt, expectedReturnAt, destination, reason, accompanyingPerson, isEmergencyException, status, guardianApproval, wardenDecision, exitedAt, returnedAt }`
- **`notices`**, **`documents`**, **`notifications`**, **`supportRequests`**
- **`auditLogs`**: `{ _id, actor, action, module, recordId, summary, before?, after?, timestamp, ip }` (append-only)

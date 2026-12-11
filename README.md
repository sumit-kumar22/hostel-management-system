# Hostel Management System (HMS)

Role-based, responsive MERN web application for managing school hostel operations: admissions, guardian consent, rooms and beds, allocations, fees and receipts, complaints and maintenance, leave and outpasses, notices, staff, reports, and audit logs.

## Strategy
- **Phase 1 (Current):** Frontend-first implementation in `frontend/` using React, Vite, React Router, Lucide icons, and a modular mock service layer (`src/services/` + `src/mocks/`).
- **Phase 2 (Pending Frontend Approval):** Backend implementation in `backend/` using Node.js, Express 5, and MongoDB/Mongoose following `docs/API_CONTRACT.md` and `docs/DATABASE_SCHEMA.md`.

## Project Structure
```text
.
├── frontend/          # React + Vite SPA (Phase 1)
├── docs/              # PRD, API contract, DB schema, user flows, test plan
├── .gitignore
└── README.md
```

## Running Frontend Locally
```bash
cd frontend
npm install
npm run dev
```

# VASATIQ — Hostel Management System (HMS)

Full-stack MERN web application for managing school hostel operations (admissions, DPDP minor guardian consent, hostel structure, beds & allocations, fees & immutable receipts, complaints & maintenance, leave & outpass approvals, student ID cards & QR smart gate entry, notices, staff roles, reports, and append-only audit logs).

## Architecture

- **Frontend (`frontend/`)**: React 18, Vite 7, React Router 7, Lucide icons, Recharts, `jspdf`, `qrcode`, `jsqr`
- **Backend (`backend/`)**: Node.js 20+, Express 5, Mongoose 9, Argon2id auth, HttpOnly + SameSite cookie sessions, double-submit CSRF, AES-256-GCM encrypted MongoDB document/health storage, Zod validation
- **Database**: MongoDB / MongoDB Atlas

## Project Structure

```text
.
├── frontend/          # React + Vite SPA + Vercel config (vercel.json)
├── backend/           # Express 5 + MongoDB REST API (/api/v1)
├── .github/workflows/ # GitHub Pages static frontend build workflow
├── docs/              # PRD, API contract, DB schema, audit/QA/security reports
├── DEPLOY.md          # Step-by-step Vercel + Render + MongoDB Atlas deployment guide
└── README.md
```


https://sumit-kumar22.github.io/hostel-management-system/

1. Admin & Management Panel
S.No.	Name          	Role	                Login ID / Email	Password
1 	Vikram Deshmukh 	Super Admin / Owner 	super@hms.demo  	Demo@1234
2 	Priya Nair	      Hostel Admin	        admin@hms.demo	  Demo@1234
3	  Rajesh Kulkarni 	Warden	              warden@hms.demo	  Demo@1234
4	  Meera Joshi	      Accountant	          accounts@hms.demo	Demo@1234

2. Staff Panel
S.No. 	Name        	Role              	Login ID / Email	 Password
5	      Suresh Yadav	Maintenance Staff	  maint@hms.demo	   Demo@1234
6	      Ramesh Pawar	Security Guard	    guard@hms.demo   	 Demo@1234

3. Student & Guardian Panel
S.No.   	Name	         Role    	      Admission ID / Login ID	  Password
7	        Aarav Sharma	 Student	      ADM-2026-001            	Demo@1234
8	        Anil Sharma	  Guardian	      guardian@hms.demo	        Demo@1234

## Running Locally

### 1. Backend API (Port 5000)
```bash
cd backend
cp .env.example .env
npm install
ALLOW_DEV_SEED=true npm run seed
npm run dev
```

### 2. Frontend (Port 5173)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

## Production Deployment

Follow **[DEPLOY.md](DEPLOY.md)** for deploying:
- **Database:** MongoDB Atlas
- **Backend:** Render (`backend/`, Start: `npm start`, Health Check: `/api/v1/health`)
- **Frontend:** Vercel (`frontend/`, Build: `npm run build`, `/api/*` rewrite in `frontend/vercel.json`)

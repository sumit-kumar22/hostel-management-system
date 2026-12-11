# VASATIQ Hostel Management System — Production Deployment Guide

**Architecture:**
- **Frontend:** Vercel (`frontend/` — React + Vite)
- **Backend:** Render (`backend/` — Node.js + Express 5 + Mongoose)
- **Database:** MongoDB Atlas (Replica Set M0/M10+ with multi-document transaction support)

> **Cookie & Proxy Architecture:** [`frontend/vercel.json`](frontend/vercel.json) rewrites `/api/(.*)` on your Vercel domain directly to your Render backend `/api/$1`. This makes all API requests **same-origin** (`https://your-app.vercel.app/api/v1/...`), ensuring `HttpOnly`, `Secure`, `SameSite=Strict` session cookies and CSRF protection (`X-CSRF-Token`) work reliably across Chrome, Safari, Firefox, and mobile browsers without third-party cookie blocking.

---

## 1. Pre-Deployment Verification Checklist

- **No local disk uploads:** Uploaded student documents are validated by magic bytes + EICAR signature guard, encrypted with AES-256-GCM using `DATA_ENCRYPTION_KEY`, and stored in MongoDB (`Document.fileData`). Nothing is written to Render's ephemeral disk.
- **No demo mode in production:** Production builds (`vite build`) permanently disable mock mode (`USE_MOCKS = false`), strip demo users/seed data from the client bundle, and hide demo UI buttons and badges. `seedDev.js` refuses to run when `NODE_ENV=production`.
- **No secrets in git:** `.env` files and `backend/uploads/` are gitignored; production startup (`validateProductionEnv`) aborts if secrets, Atlas credentials, or explicit HTTPS origins are missing.

---

## 2. Step 1 — MongoDB Atlas Setup

1. Create a **MongoDB Atlas** cluster (M0 Free or Dedicated M10+ in **Mumbai `ap-south-1`** recommended for India).
2. Under **Database Access**:
   - Create a dedicated database user (e.g., `hms_prod_user`) with a strong random password (**only `readWrite` permission on the `hms_prod` database** — avoid `atlasAdmin` in runtime credentials).
3. Under **Network Access**:
   - If using Render Free/Starter (dynamic outbound IPs), allow Render outbound IPs (or `0.0.0.0/0` temporarily if your Render plan lacks static outbound IPs; prefer Render Static Outbound IPs on paid tiers for IP allowlisting).
4. Click **Connect -> Drivers** and copy your SRV connection string:
   ```text
   mongodb+srv://hms_prod_user:<URL_ENCODED_PASSWORD>@<cluster-host>/hms_prod?retryWrites=true&w=majority&appName=VasatiqHMS
   ```
   *(If your password contains special characters like `@`, `#`, `/`, URL-encode them first.)*

---

## 3. Step 2 — Generate Cryptographic Secrets (Locally)

Run this command 3 times on your machine to generate 3 distinct 64-character hex secrets:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Save them for Render:
1. `DATA_ENCRYPTION_KEY` (AES-256-GCM encryption for health records, ID references, TOTP secrets, and uploaded files)
2. `FILE_TOKEN_SECRET` (HMAC signing key for 120-second document download URLs)
3. `WEBHOOK_SIGNING_SECRET` (HMAC signature verification for payment webhooks)

---

## 4. Step 3 — Deploy Backend on Render

1. Push your repository to GitHub (verify `.env` is NOT staged/committed).
2. In **Render Dashboard -> New -> Web Service**, connect your repository.
3. Configure the **Service Settings**:
   - **Root Directory:** `backend`
   - **Runtime:** `Node` (Node 20+ required)
   - **Build Command:** `npm ci` (or `npm install`)
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/v1/health`
4. Add **Environment Variables** in Render:

| Variable | Value / Example | Required |
|---|---|---|
| `NODE_ENV` | `production` | Yes |
| `MONGODB_URI` | `mongodb+srv://hms_prod_user:...@.../hms_prod?retryWrites=true&w=majority` | Yes |
| `CORS_ORIGIN` | `https://your-app.vercel.app` *(update after Step 4 if Vercel URL changes; comma-separated for custom domains, no trailing slash)* | Yes |
| `COOKIE_SECURE` | `true` | Yes |
| `COOKIE_SAME_SITE` | `strict` *(works with Vercel `/api` rewrite)* | Yes |
| `ENFORCE_HTTPS` | `true` | Yes |
| `SESSION_TTL_HOURS` | `12` | Recommended |
| `SESSION_IDLE_MINUTES` | `120` | Recommended |
| `ALLOW_DEV_SEED` | `false` | Yes |
| `DATA_ENCRYPTION_KEY` | `<64-char hex secret #1>` | Yes |
| `FILE_TOKEN_SECRET` | `<64-char hex secret #2>` | Yes |
| `WEBHOOK_SIGNING_SECRET` | `<64-char hex secret #3>` | Yes |

5. Deploy and note your live Render URL, e.g.:
   ```text
   https://vasatiq-hms-api.onrender.com
   ```
6. Verify health endpoint in browser or `curl`:
   ```bash
   curl https://vasatiq-hms-api.onrender.com/api/v1/health
   ```
   Expected JSON (`HTTP 200`):
   ```json
   { "status": "ok", "service": "hms-backend", "database": "connected", ... }
   ```

---

## 5. Step 4 — Deploy Frontend on Vercel

1. Open [`frontend/vercel.json`](frontend/vercel.json) and replace `https://vasatiq-hms-api.onrender.com` with your **exact Render backend URL** from Step 3:
   ```json
   {
     "rewrites": [
       {
         "source": "/api/(.*)",
         "destination": "https://YOUR-ACTUAL-RENDER-SERVICE.onrender.com/api/$1"
       },
       {
         "source": "/((?!api/).*)",
         "destination": "/index.html"
       }
     ]
   }
   ```
   Commit and push this URL change before deploying Vercel.
2. In **Vercel Dashboard -> Add New -> Project**, import your repository.
3. Configure **Build & Output Settings**:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Add **Environment Variables** in Vercel:

| Variable | Value | Required |
|---|---|---|
| `VITE_APP_NAME` | `VASATIQ Hostel Management System` | Recommended |
| `VITE_API_BASE_URL` | `/api/v1` | Yes *(matches `vercel.json` `/api/*` rewrite)* |
| `VITE_DEFAULT_TIMEZONE` | `Asia/Kolkata` | Recommended |

   *(Do NOT set `VITE_USE_MOCKS=true`; production builds permanently ignore it and enforce real API authentication.)*

5. Deploy Vercel and copy your production URL (e.g., `https://vasatiq-hms.vercel.app`).
6. Go back to **Render -> Environment Variables** and make sure `CORS_ORIGIN` matches your exact Vercel URL (`https://vasatiq-hms.vercel.app`), then trigger a Render redeploy if you changed it.

---

## 6. Step 5 — Bootstrap First Production Super Admin (Mandatory MFA)

Because dev seed accounts (`Demo@1234`) are blocked in production, create your first real hostel and `SUPER_ADMIN` user once using Render Shell (or locally with your production `MONGODB_URI` + `DATA_ENCRYPTION_KEY`):

```bash
cd backend
NODE_ENV=production \
MONGODB_URI="<your-atlas-uri>" \
CORS_ORIGIN="https://vasatiq-hms.vercel.app" \
DATA_ENCRYPTION_KEY="<secret-1>" \
FILE_TOKEN_SECRET="<secret-2>" \
WEBHOOK_SIGNING_SECRET="<secret-3>" \
BOOTSTRAP_HOSTEL_NAME="Vidya Bhavan School Hostel" \
BOOTSTRAP_HOSTEL_CODE="VBSH" \
BOOTSTRAP_ADMIN_NAME="Vikram Deshmukh" \
BOOTSTRAP_ADMIN_EMAIL="admin@yourschool.edu.in" \
BOOTSTRAP_ADMIN_PHONE="+919800000001" \
BOOTSTRAP_ADMIN_PASSWORD="<StrongPassword!123>" \
npm run create-admin
```

The command prints a one-time `otpauth://totp/...` URI. Scan or import that into **Google Authenticator / Authy**, then sign in at `https://vasatiq-hms.vercel.app/login` (you will be prompted for your 6-digit authenticator code on Admin/Accountant accounts).

---

## 7. Quick Reference — Commands & Env Files

- **Environment templates:**
  - [`backend/.env.example`](backend/.env.example)
  - [`frontend/.env.example`](frontend/.env.example)
- **Render (Backend):**
  - Root Directory: `backend`
  - Build: `npm ci`
  - Start: `npm start`
  - Tests (local/CI): `npm test`
- **Vercel (Frontend):**
  - Root Directory: `frontend`
  - Build: `npm run build`
  - Lint: `npm run lint`

---

## 8. Post-Deploy Smoke Test

1. Visit `https://your-app.vercel.app/login` — verify **no** `Demo Mode` badge or demo role buttons appear.
2. Visit `https://your-app.vercel.app/app/dashboard` directly while logged out — confirm clean redirect to `/login` (no 404).
3. Refresh (`F5`) on `/login`, `/privacy`, `/terms`, and authenticated `/app/*` routes — confirm zero 404s.
4. Sign in with your bootstrapped Super Admin + TOTP code — confirm `hms_sid` (`HttpOnly; Secure`) and `hms_csrf` cookies are set on your Vercel domain and survive `F5` refresh.
5. Upload a PNG/PDF in Documents and download it — confirm download succeeds even across a Render restart (stored encrypted in MongoDB Atlas, not server disk).

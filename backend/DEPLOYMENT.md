# CivicPulse Deployment & Operations Guide

## 1. Architecture Hosting Topology
- **Frontend (`frontend/`)**: Deploy as a static SPA on **Vercel** or **Cloudflare Pages** (`npm run build` -> `dist/`). Set `VITE_API_BASE_URL` and `VITE_SOCKET_URL` to your backend HTTPS origin.
- **Backend (`backend/`)**: Deploy as a **long-running Node.js service** (e.g., **Render**, **Railway**, or **Fly.io**) using `backend/Dockerfile` or `npm run build && npm start`.
  > **Important:** Do NOT deploy the backend to stateless serverless-only functions because Socket.IO requires persistent WebSocket connections.
- **Database**: **Neon PostgreSQL** with pooled `DATABASE_URL` (runtime) and direct `DATABASE_URL_UNPOOLED` (migrations & PostGIS preflight).
- **Media & Archives**: **Cloudinary** for images; **Cloudflare R2** (S3-compatible private bucket) for archived GeoJSON GPS route histories.

## 2. Database Migration & PostGIS Preflight
1. Configure `DATABASE_URL` and `DATABASE_URL_UNPOOLED` in `backend/.env` (never commit `.env`).
2. Run PostGIS preflight check:
   ```bash
   cd backend
   npm run db:check
   ```
3. Generate and apply Drizzle migrations:
   ```bash
   npx drizzle-kit push
   ```
4. Seed initial municipal departments, complaint categories, and the default administrator account:
   ```bash
   npx tsx src/db/seed.ts
   ```

## 3. Production Verification Checklist
- Confirm `GET /api/v1/health` returns `200 OK` with `"database": "connected"`.
- Confirm `CLIENT_ORIGIN` in backend matches your deployed frontend HTTPS origin exactly.
- Confirm `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` are strong random 32+ character secrets.
- Confirm retention job runs via `POST /api/v1/admin/retention/run` or scheduled cron and verifies S3/R2 uploads before deleting raw `location_points`.

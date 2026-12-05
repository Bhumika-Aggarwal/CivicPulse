# Phase 8 — Retention, Audit & Deployment

**Phase:** 8  
**Status:** In Progress  
**Objective:** Implement immutable audit logging with secret redaction, S3/Cloudflare R2 GeoJSON route archival and verified retention jobs, Admin governance & storage monitoring console, security/retention unit tests, and deployment documentation inside `frontend/` and `backend/` while preserving the strict 3-file root constraint.

---

## 1. Scope & Deliverables

- [x] **Task 8.1: Database Schemas (`backend/src/db/schema/governance.ts`)**
  - Define `audit_logs` table (`id`, `actor_id`, `action`, `resource_type`, `resource_id`, `metadata`, `created_at`).
  - Define `retention_runs` table (`id`, `job_name`, `started_at`, `finished_at`, `status`, `rows_archived`, `rows_deleted`, `error_summary`).
  - Export in `backend/src/db/schema/index.ts`.
- [x] **Task 8.2: Audit Service & S3/R2 Object Storage Adapter (`backend/src/`)**
  - Audit logger (`modules/audit/audit.service.ts`) stripping secret/sensitive keys from metadata.
  - S3/Cloudflare R2 archive adapter (`integrations/object-storage/archive.service.ts`) with route GeoJSON simplification, upload verification (`HeadObject` / ETag), short-lived signed URLs, and dev fallback.
  - Location retention & cleanup job (`jobs/retention.job.ts`) verifying archive upload before deleting raw `location_points` and recording `retention_runs`.
- [x] **Task 8.3: Admin API Module (`backend/src/modules/admin/`)**
  - `GET /api/v1/admin/users`, `PATCH /api/v1/admin/users/:userId` (role, department, active status + audit log).
  - `GET /api/v1/admin/departments`, `POST /api/v1/admin/departments`, `GET /api/v1/admin/categories`.
  - `GET /api/v1/admin/storage`, `GET /api/v1/admin/retention-runs`, `POST /api/v1/admin/retention/run`.
  - `GET /api/v1/admin/audit-logs`.
- [x] **Task 8.4: Frontend Admin Console (`frontend/src/features/admin/AdminPortal.tsx`)**
  - User & role governance table.
  - Database storage & retention run monitor with manual job trigger.
  - Audit log viewer.
- [x] **Task 8.5: Deployment Docs, Security Tests & Final Verification**
  - Add `backend/DEPLOYMENT.md` and `backend/Dockerfile` + `frontend/Dockerfile` (inside subprojects to keep 3-file root intact!).
  - Write unit & security tests (`retention-audit.test.ts` & `rbac-security.test.ts`).
  - Run full backend tests, backend `tsc`, frontend `tsc && vite build`, verify 3-file root constraint, and push Phase 8 to GitHub.

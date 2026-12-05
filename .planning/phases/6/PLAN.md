# Phase 6 — Evidence & Verification

**Phase:** 6  
**Status:** In Progress  
**Objective:** Implement Cloudinary signed upload flow, mandatory worker resolution notes & after-work evidence submission (auto-stopping live tracking), supervisor side-by-side Before/After verification queue (Approve, Reject with reason, Reopen), and citizen-facing resolution timeline view under the strict 3-file root constraint.

---

## 1. Scope & Deliverables

- [x] **Task 6.1: Database Schema (`backend/src/db/schema/resolution.ts`)**
  - Define `resolution_evidence` table (`id`, `complaint_id`, `assignment_id`, `worker_id`, `secure_url`, `public_id`, `note`, `submitted_at`).
  - Export in `backend/src/db/schema/index.ts`.
- [x] **Task 6.2: Lifecycle State Machine & Cloudinary Media Flow (`backend/src/`)**
  - Pure complaint lifecycle state-transition validator (`complaints/lifecycle.ts`) enforcing role & status rules.
  - Cloudinary upload signature service (`integrations/cloudinary/cloudinary.service.ts`) + `/api/v1/media/upload-signature` & `/confirm` routes with MIME & byte-size validation.
- [x] **Task 6.3: Worker Resolution & Supervisor Verification API (`backend/src/modules/`)**
  - `POST /api/v1/worker/tasks/:taskId/resolution`: Requires resolution note + evidence image, moves to `SUBMITTED_FOR_VERIFICATION`, stops active GPS tracking, notifies citizen/supervisor.
  - `POST /api/v1/authority/complaints/:id/verify`: Supervisor approves -> `RESOLVED`, records verifier & timestamps, notifies citizen.
  - `POST /api/v1/authority/complaints/:id/reject-resolution`: Requires reason -> returns to `IN_PROGRESS`, notifies worker.
  - `POST /api/v1/authority/complaints/:id/reopen`: Requires reason -> moves `RESOLVED` to `REOPENED` while preserving all history.
  - Expose history & resolution evidence in `GET /api/v1/complaints/:id` and `GET /api/v1/complaints/:id/history`.
- [x] **Task 6.4: Frontend Resolution, Verification & Citizen Timeline UI (`frontend/src/`)**
  - Worker Portal resolution evidence submission form with preview & auto-stop tracking.
  - Authority Dashboard Before vs. After evidence inspector and Approve / Reject / Reopen controls.
  - Citizen Complaint Detail & Timeline modal showing status progression and resolution evidence.
- [x] **Task 6.5: Tests, Build Verification & GitHub Push**
  - Unit tests for lifecycle transitions, worker-cannot-resolve rule, rejection reason enforcement, and verification validation.
  - Verify clean TypeScript builds (`backend` & `frontend`), passing tests, and 3-file root constraint.
  - Update `.planning/STATE.md` and push Phase 6 to GitHub.

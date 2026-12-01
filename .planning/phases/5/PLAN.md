# Phase 5 — Real-Time Worker Tracking & Authority Live Map

**Phase:** 5  
**Status:** In Progress  
**Objective:** Implement privacy-first active-task worker location sharing via browser Geolocation & authenticated Socket.IO, server-side in-memory live positioning with throttled PostgreSQL persistence (`>= 30s` or `>= 25m`), bounded map REST endpoints, and interactive Leaflet operations map + click-to-pin complaint location picker under the 3-file root constraint.

---

## 1. Scope & Deliverables

- [x] **Task 5.1: Database Schemas (`backend/src/db/schema/tracking.ts`)**
  - Define `location_sessions` table (`id`, `complaint_id`, `assignment_id`, `worker_id`, `is_active`, `started_at`, `ended_at`, `start_latitude`, `start_longitude`, `arrival_latitude`, `arrival_longitude`, `end_latitude`, `end_longitude`, `archive_key`, `retention_until`).
  - Define `location_points` table (`id`, `session_id`, `latitude`, `longitude`, `accuracy_m`, `recorded_at`, `created_at`) with composite index `(session_id, recorded_at)`.
  - Export in `backend/src/db/schema/index.ts`.
- [x] **Task 5.2: Location Throttling & In-Memory Store (`backend/src/modules/tracking/`)**
  - Haversine distance utility and coordinate/accuracy validator.
  - Throttling engine: persist only if `>= 30s` elapsed OR `>= 25m` moved (with minimum anti-chatter interval) plus always persist key events (`start`, `arrival`, `stop`).
  - In-memory latest-position map (`inMemoryLivePositions`) with stale tracking detection.
  - REST endpoints on `/api/v1/worker/tasks/:taskId/tracking/start`, `/stop`, `/status`.
- [x] **Task 5.3: Authenticated Socket.IO Gateway (`backend/src/realtime/`)**
  - Handshake JWT verification and active user check.
  - Per-room authorization (`room:dept:{departmentId}`, `room:dept:all`) rejecting unauthorized room joins and logging security attempts.
  - Worker `location:update` handler validating active task ownership and broadcasting `worker:location` only to authorized supervisor/admin rooms.
- [x] **Task 5.4: Bounded Map REST API (`backend/src/modules/map/`)**
  - `GET /api/v1/map/complaints` with bounding-box & status/priority/department filters and role-based privacy scoping.
  - `GET /api/v1/map/workers` (Supervisor/Admin only) returning scoped live positions and stale status.
- [x] **Task 5.5: Frontend Leaflet Maps, Socket Client & Worker Tracking (`frontend/src/`)**
  - `useSocket` authenticated Socket.IO hook.
  - Worker Portal active-task location consent toggle, persistent active indicator, 5s geolocation capture, and permission-denied graceful fallback.
  - Authority Live Operations Map (`LiveOperationsMap.tsx`) with React-Leaflet OpenStreetMap layers, custom SVG markers for complaints & live/stale workers, filter controls, and accessible list fallback.
  - Interactive Leaflet click-to-pin map inside Citizen `LocationPicker.tsx`.
- [x] **Task 5.6: Tests, Build Verification & GitHub Push**
  - Install Vitest in backend and write unit tests for Haversine distance, throttle logic, coordinate validation, and Socket.IO room authorization.
  - Verify clean TypeScript builds (`backend` & `frontend`) and passing unit tests.
  - Verify strict 3-file root constraint (`frontend/`, `backend/`, `.gitignore`).
  - Update `.planning/STATE.md` and push Phase 5 to GitHub.

# Phase 7 — Alerts & Dashboard

**Phase:** 7  
**Status:** In Progress  
**Objective:** Implement weather (Open-Meteo with 10-minute in-memory TTL cache), labeled demo traffic and disaster alert adapters with expiry purging, in-app notifications API & navbar bell, map alert overlay layers, and authority KPI dashboard with Recharts analytics under the strict 3-file root constraint.

---

## 1. Scope & Deliverables

- [x] **Task 7.1: Database Schema (`backend/src/db/schema/alerts.ts`)**
  - Define `alerts` table (`id`, `source`, `external_id`, `alert_type`, `severity`, `title`, `description`, `latitude`, `longitude`, `radius_meters`, `issued_at`, `expires_at`, `source_url`, `is_demo`, `created_at`).
  - Export in `backend/src/db/schema/index.ts`.
- [x] **Task 7.2: Weather, Traffic & Disaster Adapters + TTL Cache (`backend/src/integrations/`)**
  - Generic in-memory TTL cache (`integrations/cache/ttl-cache.ts`) and alert expiry helper.
  - Open-Meteo weather client (`integrations/weather/weather.service.ts`) with 10-minute cache and graceful `unavailable` fallback.
  - Labeled `DEMO DATA` traffic and disaster adapters (`integrations/traffic/`, `integrations/disaster/`).
- [x] **Task 7.3: Alerts, Notifications & Dashboard Summary APIs (`backend/src/modules/`)**
  - `GET /api/v1/alerts`, `GET /api/v1/alerts/:alertId`, `POST /api/v1/alerts/purge-expired`.
  - `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:notificationId/read`, `PATCH /api/v1/notifications/read-all`.
  - `GET /api/v1/authority/dashboard/summary` returning KPI counts, overdue SLA metrics, and category/priority distributions.
- [x] **Task 7.4: Frontend Notifications, Map Overlays & Recharts KPIs (`frontend/src/`)**
  - `NotificationBell.tsx` in header for authenticated users.
  - Live Weather card + toggleable Traffic & Disaster alert layers on `LiveOperationsMap.tsx` with explicit `DEMO DATA` and non-emergency disclaimers.
  - Authority KPI cards and Recharts analytics charts in `AuthorityDashboard.tsx`.
- [x] **Task 7.5: Tests, Build Verification & GitHub Push**
  - Unit tests for TTL cache expiration, Open-Meteo graceful outage fallback, and alert expiry filtering.
  - Verify clean TypeScript builds (`backend` & `frontend`), passing tests, and 3-file root constraint.
  - Update `.planning/STATE.md` and push Phase 7 to GitHub.

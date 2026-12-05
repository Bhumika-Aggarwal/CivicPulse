# Phase 9 — Optional AI Enhancements (Advisory Layer)

**Phase:** 9  
**Status:** In Progress  
**Objective:** Implement advisory, reviewable AI enhancements (category suggestion, priority recommendation, spatial+textual duplicate complaint detection, and triage summarization) backed by a deterministic NLP & Haversine fallback engine so AI never blocks complaint submission or auto-closes complaints.

---

## 1. Scope & Deliverables

- [x] **Task 9.1: Deterministic AI & Spatial Engine (`backend/src/modules/ai/ai.engine.ts`)**
  - Weighted keyword/phrase classifier for category suggestion with confidence scores.
  - Hazard & urgency risk analyzer for priority recommendation (`LOW` | `MEDIUM` | `HIGH` | `URGENT`) with rationale.
  - Haversine spatial proximity (`<= 150m`) + Jaccard token similarity duplicate detector.
  - Extractive triage summarizer for supervisor review.
- [x] **Task 9.2: Hybrid AI Service & API Endpoints (`backend/src/modules/ai/`)**
  - Optional external OpenAI/Gemini-compatible LLM adapter with 3.5s timeout and automatic fallback to deterministic engine.
  - `POST /api/v1/ai/analyze-draft`: Category suggestion, priority recommendation, and duplicate check.
  - `POST /api/v1/ai/summarize`: Triage summary for complaints.
  - `GET /api/v1/ai/health`: Reports `llm` vs `deterministic_fallback` active mode.
- [x] **Task 9.3: Frontend Advisory AI UX (`frontend/src/`)**
  - Citizen `ComplaintForm.tsx`: **"AI Smart Assist (Advisory)"** panel with one-click *"Apply Category"*, *"Apply Priority"*, and nearby duplicate warnings (never blocks submission).
  - Supervisor `AuthorityDashboard.tsx`: **"AI Triage Summary"** card on complaints clearly marked *"Advisory Only"*.
- [x] **Task 9.4: Tests, Build Verification & GitHub Push**
  - Unit tests (`src/tests/ai-advisory.test.ts`) covering classification, priority scoring, duplicate detection, summarization, and graceful LLM outage fallback.
  - Run full backend tests, backend `tsc`, frontend `tsc && vite build`, verify 3-file root constraint, and push Phase 9 to GitHub.

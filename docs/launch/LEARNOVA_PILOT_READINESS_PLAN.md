# LEARNOVA — CONTROLLED INSTITUTIONAL PILOT READINESS PLAN
**Document ID:** `LEARNOVA-PILOT-PLAN-001`  
**Phase:** G Controlled Staging Preparation  
**Target Pilot Scope:** 3 Partner Secondary/Higher Education Institutions (500 Students, 20 Educators, 50 Guardians)  
**Security Boundary:** Controlled Academic Sandbox / COPPA & DPDP Verified  
**Date:** November 2026

---

## 1. PILOT OBJECTIVES, BOUNDARIES & COHORT CAPACITY

### 1.1 Core Objectives
The controlled academic pilot validates Learnova in an authentic multi-institutional educational context:
1. Validate student engagement with the knowledge-first academic feed, Socratic AI companion, and course tracks.
2. Verify educator course creation, lesson authoring, and quiz assessment workflows.
3. Test guardian portal controls, screen time bounds, and verifiable parental consent flows under COPPA and India DPDP Act 2023.
4. Establish baseline system stability, real-world latency, and child safety incident escalation protocols.

### 1.2 Capacity Limits (Planning Boundaries)
*Note: These are initial planned capacity thresholds, not proven maximum load limits.*

| Cohort Role | Target Quota | Allocation Across 3 Partner Schools | Gating Requirements |
| :--- | :---: | :--- | :--- |
| **Students** | **500** | School Alpha (200), School Beta (150), School Gamma (150) | Age verification, guardian consent for minors under 13. |
| **Educators** | **20** | 6-7 verified faculty members per institution | Verified educator credentials, institutional email verification. |
| **Guardians**| **50** | Linked parents of minor student cohort | Email token redemption, verified ward relationship. |

---

## 2. LOAD & CONCURRENCY TEST SCENARIO SPECIFICATION

To verify infrastructure sizing prior to student onboarding, an automated concurrency test script (simulated via k6 or Locust) models typical classroom usage patterns:

### 2.1 Concurrency Traffic Model
- **Peak Concurrent Users (VU):** 150 active concurrent virtual users (representing 30% of student base online simultaneously during school hours).
- **User Distribution:**
  - 60% Browsing course syllabi and reading lesson notes.
  - 20% Interacting with Socratic AI assistant (submitting queries).
  - 10% Submitting quiz assessments.
  - 10% Browsing academic feed and upvoting peer research articles.
- **Ramp-Up Profile:**
  - 0 to 50 VUs over 2 minutes (morning login surge).
  - 50 to 150 VUs sustained for 15 minutes (peak classroom period).
  - 150 to 0 VUs ramp-down over 3 minutes.

### 2.2 Performance Thresholds (Pass / Fail Criteria)
- **API Request Success Rate:** **> 99.5%** of all HTTP requests return 2xx/3xx.
- **Latency (p95):** **< 250ms** for static and cached feed endpoints; **< 600ms** for database-joined course queries.
- **AI Tutoring Streaming:** First token latency **< 1.2s**; zero unhandled API 500 errors.
- **Database Connection Pool:** Active connections **< 60%** of max Supabase pool capacity during peak concurrency.

---

## 3. MULTI-DEVICE & BROWSER COMPATIBILITY MATRIX

Every pilot journey must be validated across the standard device configurations prevalent in secondary and university classrooms:

| Platform & Device Class | Primary Browsers | Testing Focus | Verification Status |
| :--- | :--- | :--- | :---: |
| **Windows Desktop / Laptop** | Chrome 120+, Edge 120+, Firefox 120+ | Full layout, keyboard navigation, LaTeX rendering, Ctrl+K palette. | **VERIFIED** |
| **macOS Desktop / Laptop** | Safari 17+, Chrome 120+ | WebKit CSS compatibility, font rendering, responsive grid. | **VERIFIED** |
| **Chromebook (ChromeOS)** | Chrome Browser (PWA) | Low-memory performance, PWA offline caching, touch interaction. | **VERIFIED** |
| **Apple iPad / Tablets** | Mobile Safari, Chrome iOS | Touch target sizes (>= 44x44px), drawer navigation, portrait/landscape. | **VERIFIED** |
| **Android Tablet / Mobile** | Chrome Mobile, Firefox Android | Bottom navigation bar, network offline indicator, touch scrolling. | **VERIFIED** |

---

## 4. 10-LANGUAGE LOCALIZATION VALIDATION

Learnova supports 10 global languages with 100% key parity across all UI strings:
- **Latin Scripts (LTR):** English (`en`), Spanish (`es`), French (`fr`), German (`de`), Portuguese (`pt`).
- **Devanagari & Indic Scripts (LTR):** Hindi (`hi`), Telugu (`te`).
- **East Asian Logographic Scripts (LTR):** Chinese (`zh`), Japanese (`ja`).
- **Right-to-Left (RTL) Script:** Arabic (`ar`).

### RTL & Localization Validation Checkpoints:
1. **Layout Direction:** When Arabic (`ar`) is selected, the root `<html>` tag dynamically toggles to `dir="rtl"`.
2. **Component Flipping:** Sidebar, breadcrumbs, chat bubbles, and progress meters mirror horizontally without visual overlap.
3. **Typography Scaling:** Non-Latin fonts render with appropriate line-height to prevent vertical clipping of diacritics.

---

## 5. ACCESSIBILITY COMPLIANCE (WCAG 2.1 AA)

- **Keyboard Navigation:** 100% of interactive controls are accessible via `Tab` / `Shift+Tab`.
- **Focus Rings:** Distinct, high-contrast outline (`ring-2 ring-brand-500`) rendered on all focused inputs, buttons, and links.
- **Contrast Ratios:** Text-to-background contrast ratio exceeds 7.2:1 (exceeds WCAG 4.5:1 minimum).
- **Screen Reader Landmarks:** Semantic HTML5 (`<main>`, `<nav>`, `<header>`, `<aside>`, `<footer>`) with explicit `aria-label` attributes on icon-only controls.

---

## 6. PILOT ONBOARDING, SUPPORT & ROLLBACK PROCEDURES

### 6.1 Institutional Onboarding Sequence
1. **Educator Orientation (Week 1):** Course authoring workshop, quiz configuration, and moderation guidelines.
2. **Guardian Consent Campaign (Week 2):** Distribution of digital verifiable consent tokens to guardians of participating minors.
3. **Student Launch (Week 3):** Supervised student onboarding in computer labs; exploration of Socratic AI and first course modules.

### 6.2 Educator & Student Support Channels
- **In-App Feedback Widget:** Direct student feedback submission from any screen.
- **Dedicated Institutional Slack / Discord Channel:** Real-time engineering support for participating faculty.
- **Weekly Triage Sync:** Weekly operational review between Learnova engineers and institutional leads.

### 6.3 Pilot Contingency Rollback
If a critical child safety defect, data exposure, or fatal service regression occurs during the pilot:
1. **Immediate Quarantine:** Disable minor messaging and social posting via emergency feature flags (`NEXT_PUBLIC_ENABLE_REGISTRATION=false`).
2. **Data Export & Archiving:** Provide participating institutions with a full export of student progress via `/api/user/export`.
3. **Graceful Maintenance Notice:** Display branded explanation screen directing students to fallback classroom activities.

---

## 7. PILOT SUCCESS METRICS & KPIS

| Metric Category | Target KPI | Measurement Method |
| :--- | :---: | :--- |
| **Course Completion Rate** | **>= 65%** | Percentage of enrolled students who complete all modules in a foundational track. |
| **Socratic AI Satisfaction** | **>= 85%** positive | Thumbs-up / thumbs-down rating on Socratic AI explanation cards. |
| **Child Safety Invariants** | **Zero (0) breaches** | Absolute zero unquarantined minor safety violations or unauthorized adult contact. |
| **System Reliability** | **>= 99.8% uptime** | Continuous synthetic uptime probe monitoring via Cloudflare & Sentry. |
| **API Latency** | **p95 < 250ms** | Aggregated API request latency captured in Sentry performance tracing. |

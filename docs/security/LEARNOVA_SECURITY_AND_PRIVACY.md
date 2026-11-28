# LEARNOVA — SECURITY, CHILD SAFETY & PRIVACY SPECIFICATION
**Version:** 2.0.0  
**Compliance Standards:** DPDP Act (India) • COPPA (US) • GDPR (EU)

---

## 1. Child Safety & Guardian Supervision Architecture
- **Age Verification**: Registration requires explicit age verification.
- **Minor Protections (< 18 / < 13)**:
  - Default private profiles; excluded from unauthenticated global discovery.
  - Direct messaging restricted to guardian-approved contacts or closed school classrooms.
  - Behavioral advertising, commercial tracking, and dark patterns are strictly prohibited.
- **Guardian Supervision Portal (`/guardian`)**:
  - Out-of-band email consent verification.
  - Real-time review of ward learning progress, course enrollments, and time spent.
  - Instant account pause or data deletion controls.

---

## 2. Authentication & Authorization Security
- **Fail-Closed Principle**: All API routes reject requests by default unless explicitly granted by JWT signature verification.
- **Role-Based Access Control (RBAC)**:
  - `STUDENT`, `EDUCATOR`, `CREATOR`, `GUARDIAN`, `MODERATOR`, `ADMIN`.
- **Token Security**: Stateless JWTs with short lifetimes (15 minutes) and HTTP-only refresh tokens.
- **Input Validation**: Strict class-validator DTO schemas on all NestJS endpoints; automated sanitization against XSS, SQL injection, and prototype pollution.

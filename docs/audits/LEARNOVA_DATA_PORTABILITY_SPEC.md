# LEARNOVA — ACADEMIC DATA PORTABILITY SPECIFICATION
**Document ID:** `LEARNOVA-SPEC-PORTABILITY-001`  
**Compliance Standard:** India DPDP Act 2023 Sec 11 & EU GDPR Article 20  
**Implementation Route:** `POST/GET /api/user/export`  
**Format:** Structured Timestamped JSON Archive (`application/json`) with SHA-256 Checksum  
**Status:** `VERIFIED COMPLETE (LOCALLY)`  

---

## 1. ARCHITECTURAL OVERVIEW

The Academic Data Portability subsystem enables authenticated scholars and educators to request an unencumbered export of their personal learning portfolio, authored publications, and community history without vendor lock-in.

### Security Definers & Access Rules
1. **Strict Ownership Validation:** Users can only export their own records (`auth.uid() = user_id`). Attempting to export another user's identifier triggers an immediate HTTP 403 Forbidden.
2. **Ephemeral In-Memory Streaming:** Exports are assembled dynamically in memory and streamed directly via HTTP response. No unencrypted export archives are stored on public disk or public S3 URLs.
3. **Cryptographic Checksum:** Every archive payload embeds a SHA-256 integrity hash calculated over the canonical data string.

---

## 2. INCLUDED VS EXCLUDED DATA CATEGORIES

### Explicitly Approved Data Categories (Included)
- **Scholar Identity:** Unique identifier, academic username, full display name, verified email, bio, academic headline, verified skills, and account creation timestamp.
- **Curriculum Enrollments:** Enrolled courses, enrollment date, syllabus completion progress percentage, completed lesson ID list, and certificate issuance records.
- **Cognitive & Adaptive Mastery (SM-2):** Tracked knowledge concept tags, cognitive stability scores, mastery percentages, and spaced repetition review timestamps.
- **Social & Scholarly Contributions:** Authored academic posts (titles, slugs, published dates, categories, upvote counts, comment counts).
- **Academic Guild Memberships:** Community guilds joined, assigned role (`MEMBER`, `MODERATOR`, `LEAD`), and join timestamp.

### Strict Security Boundaries (Excluded)
The following categories are **strictly stripped and excluded** from the export archive:
- Passwords and cryptographic argon2id/bcrypt hashes.
- Session tokens, refresh tokens, and JWT signatures.
- Parental/guardian secret consent tokens.
- Forensic snapshots and internal moderation reports.
- Internal anti-abuse, rate-limiting, and fraud prevention telemetry.

---

## 3. DATA SCHEMA & VERIFICATION TEST EVIDENCE

Verified by automated test suite `apps/web/app/api/user/export/route.spec.ts` (3/3 passing):
```typescript
export interface DataExportPayload {
  export_metadata: {
    format_version: '1.0.0';
    generated_at: string;
    user_id: string;
    checksum_sha256: string;
    legal_basis: string;
    retention_notice: string;
  };
  profile: ProfileExport;
  learning_records: {
    enrollments: EnrollmentExport[];
    adaptive_mastery_concepts: ConceptMasteryExport[];
  };
  social_contributions: {
    authored_posts: PostExport[];
    community_memberships: CommunityMembershipExport[];
  };
  security_and_privacy_boundaries: {
    excluded_sensitive_categories: string[];
    guarantee: string;
  };
}
```
Triggered directly via the user interface at `/settings` (Data & Account Controls -> "Download Academic Portfolio (.json)").

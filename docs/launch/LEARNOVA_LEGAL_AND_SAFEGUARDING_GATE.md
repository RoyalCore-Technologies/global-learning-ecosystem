# LEARNOVA — LEGAL AND SAFEGUARDING GATE (PHASE N.2)

**Date:** 2026-11-28  
**Policy:** Technical controls in code do **not** constitute legal compliance or certification. Independent qualified review (`BLK-07`) is required before any real minors or public users participate.

1. **Privacy & Data Retention Review:** Verify GDPR Art. 15/17 export (`/api/user/export`) and tombstone (`execute_user_privacy_tombstone`), backup retention windows, and Sentry PII scrubbing.
2. **Parental / Guardian Controls & Consent:** Verify COPPA/age-tier onboarding, out-of-band guardian consent token lifecycle, and `guardian_approved_contacts` workflows.
3. **Reporting & Moderation:** Verify child-safety alert escalation (`ChildSafetyOfficerGuard`), forensic evidence snapshots, and SLA procedures.
4. **Incident Response & Breach Notification:** Verify escalation contacts, breach notification timelines, and staging/production isolation.
5. **Terms, Privacy Policy & Jurisdiction Review:** Independent legal counsel sign-off on Terms of Service, Privacy Policy, and payment disclosures.

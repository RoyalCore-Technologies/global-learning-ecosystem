# Learnova — Android & iOS Mobile App Release Preparation

**Status:** Architecture & Store-Submission Checklist Ready (No Store Accounts Created)  
**Date:** December 12, 2026  

---

## 1. Mobile Strategy Comparison & Recommendation

| Option | Reuse of Existing Next.js 15 App | Native Capabilities (Push, Camera, Biometrics) | Build / Maintenance Cost | Verdict |
| :--- | :---: | :---: | :---: | :--- |
| **PWA Only** | 100% (`apps/web/app/manifest.ts`) | Limited on iOS (no reliable background push/deep links/Play billing) | Very Low | Launch companion immediately |
| **Capacitor Wrapper** | **~90%–95%** (wraps Next.js responsive UI) | **Full** (FCM/APNs push, camera, file picker, SecureStorage, App Links/Universal Links) | **Low** | **Recommended for v1 Android & iOS** |
| **React Native / Expo** | ~25% (shares `@platform/types` only; full UI rewrite) | Full | High | Consider for v2 if heavy offline/native perf needed |
| **Dedicated Native (Kotlin/Swift)** | ~10% (API contract only) | Full | Very High | Not justified for v1 |

**Recommendation:** Ship Learnova's **PWA** (`display: 'standalone'`, `#080c14`) alongside the public web launch, then wrap the production HTTPS web app with **Capacitor** for **Google Play** and **Apple App Store** v1 (`com.royalcore.learnova`), reusing all 10 locales, Arabic RTL, P2/P3 safety guards, and auth flows without maintaining duplicate UIs.

---

## 2. Mobile Technical Readiness Checklist
- **Authentication & Session:** Supabase SSR cookies + PKCE OAuth redirect using verified HTTPS deep links (`https://learnova.<domain>/auth/callback` → Android App Links `assetlinks.json` & iOS Universal Links `apple-app-site-association`). Store refresh tokens in iOS Keychain / Android EncryptedSharedPreferences via Capacitor Secure Storage (never unencrypted `localStorage`).
- **Push Notifications:** FCM (Android) & APNs (iOS) wired to existing `notifications` table — mask minor/child sender names & private message bodies on lock-screen previews (P3 parity).
- **Uploads & Permissions:** Request camera/photo-library permissions just-in-time only on avatar/submission upload; route all uploads through `R2StorageAdapter` SigV4 presigned `PUT` + malware scan gate (`CLEAN`-only download).
- **Offline & Updates:** Service worker shell caching for static UI + clear offline banner; never cache private safety/guardian/message responses offline. Remote web updates ship seamlessly via web deploy; native plugin changes ship via store updates.
- **Localization, RTL & Accessibility:** All 10 locales + `dir="rtl"` Arabic supported natively; test VoiceOver (iOS) and TalkBack (Android) before store submission.

---

## 3. Google Play Release Checklist
- **Application ID:** `com.royalcore.learnova`
- **Build Artifact:** Signed Android App Bundle (`.aab`), target API level meeting current Play policy.
- **Assets:** Adaptive launcher icon (`512x512` PNG store listing), feature graphic (`1024x500`), phone + tablet screenshots (EN + AR RTL recommended).
- **Data Safety & Privacy Policy:** Link hosted `/privacy`, disclose email/profile/UGC collection, declare encryption in transit (TLS 1.3), and provide in-app + web account deletion URL (`user_privacy_requests`).
- **Child/Family Policy Review:** Because Learnova supports `CHILD` and `TEEN` accounts, complete Google Play **Target Audience & Content / Families Policy** review before public release (no behavioral ads to minors, no unmoderated adult-to-minor DMs).
- **Rollout Track:** Internal Testing → Closed Testing (pilot educators/guardians) → Staged Production (`10%` → `50%` → `100%`).

---

## 4. Apple App Store Release Checklist
- **Bundle ID:** `com.royalcore.learnova`
- **Build Artifact:** Xcode Archive (`.ipa`) signed with Apple Distribution certificate.
- **Assets:** `1024x1024` icon (no alpha), launch screen (`#080c14`), required iPhone (6.9"/6.5") & iPad (13") screenshots.
- **Privacy Nutrition Labels & Account Deletion:** Match Apple App Privacy declarations to actual collected data; expose in-app account deletion flow (App Store Guideline 5.1.1(v)).
- **Kids / Minor Safety Compliance:** If targeting under-13 users, verify Apple Kids Category / Parental Gate rules (Guideline 1.3 — guardian verification before external links/purchases). Note: **Digital course purchases / subscriptions inside iOS/Android apps may trigger Apple In-App Purchase (IAP) / Google Play Billing rules** — obtain legal/store-policy review before enabling paid checkout inside native binaries.
- **Rollout Track:** TestFlight Internal → TestFlight External Pilot → App Store Review → Phased Release (7-day rollout).

---

## 5. External Blockers (Adult / Company Action Required)
- Google Play Console developer account (`$25` one-time registration) and Apple Developer Program (`$99/yr`).
- Legal/store-policy review for minor/child-directed listings and in-app payment rules (IAP vs. web-only purchase).
- Native signing certificates/keystores stored in secure CI vault (never committed to Git).

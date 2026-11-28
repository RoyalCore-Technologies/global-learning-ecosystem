# LEARNOVA — INFORMATION ARCHITECTURE & SITEMAP SPECIFICATION
**Version:** 2.0.0

---

## 1. Global Sitemap & Navigation Tree

```
LEARNOVA GLOBAL PLATFORM
├── Public Exploration
│   ├── / (Landing Page & Hero Discovery)
│   ├── /pricing (Subscription & Guild Tiers)
│   ├── /demo (RSBVP 5-Station Exhibition Tour)
│   └── /manifest.webmanifest (PWA Mobile Configuration)
├── Authentication & Identity
│   ├── /auth/login (Secure Session Sign-In)
│   ├── /auth/register (Step-by-step Onboarding)
│   └── /guardian (Parental Consent & Child Safety Portal)
├── Core Learning Platform
│   ├── /dashboard (Learner Progression, Mastery Rings, Milestones)
│   ├── /courses (Curated Catalog & Advanced Filter Search)
│   ├── /courses/[id] (Interactive Syllabus, Code Lab, Verifiable Certificate)
│   └── /ai-assistant (Prompt-Shielded Socratic Cognitive Companion)
├── Social & Collaboration Nexus
│   ├── /explore (Academic Feed, Research Notes, LaTeX Insights)
│   ├── /explore/create (Dual-Tab Markdown/LaTeX Composer)
│   ├── /communities (Guild & Group Directory)
│   ├── /communities/[slug] (Channels: Announcements, Discussions, Q&A, Study Rooms)
│   ├── /posts/[slug] (Deep Academic Discussions & Citations)
│   └── /notifications (Endorsements, Comments, Alerts, Delivery Preferences)
├── Creator & Educator Studios
│   ├── /creator (Curriculum Builder, Drag-and-Drop Modules, Subscriptions)
│   └── /profile/[username] (Public Portfolio, Research Credentials, Activity)
└── Profile & Personalization
    ├── /profile/edit (Language, Theme, Personal Settings)
    ├── /profile/safety (DPDP / COPPA Child Safety & Supervision)
    └── /bookmarks (Saved Insights, References, Proofs)
```

---

## 2. Global Navigation Hierarchy

### Desktop Layout (`>= 1024px`)
- **Left Sidebar**: Primary platform destinations (Dashboard, Explore, Courses, Communities, AI Companion, Creator Studio, Bookmarks).
- **Top Navbar**:
  - Brand Logo & Home Anchor.
  - Global Command Palette Search (`⌘K` / `Ctrl+K`).
  - Quick Socratic AI Tutor Launcher.
  - Language Selector (10 languages with native labels and BCP 47 codes).
  - Theme Switcher (Light, Dark, System).
  - Notification Center icon with live unread counter.
  - User Avatar with quick settings dropdown.

### Mobile & Tablet Layout (`< 1024px`)
- **Top Bar**: Minimal header with Brand Logo, Search trigger, Language switcher, and Notification icon.
- **Bottom Navigation Bar**: Fixed bottom navigation pill bar with 5 primary touch anchors: Home/Explore, Courses, Socratic AI, Communities, Profile.
- **Off-Canvas Drawers**: Preferences, Study Room table lists, and lesson syllabus collapsible drawers.

# LEARNOVA — UI/UX INTERACTION & FLOW SPECIFICATIONS
**Version:** 2.0.0

---

## 1. Screen-by-Screen Interaction Specifications

### Screen 1: Unified Command Palette (`Cmd+K`)
- **Trigger**: Global keyboard shortcut `Cmd+K` / `Ctrl+K`, top navbar search click, or `/` key.
- **Search Scope**: Courses, Communities, Academic Insights, Platform Actions.
- **Filtering**: Category pill selector (`ALL`, `COURSE`, `COMMUNITY`, `INSIGHT`, `ACTION`).
- **Keyboard Navigation**: `ArrowDown` / `ArrowUp` cycle through items; `Enter` executes navigation; `Escape` closes modal.
- **Accessibility**: `role="dialog"`, `aria-modal="true"`, focus auto-locked on search input upon mount.

### Screen 2: Interactive In-Browser Code Lab & AST Checker
- **Location**: `/courses/[id]` -> Lesson View.
- **Interaction**:
  - Live code playground for algorithmic exercises (e.g. Raft consensus heartbeat calculation, binary search boundary checks).
  - One-click "Run Verification" button triggers safe AST-level syntactic and invariant simulation.
  - Immediate terminal-style diagnostic panel showing invariant satisfaction, cycle latency, and correctness.
- **Rubric Submissions**:
  - Students submit assignments via the Submission Modal.
  - Rubric grades 4 criteria: Mathematical Derivation, Algorithmic Invariants, Boundary Cases, Proof Documentation.

### Screen 3: Creator Curriculum Builder & Tier Manager
- **Location**: `/creator`.
- **Module Reordering**:
  - Up and Down reordering controls instantly update module index ordering.
  - Displays lesson counts, module drafts, and publication status.
- **Subscription Tiers**:
  - Interactive configuration for Free, Supporter ($9/mo), and Research Guild ($29/mo) tiers.
  - Transparent revenue breakdown displaying platform fees and net creator disbursement.

### Screen 4: Notification Center & Preferences Drawer
- **Location**: `/notifications`.
- **Filtering**: `All Notifications`, `Unread`, `Endorsements`, `Discussions`.
- **Live Counter**: Unread indicator decreases dynamically when items are marked read.
- **Preferences Drawer**: Settings button reveals toggleable preferences for Email Digests, Push Notifications, Peer Endorsements, Study Group Invites, and Curriculum Updates.

# LEARNOVA — GLOBAL DESIGN SYSTEM SPECIFICATION
**Version:** 2.0.0  
**Design Philosophy:** Knowledge over popularity • Learning over endless scrolling • Accessibility by design

---

## 1. Brand Identity & Visual Language
Learnova is an academic-first, distraction-free global learning ecosystem designed for serious scholars, educators, creators, and lifelong researchers.

- **Tone**: Sophisticated, rigorous, clean, and empowering.
- **Aesthetics**: High-contrast, deep academic slate surfaces, vibrant indigo/violet illumination, crisp typographical hierarchies, and zero noisy engagement-farming gimmicks.

---

## 2. Typography Hierarchy
Learnova standardizes on modern system font fallbacks anchored by Inter for UI prose, JetBrains Mono for mathematical code, and KaTeX for LaTeX mathematical formulas.

| Token | Family | Weight | Size (Desktop) | Line Height | Usage |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `font-display` | Inter, sans-serif | 800 (Bold) | 2.5rem (40px) | 1.1 | Landing hero titles, primary brand headlines |
| `font-h1` | Inter, sans-serif | 700 (Bold) | 1.875rem (30px)| 1.2 | Page titles (Dashboard, Courses, Communities) |
| `font-h2` | Inter, sans-serif | 600 (Semibold)| 1.5rem (24px) | 1.3 | Module headers, section dividers |
| `font-h3` | Inter, sans-serif | 600 (Semibold)| 1.25rem (20px) | 1.35| Card titles, modal headers |
| `font-body` | Inter, sans-serif | 400 (Regular) | 0.875rem (14px)| 1.5 | Primary body text, discussion comments |
| `font-small` | Inter, sans-serif | 400 (Regular) | 0.75rem (12px) | 1.4 | Badges, meta tags, timestamps |
| `font-mono` | JetBrains Mono, monospace | 500 (Medium) | 0.8125rem (13px)| 1.6 | Code snippets, AST invariant proofs, KaTeX math |

---

## 3. Color Tokens & Semantic Palettes
Learnova operates on an adaptive token system supporting **Dark (Default)**, **Light**, and **System** themes.

### Neutral Scale (Slate Core)
- `slate-950` (`#030712`): Absolute background canvas (Dark mode base).
- `slate-900` (`#0f172a`): Surface cards, primary elevated panels.
- `slate-800` (`#1e293b`): Surface borders, divider rules, subtle interactive states.
- `slate-700` (`#334155`): Hover borders, inactive pill controls.
- `slate-400` (`#94a3b8`): Secondary body text, icons, meta descriptions.
- `slate-100` (`#f1f5f9`): Primary high-contrast text headlines.

### Semantic Brand Accents
- `brand-indigo-500` (`#6366f1`): Primary brand action, focal highlights, active navigation tabs.
- `brand-indigo-600` (`#4f46e5`): Primary button hover, pressed actions.
- `emerald-500` (`#10b981`): Verified proofs, academic accuracy endorsements, passing test invariants.
- `amber-500` (`#f59e0b`): Prerequisite warnings, guardian supervision alerts, draft indicators.
- `cyan-500` (`#06b6d4`): Real-time collaborative presence, study room activity.
- `rose-500` (`#f43f5e`): High-severity safety violations, destructive actions (delete, unenroll).

---

## 4. Spacing, Grid & Elevations
- **Base Grid Unit**: `4px` (`0.25rem`).
- **Scale**:
  - `space-1`: 4px | `space-2`: 8px | `space-3`: 12px | `space-4`: 16px
  - `space-6`: 24px | `space-8`: 32px | `space-12`: 48px | `space-16`: 64px
- **Border Radius**:
  - `rounded-lg`: 8px (Pills, inputs, icon containers).
  - `rounded-xl`: 12px (Cards, dropdowns, primary buttons).
  - `rounded-2xl`: 16px (Modals, command palette, hero containers).
- **Elevations (Shadows)**:
  - `elevation-low`: `0 1px 3px rgba(0,0,0,0.3)`
  - `elevation-mid`: `0 4px 6px -1px rgba(0,0,0,0.5), 0 2px 4px -2px rgba(0,0,0,0.5)`
  - `elevation-high`: `0 20px 25px -5px rgba(0,0,0,0.7), 0 8px 10px -6px rgba(0,0,0,0.7)`

---

## 5. Motion, Focus & Accessibility Principles
- **Transitions**: Standard timing `cubic-bezier(0.16, 1, 0.3, 1)` with `150ms` (hover) and `250ms` (modals/drawers).
- **Reduced Motion**: All CSS animations respect `@media (prefers-reduced-motion: reduce)` by resetting duration to `0.01ms`.
- **Keyboard Trapping**: Modals trap focus; `Escape` dismisses overlays; `Tab` / `Shift+Tab` navigates dialog items.

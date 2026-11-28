# LEARNOVA — ACCESSIBILITY & INCLUSIVE DESIGN SPECIFICATION (WCAG 2.1 AA/AAA)
**Version:** 2.0.0

---

## 1. Core Accessibility Standards
Learnova complies with **WCAG 2.1 Level AA** standards with selective Level AAA provisions for contrast and readability.

### Contrast Ratios
- **Prose Text**: Minimum contrast ratio of `7:1` against card and background surfaces (exceeds AAA requirement).
- **Interactive Controls & Icons**: Minimum contrast ratio of `4.5:1` against adjacent background colors.
- **Focus Rings**: High-visibility `ring-2 ring-indigo-500` outline with `2px` offset on all keyboard-focused elements.

### Keyboard Navigation & Focus Management
- **Skip Links**: Accessible "Skip to main content" link at the top of every document root.
- **Modal Focus Traps**: When modals (Command Palette, Rubric Modal, Certificate Modal) open:
  1. Focus moves to the primary input or first focusable control.
  2. Tab navigation cycles exclusively within the modal container.
  3. Pressing `Escape` closes the modal and returns focus to the triggering element.

### Screen Reader Support
- **Landmark Regions**: Semantic HTML elements (`<header>`, `<nav>`, `<main>`, `<aside>`, `<footer>`).
- **Live Regions**: Asynchronous AI streams and Toast notifications use `aria-live="polite"` to avoid disorienting audio interruptions.
- **Accessible Icons**: Every standalone icon button includes an explicit `aria-label` or visually hidden description.

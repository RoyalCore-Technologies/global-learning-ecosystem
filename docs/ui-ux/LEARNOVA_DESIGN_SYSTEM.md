# Learnova Design System (`@platform/web` & `@platform/ui`)

## 1. Visual Philosophy & Light-Theme-First Direction

Learnova adopts a high-clarity, **light-theme-first** academic interface built for long-form reading, structured coursework, mathematical proofs, peer collaboration, and creator tooling, with full class-based **Dark** and **System** theme support.

- **Default Theme:** `light` (`ThemeProvider` default in `apps/web/lib/theme/theme-context.tsx` and SSR HTML root class in `apps/web/app/layout.tsx`).
- **FOUC Prevention:** A pre-hydration inline script in `apps/web/app/layout.tsx` (`<head>`) resolves saved `localStorage` preference (`learnova-theme`) or `prefers-color-scheme` and sets `html.light` / `html.dark` before first paint (`suppressHydrationWarning` on `<html>`).
- **Color Architecture:** Semantic RGB CSS variables in `apps/web/app/globals.css` (`:root, html.light` and `html.dark`) mapped into Tailwind CSS tokens in `apps/web/tailwind.config.ts` (`darkMode: 'class'`).

---

## 2. Semantic Color Tokens

Defined in `apps/web/app/globals.css` and `apps/web/tailwind.config.ts`, with shared reference constants in `packages/ui/src/tokens.ts` (`LIGHT_THEME_COLORS`, preserved `THEME_COLORS`, and `ROLE_THEMES`).

| Token | Light Mode (`html.light`) | Dark Mode (`html.dark`) | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-base` (`surface.base`) | `#F8FAFC` | `#080C14` | Application canvas background |
| `--bg-card` (`surface.card`) | `#FFFFFF` | `#0F172A` | Cards, panels, sheets, modals |
| `--bg-elevated` (`surface.elevated`) | `#FFFFFF` | `#161E31` | Popovers, menus, raised surfaces |
| `--bg-subtle` (`surface.subtle`) | `#F1F5F9` | `#131B2E` | Inputs, secondary tabs, table headers |
| `--border-subtle` (`surface.border`) | `#E2E8F0` | `#1E293B` | Card hairlines, dividers, form borders |
| `--text-primary` (`foreground`) | `#0F172A` | `#F8FAFC` | Headings, body copy, primary labels |
| `--text-secondary` (`foreground-secondary`) | `#334155` | `#CBD5E1` | Secondary prose, descriptions |
| `--text-muted` (`muted-foreground`) | `#64748B` | `#94A3B8` | Timestamps, metadata, placeholders |
| `--accent-primary` (`primary`) | `#2563EB` | `#6366F1` | Primary CTAs, active nav, focus rings |
| `--accent-ai` (`ai`) | `#7C3AED` | `#8B5CF6` | AI Knowledge Core / Cognitive Scaffold |
| `--accent-verified` (`verified`) | `#059669` | `#10B981` | Verified educators, completed milestones |

---

## 3. Typography & Multilingual Support

- **Font Stack:** `apps/web/tailwind.config.ts` configures `Inter` with system UI fallbacks plus RTL/CJK/Indic fallback compatibility (`Noto Sans`, `Noto Sans Arabic`, `Noto Sans Devanagari`, `Noto Sans JP`, `system-ui`).
- **Directionality (`LTR` / `RTL`):** All 10 supported platform languages (including Arabic `ar` RTL) use CSS logical utilities (`start`, `end`, `ps-`, `pe-`, `rtl:rotate-180` on pagination/navigation arrows) rather than left/right physical assumptions.

---

## 4. UI Primitive Library (`apps/web/components/ui/`)

All reusable primitives use semantic surface/foreground tokens and visible keyboard focus rings (`focus-visible:ring-2 focus-visible:ring-primary`):

- **Core Controls:** `Button` (`button.tsx`), `Input` / `Textarea` (`input.tsx`), `Select` (`select.tsx`), `Badge` / `MasteryBadge` (`badge.tsx`).
- **Containers & Overlays:** `Card` (`card.tsx`), `Dialog` (`dialog.tsx`), `ConfirmDialog` (`confirm-dialog.tsx`), `Drawer` (`drawer.tsx`), `Dropdown` (`dropdown.tsx`), `Tooltip` (`tooltip.tsx`).
- **Navigation & Progress:** `Tabs` (`tabs.tsx`), `Breadcrumbs` (`breadcrumbs.tsx`), `Pagination` (`pagination.tsx`), `Accordion` (`accordion.tsx`), `ProgressBar` (`progress.tsx`), `CircularProgress` (`circular-progress.tsx`).
- **Feedback & Status:** `Skeleton`, `EmptyState`, `ErrorState` (`feedback.tsx`), `ToastProvider` / `useToast` (`toast.tsx`), `NetworkStatus` (`network-status.tsx`), `KeyboardShortcuts` (`keyboard-shortcuts.tsx`), `Avatar` / `AvatarStack` (`avatar.tsx`, `avatar-stack.tsx`), `CodeBlock` (`code-block.tsx`).

---

## 5. Responsive Shell & Navigation

- **Global App Shell (`apps/web/components/layout/app-shell.tsx`):**
  - **Desktop (`>= lg`):** Collapsible left `Sidebar` (`sidebar.tsx`), sticky `TopNavbar` (`top-navbar.tsx`), optional right contextual aside (`xl`), `#main-content` skip-link target.
  - **Tablet (`md`–`lg`):** Collapsed sidebar mode toggle + stacked contextual aside below main column (preventing narrow compressed grids).
  - **Mobile (`< md`):** `Drawer`-backed slide-over navigation menu, mobile Search / Command Palette trigger in `TopNavbar`, and `MobileBottomNav` (`mobile-bottom-nav.tsx`).
- **Public Shell (`apps/web/components/layout/public-header.tsx`):** Used across landing (`/`), demo (`/demo`), pricing (`/pricing`), and auth pages with theme toggle, language selector, and responsive mobile drawer menu.

# LEARNOVA — REUSABLE COMPONENT LIBRARY SPECIFICATION
**Version:** 2.0.0

---

## 1. Core UI Primitives

### `Button`
- **Variants**: `primary`, `secondary`, `outline`, `ghost`, `destructive`.
- **Sizes**: `sm` (h-8, px-3, text-xs), `md` (h-10, px-4, text-sm), `lg` (h-12, px-6, text-base).
- **States**: Default, Hover, Active, Disabled, Loading (with inline SVG spinner).

### `Card`
- **Variants**: `default` (slate-900 border slate-800), `elevated` (slate-800/80 with drop shadow), `interactive` (hover:border-slate-700 transition).
- **Subcomponents**: `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`.

### `CircularProgress`
- **Purpose**: Displays progress percentages (e.g. 75% Distributed Systems, 33% Quantum Mechanics).
- **Props**: `value: number`, `size?: number`, `strokeWidth?: number`, `color?: string`, `ariaLabel?: string`.
- **Animation**: SVG `stroke-dashoffset` transition with reduced-motion fallback.

### `Avatar` & `AvatarStack`
- **Avatar**: Displays user photo or dual-letter monogram with online/offline status ring.
- **AvatarStack**: Displays overlapping peer study participants with `+N` overflow indicator.

### `Toast`
- **Variants**: `success`, `error`, `warning`, `info`.
- **Behavior**: Auto-dismisses after 4 seconds; supports action buttons; announced to screen readers via `aria-live="polite"`.

### `Breadcrumbs`
- **Structure**: Hierarchical navigation chain (`Courses` > `Computer Science` > `Distributed Systems`).

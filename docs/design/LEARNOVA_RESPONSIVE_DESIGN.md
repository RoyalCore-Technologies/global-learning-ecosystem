# LEARNOVA — RESPONSIVE DESIGN & VIEWPORT ADAPTATION SPECIFICATION
**Version:** 2.0.0

---

## 1. Breakpoint Grid Matrix

| Breakpoint | Minimum Width | Target Devices | Layout Behavior |
| :--- | :--- | :--- | :--- |
| `xs` | `< 640px` | Mobile smartphones (iPhone, Pixel) | Single column, fixed bottom nav, off-canvas drawers |
| `sm` | `640px` | Large phones, small tablets | 2-column card grids, condensed top navbar |
| `md` | `768px` | Medium tablets (iPad portrait) | Collapsible sidebar, full modal dialogs |
| `lg` | `1024px` | Desktop displays, iPad landscape | Permanent 240px sidebar, multi-column feeds |
| `xl` | `1280px` | High-res desktop monitors | 3-column feed with contextual right-side widget panel |
| `2xl`| `1536px` | Ultra-wide monitors | Centered max-w-7xl content container with comfortable margins |

---

## 2. Touch Target & Accessibility Guidelines
- **Minimum Touch Targets**: All interactive buttons, icons, and menu items maintain a minimum clickable area of `44px × 44px`.
- **Text Scaling**: Body prose scales gracefully up to 200% zoom without truncation or horizontal clipping.
- **Tables & Code Blocks**: Horizontal scrolling wrapped in overflow containers with visual scroll indicators.

# Train Start Page — UI/UX Improvement Proposal

## Executive Summary

The `/player` route's start form (`RideStartForm.svelte`) is functional but visually plain and
cluttered. This proposal restructures it using card-based layouts, progressive disclosure, and
a clear visual hierarchy following the app's Sage Light design system and DESIGN.md rules.

---

## Current State Analysis

### What exists today

The start form (`src/routes/player/RideStartForm.svelte`) presents:

| Element | Current treatment |
|---------|------------------|
| Sport picker | Plain `<select>` dropdown |
| Location (Indoor/Outdoor) | Plain `<select>` dropdown |
| Sensor source | Plain `<select>` dropdown |
| Connect device | Button with reason text below |
| Thresholds | Collapsible `<details>` section |
| Course selection | Plain `<select>` (indoor only) |
| Virtual shifting | Checkbox |
| Beep before step | Checkbox |
| Keep screen on | Checkbox |
| Start button | Standard button at bottom |

### Problems identified

1. **No visual hierarchy** — All fields look equal; nothing guides the eye to the primary action
2. **Cluttered** — 8+ form controls visible at once with no grouping
3. **Poor mobile UX** — Not optimized for thumb-friendly interaction on phones
4. **Missing context** — No visual indication of selected sport/mode
5. **No progressive disclosure** — Advanced options (thresholds, courses) compete with essentials
6. **Plain aesthetics** — Default browser form styling without cards, spacing, or visual grouping
7. **Weak CTA** — Start button doesn't stand out as the primary action

---

## Internet Research: Best Practices

### From fitness app UX research (Stormotion, 2025)

- **Seamless onboarding**: Users should start their first workout within 60 seconds
- **Smooth workout tracking**: Limit to 3 steps maximum; fewer taps = better retention
- **Progressive onboarding**: Introduce features gradually, not all at once
- **Bold CTAs**: Use prominent "Start Workout" buttons
- **Minimize distractions**: Keep only essential elements visible

### From Strava redesign case study (Steven Merickson)

- **Button sizing**: Primary buttons increased 42% for cyclists' gloves and phone mounts
- **Condense information**: Important metrics in one view
- **Accessible placement**: Buttons away from screen edges, in thumb-reachable areas
- **Clear visual hierarchy**: Primary vs secondary actions distinguished

### From general fitness app UX best practices

- **Card-based layouts** for grouping related options
- **Large touch targets** (48px+ minimum, 56px+ preferred for primary actions)
- **Visual feedback** on selection state
- **Empty states** with guidance for new users
- **Mobile-first** design with thumb-friendly zones

---

## Proposed Design

### Design Principles

1. **One primary action**: A large, prominent "Start Ride" button
2. **Progressive disclosure**: Essentials first, advanced options collapsible
3. **Card-based grouping**: Related options grouped in visual cards
4. **Visual sport/mode selector**: Toggle buttons instead of dropdowns
5. **Sage Light theme**: Using the app's default color scheme tokens
6. **Mobile-first**: Thumb-friendly layout with 56px+ touch targets

### Proposed Layout

```
┌─────────────────────────────────────┐
│         Start Your Ride             │  ← Page title
├─────────────────────────────────────┤
│                                     │
│  ┌─────────────────────────────┐    │
│  │   Sport                     │    │  ← Card 1: Sport & Mode
│  │   [🚴 Cycling] [🏃 Running] │    │     (visual toggle buttons)
│  │                             │    │
│  │   Mode                      │    │
│  │   [🏠 Indoor] [🗺️ Outdoor]  │    │
│  └─────────────────────────────┘    │
│                                     │
│  ┌─────────────────────────────┐    │
│  │   Devices & Source          │    │  ← Card 2: Connection
│  │                             │    │
│  │   [Connect a device]        │    │     (primary secondary action)
│  │   Chrome will list nearby   │    │
│  │   Bluetooth devices...      │    │
│  │                             │    │
│  │   Source: [● Devices]       │    │     (radio toggle)
│  │            [○ Simulator]    │    │
│  └─────────────────────────────┘    │
│                                     │
│  ┌─────────────────────────────┐    │
│  │   ⚙️ More options         ▼ │    │  ← Card 3: Collapsible advanced
│  │                             │    │     (progressive disclosure)
│  │   (when expanded:)          │    │
│  │   • Thresholds (FTP/HR)     │    │
│  │   • Course selection        │    │
│  │   • Virtual shifting        │    │
│  │   • Beep before step        │    │
│  │   • Keep screen on          │    │
│  └─────────────────────────────┘    │
│                                     │
│  ┌─────────────────────────────┐    │
│  │                             │    │
│  │      🚀  START RIDE  🚀     │    │  ← Primary CTA (large, prominent)
│  │                             │    │
│  └─────────────────────────────┘    │
│                                     │
└─────────────────────────────────────┘
```

### Key Changes

| Aspect | Current | Proposed |
|--------|---------|----------|
| Sport selector | Dropdown | Visual toggle buttons with icons |
| Mode selector | Dropdown | Visual toggle buttons with icons |
| Sensor source | Dropdown | Radio toggle buttons |
| Advanced options | Mixed with essentials | Collapsible card |
| Start button | Standard size | Large, prominent CTA (min 56px height) |
| Layout | Flat form | Card-based grouping |
| Visual hierarchy | None | Clear primary/secondary/tertiary |

---

## Implementation Plan

### Phase 1: Visual Restructure (Low risk)

1. Wrap form sections in card containers with proper spacing
2. Replace dropdowns for Sport and Mode with toggle button groups
3. Replace sensor source dropdown with radio toggle
4. Move advanced options (thresholds, courses, shifting, beep, wake) into a collapsible card
5. Style the Start button as a large, prominent CTA

### Phase 2: Enhanced UX (Medium risk)

1. Add sport/mode icons for visual recognition
2. Add selection state feedback (checked/highlighted states)
3. Improve empty states and guidance text
4. Add smooth transitions (respecting `prefers-reduced-motion`)

### Phase 3: Polish (Low risk)

1. Refine spacing and typography
2. Ensure AA contrast in all color schemes
3. Test on mobile viewports (375px, 768px, 1280px)
4. Add e2e tests for the new interactions

---

## Design System Compliance

This proposal follows:

- **DESIGN.md Rule 2 (Progressive disclosure)**: Advanced options in collapsible section
- **DESIGN.md Rule 4 (Workout-time screens)**: Large touch targets (56px+), one primary action
- **DESIGN.md Rule 5 (Permissions in context)**: Connect button with rationale text
- **DESIGN.md Rule 7 (Data-first tone)**: Minimal text, labels are 1-3 words
- **AGENTS.md Constraint 6**: >=16px mobile targets, AA contrast, visible focus
- **Sage Light scheme**: Uses `--color-*` tokens from `schemes.css`

### Color Tokens Used

| Token | Sage Light Value | Usage |
|-------|-----------------|-------|
| `--color-bg` | `#eef1ec` | Page background |
| `--color-surface` | `#f9fbf8` | Card backgrounds |
| `--color-text` | `#25301f` | Primary text |
| `--color-muted` | `#4f5d4c` | Secondary text |
| `--action` | `#476645` | Primary button |
| `--color-on-action` | `#ffffff` | Button text |
| `--color-border` | `#d5ddd2` | Card borders |
| `--color-control-border` | `#6f7d6b` | Input borders |

---

## Mockup

See `mockup.html` for an interactive HTML mockup using the Sage Light color scheme.

---

## Risks and Mitigations

| Risk | Mitigation |
|------|-----------|
| Breaking existing e2e tests | Update tests alongside changes; run `npm run test:e2e` |
| Accessibility regression | Follow DESIGN.md rules; run `npm run test:agentic` for contrast checks |
| Performance on low-power phones | Keep DOM simple; no heavy animations; respect reduced motion |
| User confusion from layout change | Clear visual hierarchy; familiar patterns (toggle buttons, cards) |

---

## References

- [DESIGN.md](../../docs/DESIGN.md) — Seven design rules
- [Stormotion: Fitness App UX](https://stormotion.io/blog/fitness-app-ux/) — Onboarding and tracking best practices
- [Steven Merickson: Strava Redesign](https://www.stevenmerickson.com/strava.html) — Cycling app UX case study
- [Sage Light scheme](../../src/routes/schemes.css) — Default color scheme tokens

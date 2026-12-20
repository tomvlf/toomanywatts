# Rider Cockpit Redesign — 10 Proposals

## Current State Problems

The `/player` cockpit (`RideCockpit.svelte`) suffers from:

1. **Scrolling required** — Multiple panels stacked vertically exceed one phone screen
2. **Prominence imbalance** — "App"/"Devices" buttons and "Discard session" are too prominent
3. **Useful info too small** — Cadence, HR, Elapsed, Distance, Speed are in small stats strips
4. **No visual hierarchy** — Everything looks like a settings panel, not a ride dashboard
5. **Destructive actions too accessible** — "Discard session" is one tap away

## Research Findings

From competitive analysis of Zwift, TrainerRoad, Sufferfest, Rouvy, Garmin Edge, and Strava:

- **Multiple data screens**: Users swipe between layouts (Garmin, Strava)
- **Customizable fields**: Users choose metrics to display (Zwift, Garmin)
- **Workout profile visualization**: All training apps show workout as graph/timeline
- **Large primary metric**: Power is always the biggest number
- **Target vs Actual**: Clear comparison of target vs current power
- **Interval countdown**: Large timer for current interval
- **Step navigation**: Back/skip/extend controls
- **ERG toggle**: For smart trainer control
- **Color coding**: Green=on target, red=off target, zone colors

---

## The 10 Proposals

| # | Name | Inspired By | Risk | Effort |
|---|------|-------------|------|--------|
| 1 | Conservative Reorder | — | Low | Low |
| 2 | Card-Based Refresh | — | Low | Medium |
| 3 | Dashboard Layout | — | Medium | Medium |
| 4 | Minimalist Ride Mode | — | High | High |
| 5 | Immersive HUD | Zwift | Very High | Very High |
| 6 | Multi-Screen Swipe | Garmin/Strava | Medium | Medium |
| 7 | TrainerRoad-Style | TrainerRoad | Low | Medium |
| 8 | Zwift-Style Customizable | Zwift | Medium | High |
| 9 | Sufferfest-Style Guided | Sufferfest | Medium | Medium |
| 10 | Map-First Outdoor | Rouvy/Garmin | Medium | Medium |

---

## Quick Comparison

```
P1:  [Top bar] [Hero] [Stats] [Collapsible] [Dock]           → Reordered
P2:  [Hero card] [Target card] [Stats card] [Collapsible]    → Card-based
P3:  [Power|Target] [Progress] [Stats grid 2x3] [Dock]       → Dashboard
P4:  [HUGE Power] [Target] [Time] [Pause]                    → Minimal
P5:  [Gauge] [Overlays] [Ticker] [Dock]                      → Immersive
P6:  [Screen 1] ←→ [Screen 2] ←→ [Screen 3]                  → Swipeable
P7:  [Power huge] [Profile graph] [Countdown] [Controls]     → TrainerRoad
P8:  [Customizable grid] [Workout bar] [Dock]                → Zwift HUD
P9:  [Coach card] [Power ring] [Progress ring] [Dock]        → Sufferfest
P10: [Full map/profile] [Metric overlays] [Dock]             → Map-first
```

---

## Interactive Prototypes

Open `index.html` to view all 10 interactive HTML prototypes.

---

## Detailed Proposals

### Original 5
- [proposal-1-conservative.md](proposal-1-conservative.md)
- [proposal-2-card-based.md](proposal-2-card-based.md)
- [proposal-3-dashboard.md](proposal-3-dashboard.md)
- [proposal-4-minimalist.md](proposal-4-minimalist.md)
- [proposal-5-immersive.md](proposal-5-immersive.md)

### New 5 (Competitive Analysis)
- [proposal-6-multi-screen.md](proposal-6-multi-screen.md) — Garmin/Strava style
- [proposal-7-trainerroad.md](proposal-7-trainerroad.md) — TrainerRoad style
- [proposal-8-zwift-hud.md](proposal-8-zwift-hud.md) — Zwift customizable HUD
- [proposal-9-sufferfest.md](proposal-9-sufferfest.md) — Sufferfest guided
- [proposal-10-map-first.md](proposal-10-map-first.md) — Map-first outdoor

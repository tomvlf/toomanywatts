# Proposal 3: Dashboard Layout

**Risk**: Medium | **Effort**: Medium | **Scrolling**: No scrolling, fits one screen

## Concept

Transform the cockpit into a proper dashboard with a clear Z-pattern: hero metrics at top, secondary info in a grid, controls in a fixed bottom dock. Everything fits one screen.

## Design Principles

1. **Hero section**: Power/Pace + Target side by side or stacked
2. **Progress section**: Workout profile or elapsed/total time
3. **Stats grid**: 2x2 or 3x2 grid of secondary metrics
4. **Fixed dock**: Primary actions always at bottom
5. **No scrolling**: Use `100dvh` and flex layout

## Layout

```
┌─────────────────────────────────────┐
│ ● Recording              [≡]        │  ← Slim top bar (48px)
├─────────────────────────────────────┤
│  ┌──────────────┐  ┌──────────────┐ │
│  │   POWER      │  │   TARGET     │ │  ← Hero row
│  │              │  │              │ │
│  │    250 W     │  │   260 W      │ │
│  │  Z4 Threshold│  │ [+][−]       │ │
│  └──────────────┘  └──────────────┘ │
├─────────────────────────────────────┤
│  Step 3 of 8 · 12:30 / 45:00        │  ← Progress info
│  ▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░░  │  ← Progress bar
├─────────────────────────────────────┤
│  ┌────────┐  ┌────────┐  ┌────────┐ │
│  │Cadence │  │   HR   │  │Distance│ │  ← Stats grid (2 rows)
│  │   90   │  │  145   │  │ 15.2km │ │
│  └────────┘  └────────┘  └────────┘ │
│  ┌────────┐  ┌────────┐  ┌────────┐ │
│  │ Speed  │  │ Energy │  │  GPS   │ │
│  │ 32km/h │  │  245kJ │  │ 45 fix │ │
│  └────────┘  └────────┘  └────────┘ │
├─────────────────────────────────────┤
│  [⏸ Pause]  [Finish and save]       │  ← Fixed dock (sticky)
└─────────────────────────────────────┘
```

## Key Changes

| Aspect | Current | Proposed |
|--------|---------|----------|
| Layout | Vertical stack, scrolls | Grid/flex, fits screen |
| Power | Medium card | Hero, half-width |
| Target | Separate card | Side-by-side with power |
| Stats | Two strips | 2x3 grid |
| Workout info | In workout panel | Progress bar at top |
| Controls | Scattered panels | Fixed bottom dock |
| Map | Separate panel | Hidden behind menu |

## Technical Approach

```css
.ride {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  overflow: hidden;
}

.hero-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
}

.dock {
  position: sticky;
  bottom: 0;
  margin-top: auto;
}
```

## Workout Mode

When a workout is active, replace the stats grid with:
- Current step info
- Countdown timer (large)
- Next step preview
- Step controls (Back, Skip, +1min, ERG)

## Outdoor Mode

Map accessible via a button in the top bar that opens a modal/overlay, not inline.

## Pros

- No scrolling, everything visible
- Clear information hierarchy
- Professional dashboard feel
- Works for both workout and free ride modes

## Cons

- Requires significant restructuring
- Need to handle different screen sizes carefully
- Map and advanced controls hidden (need discoverability)

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — complete restructure
- `src/lib/contexts/riding/ui/WorkoutPanel.svelte` — adapt for dashboard
- Possibly new components for stats grid

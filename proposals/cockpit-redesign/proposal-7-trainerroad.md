# Proposal 7: TrainerRoad-Style Classic

**Inspired by**: TrainerRoad live workout display
**Risk**: Low | **Effort**: Medium | **Scrolling**: Minimal

## Concept

The proven TrainerRoad layout: large power number, target comparison, interval countdown, and workout profile graph. Clean, focused, no distractions.

## Layout

```
┌─────────────────────────────────────┐
│ ● Recording    Sweet Spot · 45min   │
├─────────────────────────────────────┤
│                                     │
│         250 W                       │  ← Current Power (HUGE)
│         ▓▓▓▓▓▓▓▓▓▓▓▓▓              │  ← Target marker
│         Target: 260 W (102% FTP)    │
│                                     │
│    ● On target · Z4 Threshold       │  ← Status
│                                     │
├─────────────────────────────────────┤
│  Step 3 of 8 · Main Set             │
│  ▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░░░░░░░░   │  ← Workout profile
│  0:00        12:30        45:00     │
├─────────────────────────────────────┤
│  ⏱ 2:45 left    Next: 280W · 5:00   │  ← Countdown + next
├─────────────────────────────────────┤
│  Cadence 90 · HR 145 · Elapsed 12:30│  ← Compact stats
├─────────────────────────────────────┤
│ [←Back] [Skip→] [+1min] [ERG on]    │  ← Step controls
├─────────────────────────────────────┤
│         [ ⏸ PAUSE ]  [Finish]       │  ← Dock
└─────────────────────────────────────┘
```

## Key Elements

1. **Power display**: Largest element, with target marker overlay
2. **Status indicator**: Color-coded (green=on target, red=off target)
3. **Workout profile**: Horizontal bar chart of all steps
4. **Countdown**: Large timer for current interval
5. **Next step**: Preview of upcoming interval
6. **Step controls**: Back, Skip, Extend, ERG toggle
7. **Color coding**: Zone colors throughout

## Color Coding

| State | Color |
|-------|-------|
| On target | Green (zone color) |
| Under target | Blue |
| Over target | Red |
| Rest step | Gray |

## Pros

- Proven design used by millions of cyclists
- Clear target vs actual comparison
- Workout profile gives context
- Simple, no learning curve

## Cons

- Less visual flair
- Fixed layout, not customizable
- May feel "clinical" to some users

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — restructure to match
- `WorkoutPanel.svelte` — integrate profile graph

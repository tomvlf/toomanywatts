# Proposal 4: Minimalist Ride Mode

**Risk**: High | **Effort**: High | **Scrolling**: Never — only essentials visible

## Concept

Show only the absolute essentials during a ride. Everything else is hidden behind swipe gestures or a menu. Think of it as "ride mode" vs "settings mode".

## Design Principles

1. **Only 3-4 data points visible**: Power, Target, Time remaining, Cadence
2. **One primary action**: Pause (large, centered)
3. **Swipe up/down**: Reveals secondary metrics
4. **Tap menu**: Access to all other controls
5. **No scrolling**: Fixed layout, gestures for navigation

## Layout

```
┌─────────────────────────────────────┐
│         ● Recording                 │  ← Minimal status
├─────────────────────────────────────┤
│                                     │
│              250                    │  ← HUGE power number
│              W                      │
│                                     │
│         Target: 260 W               │  ← Target below
│         [−]  [+]                    │  ← Small controls
│                                     │
│         12:30 left                  │  ← Time remaining
│                                     │
│         Cadence: 90 rpm             │  ← Secondary, smaller
│                                     │
├─────────────────────────────────────┤
│         [  ⏸  PAUSE  ]              │  ← Large primary action
└─────────────────────────────────────┘
         ↑ Swipe up for more ↑
```

## Swipe Up Reveals

```
┌─────────────────────────────────────┐
│  Height: 60% of screen              │
├─────────────────────────────────────┤
│  Distance: 15.2 km                  │
│  Speed: 32 km/h                     │
│  Heart Rate: 145 bpm                │
│  Energy: 245 kJ                     │
│  Elapsed: 12:30                     │
│                                     │
│  [Manual controls] [Map] [Devices]  │
│  [Discard session]                  │
└─────────────────────────────────────┘
```

## Gesture Controls

| Gesture | Action |
|---------|--------|
| Swipe up | Show secondary metrics panel |
| Swipe down | Hide secondary panel |
| Tap power number | Cycle through power/pace/HR |
| Long press | Open full menu |
| Shake device | Quick pause (optional) |

## Data Priority

**Always visible**:
1. Power (or Pace for running) — largest
2. Target — medium
3. Time remaining (workout) or Elapsed (free ride) — medium
4. Cadence — small

**Hidden (swipe up)**:
- Heart Rate
- Distance
- Speed
- Energy
- GPS fixes
- Manual controls
- Map
- Device connections
- Discard

## Visual Style

- Dark background option for night riding
- High contrast numbers
- Minimal chrome, maximum data
- Large touch targets for primary action only

## Pros

- Maximum focus on essential data
- No scrolling ever
- Fast to glance at key numbers
- Clean, modern feel

## Cons

- Secondary info hidden (discoverability issue)
- Requires gesture training
- Significant rewrite
- May confuse users expecting to see all data

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — complete rewrite
- New gesture handling logic
- New secondary panel component

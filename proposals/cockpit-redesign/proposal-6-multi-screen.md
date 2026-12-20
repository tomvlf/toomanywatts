# Proposal 6: Multi-Screen Swipe (Garmin/Strava Style)

**Inspired by**: Garmin Edge cycling computers, Strava recording
**Risk**: Medium | **Effort**: Medium | **Scrolling**: Never — swipe between screens

## Concept

Multiple swipeable data screens, like a cycling computer. Each screen shows a different set of metrics. Swipe left/right to switch between screens.

## Screen Layout

```
SCREEN 1 (Default):           SCREEN 2:            SCREEN 3:
┌─────────────────┐          ┌─────────────────┐  ┌─────────────────┐
│   POWER         │          │   HEART RATE    │  │     MAP         │
│                 │   ←→     │                 │  │                 │
│     250 W       │          │     145 bpm     │  │   [map view]    │
│   Target: 260   │          │   Zone 4        │  │                 │
│                 │          │                 │  │   Distance      │
│ Cadence  90     │          │ Distance 15.2km │  │   15.2 km       │
│ Elapsed 12:30   │          │ Speed    32km/h │  │   Speed  32km/h │
└─────────────────┘          └─────────────────┘  └─────────────────┘
         ● ○ ○                       ● ○ ○              ● ○ ○
```

## Features

1. **Swipe left/right** between data screens
2. **Screen indicators** (dots) at bottom showing current screen
3. **Each screen optimized** for a specific use case:
   - Screen 1: Power-focused (indoor training)
   - Screen 2: Health-focused (HR, zones)
   - Screen 3: Navigation-focused (map, distance)
4. **Fixed bottom bar** with Pause/Finish always visible
5. **Workout info** overlaid on all screens when workout active

## Workout Mode

When a structured workout is active, a compact workout bar appears at top of every screen:
- Current step + countdown
- Mini progress bar
- Tap to expand full workout controls

## Pros

- Familiar pattern from cycling computers
- Users can customize which screen shows what
- Map available without leaving main view
- No scrolling, pure swipe navigation

## Cons

- Requires swipe gesture discovery
- Some users may miss screens they don't know exist
- More screens = more state to manage

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — add swipeable screen container
- New screen components for each data view

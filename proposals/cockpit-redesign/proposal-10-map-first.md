# Proposal 10: Map-First Outdoor

**Inspired by**: Outdoor navigation apps, Rouvy route riding
**Risk**: Medium | **Effort**: Medium | **Scrolling**: Never

## Concept

Map-centric design for outdoor riding. Large map with overlaid metrics. For indoor, shows elevation profile instead of map.

## Layout (Outdoor)

```
┌─────────────────────────────────────┐
│ ● GPS Recording        45 fixes     │
├─────────────────────────────────────┤
│                                     │
│         ┌─────────────┐             │
│         │             │             │
│         │    MAP      │             │  ← Full-screen map
│         │   [route]   │             │     with overlay
│         │             │             │
│         │  ↑ You are  │             │
│         │    here     │             │
│         └─────────────┘             │
│                                     │
│  ┌──────┐ ┌──────┐ ┌──────┐        │  ← Metric overlays
│  │ 32   │ │15.2  │ │ 145  │        │     on map corners
│  │km/h  │ │ km   │ │ bpm  │        │
│  └──────┘ └──────┘ └──────┘        │
├─────────────────────────────────────┤
│  Elapsed 12:30 · Elev 245m          │
├─────────────────────────────────────┤
│  [Pause GPS]  [⏸ Pause]  [Finish]   │
└─────────────────────────────────────┘
```

## Layout (Indoor)

```
┌─────────────────────────────────────┐
│ ● Recording         ERG Mode        │
├─────────────────────────────────────┤
│                                     │
│         ┌─────────────┐             │
│         │             │             │
│         │ ELEVATION   │             │  ← Elevation profile
│         │   PROFILE   │             │     (instead of map)
│         │    /\  /\   │             │
│         │   /  \/  \  │             │
│         │  /        \ │             │
│         │ /          \│             │
│         └─────────────┘             │
│         You are here ↑              │
│                                     │
│  ┌──────┐ ┌──────┐ ┌──────┐        │
│  │ 250  │ │ 260  │ │  90  │        │  ← Metric overlays
│  │  W   │ │  W   │ │ rpm  │        │
│  └──────┘ └──────┘ └──────┘        │
├─────────────────────────────────────┤
│  Target: 260W · Z4 · 12:30 elapsed  │
├─────────────────────────────────────┤
│         [ ⏸ PAUSE ]  [Finish]       │
└─────────────────────────────────────┘
```

## Features

### Outdoor Mode
1. **Full-screen map** with route line
2. **Current position marker** (blue dot)
3. **Metric overlays** on map corners (speed, distance, HR)
4. **Elevation graph** at bottom
5. **GPS status** indicator
6. **Pause/Resume GPS** controls

### Indoor Mode
1. **Elevation profile** visualization
2. **Course position marker** on profile
3. **Power/Target/Cadence** overlays
4. **ERG status** indicator
5. **Workout progress** if structured

## Metric Placement

Metrics float on the map/profile as semi-transparent overlays:
- Top-left: Speed or Power
- Top-right: Distance or Target
- Bottom-left: Heart Rate or Cadence
- Bottom-right: Time or Elevation

## Pros

- Best for outdoor navigation
- Map is primary, metrics secondary
- Works for both indoor (profile) and outdoor (map)
- Clean, focused design

## Cons

- Map requires GPS/data (outdoor only)
- Indoor mode uses profile instead of map
- Less suitable for pure data analysis
- Map rendering complexity

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — map-first layout
- `MapPane.svelte` — integrate as background
- Elevation profile component for indoor

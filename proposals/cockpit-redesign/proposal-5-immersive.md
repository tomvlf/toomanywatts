# Proposal 5: Immersive HUD

**Risk**: Very High | **Effort**: Very High | **Scrolling**: Never — full-screen experience

## Concept

Transform the cockpit into an immersive, game-like HUD. Large visual elements, gesture controls, voice commands, and a focus on at-a-glance information. Inspired by Zwift's HUD and modern cycling computers.

## Design Principles

1. **Full-screen immersion**: No app chrome, no navigation
2. **Large visual anchors**: Power as a massive number or arc gauge
3. **Contextual overlays**: Target, zone, next step as overlays
4. **Multiple input methods**: Touch, gestures, voice, keyboard
5. **Adaptive layout**: Different views for different situations

## Layout

```
┌─────────────────────────────────────┐
│                                     │
│         ╭─────────────╮             │
│         │             │             │  ← Arc gauge
│         │    250      │             │     showing power
│         │     W       │             │
│         │             │             │
│         ╰─────────────╯             │
│                                     │
│      Target: 260 W  (102% FTP)      │  ← Overlay info
│      Z4 Threshold                   │
│                                     │
│   ┌─────────────────────────────┐   │
│   │ Step 3/8 · 12:30 left       │   │  ← Workout overlay
│   │ Next: 280W · 90rpm          │   │
│   └─────────────────────────────┘   │
│                                     │
│   Cadence 90  ·  HR 145  ·  15.2km  │  ← Bottom ticker
│                                     │
│         [  PAUSE  ]                 │  ← Floating action
└─────────────────────────────────────┘
```

## Visual Elements

### 1. Power Arc Gauge

A circular/arc gauge showing:
- Current power as the main number
- Target power as a marker on the arc
- Zone color coding
- Smooth animations (respecting reduced motion)

### 2. Target Overlay

Semi-transparent overlay showing:
- Target power/pace
- % of FTP
- Easier/Harder buttons (swipe left/right on target)

### 3. Workout Timeline

Horizontal timeline at bottom showing:
- Current position marker
- Upcoming steps
- Step colors by zone

### 4. Stats Ticker

 scrolling ticker at bottom with:
- Cadence, HR, Distance, Speed
- Auto-rotating or swipeable

## Interaction Modes

### Touch
- Tap power gauge: cycle data fields
- Swipe left/right on target: adjust intensity
- Tap bottom ticker: expand full stats
- Long press anywhere: open menu

### Gestures
- Swipe up: show workout profile
- Swipe down: show map (outdoor)
- Pinch: zoom map
- Shake: quick pause

### Voice (optional)
- "Pause" / "Resume"
- "Harder" / "Easier"
- "Skip step"
- "Show map"

### Keyboard
- Space: Pause/Resume
- Arrow Up/Down: Intensity
- Arrow Left/Right: Step back/skip
- E: Toggle ERG
- M: Toggle map

## Views

### Ride View (default)
- Power gauge
- Target overlay
- Stats ticker
- Pause button

### Workout View
- Power gauge (smaller)
- Current step + countdown (large)
- Next step preview
- Workout timeline
- Step controls

### Map View (outdoor)
- Full-screen map
- Speed/distance overlay
- GPS status
- Back to ride view button

### Stats View
- Full stats grid
- All metrics visible
- Back button

## Technical Challenges

1. **Performance**: Smooth animations on low-power phones
2. **Battery**: Wake lock management
3. **Accessibility**: Screen reader support for visual elements
4. **Reduced motion**: Static alternatives for animations
5. **Complexity**: Much more code to maintain

## Pros

- Most immersive and modern experience
- Fastest access to key information
- Multiple input methods
- Impressive demo potential

## Cons

- Highest complexity and risk
- May not work well on all devices
- Accessibility challenges
- Significant development time
- May be overkill for some users

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — complete rewrite
- New gauge component
- New gesture handling
- New voice control (optional)
- New timeline component

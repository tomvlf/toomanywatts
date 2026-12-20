# Proposal 8: Zwift-Style Customizable HUD

**Inspired by**: Zwift Heads Up Display
**Risk**: Medium | **Effort**: High | **Scrolling**: Never

## Concept

Fully customizable HUD where users configure which data fields appear and where. Like Zwift, users can arrange metrics their way.

## Layout

```
┌─────────────────────────────────────┐
│ ⚙ Customize                    ≡   │  ← Settings gear
├─────────────────────────────────────┤
│  ┌──────┐  ┌──────┐  ┌──────┐      │
│  │ POWER│  │ CADEN│  │  HR  │      │  ← User-arranged grid
│  │ 250W │  │  90  │  │ 145  │      │     (2x2 or 3x2)
│  └──────┘  └──────┘  └──────┘      │
│  ┌──────┐  ┌──────┐  ┌──────┐      │
│  │SPEED │  │DIST  │  │TIME  │      │
│  │ 32   │  │15.2  │  │12:30 │      │
│  └──────┘  └──────┘  └──────┘      │
├─────────────────────────────────────┤
│  Target: 260W · Step 3/8 · 2:45     │  ←Workout bar
├─────────────────────────────────────┤
│         [ ⏸ PAUSE ]                 │  ← Dock
└─────────────────────────────────────┘
```

## Customization

Users can:
1. **Tap ⚙ to enter edit mode**
2. **Drag metrics** to rearrange positions
3. **Add/remove metrics** from a palette
4. **Resize metrics** (small/medium/large)
5. **Save layout** per sport (ride, run)

## Metric Palette

Available metrics to place:
- Power, Pace, Cadence, Heart Rate
- Speed, Distance, Elevation, Grade
- Time (elapsed/remaining), Energy (kJ)
- Target, Zone, FTP %, Intensity %
- GPS fixes, Temperature, Wind

## Workout Mode

When workout active, a workout bar appears at bottom above the dock:
- Current step + countdown (tappable to expand)
- Mini profile strip
- Quick controls (skip, ERG)

## Edit Mode

```
┌─────────────────────────────────────┐
│ ✓ Done              Edit Layout     │
├─────────────────────────────────────┤
│  ┌──────┐  ┌──────┐  ┌──────┐      │
│  │POWER │  │CADEN │  │  HR  │      │  ← Draggable
│  │ 250W │  │  90  │  │ 145  │      │     cards
│  └──────┘  └──────┘  └──────┘      │
│                                     │
│  ┌─────────────────────────────┐    │
│  │ + Add metric                │    │  ← Palette
│  │ Power, Cadence, HR, Speed...│    │
│  └─────────────────────────────┘    │
└─────────────────────────────────────┘
```

## Pros

- Maximum flexibility for power users
- Users optimize for their own needs
- Familiar to Zwift users
- Saves layout per sport

## Cons

- Complex to implement
- Requires settings/onboarding for customization
- Some users may never customize (default layout matters)
- More state to manage

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — add customization mode
- New settings storage for layouts
- Drag-and-drop component

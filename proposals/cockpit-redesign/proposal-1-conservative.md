# Proposal 1: Conservative Reorder

**Risk**: Low | **Effort**: Low | **Scrolling**: Reduced but may still occur on small phones

## Concept

Keep the current structure but reorder elements and make small adjustments to improve hierarchy.

## Changes

### 1. Reorder top section

Move less-used controls down:

```
CURRENT:                    PROPOSED:
[App] [Devices]             [Recording status]
[Recording] [Simulated]     [Workout panel]
[Devices panel]             [Stats strip]
                            [More options collapsed]
                            [Actions dock]
```

### 2. Enlarge key stats slightly

- Cadence, HR, Elapsed: increase from current size to ~1.75rem
- Keep Distance/Speed/Energy in a collapsible "More stats" section

### 3. Collapse manual controls

Wrap the manual control panel (Control select, Target input, Apply) in a `<details>` element, closed by default.

### 4. Make Discard less prominent

- Move "Discard session" to a smaller, secondary style
- Keep confirmation dialog

### 5. Reduce top bar prominence

- Make "App" and "Devices" buttons smaller/secondary
- Move them to the bottom dock or a menu

## Layout After

```
┌─────────────────────────────────────┐
│ Recording · On this device only     │  ← Status only, no buttons
├─────────────────────────────────────┤
│  ┌─────────────────────────────┐    │
│  │ Power: 250 W                │    │  ← Hero (existing LivePower)
│  │ Target: 260 W               │    │
│  │ [zone bar]                  │    │
│  └─────────────────────────────┘    │
├─────────────────────────────────────┤
│ Cadence 90  HR 145  Elapsed 12:30   │  ← Larger stats
├─────────────────────────────────────┤
│ ▼ More options                      │  ← Collapsed by default
│   • Manual controls                 │
│   • Distance/Speed/Energy           │
│   • GPS map                         │
├─────────────────────────────────────┤
│ [Finish] [Discard]                  │  ← Dock
└─────────────────────────────────────┘
```

## Pros

- Minimal code changes
- Low risk of breaking existing functionality
- Quick to implement

## Cons

- May still require scrolling on small phones
- Doesn't solve the fundamental hierarchy issue
- Manual controls hidden but still accessible

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — reorder sections, adjust styles

# Proposal 2: Card-Based Refresh

**Risk**: Low | **Effort**: Medium | **Scrolling**: Minimal on most phones

## Concept

Group related information into visual cards with clear hierarchy. Enlarge key metrics. Collapse advanced options.

## Design Principles

1. **Hero card**: Power (or Pace) as the dominant element
2. **Target card**: Current target with easier/harder controls
3. **Stats card**: Cadence, HR, Elapsed in a compact grid
4. **Collapsible card**: Advanced options (manual controls, map, extra stats)
5. **Fixed dock**: Pause/Finish/Discard always accessible

## Layout

```
┌─────────────────────────────────────┐
│ ● Recording          [≡] [⚙]       │  ← Minimal top bar
├─────────────────────────────────────┤
│  ┌─────────────────────────────┐    │
│  │ POWER · W                   │    │  ← Card 1: Hero
│  │                             │    │
│  │         250                 │    │     (Large number)
│  │                             │    │
│  │    On target · Z4 Threshold │    │
│  │  ━━━━━━━━━━━━━━━━━━━━━━━━  │    │     (Zone bar)
│  └─────────────────────────────┘    │
├─────────────────────────────────────┤
│  ┌─────────────────────────────┐    │
│  │ TARGET                      │    │  ← Card 2: Target
│  │ 260 W                       │    │
│  │ [− Easier]  [+ Harder]      │    │
│  └─────────────────────────────┘    │
├─────────────────────────────────────┤
│  ┌─────────────────────────────┐    │
│  │ Cadence  HR  Elapsed        │    │  ← Card 3: Stats
│  │  90   145   12:30           │    │
│  └─────────────────────────────┘    │
├─────────────────────────────────────┤
│ ▼ More options                      │  ← Card 4: Collapsible
│   • Distance: 15.2 km               │
│   • Speed: 32 km/h                  │
│   • Manual controls                 │
│   • GPS map                         │
├─────────────────────────────────────┤
│  [⏸ Pause]  [Finish]  [Discard]     │  ← Fixed dock
└─────────────────────────────────────┘
```

## Key Changes

| Element | Current | Proposed |
|---------|---------|----------|
| Power display | Medium | Large hero (clamp 4-8rem) |
| Target | Small card | Prominent card with controls |
| Stats | Small strip | Card with larger numbers |
| Top buttons | Prominent | Minimal icons in corner |
| Manual controls | Always visible | Collapsible |
| Discard | Prominent button | Smaller, in dock |

## Component Structure

```
RideCockpit
├── TopBar (minimal: status + menu icon)
├── HeroCard (LivePower enlarged)
├── TargetCard (prominent, with controls)
├── StatsCard (Cadence, HR, Elapsed)
├── CollapsibleCard (More options)
│   ├── ExtraStats (Distance, Speed, Energy)
│   ├── ManualControls
│   └── MapPane (outdoor)
└── BottomDock (Pause, Finish, Discard)
```

## Pros

- Clear visual hierarchy
- Fits one phone screen
- Cards are familiar pattern
- Easy to implement with existing components

## Cons

- Still shows multiple cards (might scroll on very small screens)
- Moderate code changes needed

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — restructure into cards
- Possibly create new card wrapper components

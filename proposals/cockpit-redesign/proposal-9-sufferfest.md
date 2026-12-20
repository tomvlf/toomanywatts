# Proposal 9: Sufferfest-Style Guided

**Inspired by**: The Sufferfest app
**Risk**: Medium | **Effort**: Medium | **Scrolling**: Never

## Concept

Video-guided, motivational workout experience. Large coach instructions, progress rings, and gamified elements. Focus on guidance and motivation.

## Layout

```
┌─────────────────────────────────────┐
│ ● Recording    🔥 Suffer Score: 45  │
├─────────────────────────────────────┤
│                                     │
│         ┌─────────────┐             │
│         │   COACH     │             │  ← Coach instruction
│         │             │             │
│         │  "Hold 260W │             │
│         │   for 2:45  │             │
│         │             │             │
│         └─────────────┘             │
│                                     │
│         ╭─────────╮                 │
│         │   250   │                 │  ← Power ring
│         │    W    │                 │
│         ╰─────────╯                 │
│                                     │
│    Target: 260W · Z4 Threshold      │
│                                     │
│    ▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░░░░░   │  ← Progress ring
│    Step 3 of 8 · 12:30 / 45:00      │
│                                     │
├─────────────────────────────────────┤
│  ⏱ 2:45    Next: 280W · 5:00        │
├─────────────────────────────────────┤
│         [ ⏸ PAUSE ]  [Skip]         │
└─────────────────────────────────────┘
```

## Key Elements

1. **Coach instruction card**: Large text with current instruction
2. **Power ring**: Circular progress showing power vs target
3. **Suffer score**: Gamified metric (cumulative effort)
4. **Progress ring**: Circular workout progress
5. **Motivational states**: Encouraging messages at milestones

## Coach Instructions

| Step Type | Instruction |
|-----------|-------------|
| Warm-up | "Easy spinning, find your rhythm" |
| Sweet spot | "Hold 260W, smooth and steady" |
| Interval | "Go! 280W for 5 minutes" |
| Recovery | "Recover at 150W, breathe" |
| Cool-down | "Easy does it, bring it home" |

## Suffer Score

Cumulative metric that increases with effort:
- Base: 1 point per minute at Z2
- Sweet spot: 2 points per minute
- Threshold: 3 points per minute
- VO2 max: 5 points per minute

## Visual Style

- Dark background for focus
- Bright accent colors
- Large, bold typography
- Circular progress elements
- Subtle animations (respecting reduced motion)

## Pros

- Motivational and engaging
- Clear coaching guidance
- Gamified elements increase adherence
- Video-like experience without video

## Cons

- Less data-dense
- May feel gimmicky to some
- Suffer score needs clear explanation
- More animation = more complexity

## Files to Modify

- `src/routes/player/RideCockpit.svelte` — add coach/guided mode
- New coach instruction system
- Suffer score calculation

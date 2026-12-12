# Coaching source provenance

## Too Many Watts v1 (primary)

- Repository: https://github.com/tomvlf/too-many-watts
- Commit: `9bf6f11137225389d60159fcc7fff9e82bbe52e3`
- License: AGPL-3.0, matching this repository's [LICENSE](../../../../LICENSE).
- Actual source paths at this commit are `src/coaching/planner.js`,
  `src/coaching/domain.js`, `src/coaching/state.js`,
  `test/coaching/planning.test.js`, `test/coaching/fixtures.js` and
  `doc/coaching.md`. The requested `src/coach/season-planner.js` and
  `phase-policy.js` paths do not exist at this commit.
- Adapted: priority-based taper capped by plan share, recovery-week placement
  avoiding a pre-taper deload, 70% recovery and progressive 55% taper factors,
  90-minute conservative start, 5%/2.5% target and scheduled envelope ramp
  ceilings, two-day hard spacing, short-horizon suppression of demanding work,
  125% cycling-session duration cap and explicit evidence sufficiency gating.
- Tests: fictional Mountain fondo/date/availability fixture and scenarios for
  determinism, missing history, short lead time, no fitting session, taper,
  tiny limited-evidence ride, invalid dates, unchanged workout IDs/durations,
  and an availability/lead-time property-style matrix.
- Modernization: pure typed Result-based services; injected clock and ports;
  stable workout references instead of generating/copying prescriptions;
  atomic generation audit and post-save PlanGenerated event. This is a bounded
  port, not a claim that the complete v1 coach is implemented.

## Cycling-coach / enduragent

- Requested repository: https://github.com/yerzhansa/cycling-coach
- Redirected repository: https://github.com/yerzhansa/enduragent
- Commit: `4170a4773000500ec5e077d2240e6205932c00de`
- Source: `packages/sport-cycling/src/periodization.ts`
- Adapted `PHASE_TEMPLATES` proportions for linear, block, reverse-linear,
  polarized and pyramidal; volume-tier minute ranges from `VOLUME_TIER_MAPPING`.
  Focus labels are mapped to the local phase vocabulary. These are phase
  templates, not verified session-level intensity distributions.
- `packages/sport-cycling/src/feasibility.ts` was inspected for reference only.
  Its FTP-gain projections and advisory/enricher messages were not copied.
  This use case only explains declared volume versus calendar capacity; it
  does not estimate performance gains or promise event feasibility.
- License notice for the adapted templates/ranges:

```text
MIT License

Copyright (c) 2026 Yerzhan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Not ported in this use-case branch

No domestique planned/actual or injury-monitoring code has been taken; reserve
its source/commit/license attribution for the adaptation use-case branch.
No openathlete, triathlon_planning or rampwise code has been copied. No LLM
code or dependencies have been introduced.

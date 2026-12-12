# Coaching source provenance

## Too Many Watts v1 (primary)

- Repository: https://github.com/tomvlf/too-many-watts
- Commit: `9bf6f11137225389d60159fcc7fff9e82bbe52e3`
- License: AGPL-3.0-only in the v1 repository. This repository is now Apache-2.0; this
  bounded port is known clean-room debt pending removal and reimplementation (root
  [THIRD-PARTY.md](../../../../THIRD-PARTY.md)).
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
- Capacity sources at the same commit: `src/analysis/ftp-test.js`,
  `src/analysis/ftp.js`, the Ramp Test and Ramp Test Lite definitions in
  `src/workouts/workouts.js`, and `test/analysis/ftp-test.test.js`.
  Adapted the rolling effort durations and factors, scripted ramp progression,
  and ceiling behavior. Tests retain the v1 formula scenarios; unlike v1's
  guided estimator, a missing sample breaks the rolling interval. The preview
  stops at the scripted endpoint; live extension and trainer control are not
  ported.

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
  The capacity use case applies the general benchmark-versus-requested gap
  pattern to calendar time and observed weekly volume; it does not estimate
  performance gains or promise event feasibility.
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

## Domestique adaptation and guardrails

- Repository: https://github.com/conmi-8/domestique
- Commit: `554dd52734e5ba1b66634d9c4e65b9a3b42cc033` (`clean-main`)
- License: Apache-2.0; source license:
  https://github.com/conmi-8/domestique/blob/554dd52734e5ba1b66634d9c4e65b9a3b42cc033/LICENSE
- Sources inspected: `README.md` core mechanics and seven injury-prevention
  guardrails; `docs/SCIENCE.md`.
- Adapted guardrail thresholds and decisions: yesterday actual TSS greater than
  1.5 times the larger of planned daily TSS and phase daily average; at least
  25 minutes of Z5-Z7 in 48 hours; polarization breach above target by 8 points
  or below target by 10 points; previous-plan-week actual/planned TSS ratio
  above 1.5 leading to a 15% next-microcycle TSS reduction and one fewer hard
  session; soreness at least 6 on its source scale; Hooper
  sleep+fatigue+stress+soreness score at least 18 on four 1-7 ratings; and
  three-day mean session-RPE at least 7 before a hard session.
- Also adapted the separately documented Foster monotony signal: daily TSS
  mean/standard deviation above 2.0 over fourteen days shares the
  next-microcycle 15% reduction and one-hard-session reduction. The companion
  Foster strain index (weekly load x monotony over the same fourteen-day
  series) is added as a TMW engineering heuristic above 2000 weekly units;
  the source publishes no strain threshold, and constant daily load is left
  to the monotony breach instead of inventing a ratio.
- Adaptation: thresholds are evaluated only with complete coverage and
  non-null measurements. Polarization requires explicit plan targets rather
  than inferring a zone distribution from periodization. A triggered reduction
  selects an existing easy workout that fits known duration/load or withholds
  the hard session. Missed sessions require explicit confirmation; absence of
  recordings does not prove a miss. No missed work is rescheduled. Unlike the
  source's UI-specific daily short-circuit priority chain, TMW evaluates
  available guardrails independently; all changes only maintain or reduce load,
  and every trigger/unavailable input is audited.
- No assertion of validated injury prediction is made. Rules are auditable
  software heuristics; the original clinical/science caveats remain applicable.

No openathlete, triathlon_planning or rampwise code has been copied. No LLM
code or dependencies have been introduced.

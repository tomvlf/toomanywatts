# Hand-over: riding/record-finish

Branch `riding/record-finish`, off main `ab96e57`. Commits: `23b5a66` (old cockpit removed),
`0486c49` (browser tests, plan section 11), `a431dab` (DESIGN.md and CONTEXT.md), `9ab0e30`
(type fixes). Owner merges, pushes and decides on this folder and `docs/prototypes/ride`
(plan section 14).

## What changed

- **Removed**: `RideCockpit`, `RideStartForm`, `WorkoutCockpit`, `LivePower`, `PowerProfile`,
  `TargetCard`, `CourseCard`, `GearCard`, `course-profile.ts` and their tests; the helpers in
  `cockpit.ts` and `workout.ts` that only they imported. Before deleting each test, every
  behaviour it proved was moved to a surviving test; the two that had no survivor (the gear
  table's end in words, the shifting refusal's alert) moved into `live-view.ts` as
  `gearsEndOf` / `trainerRefusalOf` with unit tests.
- **Browser tests**: `e2e/ride-record.spec.ts` now covers plan section 11 — four screen sizes
  with nothing scrolling, a simulated workout played to the activity page, +1 min, the under
  judgement with ERG off, a paused ride time that stands still, the reload on the finish screen,
  the two-tap discard, a course with gears, tiles asked only when the map opens, named 48 px
  buttons with focus returning after the sheet, reduced motion drawing no frames.
  `e2e-pwa/shell.spec.ts` adds the 50 ms budget during a running simulated workout and the
  record typeface loading offline.
- **Docs**: DESIGN.md gains "The record: the ride cockpit" (allowed differences below), rule 4
  loses the replaced cockpit's exceptions, the riding row points at the new section. The riding
  CONTEXT.md names the shelf, sheet and record components. `app-shots.mjs` is marked superseded
  (it drove the phase-5 start form); its checkpoint pictures stay.

## Verification

- `npm run check`: green — svelte-check 0 errors (2 pre-existing warnings in coaching's
  RoadScene), 2974 unit + 71 agentic tests, build ok.
- Coverage floors: full run has no threshold errors; a riding-only run errors on every context
  except riding, so the riding 99 % lines floor holds after the deletions.
  `tests/coverage.json` and `vite.config.ts` were not touched (CODEOWNERS).
- e2e: riding, course-ride, virtual-shifting, outdoor, start-shelf, ride-record, devices,
  app-shell — 58 passed, 1 skipped. coaching, analysis — 35 passed, 1 failed. The other 16
  specs — 108 passed, 1 failed. e2e-pwa — 15 passed.
- **Pre-existing failures, reproduced on clean main `ab96e57`** (throwaway worktree), not
  regressions: `analysis.spec.ts:263` "riding the same climb twice counts both rides" and
  `named-climbs.spec.ts:57` "names a local climb, matches it on every ride" — both expect two
  rows after two rides of one climb and get one. Main's checkout had uncommitted changes
  (`ci.yml`, `goal-warnings.spec.ts`) at the time; the owner should look.

## Allowed differences (plan section 13, as implemented)

1. The app's own navigation on the start screen; container queries with the prototype's numbers.
2. The disc steps once a second instead of gliding, under 1 px.
3. "Interval", "Normalized power", "on target" wording.
4. The note line and every row the prototype does not draw follow the app's words.
5. Outside: no road ahead, minutes instead of terrain, plain ground, a Map button that asks for
   tiles only when it opens.
6. After the last step the ride goes on until the rider finishes.
7. The disc keeps today's zone limits; an extended ramp holds its end.
8. The sheet: one Connect button per device, more rows, "Trainer holds the target" only during a
   workout.
9. The finish list only for workouts; a row's target follows the intensity.
10. Start: Ride and Run, the unsaved rides, up to five records.
11. Saving opens the activity page.
12. Text of at least 16 px.

## Dropped old-cockpit displays — owner should confirm

Found by the behaviour audit before the old tests were deleted; none is in section 13:

- The gear target-watts line ("Target 64 W") and its `--` / bailout variants are not rendered.
- The shift buttons stay enabled at the table ends; the end is said in words instead.
- The zone bar with "Z4 Threshold" names, the kJ energy figure, the speed label, the step-size
  labels, the profile's time-axis ticks, the course one-liner readout and the flat-course
  level-line padding existed only on the removed cards.
- The old power gap used a fixed ±30 W window; the record judges with slack max(8 W, 5 %).
- The old pace gap judged in percent on ±10 %; the record judges in seconds with 3.3 % slack.
- The old profile drew pace steps by speed; the record's disc leaves the vinyl showing for
  pace-only steps.
- The two-decimal kilometres format is not preserved (the shared `formatMetres` is used).

## Not tested — the owner's part

- Plan section 12.7: a real phone on a handlebar and a real trainer.
- Section 12.4 is proven: `golden.mjs` re-run on this branch — 52 of 52 frames, 32 658 canvas
  calls identical to the prototype — and `record.test.ts` replays the golden frames in unit tests.
- Section 12.1–12.3 (exact-numbers pictures at four sizes, side-by-side look, 1 px box
  measurement) are **not** done: `record-shots.mjs` shot the riding, paused and finish screens at
  phone size (`record/`) and they were looked at next to the prototype references — layout,
  title row, figures, deck and slider correspond; remaining differences trace to the different
  workout and ride (all steps skipped) and the allowed wording. The throwaway PYRAMID route with
  the prototype's exact numbers and the 1 px measurement remain open, as do 12.5 (50 ms with the
  processor 6x slower) and 12.6 (a 3-hour simulated ride).
- `npm run check:prepush` (CI coverage floors, PWA, container) before pushing, per AGENTS.md.

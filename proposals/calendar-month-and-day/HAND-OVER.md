# Hand-over: Month and day, the calendar page

All five phases of the build plan are done and merged. This file records the checks of
section 9 ("Before handing over"), what they found, and the questions they leave.

Artifacts beside this file: `hand-over.mjs` (the script that ran the checks),
`hand-over-perf.json` / `hand-over-perf-normal.json` (long tasks, 6x CPU slowdown and
normal CPU), `hand-over-keyboard.md` (the tab order and the sheet walk),
`hand-over-a11y-tree.yml` (the accessibility tree of the seeded page).

## 1. check:prepush and the browser tests

`npm run check:prepush` passed in full on 2026-12-25: lint clean, 3213 unit tests with
every coverage threshold in `tests/coverage.json` met, 81 agentic tests, the production
build, all 15 PWA tests, and the container image build (Trivy is not installed here, so
the image scan was skipped by the script itself). The first attempt failed only because a
leftover `vite preview` from an earlier phase held Vite's command lock; after stopping it
the whole chain went green.

All five browser specs passed afterwards: `e2e/calendar.spec.ts`, `home.spec.ts`,
`coach-road.spec.ts`, `integrations.spec.ts`, `app-shell.spec.ts` — 66 tests.

One finding from earlier phases, fixed in phase 5: phases 3 and 4 had dropped the coaching
line coverage below its floor (93.8% against 96) because `format.ts` and `drag.svelte.ts`
had no unit tests. Phase 5 adds `format.test.ts` and `drag.test.ts` (jsdom); coverage is
back at 97.2% of lines. `tests/coverage.json` is unchanged at 96 — it has a code owner,
and no clean pre-calendar baseline could be measured on this machine to justify raising
it. **Question for the owner: raise the coaching floor to 97?**

## 2. Performance, production build, CPU slowed down 6 times, 390 x 844

Long tasks (over 50 ms) measured with a `PerformanceObserver` in the production build
served by `vite preview`, seeded with the phase-4 plan. The host was heavily loaded by
other sessions during these runs (load average 27-53 on 20 cores, 60 node processes), and
the 6x slowdown multiplies that contention, so the numbers vary widely between runs. All
runs are reported; the first, least contended run is the fairest.

| Interaction | Run 1 (6x) | Run 2 (6x) | Run 3 (6x, loaded host) | Normal CPU |
| --- | --- | --- | --- | --- |
| Open the page | 156 ms | 121 ms | 158 ms | none over 50 ms (one 88 ms outlier) |
| Next month x3 | 80, none, 61 ms | 103, 57, none ms | 216, 164, 172 ms | none over 50 ms (one 59 ms outlier) |
| Previous month x3 | none, none, 74 ms | 102, 89, 96 ms | 190, 109, 277 ms | none over 50 ms |
| Drag gesture | none over 50 ms | none over 50 ms | 204 ms | none over 50 ms |
| Drop, save, glide | 54 ms | 77 ms | 321 ms | none over 50 ms (one 130 ms outlier) |

Reading, per the plan's rule that over 50 ms after opening is a defect:

- On the least contended run, **changing the month (61-80 ms) and the drop with its save
  and glide (54 ms) sit over the 50 ms bar** under the 6x slowdown; the drag gesture
  itself never produced a long task. At normal CPU almost no interaction produced a task
  over 50 ms at all.
- The loaded-host runs show what the same code does when the machine is busy: two to five
  times worse. The check needs a quiet machine to be decisive.

**Questions for the owner.** (a) Re-run `node hand-over.mjs <preview-url>` on a quiet
machine — the script takes the base URL as its argument and `CPU_RATE`/`SUFFIX` as env.
(b) If the clean numbers hold, should the month read (`planCalendar` plus the month
layout) and the drop's save-and-reload get a performance pass, or is the 6x bar meant as
a smoke alarm rather than a hard limit here?

## 3. Keyboard alone, and the screen reader's text

Walked with Tab, arrows, Enter and Escape only, in the production build at 390 x 844.
Full sequence in `hand-over-keyboard.md`; the tree in `hand-over-a11y-tree.yml`.

- The tab order is: skip link, the app navigation, Previous month / Today / Next month,
  the goal flag, **one** stop in the grid, then the card's workout link, Move, Skip and
  Start. Nothing is reachable only by mouse.
- The grid is one tab stop; ArrowRight and ArrowLeft move between days and the focused
  day's whole sentence is its name ("Wednesday 16 December: Easy ride, 30 min, planned").
- The Move sheet opens on Enter with its title focused; Tab walks Close and then every
  day row inside the dialog ("Tomorrow Swap with hard ride", "Fri 18 Dec Free Best",
  "Sat 19 Dec … Two hard days in a row"); Escape closes it and focus returns to the Move
  button. (An earlier sample that seemed to leak focus was taken while the day rows were
  still loading; with the rows present, focus stays inside throughout.)
- The accessibility tree reads the page in order: the month heading, the month
  navigation, the week line and goal button, then a group holding every day as a button
  that speaks its whole day — done, planned, rest, the goal ("Thursday 24 December:
  Winter fondo"), several sessions on one day, "nothing recorded" before the plan and
  "nothing planned" after it — with the chosen day marked pressed, then the day's card as
  a labelled region with its items and actions.

No keyboard or screen-reader defect was found.

## 4. A real phone

**There wasn't one.** No physical phone was available in this environment; the touch
drag was exercised only through Chromium's touch emulation (CDP
`Input.dispatchTouchEvent`) in `e2e/calendar.spec.ts`, which covers the hold, the drag,
and the swipe that must still scroll. **A drag on a real phone remains untested.**

## 5. Observations outside this plan

- The production build logs a Content Security Policy error on every page (also `/`,
  `/coach`, `/athlete`, `/settings`): "Applying inline style violates … default-src
  'self'", one identical hash everywhere. It is not caused by the calendar page — it
  predates this branch — but it is worth an owner's look.
- `tests/coverage.json` (coaching floor) and `vite.config.ts` have code owners; this
  branch touched neither.

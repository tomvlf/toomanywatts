# Findings: the history-reads check under load

Second session on [handover-history-read-check.md](handover-history-read-check.md), 2026-12-25.
All diagnostics were temporary and are reverted; the tree is back at `30d43d1a` plus these
untracked logs. Baseline on the clean tree: 2 passed, 1.1 min, alone.

## Runs (logs in this directory)

| Run | Copies at once | Machine load | Result |
| --- | --- | --- | --- |
| run1 | 5 | idle | 10 passed (1.2 min) |
| run3 | 5 | ~50 (40 busy loops) | 7 passed, 3 failed |
| run4 | 5 | ~43, dev-server stdout piped | 10 passed (3.7 min) |
| run5 | 10 (`--fully-parallel`) | ~42 | 2 passed, 8 failed (2.4 min) |
| run6 | 10, settled fix applied | ~50 sustained | 10 failed, all at seeding |
| run7 | 5, settled fix applied | ~50 sustained | 10 failed, all at seeding |
| run8 | 2, settled fix applied | ~50 sustained | 6 failed, all at seeding |

(run2 was killed by the session harness 40 s in; its log was discarded.)

Diagnostics used, all reverted afterwards: console logging in `rebuilder` (invoked / lock
granted / done / FAILED with stack), in `scheduleOutlines` (timer fired), in `dropOutlines`
(digest dropped) and in the `listOutlines` fallback; console, `pageerror`, `crash` and
`requestfailed` listeners in the spec; `stdout: 'pipe'` on the Playwright webServer.

## The "ten copies" never were ten

`--repeat-each=5 --workers=10` without `--fully-parallel` runs only **5 workers**: Playwright
1.66 caps `actualWorkers` at the number of concurrent test groups, and one spec file with the
default `fullyParallel: false` forms 5 groups (`Running 10 tests using 5 workers` in every
log). True ten-at-once needs `--fully-parallel` (run5: `Running 10 tests using 10 workers`).
So the handover's original runs were 5 concurrent copies, and its load average above 50 came
from outside the test run.

## Failure 1 (no climb outlines) did not reproduce

Across ~50 instrumented test instances (idle and loaded, 5 and 10 concurrent copies), every
copy got its `analysis.digests` row `climbs`. The rebuilder's swallowed `.catch(() => undefined)`
never fired: zero FAILED lines in any run. Both redundant creation paths were seen working
under load:

- **Page fallback.** In fast runs the digest comes from the Climbs page's own query
  (`listOutlines` → `storedOutlines()` null → `outlinesFromRows()` + `void rebuildOutlines()`),
  about 1.7–3 s after the `/climbs` load. The `page.reload()` that follows the successful
  poll then kills the still-pending 3 s timer — which is why the timer never fires in fast
  runs (0 "timer fired" lines in run1).
- **The 3 s timer.** Under load the page's mount query resolves before any climbs exist:
  `storedOutlines()` returns `[]` (truthy) and returns early, so no fallback runs. The timer
  then creates the digest ~3.1–3.4 s after the last `dropOutlines` — observed in every loaded
  copy (run3's w4 had zero fallbacks and still healed via the timer; run5: 10 timer fires,
  5 fallbacks, 14 digests written).

For failure 1 both paths must fail at the same time in every copy. Nothing in these runs came
close. Remaining hypothesis: a shared environmental event that blanks all pages at once (dev
server stall, or a Vite full-reload during dependency re-optimization on the first run after a
source change). Runs 4–5 piped the dev-server stdout: no server errors, no re-optimization
messages, no `pageerror`, no crashes. The ~105 "An unknown error occurred when fetching the
script" console errors in run4 are worker script fetches aborted by page navigation; the app
recovers (keptWorker respawns) and no test failed because of them.

## Reproduced: the settled-marker poll has no explicit timeout

`e2e/fixtures/history-reads.ts:183-185` polls `localStorage['tmw:analysis-settled']` after
`page.reload()` with Playwright's **default 5 s** timeout. Under load, 3 of 10 tests (run3)
and 8 of 10 (run5) failed exactly there — after the first poll (jobs + outlines + heatmap,
120 s) had passed in every copy. The failure page snapshot shows the app booted and rendered
the navigation; the queue's start → reconcile → remember chain simply takes longer than 5 s
on an overloaded machine. This is the handover's failure kinds 2 and 3 (plain slowness): the
earlier limit raises (60→120 s, 6→15 s) missed this poll because it never had an explicit
timeout.

## Reproduced: the seeding boot wait is 30 s

Runs 6–8 (after the settled fix, at sustained load ~50 with a cold dev server and growing
zram swap pressure) failed earlier still: every test timed out at the app-boot wait in the
shared `e2e/fixtures/coach-season.ts:508` (`waitFor({ timeout: 30_000 })`), before reaching
`waitForAnalysis` at all — 10/10, 10/10 and 6/6 tests, even with only 2 concurrent copies.
The handover's original runs never hit this: their dev server was warm (reused between runs)
and their load came from outside the test run. A cold dev server serving several cold
browsers at once on a saturated machine cannot boot the app within 30 s.

## Fixes applied (second session, committed with this document)

1. `e2e/fixtures/history-reads.ts`: the settled-marker poll gets an explicit
   `{ timeout: 120_000 }`, the same budget as the analysis poll above it.
2. `e2e/fixtures/coach-season.ts`: the app-boot wait goes from 30 s to 120 s. Shared by
   `coach-road`, `history-reads`, `home` and `navigation` specs.

Verification: all 44 tests of the four impacted specs pass unloaded (two runs; an earlier
combined run showed 2 flaky navigation failures while the machine was still settling from
the load, and `navigation.spec.ts` passed 5/5 alone and in the re-run). A loaded re-run of
the fixes was **not** completed: with ~2 GB memory available and zram swap at 9.5 GB after
the earlier runs, even 2 cold copies could not boot within the old 30 s at sustained load
~50, and pushing the machine further was not justified. The widened 120 s boot wait has
therefore not been tested under load; the settled-marker fix is a strict widening of a
diagnosed timeout and passes unloaded.

## Open

- Failure 1 is still unexplained but un-reproduced; the second session stopped hunting it by
  the user's decision. If it reappears on GitHub, the first poll failing in `waitForAnalysis`
  with all jobs done is the signature to look for, and the diagnostics above (re-apply from
  this document) will show which of the two digest paths was expected to fire and what
  happened instead.
- The widened timeouts (settled marker, seeding boot) have not been tested under load; see
  "Fixes applied" above.

## The coverage gate, and how it was cleared

The pre-push gate failed on a pre-existing shortfall: `src/lib/contexts/analysis/**/*.ts` at
94.78% lines against the 96% floor in `tests/coverage.json` (379 uncovered lines of 7263;
the phases 4/5 debt the handover had already flagged). The user chose to fix coverage before
pushing. While this session wrote tests for the uncovered code, **a second session working in
the same working tree committed and pushed its own fix** (`ab77a691` "test(analysis): cover
the climbs map's drawing; keep clsx out of the bundle", with `ui/climbs/map/paint.test.ts`),
merged the phase-4 climbs map, and pushed `30d43d1a` to origin. This session deleted its own
two painter test files (`ground.test.ts`, `paint-marks.test.ts`) as redundant with that
`paint.test.ts`, and kept one unique test:

- `infrastructure/workers/climb-atlas.codec.worker.test.ts` — the phase-4 atlas codec worker:
  plain and gzipped files, category mapping, wrong-shape and corrupt-stream errors. No other
  test covers that worker. **Uncommitted**, like everything else this session left.

Measured on the tree as left (their `paint.test.ts` plus this worker test): analysis context
**97.09%** lines against the 96% floor; all floors pass; lint clean. The floor stays at 96:
the repo raises floors to round integers only when the actual coverage supports them.

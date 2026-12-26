# Handover: the history-read check

Written 2026-12-25 for the agent that takes this over. The full review's five phases are done and on
main; this check was its last, optional part ("Guard" in [README.md](README.md)).

## State

Built and merged. `e2e/history-reads.spec.ts` counts how often each of 14 pages reads the whole
history from IndexedDB and compares that with a table of exact numbers.

- Test 1 opens each page fresh. Test 2 goes from page to page without a reload, where nothing may be
  read twice.
- `e2e/fixtures/history-reads.ts` holds the counter (it wraps `get`, `getAll` and `openCursor`), the
  tracks for 300 seeded activities, and `waitForAnalysis`.
- The `e2e` job in `.github/workflows/ci.yml` runs every `e2e/*.spec.ts`, so no workflow changed.
- A count is rows read divided by rows stored, rounded. A page that reads less than half of the
  history counts as 0: Coach reads 102 of the 300 activities in full, Athlete 51.

## What was checked

| Check                                                        | Result                                 |
| ------------------------------------------------------------ | -------------------------------------- |
| Alone, one worker, on main `658d67d8`                        | 2 passed, 1.1 min                      |
| `sharedRows` keeps nothing (temporary change, undone)        | Both tests fail and name pages, counts |
| Summaries read every activity in full (temporary, undone)    | Test 1 fails; test 2 still passes      |
| ESLint, Prettier and svelte-check                            | Clean                                  |
| Ten copies at once (`--repeat-each=5 --workers=10`), 5 times | 2 all passed, 2 failed, 1 timed out    |

It has run on GitHub since the second session: a concurrent session pushed `30d43d1a` to
origin/main (see [handover-second-session.md](handover-second-session.md)), and its first CI
run **passed the e2e (history-reads) job in 1m53s**. The run overall failed on two other
e2e jobs (app-shell, navigation) — pre-existing, see the second-session handover.

## Open: it is not stable on an overloaded machine — UPDATE 2026-12-25 (second session)

See [findings-history-reads-load.md](findings-history-reads-load.md) for the full write-up and
the run logs in this directory. In short:

- Failure 1 (no climb outlines) did **not** reproduce in ~50 instrumented instances at load
  40–50, with 5 and with true 10 concurrent copies. Both digest paths (page fallback and the
  3 s timer) were seen working under load; the rebuilder's swallowed catch never fired.
- The reproduced failure is different: the settled-marker poll at
  `e2e/fixtures/history-reads.ts:183-185` has no explicit timeout (Playwright default 5 s) and
  fails under load after the first poll has passed — 3/10 and 8/10 tests in the loaded runs.
- The original "ten copies at once" runs were actually **5** concurrent copies:
  `--workers=10` without `--fully-parallel` is capped at 5 test groups for one spec file.

Original notes, kept for context:

Three kinds of failure were seen with ten copies at once, never when run alone in its present form:

1. All ten copies: 900 jobs done, but no climb outlines (`analysis.digests`, key `climbs`) after 60 s.
2. All ten copies: only 600 of 900 jobs done after 60 s, no outlines and no heatmap.
3. Two of ten: `/time-machine` had not read the activities in full within 6 s.

The load average was above 50 at one point, so plain slowness may explain 2 and 3. After these runs the
limits were raised from 60 to 120 s and from 6 to 15 s; ten copies were not repeated since.

**Failure 1 has no explanation.** Outlines are normally made 3 s after the last climb is written, or
when the Climbs page finds them missing. Opening Climbs at eight moments between 0 and 14 s after
seeding, at normal speed and with the processor slowed 6 times, made them every time. A real fault is
not ruled out: `rebuilder` in `src/lib/contexts/persistence/infrastructure/digests.ts` swallows every
error, so a failed rebuild leaves no trace. If it is real, the cost is speed only: Climbs then reads
every climb in full until a later rebuild works.

## Next steps

1. ~~Look at the first `history-reads` job on GitHub.~~ The check reached origin/main after all —
   pushed by a second session working in the same tree concurrently (see
   [handover-second-session.md](handover-second-session.md)). Watch its first CI run.
2. ~~To find failure 1, log the caught error in `rebuilder` and repeat ten copies on a fresh
   dev server.~~ Done (second session): no error was ever caught; failure 1 did not reproduce.
   Hunting stopped by the user's decision.
3. ~~Decide on the settled-marker poll timeout.~~ Decided: explicit 120 s, plus the seeding boot
   wait in `e2e/fixtures/coach-season.ts` widened from 30 s to 120 s. Both edits are **uncommitted**
   in the working tree, with the codec worker test and this directory's docs; see
   [handover-second-session.md](handover-second-session.md) for the exact list.
4. Optional: `e2e-perf/`, the speed script behind the review's timings, is not committed. It is in the
   worktree `../tmw-full-review` and has 12 lint errors. Do not delete that worktree before deciding.
   (Second session: user chose to keep the worktree for now.)

## Also open from the review

- Not tried on a real phone or on the user's own data. The container check and the coverage limits
  were not run for phases 4 and 5.
- Activities froze for up to 0.2 s with 3,000 activities on the slowed processor (goal: 0.1 s). That
  was measured before the new Activities page.

## When the check fails after your change

The comment at the top of the spec says what to do. Do not raise a number without a reason in the
table. The user chose that goal plans only warn about fast growth: do not add a cap.

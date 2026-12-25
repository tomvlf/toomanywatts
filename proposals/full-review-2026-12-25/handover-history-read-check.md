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

It has not run on GitHub yet. No other test was run for this merge.

## Open: it is not stable on an overloaded machine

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

1. Look at the first `history-reads` job on GitHub. If it fails in `waitForAnalysis`, it is the item
   above, not a page that reads too much.
2. To find failure 1, log the caught error in `rebuilder` and repeat ten copies on a fresh dev server.
   Both runs where every copy failed were the first after source files had changed.
3. Optional: `e2e-perf/`, the speed script behind the review's timings, is not committed. It is in the
   worktree `../tmw-full-review` and has 12 lint errors. Do not delete that worktree before deciding.

## Also open from the review

- Not tried on a real phone or on the user's own data. The container check and the coverage limits
  were not run for phases 4 and 5.
- Activities froze for up to 0.2 s with 3,000 activities on the slowed processor (goal: 0.1 s). That
  was measured before the new Activities page.

## When the check fails after your change

The comment at the top of the spec says what to do. Do not raise a number without a reason in the
table. The user chose that goal plans only warn about fast growth: do not add a cap.

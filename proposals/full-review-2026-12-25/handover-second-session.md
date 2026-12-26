# Handover: what this session left uncommitted

Written 2026-12-25 evening, after the user chose "leave for handover". Read
[findings-history-reads-load.md](findings-history-reads-load.md) first for the investigation;
this note only lists what sits **uncommitted in the working tree** and why.

A second session was working in the same working tree concurrently and committed/pushed
meanwhile (the history-reads check `30d43d1a`, the phase-4 climbs-map merge, `paint.test.ts`
covering the map painters, the clsx credits fix). Nothing below is committed; HEAD moves
under this tree, so re-verify before building on it.

## CI, checked with `gh` after the concurrent session pushed

- The first CI run of the check (push of `30d43d1a`, run 51815754734): **e2e (history-reads)
  passed in 1m53s**, lint/unit/container/build passed, and every other e2e job passed except
  **e2e (app-shell)** and **e2e (navigation)**. The navigation failures are two specific
  tests ("Back from an activity…" scroll assertion, and the phone-on-its-side Activities
  locator timeout) — the same two that flake locally in combined runs; not the seeding boot
  wait, and not caused by the uncommitted fixture edits (CI ran without them).
- The newest run (the concurrent session's `7ee324f5`) was queued at the time of writing.
- Local gate failures this session hit (analysis coverage floor, clsx credits) were measured
  on a working tree that already contained the concurrent session's uncommitted phase-4
  files; CI at the pushed commits passed unit and build. Re-verify locally before concluding
  anything is broken — the tree moves under you.

## Uncommitted changes, by file

1. `e2e/fixtures/history-reads.ts` — the settled-marker poll after `page.reload()` gets an
   explicit `{ timeout: 120_000 }` (was Playwright's default 5 s). Reproduced failing 3/10
   and 8/10 under load; see findings, "Reproduced: the settled-marker poll".
2. `e2e/fixtures/coach-season.ts` — the app-boot `waitFor` goes from 30 s to 120 s. Shared by
   the `coach-road`, `history-reads`, `home` and `navigation` specs. Reproduced failing in
   every test of loaded runs 6–8 at sustained load ~50 with a cold dev server.
3. `src/lib/contexts/analysis/infrastructure/workers/climb-atlas.codec.worker.test.ts` — new
   test for the phase-4 atlas codec worker (plain + gzipped files, category mapping,
   wrong-shape and corrupt-stream errors). No other test covers that worker; it passes on
   the tree as left. Written to the pattern of `terrain.worker.test.ts`.
4. `proposals/full-review-2026-12-25/` — `findings-history-reads-load.md` (this investigation),
   updates to `handover-history-read-check.md`, and the load-run logs `history-reads-load-run*.log`
   (run2 was killed by the session harness and deleted; runs 6–8 are post-fix attempts that
   failed at the seeding boot wait, before the settled poll was reached).

## Verified on the tree as left

- The three items above pass: `npx vitest run` on the worker test; the four impacted e2e
  specs (`history-reads`, `coach-road`, `home`, `navigation`) passed 44/44 unloaded with the
  fixture edits in place (run before the concurrent session's merges; re-run if in doubt).
- `npm run lint` clean; `npx vitest run src --coverage` passes all floors (analysis 97.09%
  lines vs the 96% floor) with the concurrent session's `paint.test.ts` plus item 3.
- The full `check:prepush` was **not** completed: its first run failed on the (then
  pre-existing) analysis coverage floor, its second on the clsx credits check, both since
  addressed by the concurrent session's commits. Re-run it before any push.

## Cautions

- Two sessions shared this working tree; this session once ran `git stash -u`/`pop` to test
  the clean tree. It popped cleanly, but do not repeat that with a concurrent session active.
- The loaded re-verification of items 1–2 never completed (memory pressure: ~2 GB available,
  zram swap 9.5 GB); at sustained load ~50 even 2 cold copies could not boot within the old
  30 s. The widened waits are untested under load.

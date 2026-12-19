# Handover: code review 2026-12-18, stopped during step 4.4 (2026-12-19)

The plan is `plans/pending/code-review-2026-12-18.md` (in main). This file is committed: delete it
once the work is done. The owner asked to finish every step, then commit, test, merge and push.

## State

- `main` was pushed to `origin/main` on 2026-12-19 (at the 4.4 work-in-progress merge),
  unchecked by the gate for that last merge. Phases 1 to 3 (except 3.1b) and steps 4.1, 4.2a, 4.2b and 4.3 are merged,
  each gate green.
- `platform/update-refused-message` (`0e760a8`, step 3.1b, touches `src/service-worker.ts`, a
  CODEOWNERS path) is **not merged**. Push it and open a PR for the owner's approval.
- The owner's checkout (`...\OneDrive - Smals\vibe\toomanywatts\toomanywatts`, on `docs/merge`)
  is untouched. Never switch it.

## In progress: step 4.4 in `C:\Users\tvan\tmw-wt`, branch `platform/composition-policies`

Branched from `ce99e13`. Committed and merged unwired (the owner asked to push before a shutdown, without the gate); 5 tests passing:

- `analysis/application/use-cases/terrain/ScheduleHeatmapRefresh.ts` and its test:
  `request()`, `pause(reason)`, `resume(reason)`, `settled()`, the same rhythm as `RunAnalysisQueue`.

Still to do:

1. Wire the scheduler into `composition.ts` (`:579-625`). Replace `heatmapRefresh`, the holds and
   `refreshHeatmaps` with
   `ScheduleHeatmapRefresh({ refresh: refreshHeatmapCaches, bus, report: backgroundFailure })`.
   Then rewire the callers:
   - `getHeatmapLines` awaits `scheduler.settled()`.
   - The `TrackSaved` handler (`:722`) calls `scheduler.request()`.
   - The `RideStarted`/`RideEnded` handlers call `pause('ride')`/`resume('ride')`.
   - The `ImportStarted` handler calls `pause('import')`.
   - The `ImportFinished` handler calls `scheduler.request(); scheduler.resume('import')`. This
     replaces `heatmapRefreshHeld = true; releaseHeatmaps('import')`.
   - `startup` (`:825`) calls `scheduler.request()`.
2. Add `coaching/application/use-cases/CoachingAutomation.ts` and its test. It holds the queue
   from `serialize` (`:383-389`), plus one wrapper,
   `onLatest(failurePrefix, step: (planId) => Promise<Result<unknown>>)`, which replaces
   `recheck`, `refreshLatestEvidence` and `replanLatest` (`:442-494`).
   - Keep each error text exactly: "Automatic coaching check failed", "Coaching evidence
     refresh failed" and "Coaching replan failed", followed by `: <message>`.
   - The review callback (`:405`) keeps using the shared queue.
   - The plan repository port is `PlanRepository.getLatest` in `coaching/domain/ports.ts`.
3. N3:
   - Build `trackRepository(recordStore('outdoor.tracks'))` once at module level and use it at
     `:497`, `:498`, `:1024` and `:1053`. `recordStore` and `trackRepository` are stateless
     and open the database lazily, so this is safe.
   - Use one module-level clock in place of `{ now: Date.now }` at `:258`, `:1042` and `:1060`.
4. Run the tests:
   - `npx vitest run src/lib/composition.test.ts src/lib/composition.errors.test.ts src/lib/composition.startup.test.ts`
   - `npm run test:agentic`
   - `npm run lint`
5. Update the plan (S3 note, progress row) and `TODO.md` (mark CR 4.4 done). Run the gate, then
   commit and merge with `--no-ff` from `tmw-main`.

## Then finish

1. `git fetch` in `tmw-main`. If `origin/main` moved, reconcile first. Then push `main`.
2. Push `platform/update-refused-message` and open a PR. End the body with the Claude Code line.
3. Archive the plan:
   - Move it to `plans/archive/` with an execution record: what shipped, deviations D6 to D13,
     and the gate results.
   - Update `TODO.md`.
   - Commit, run the gate, push.

## Tell the owner in the final report

- **Accidental edit, since restored:** PowerShell `[IO.File]` with relative paths once wrote into
  their checkout (`composition.ts` and two tests). It was undone with `git restore` and verified
  clean.
- **Step 2.2 measurement:** report the outlier in the heatmap timing.
- **Docker:** it was never running, so every gate skipped the container check.
- **D10 goes beyond D3:** a tab replaced by an update turns its next in-app navigation into a
  full page load.
- **3.1b:** it waits for the owner's PR approval.
- **B8 corrections:** no 1970 date ever reached the UI.
- **3.2 flaky test:** fixed by waiting until the layout listens before dispatching
  `controllerchange`.
- **D13:** the boundary test's composition-root list now names `ride-capture.ts`,
  `ride-facades.ts` and `activity-queries.ts` in place of `activity.ts`.
- **One-off e2e failure:** `analysis.spec.ts` "GPS and a paired footpod" failed once under load,
  then passed three times.
- **D4 deviation:** D4 said `composition.ts` edits (3.3, 4.4) come as separate PRs for the owner
  to review. Under the later "merge and push" instruction, 3.3 was merged locally, and 4.4 will
  be too. Say so plainly.

## Environment

- Use Node 24.24: in Git Bash, `export PATH="/c/Users/tvan/tools/node-v24.24.0-win-x64:$PATH"`.
  Every Bash call starts in the owner's checkout, so `cd /c/Users/tvan/tmw-wt` first.
- The gate is `npm run check:prepush`, about 5 minutes. Run it in the background. First check
  that ports 4173, 4180 and 4190 are free.
- Prettier: run `--write` only on new files, or on files that were clean at HEAD
  (`git show HEAD:f | tr -d '\r' | npx prettier --stdin-filepath f --check`).
- Write commit messages to a file and commit with `git commit -F`. End them with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

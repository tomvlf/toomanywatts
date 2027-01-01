# Handover: swimming implementation

**Dealt with on 2027-01-01.** The open points below are solved and the state is in
[swimming-and-rowing.md](swimming-and-rowing.md). The pool page is now `/pool/[id]` and typing a swim in is a
sheet on Activities; the page `/activities/swim` is gone. The rest is kept as it was written.

## Git state

- Repository: `tomvlf/toomanywatts`.
- Branch: `vibe/swimming-e97726`, based on `main` at `6caf6901`.
- This handover belongs with the large swimming working-tree change. Rowing is not implemented.
- Do not merge while the checks below are red. `AGENTS.md` rule 9 also forbids a direct push to `main`; use the reviewed PR/`npm run land` route only after the checks are green.
- The push probe succeeded earlier. No swimming commit or PR existed when this handover was written.

## Implemented for swimming

- Sport registry and shared icons; FIT and Strava pool/open-water imports; pool lengths and open-water samples.
- CSS estimation from best 200 m and 400 m efforts in 90 days, with the documented 800/1,500 m safeguard and plausibility limits.
- Swimming load per active length: `(speed / CSS)^3 × hours × 100`; rest excluded. Missing CSS/load stays `null`/`--`; typed RPE is preserved without inventing RPE-to-TSS.
- Typed local swims, atomic watch replacement of a matching typed swim, backup metadata, and typed swims excluded from upload.
- Distance workouts in metres with % CSS and rest, 20 authored swimming workouts, calibrated catalog names/time/load, and editor metadata.
- `/activities/swim` and `/pool/[id]`: offline large-step guidance, local-only `tmw:pool-progress:` progress, and opt-in screen wake through composition.
- Three Coach goals: `swim-1500`, `open-water-3`, `open-water-5`; 11 goal templates in total.
- Lazy water art across Home, Coach, posters, Library, Athlete, Time machine and Train; localized UI, AI chat, Intervals plan sync, privacy and welcome text.
- `plans/pending/swimming-and-rowing.md` remains pending. Real watch files, Android/hardware, bulk-download length preservation, phone lock/wake, new store screenshots and owner real-world use remain unverified.

## Latest verification evidence

Use Node 24 and the repository lock wrapper for heavy commands:

```bash
export PATH="/tmp/tmw-node24/node_modules/node/bin:$PWD/node_modules/.bin:$PATH"
```

Before the short performance-diagnostic experiments (whose source edits were reverted), these were green:

- `npm run lint`: 0 errors and 0 warnings.
- `npm run test:agentic`: 28 files, 157 tests passed.
- `npm run test:unit`: 605 files passed, 3 skipped; 4,198 tests passed, 4 skipped.
- `npm run workouts:index`: 4,102 workouts, 0 skipped.
- `npm run build`: succeeded; 242 precache entries.
- Focused browser run earlier: 70 tests passed across swimming, coach-road, time-machine and workouts.

The final exact tree was not rebuilt or rerun after the diagnostic edits were reverted, because the owner then said to stop testing. Run the complete verification again after the fixes below.

### Latest `npm run test:impacted`

Result: **342 passed, 3 failed, 4 skipped** in 8.2 minutes. Log: `/tmp/tmw-impacted-final.log`.

1. `e2e/app-shell.spec.ts:378` — expected 2 Athlete sport icons, received 3.
   - Empty app shows Ride, Run and Swim.
   - This is likely a real visibility bug, not a test-count update: the approved plan says Athlete shows a sport only after an activity, threshold or plan, while Coach offers all sports to everybody.
   - `src/routes/athlete/+page.svelte:31` currently uses `Object.values(SPORTS)`, so adding `swim` to the registry exposes it unconditionally. Implement the evidence-based visibility rule and keep the empty-app expectation at 2; add coverage for Swim appearing when evidence exists.

2. `e2e/import.spec.ts:14` — old expectation `2 imported, 2 skipped`; actual page says **`3 imported, 1 skipped`**.
   - `strava-export.zip` now intentionally contains a valid swim (`activity(5)`), so Ride, Run and Swim import; only the file-less Hike skips.
   - Update the first-run counts/reasons and activity rows to 3, and the re-import expectation to 3 duplicates plus 1 skip. The Dutch export still expects 2 imported and 2 skipped because its third file is intentionally unknown sport 0.

3. `e2e/integrations.spec.ts:308` — expected the Swim to skip; actual status is **`1 imported, 0 already here, 0 skipped, 1 failed · Up to date`**.
   - Swim is now attempted, but `fakeIntervals()` only serves `/api/v1/activity/r1/fit-file`; `/s1/fit-file` returns 404.
   - Serve `pool-swim.fit` (or `session-swim.fit`) for `s1`, then update the expected result to 2 imported and no skips/failures, verify both activity names, and expect 2 fit-file requests before Continue and no additional file fetch afterwards. Keep a separate unsupported-sport skip case rather than deleting skip coverage.

### Coach-road performance remains blocked

- `npm run test:e2e:performance` uses the production build, 390×844 and 6× CPU slowdown for all three swim goals.
- Repeated runs have had both green runs and failures. One pre-diagnostic final run gave **94 ms** for 1,500 m and **51 ms** for 5 km; other runs gave 51–94 ms outliers. Log: `/tmp/tmw-performance-final-1.log`.
- Direct SVG moves measured roughly 4–13 ms; outliers occur in subsequent rendering. A Gran fondo control also failed once at 55 ms, so the evidence does not isolate a swimming-only regression.
- Frame-skipping and button-quantization experiments did not produce repeated green evidence and were reverted. No `__roadMoves`, CPU-profiler or console diagnostic code remains.
- Do not weaken the 50 ms assertion or claim the requirement is met from one green run. Phase 9.5 stays open.

## Audit notes

- `e2e/impact.json` was restored to its original formatting with only semantic additions: `swimming` on relevant prefixes and `swimming-performance` only on coaching, composition/coaching and `src/lib/ui/art/`.
- Binary changes to `unknown-sport.fit` and `strava-export-nl.zip` are intentional: sport 5 is now known Swim, so unknown-sport fixtures use sport 0. New pool/session/open-water FIT fixtures are generated by `src/lib/formats/__fixtures__/generate.mjs`.
- Generated art must be changed in prototypes, then regenerated with:

  ```bash
  node proposals/your-rider-in-the-whole-app/port.mjs
  npm run welcome-land
  npm run welcome-i18n
  ```

- The swim1500 deep poster color was darkened to `#16798c` in both the prototype and `src/routes/base.css` to meet AA contrast.
- `git diff --check` was clean and no diagnostic leftovers were present when this handover was written.

## Next agent

1. Fix the Athlete visibility rule and the two outdated import browser fixtures/expectations above.
2. Run focused tests, then lint, unit, agentic, impacted, full browser and a fresh production build.
3. Resolve or honestly report the unstable Coach-road requirement; do not merge with red checks.
4. Review the large diff and generated files, make focused commits, push the task branch and use the PR process. Do not push directly to `main`.

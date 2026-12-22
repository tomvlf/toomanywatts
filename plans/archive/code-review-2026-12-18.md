# Code review 2026-12-18: findings and fix plan

Ticket: none. Steps are tracked in `TODO.md` (section "Code review 2026-12-18", prefix CR).
Status: **done on 2026-12-19** (see "Execution record"). Approved by the owner on 2026-12-18,
with D1 to D5 as proposed (see "Decision log").

> **Removal note (2026-12-22):** the 2026-12-15 review files
> `docs/reviews/2026-12-15-code-review.md` and `docs/reviews/2026-12-15-todo.md` were deleted
> in the repo cleanup of 2026-12-22. The links to them below are kept as historical
> references and no longer resolve.

Reviewed on `riding/context-use-cases` @ `a6d8530`. It differs from `main` only in
`riding/CONTEXT.md`, so every finding applies to `main` too. This review follows the
[2026-12-15 review](../../docs/reviews/2026-12-15-code-review.md). Findings it already lists
are not repeated here; its open items stay tracked in
[its todo](../../docs/reviews/2026-12-15-todo.md) (see "Carried over").

## Baseline

- `npm run lint`: svelte-check 0 errors, 1 warning across 1,720 files (finding N1); ESLint clean.
- `vitest run src tests/agentic`: 327 files and 1,746 tests passed, 2 skipped, on mains power.
- Rule checks that came back clean: no `throw` and no direct `Date.now()`/`new Date()` in any
  domain or application source file; no `{@html}`, `innerHTML` or `eval`; only three `fetch`
  call sites, and the Intervals.icu one sends the key only in the header
  (`credentials: 'omit'`, `redirect: 'error'`, timeout). Every Intervals.icu use case checks
  `riding()` before its first request. Restore and import require the typed token and replace
  stores in one transaction. The ZIP reader validates the directory, overlaps, expansion ratio,
  CRC and entry names.

## Findings

Priorities as in the 2026-12-15 review: **P1** data loss or a broken production feature,
**P2** wrong behaviour or a broken AGENTS.md rule, **P3** hardening, performance or cleanup.

| ID  | P   | Context           | Title                                                                  |
| --- | --- | ----------------- | ---------------------------------------------------------------------- |
| B1  | P2  | riding            | ERG off while a command is in flight leaves the trainer in ERG         |
| B2  | P2  | analysis, outdoor | Heatmap refresh decodes every track on the main thread                 |
| B3  | P1  | riding            | A ride started after emptying the HR field cannot be saved             |
| B4  | P3  | riding            | An emptied manual target keeps Apply and −/+ enabled                   |
| B5  | P3  | app-shell         | The update refusal reads "Offline support unavailable"                 |
| B6  | P3  | app-shell         | Other tabs keep the old shell after an update (verify first)           |
| B7  | P2  | riding            | The cockpit drops two read failures silently                           |
| B8  | P3  | analysis          | Named-climb passes: one full track read per pass for its date          |
| S1  | P3  | riding            | The cockpit page is 1,393 lines with seven jobs                        |
| S2  | P3  | platform          | `activity.ts` is a second composition root with three jobs             |
| S3  | P3  | platform          | `composition.ts` holds two scheduling policies beside the wiring       |
| S4  | P3  | riding            | Three copies of the trainer command loop                               |
| N1  | nit | riding            | Unused `h2` selector in the cockpit (svelte-check warning)             |
| N2  | nit | platform          | Startup analysis kick has no `requestIdleCallback` fallback            |
| N3  | nit | platform          | Repeated `trackRepository(...)` and `{ now: Date.now }` in composition |

### B1: ERG off while a command is in flight leaves the trainer in ERG

**Status:** reproduced with a throwaway unit test, then fixed in step 1.1.

`RunWorkout.erg(false)` sends the hand-off to manual resistance only when no command is in
flight (`riding/application/use-cases/RunWorkout.ts:173`). Otherwise it calls `control(true)`,
which returns early, and every later tick asks `desiredCommand`. That function returns `null`
whenever ERG is off (`riding/domain/trainer-control.ts:49`). Nothing ever sends the hand-off.

**Failure scenario.** Mid-interval the rider turns ERG off while the trainer is still
acknowledging a target. The cockpit shows manual mode at 20 % resistance, but the trainer
keeps holding the last ERG watts. With a ramp, a new target goes out every few seconds, and
an FTMS reply can take up to 30 s, so this is not rare. Probe result: after `erg(false)`
during an in-flight 300 W command and 30 ticks, the only command sent was `erg 300`.

**Fix (D6).** Send the hand-off at once, behind the command in flight. Every trainer path
answers commands in the order they were sent: the BLE `command-channel.ts` queues writes, and
the simulator answers at once. Waiting for the in-flight command instead would be wrong: the
rider's +/− taps go through the cockpit's own control path, so a tap made meanwhile would reach
the trainer first and the late 20 % would then overwrite it. `RunWorkout` counts the commands
in flight and sends nothing else until all are answered.
**Test.** In `RunWorkout.test.ts`: a first reply that stays pending and a second that waits for
it, as the channel does; `erg(false)`; expect both commands sent at once, and after release the
trainer state to show the 20 % resistance. The existing test (`:171`) flushes before turning
ERG off, so it never covered this.

### B2: Heatmap refresh decodes every track on the main thread

**Status:** measured in step 2.1, then fixed in step 2.2.

`RefreshHeatmaps` calls `readTracks()`, which is `trackRepository(...).list()`
(`composition.ts:537`). `list()` decodes every stored track's polyline in one synchronous loop
(`outdoor/infrastructure/repositories/tracks.idb.ts:15-22`). Then `buildHeatmapLinesInWorker`
copies every point into batches in one more synchronous loop with no yield
(`analysis/infrastructure/heatmap-in-worker.ts:47-55`). Only the line building runs in the
worker. The refresh runs after every `TrackSaved`, after imports, and at idle startup when the
cache is empty (`composition.ts:705-708, 738-741, 806-815`).

**Failure scenario.** An athlete has imported a few years of Strava rides. After saving an
outdoor ride, the activity page opens while the main thread decodes the whole history. On a
low-power phone the page freezes for seconds. This breaks AGENTS rule 2 ("Compute in
workers"). The 50 ms rule covers rides, and rides do hold the refresh, but the freeze lands
straight after one.

**Measured (step 2.1).** A preview build of `main` with 1,000 stored rides of 3,600 fixes each
(3.6 million fixes), CPU throttled 4×: the startup refresh ran two main-thread tasks of
**3,467 ms** and **816 ms** (plus one of 199 ms; app boot added 263 ms and 229 ms). Timing the
parts on the same data showed the cost is mostly IndexedDB deserializing the rows' per-fix
arrays, not the polyline decoding: reading every row with one `getAll` took 3,026 ms, decoding
only the coordinates 142 ms, and counting fixes from the stored timestamps 4 ms. Reading in
pages of 25 rows took the same total, with its longest page at 231 ms.

**Fix (D2, D7).** Outdoor's new `TrackLinesReader` reads four rows per page through a new
`RecordStorePort.listAfter` and keeps only each track's stored polylines and fix count, decoding
nothing. The heatmap use cases take these lines and hash the stored fix counts, so an unchanged
set needs no decoding at all and existing caches stay valid. The polylines go to a new
`heatmap-lines.codec.worker.ts` in batches of about 10,000 fixes, which decodes and builds the
index there. It has its own worker because the boundary rules let only `*.codec.worker.ts`
files import a `formats` codec; the terrain worker keeps analysis and matching.
**Test.** Unit tests: the reader pages and passes a corrupt line through undecoded; the use
cases hash stored counts and hand over the lines as read; the worker adapter batches whole
tracks; the codec worker decodes and skips a track with a corrupt line whole.

**Measured after the fix (step 2.2).** Same data and throttle, five runs on the rebuilt preview.
Four runs had no task over 200 ms: the longest were 157 ms at boot and about 110–160 ms for
writing the finished index to IndexedDB. The first run after the build had two tasks of 760 ms
and 662 ms within 2.5 s of load; they did not recur in the four later runs, two of which were
profiled, and the profiles put the remaining main-thread time in the background analysis queue
working through the 1,000 new rides, in short tasks.

### B3: A ride started after emptying the HR field cannot be saved

**Status:** reproduced in a browser test, then fixed in step 1.2. Raised from P2 to P1: the
review predicted a missing rescore; the test showed the save itself fails.

Svelte binds `null`, not `undefined`, when a number input is emptied
(`node_modules/svelte/src/internal/client/dom/elements/bindings/input.js:282-284`). The cockpit
spread `...(hr !== undefined && { hr })` (`routes/player/+page.svelte:522`), so an emptied
field sent `{ hr: null }`. The start form checks FTP and pace but not heart rate, and the
browser's `min="1"` allows an empty field, so the ride starts. At "Finish and save",
`computePerformance` refuses any threshold that is not a positive number
(`analysis/domain/performance/compute.ts:139`): "Thresholds must be positive numbers." Every
retry fails the same way, and so does the recovery copy, which holds the same thresholds.

**Failure scenario.** The HR field is prefilled from Athlete. The rider clears it (no strap
today) and rides. The ride can only be discarded.

**Fix.** `saveRecorded` drops blank (`null`) thresholds before analysis, so live saves and
recovery copies made before the fix both save, as a ride without session thresholds
(`thresholdSource: 'none'`, rescored when a threshold is entered later). The cockpit types `hr`
as `number | null` and never sends `null`. A stored recording never holds `null`, because the
save always failed, so `AnalyzeRecording` needs no change.
**Test.** `activity.test.ts`: `saveRecorded` with `{ hr: null }` saves with `thresholds: {}` and
`'none'`. `e2e/riding.spec.ts`: fill and empty the HR field, ride, save, open the activity.

### B4: An emptied manual target keeps Apply and −/+ enabled

**Status:** reproduced in a browser test, then fixed in step 1.2. The review said the simulator
skips validation; it does not: its own `command()` calls `controlTarget`
(`devices/domain/simulator.ts:226`), so `null` was always refused with "needs a number".

The same binding gives `target = null` (`+page.svelte:1134`). The cockpit checked only
`target === undefined`, so Apply and the −/+ buttons stayed enabled, and the stepper card showed
the word "null" instead of `--`.

**Fix.** The cockpit types `target` as `number | null` and treats `null` as no target
everywhere; `stepTarget` takes `null`. **Test.** `e2e/riding.spec.ts`: empty the target, expect
Apply and +5 W disabled and the "Apply a first value" hint.

### B5: The update refusal reads "Offline support unavailable"

**Status:** confirmed by reading the code; the shell half is fixed in step 3.1a, the
service-worker half waits in the platform PR of step 3.1b.

When a cockpit tab is open, the service worker refuses `SKIP_WAITING` by posting
`CACHE_ERROR` (`src/service-worker.ts:113-116`). `register.ts:13` turns every `CACHE_ERROR` into
`pwa:error`, and the layout shows it as "Offline support unavailable: Close the ride cockpit
before updating." (`routes/+layout.svelte:89`). Offline support is fine; the message is wrong.

A second defect sat beside it, found at pickup: the refused tab kept its one-time
`controllerchange` reload. When another tab applied the update later, the refused tab reloaded
without being asked, which D3 rules out.

**Fix (D9).** `register.ts` owns the update protocol: it hands the layout an `apply` function
instead of the worker, reloads only after this tab's own request, and on `UPDATE_REFUSED` drops
that request and tells the layout, which says "A ride cockpit is open in another tab. Close the
ride cockpit to update." The service worker then posts `UPDATE_REFUSED` instead of
`CACHE_ERROR` (3.1b, CODEOWNERS). The shell half ships first, so a tab already open when the
new service worker arrives understands its message.
**Test.** `register.test.ts` (offer, apply, reload only after the request, refusal drops the
reload, cache errors unchanged); `e2e-pwa/shell.spec.ts` fakes a refusing worker and checks the
wording and that a later takeover does not reload the tab. 3.1b adds a test against the real
service worker.

### B6: Other tabs keep the old shell after an update (verify first)

**Status:** reproduced offline in step 3.2's probe (online it heals itself), then fixed in
step 3.2.

Only the tab that pressed Apply update listens for `controllerchange`
(`routes/+layout.svelte:65`). Workbox removes the old precache entries when the new worker
activates, so another open tab still runs the old shell and lazy-loads chunks the worker no
longer holds. Online they are fetched from the server, where they may no longer exist after a
deploy; offline they fail.

**Probe** (throwaway, not committed): builds A and B differing in the calendar route chunk,
served by a static server whose root switches from A to B; two tabs on A, tab 1 applies the
update, tab 2 opens Calendar, which it never visited.

- Online, tab 2 got a 404 for A's chunk; SvelteKit 3.5's own check of `_app/version.json` then
  loaded the page fully, on B's shell. No defect.
- Offline, tab 2 showed "500 Internal Error" on A's shell: the chunk was gone from the cache
  and the version check could not run. Tab 2 also still showed Apply update, which did
  nothing, because its waiting worker was already active.

**Fix (D3, D10).** `register.ts` reports a controller change after the first install, in a tab
that did not ask for the update, as `replaced`. That tab says "The app was updated in another
tab. Reload to finish the update." with a Reload button, drops its stale Apply update, and its
layout turns the next in-app navigation into a full page load, as SvelteKit itself does once it
knows of a new version. Nothing reloads on its own, and the cockpit keeps its own leave guard.
**Test.** `register.test.ts` (replaced, not on the first install, not in the applying tab);
`e2e-pwa/shell.spec.ts` against the real worker: notice shown, next page loaded whole. The probe
rerun on the fixed builds: offline, tab 2 showed the notice and no Apply update, and Calendar
opened on B's shell.

### B7: The cockpit drops two read failures silently

**Status:** reproduced in browser tests, then fixed in step 1.3.

A failed workout read returns without a message (`+page.svelte:241`), and so does a failed
thresholds read (`:262`). Only a thrown error is reported. AGENTS rule 4 says to report
failures. **Fix.** After the stale-result checks, show the `Result` error, which already says
what failed ("Cannot open workout: …", "Cannot read your threshold history: …").
**Test.** `e2e/riding.spec.ts`: an init script makes the one IndexedDB read fail
(`workouts.items` only on `/player`, `analysis.thresholds` everywhere) and expects the message.

### B8: Named-climb passes: one full track read per pass for its date

**Status:** confirmed by reading the code and by a counting test, then fixed in step 2.3. Two
claims in the first version were wrong, found at pickup:

- **No 1970 date reached the screen.** A missing track did give `dateMs: 0`, in
  `named-climbs.ts` and `climbs.ts:496`, but `ClimbAttemptsTable.svelte` already rendered any
  date not above 0 as `--`. The defect was the `0` standing for "unknown" in the DTO, which
  sorted an undated pass as the oldest and could become `lastRiddenMs`.
- **`joinedM ?? 0` is correct.** Late joins arrived on 2026-12-17 (`44dd5f8`), and the type
  documents a missing `joinedM` as a pass from the foot, which every older row is.

`getNamedClimb` and `getNamedClimbs` awaited a full `tracks.get()` per pass, one after another,
only to read `startedAt`. `get()` reads the row and decodes its whole polyline: a climb ridden
50 times decoded 50 tracks to show 50 dates.

**Fix (D8).** Outdoor's new `TrackStartReader` port serves every track's start time from the
keys of the `identity` index (`['startedAt', 'sport']`, `outdoor-002`) through one key cursor,
so no row is read. A row missing from the index (one stored without `startedAt` or `sport`) is
read whole, as before. An unknown start is `null` in `NamedClimbAttemptDto.dateMs` and
`ClimbAttemptDto.dateMs`, shown as `--` and sorted after every dated pass.
**Test.** `named-climbs.test.ts` with a track store that counts reads: dated passes read no
track, an unindexed track is read once, an unknown start stays `null` and last, and a failing
start read is reported. `track-starts.idb.test.ts` runs the key cursor over fake IndexedDB.

### S1: The cockpit page is 1,393 lines with seven jobs

`routes/player/+page.svelte` holds the start form, the planned-session check, interrupted-ride
recovery, course, shifting and body-weight setup, the live display, manual control, GPS hold
and the leave guard. Most of a ride's lifecycle state lives in its 740-line script, and only
e2e specs cover it. Split it into `RideStartForm.svelte`, `RideCockpit.svelte` and a
`ride-session.svelte.ts` controller (start, save, discard, leave guard). The controller is then
unit-testable under jsdom. Step 4.2a moved the ride into `RideSession` (D11): the page keeps
the form, its reads and the checks before a start, and hands `start` a `prepare` step that
returns the checked request or null. `ride-session.test.ts` covers start, workout hand-off,
save and retry, discard, the leave guard, the location refusal and dispose; removing the
commit flag or the stop-after-dispose check fails it. The page went from 1,414 to 1,147 lines.
Step 4.2b split the rest beside the page in `routes/player` (D12): `RideStartForm.svelte`
(the form and its start checks), `RideCockpit.svelte` (the live ride and its styles),
`start-choices.svelte.ts` (the form's values, prefill, courses and weight check) and
`unsaved-rides.svelte.ts` (interrupted-ride recovery). The page is 171 lines. A throwaway probe
confirmed a discarded ride still returns to the typed FTP, heart rate and sensor choice.

### S2: `activity.ts` is a second composition root with three jobs

`src/lib/activity.ts` (809 lines) mixes the ride session adapter (`beginActivity`,
`saveRecorded`, interrupted rides), the course, shifting and workout facades, and the queries
behind the activity page (`readRideWorkout`, `readEarlierWorkoutRides`). Split it by reason to
change into three modules, re-exported from one entry point so callers do not change. Done in
step 4.3: `ride-capture.ts` (the capture session and unsaved rides, 577 lines),
`ride-facades.ts` (workout, course, shifting and controller calls on a started cockpit) and
`activity-queries.ts` (the activity page's reads); `activity.ts` re-exports them. The three
bind infrastructure, so the boundary test now names them as the composition root (D13);
dropping one from that list fails the test.

### S3: `composition.ts` holds two scheduling policies beside the wiring

The heatmap refresh holds and rerun logic (`composition.ts:560-606`) and the coaching queue
with three near-identical "latest plan" wrappers (`:366-478`: `recheck`,
`refreshLatestEvidence`, `replanLatest` share the same try, `getLatest` and report shape) are
policies, not wiring. Extract a `HeatmapRefreshScheduler` (analysis application) and a
`CoachingAutomation` (coaching application), each with unit tests; the three wrappers become one.
Done in step 4.4: `analysis/application/use-cases/terrain/ScheduleHeatmapRefresh.ts` runs the
refresh one at a time, paused for rides and imports, and `getHeatmapLines` awaits its
`settled()`. `coaching/application/use-cases/CoachingAutomation.ts` holds the shared queue and
`onLatest(failurePrefix, step)`, so `recheck`, `refreshLatestEvidence` and `replanLatest` are
one-line calls with their error texts unchanged.

### S4: Three copies of the trainer command loop

`RunWorkout.ts:105-138`, `RideCourse.ts:84-106` and `RideShifting.ts:103-137` each hand-roll a
single-in-flight dispatch, throttle and retry; the `dispatch` bodies are identical. B1 is a bug
in one copy. Course and shifting recover on their next tick because they always have a desired
command, so they do not have B1. Extract one command channel in riding's application layer,
test it once, and have the three controllers use it. Done in step 4.1:
`riding/application/trainer-channel.ts` sends, counts commands in flight (so the B1 hand-off
can queue behind one) and keeps the last accepted command and refusal. Throttle and retry stay
with each controller, because they are domain rules (`shouldSend`, `shouldSendGrade`) that
already have their own tests.

### Nits

- **N1:** `h2` selector is unused in `routes/player/+page.svelte:1196`; delete it.
- **N2:** the startup analysis kick runs only where `requestIdleCallback` exists
  (`composition.ts:815`), unlike `pauseBetween` just above (`:664-668`). Chromium is the target,
  so this only matters for consistency; add the same `setTimeout` fallback. Done in step 3.3:
  one `whenIdle` helper serves both, and `composition.startup.test.ts` shows the queue starting
  in Node, which has no idle callbacks.
- **N3:** `trackRepository(recordStore('outdoor.tracks'))` is built five times
  (`composition.ts:481, 482, 537, 1010, 1039`), and `{ now: Date.now }` is repeated
  (`:1028, :1046`) where `container.clock` exists. Done in step 4.4: one module-level `tracks`
  repository and one module-level `clock`. The clock reads `Date.now()` on each call, because a
  `{ now: Date.now }` built at import ignores a test's `vi.spyOn(Date, 'now')`.

### Checked and dropped

- Outdoor save retry after `tracking.discard()`: `discard()` only stops the watch and a second
  `hold()` flushes an empty buffer, so retries work.
- `clock(elapsedMs ?? 0)` in `SegmentList.svelte` and the cadence average in
  `WorkoutProfileCanvas.svelte`: both filter out `null` first; the `?? 0` only satisfies the
  type checker (a type-guard filter would be cleaner).
- Course and shifting controllers: recover from a skipped command on the next tick (see S4).

### Carried over from 2026-12-15 (still open, tracked in that todo)

Rechecked today: **SW-1** (no navigation timeout, `service-worker.ts:28`) and **CFG-1**
(`/player` hard-coded in the service worker and layout) are still open. Also open there:
PERF-1, CFG-2, TEST-1, TEST-2, CLEAN-1 (which already lists `ai-chat/.../prompt-builder.ts`),
splits showing power on runs, two failing climb e2e tests, and two owner decisions (UTC or
local "today"; Strava exports over 256 MiB).

## Phases

Each step is one branch, test first. Per step, run only the impacted tests; run
`npm run check:prepush` once per phase before committing.

### Phase 1: Ride-path bugs

Verified when: B1, B3, B4 and B7 each have a regression test that fails before the fix and
passes after it, and `e2e/riding.spec.ts` passes.
Files to touch: `riding/application/use-cases/RunWorkout.ts`, `src/lib/activity.ts`,
`src/routes/player/+page.svelte`, and their tests.

#### Step 1.1: ERG off hands the trainer to the rider even mid-command (Size: S)

- Acceptance criteria: the hand-off is sent at once, also behind a command in flight; nothing
  else is sent until both are answered; existing RunWorkout tests unchanged.
- Verification command: `npx vitest run src/lib/contexts/riding/application/use-cases/RunWorkout.test.ts`
- Files likely touched: `RunWorkout.ts`, `RunWorkout.test.ts`
- Test seams: `RunWorkout` with an injected pending `send`
- Blocked by: none

#### Step 1.2: An emptied number field counts as absent (Size: S)

- Acceptance criteria: a ride saved with `{ hr: null }` saves, as `thresholdSource: 'none'`;
  Apply and −/+ are disabled for an empty target, which shows `--`. (The simulator already
  validated commands like live devices; see B4.)
- Verification command: `npx vitest related src/lib/activity.ts --run` and `npx playwright test e2e/riding.spec.ts`
- Files likely touched: `activity.ts`, `routes/player/+page.svelte`, `riding/ui/cockpit.ts`, their tests
- Test seams: `saveRecorded`; the cockpit in `e2e/riding.spec.ts`
- Blocked by: none

#### Step 1.3: The cockpit reports every read failure (Size: XS)

- Acceptance criteria: failed workout and threshold reads show a message; N1 removed.
- Verification command: `npm run lint` and `npx playwright test e2e/riding.spec.ts`
- Files likely touched: `routes/player/+page.svelte`, `e2e/riding.spec.ts`
- Test seams: mocked browser flow with a failing read
- Blocked by: none

### Phase 2: Main-thread work off the UI

Verified when: a saved outdoor ride with 1,000 stored tracks opens its activity page with no
main-thread task over 200 ms in a 4× CPU-throttled trace, and B8 shows `--` for an unknown date.
Files to touch: `analysis/application/use-cases/terrain/*`, `analysis/infrastructure/heatmap-in-worker.ts`,
`analysis/infrastructure/workers/terrain.worker.ts`, `outdoor/infrastructure/repositories/tracks.idb.ts`,
`analysis/application/queries/named-climbs.ts`, `climbs.ts`.

#### Step 2.1: Measure the heatmap refresh (Size: XS)

- Acceptance criteria: the longest main-thread task of one refresh over a 1,000-track fixture
  is recorded in this plan, throttled 4×.
- Verification command: a throwaway Playwright trace on `vite preview` (not committed)
- Files likely touched: none committed
- Test seams: none
- Blocked by: none

#### Step 2.2: Decode tracks in the terrain worker (Size: M)

- Acceptance criteria: the refresh decodes nothing on the main thread; an unchanged track set
  starts no worker and decodes nothing; heatmap e2e unchanged.
- Verification command: `npx vitest run src/lib/contexts/analysis/application/use-cases/terrain` and `npx playwright test e2e/analysis.spec.ts`
- Files likely touched: as Phase 2, plus an encoded-rows read on the outdoor track port
- Test seams: `RefreshHeatmaps` with a decoder spy; the worker's message protocol
- Blocked by: 2.1, D2

#### Step 2.3: Named-climb pass dates without track decoding (Size: S)

- Acceptance criteria: one store read per climb page, not one per pass; unknown dates are
  `null` and show `--` (joins stay as they are; see B8).
- Verification command: `npx vitest related src/lib/contexts/analysis/application/queries/named-climbs.ts --run` and `npx playwright test e2e/named-climbs.spec.ts`
- Files likely touched: `named-climbs.ts`, `climbs.ts`, the track port and repository, the climb UI
- Test seams: `getNamedClimb` with an in-memory track store that counts reads
- Blocked by: none

### Phase 3: App shell and updates

Verified when: the update refusal and the other-tab notice show their own wording in
`e2e-pwa/shell.spec.ts`. Files to touch: `src/service-worker.ts` (CODEOWNERS),
`app-shell/infrastructure/pwa/register.ts`, `routes/+layout.svelte`, `composition.ts` (N2).

#### Step 3.1a: Say why an update waits, shell half (Size: S)

Split from 3.1 at pickup (D9), so only the service worker waits for the platform review.

- Acceptance criteria: an `UPDATE_REFUSED` message gives "Close the ride cockpit to update",
  never "Offline support unavailable"; a refused tab never reloads later on its own.
- Verification command: `npx vitest run src/lib/contexts/app-shell/infrastructure/pwa` and `npm run build && npm run test:e2e:pwa`
- Files likely touched: `register.ts`, `+layout.svelte`, their tests
- Test seams: `register.ts` unit test with a fake container; `e2e-pwa/shell.spec.ts`
- Blocked by: none

#### Step 3.1b: The service worker posts `UPDATE_REFUSED` (Size: XS, platform PR)

- Acceptance criteria: the real service worker, asked to update while a `/player` tab is open,
  makes the asking tab show the 3.1a wording.
- Verification command: `npm run build && npm run test:e2e:pwa`
- Files likely touched: `src/service-worker.ts` (CODEOWNERS), `e2e-pwa/shell.spec.ts`
- Test seams: `e2e-pwa/shell.spec.ts` with a cockpit page and a second page
- Blocked by: 3.1a merged; owner approval of the platform PR

#### Step 3.2: Other tabs learn about an applied update (Size: S)

- Acceptance criteria: B6 reproduced first (or closed with a note); then every non-cockpit tab
  shows the D3 notice after another tab applies an update, and its next page loads whole (D10).
- Verification command: `npm run build && npm run test:e2e:pwa`
- Files likely touched: `+layout.svelte`, `register.ts`
- Test seams: `e2e-pwa/shell.spec.ts` with two pages
- Blocked by: D3

#### Step 3.3: Startup fallback (Size: XS)

- Acceptance criteria: N2 done; existing composition tests unchanged.
- Verification command: `npx vitest run src/lib/composition.test.ts`
- Files likely touched: `composition.ts`
- Test seams: composition test without `requestIdleCallback`
- Blocked by: D4

### Phase 4: Structure (behaviour-preserving)

Verified when: every step leaves all unit tests and the riding, course-ride and
virtual-shifting e2e specs green with no assertion changed. Starts after Phases 1 to 3 merge,
except 3.1b: it waits for the owner's review and touches only the service worker, which no
Phase 4 step touches.

#### Step 4.1: One trainer command channel (Size: M)

- Acceptance criteria: RunWorkout, RideCourse and RideShifting share one channel; its own test
  covers in-flight, throttle, retry and the pending hand-off; controller tests unchanged.
- Verification command: `CTX=riding npm run test:unit:ctx`
- Files likely touched: `riding/application/use-cases/{RunWorkout,RideCourse,RideShifting}.ts`, a new channel module
- Test seams: the channel's interface
- Blocked by: 1.1

#### Step 4.2a: Ride session controller out of the cockpit page (Size: M)

- Acceptance criteria: start, save, discard and the leave guard live in `ride-session.svelte.ts`
  with jsdom unit tests; the page only renders.
- Verification command: `npx vitest related src/lib/contexts/riding/ui --run` and `npx playwright test e2e/riding.spec.ts e2e/course-ride.spec.ts e2e/virtual-shifting.spec.ts`
- Files likely touched: `routes/player/+page.svelte`, `riding/ui/ride-session.svelte.ts`
- Test seams: the controller under jsdom
- Blocked by: Phase 1

#### Step 4.2b: Start form and cockpit view as components (Size: M)

- Acceptance criteria: `RideStartForm.svelte` and `RideCockpit.svelte`; page under 200 lines.
- Verification command: as 4.2a
- Files likely touched: `routes/player/+page.svelte`, two new `riding/ui` components
- Test seams: e2e specs as 4.2a
- Blocked by: 4.2a

#### Step 4.3: Split `activity.ts` by reason to change (Size: M)

- Acceptance criteria: ride session, ride facades and activity-page queries in three modules;
  `$lib/activity` re-exports them, so no caller changes; boundary tests pass.
- Verification command: `npx vitest run src/lib/activity.test.ts src/lib/activity.start.test.ts src/lib/activity.recovery.test.ts tests/agentic/boundaries.test.ts`
- Files likely touched: `src/lib/activity.ts` and three new modules
- Test seams: the existing `activity*.test.ts`
- Blocked by: 4.2a

#### Step 4.4: Scheduling policies out of `composition.ts` (Size: M)

- Acceptance criteria: `HeatmapRefreshScheduler` and `CoachingAutomation` with their own unit
  tests; one "latest plan" wrapper instead of three; N3 done.
- Verification command: `npx vitest run src/lib/composition.test.ts src/lib/composition.errors.test.ts` and `npm run test:agentic`
- Files likely touched: `composition.ts`, a new analysis application module, a new coaching application module
- Test seams: each scheduler with a fake clock and a real in-memory EventBus
- Blocked by: D4, 2.2 (both change the heatmap refresh)

## Decision log

D1 to D5 were approved by the owner on 2026-12-18. D6 was decided during step 1.1, D7 during
step 2.2, D8 during step 2.3, D9 during step 3.1, D10 during step 3.2, D11 during step 4.2a,
D12 during step 4.2b, D13 during step 4.3.

| ID  | Decision                                                                  | Chosen option                                                                                            | Why                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Scope                                                                     | All four phases, in order; Phase 4 only after Phases 1 to 3 merge                                        | Bugs first in small diffs; the splits are safer on fixed code                                                                                                                                               |
| D2  | B2 approach                                                               | Worker decodes encoded rows, but only if 2.1 finds a task over 200 ms                                    | Yielding between tracks keeps the total cost on the main thread                                                                                                                                             |
| D3  | Other tabs after an update                                                | A "Reload to finish the update" notice, no automatic reload                                              | An automatic reload can lose a half-filled form                                                                                                                                                             |
| D4  | Editing `composition.ts` (AGENTS rule 4: "Do not edit shared registries") | Allowed for 3.3 and 4.4, each as its own PR you review                                                   | The policies cannot move out without touching it                                                                                                                                                            |
| D5  | Still-open 2026-12-15 decisions                                           | Local day for athlete-facing "today"; remove `TMW_BASE`; document the 256 MiB Strava limit               | No deployment uses `TMW_BASE`; local "today" matches the calendar                                                                                                                                           |
| D6  | When the B1 hand-off is sent                                              | At once, behind the command in flight                                                                    | Waiting lets a rider's +/− tap reach the trainer first, then overwrites it                                                                                                                                  |
| D7  | How B2's tracks reach the worker                                          | Outdoor's paged `TrackLinesReader` hands over stored polylines; a heatmap codec worker decodes           | Deserializing the rows, not decoding, was the 3 s task; codecs only run in codec workers                                                                                                                    |
| D8  | How B8's pass dates are read                                              | Outdoor's `TrackStartReader` walks the `identity` index keys; an unindexed track is read whole           | The index already holds every start; storing it on the pass would need a migration                                                                                                                          |
| D9  | How B5 ships                                                              | `register.ts` owns the update protocol and ships first (3.1a); the service worker follows (3.1b)         | Only the CODEOWNERS file waits for review, and open tabs understand the new message                                                                                                                         |
| D10 | B6 beyond the D3 notice                                                   | A replaced tab turns its next in-app navigation into a full page load                                    | The notice alone left an offline click on "500 Internal Error"; this is the same navigation                                                                                                                 |
| D11 | Where the 4.2a split runs                                                 | `RideSession` owns the ride once a start is prepared; the form's reads and checks stay on the page       | The form state moves to `RideStartForm` in 4.2b; the session needs only the checked request                                                                                                                 |
| D12 | Where the 4.2b components live                                            | Beside the page in `routes/player`, with the form's values and unsaved rides in page-owned state classes | A `riding/ui` component may not import other contexts' UI (map, connect button, sport picker, GPX import); a component's own state would reset after a discard                                              |
| D13 | How the 4.3 split passes the boundary test                                | Name the three split files in its composition-root list, in place of `activity.ts`                       | They bind infrastructure as `activity.ts` did; `docs/architecture.md` already counts the cockpit's bindings as part of the composition root. Injecting the bindings instead would add a layer for no caller |

## Not yet specified

- Phase 2 (answered at 2.2): Outdoor exposes a `TrackLinesReader` port in its `domain/ports`,
  which analysis already reads `Track` from; analysis needs no read port of its own (D7).
- Phase 3 (answered at 3.2): B6 reproduces offline only; see its probe.
- Phase 4 (answered at 4.2a): the controller takes the checked start request; see D11.

## Always / Never

- Always: one finding per branch, in a worktree outside OneDrive, test first; merge locally
  into `main` through `C:\Users\tvan\tmw-main` with `--no-ff`; `npm run check:prepush` once per
  phase.
- Always: Phase 4 changes no behaviour and no test assertion.
- Never: push before every step is done (the owner asked on 2026-12-18 to push when finished),
  or merge a CODEOWNERS file without the owner's approval.
- Never: fix the carried-over 2026-12-15 items here; they stay in their own todo.
- Never: lower coverage floors or raise test timeouts.

## Progress

| Phase                    | Status                                        |
| ------------------------ | --------------------------------------------- |
| 1. Ride-path bugs        | done                                          |
| 2. Main-thread work      | done                                          |
| 3. App shell and updates | done (3.1b merged by the owner on 2026-12-19) |
| 4. Structure             | done                                          |

## Execution record (2026-12-19)

Shipped, each as its own branch merged with `--no-ff` into `main`:

| Step | Merge            | What                                                                                 |
| ---- | ---------------- | ------------------------------------------------------------------------------------ |
| 1.1  | 463bd8a          | ERG off hands the trainer to the rider even mid-command (B1, D6)                     |
| 1.2  | f260608          | An emptied number field counts as absent (B3, B4)                                    |
| 1.3  | 56a7ac1          | The cockpit reports every read failure (B7, N1)                                      |
| 2.1  | –                | Measured, nothing committed: two tasks of 3,467 ms and 816 ms (see B2)               |
| 2.2  | 40179d3          | The heatmap decodes tracks in a codec worker, read page by page (B2, D7)             |
| 2.3  | 87c6b54          | Named-climb pass dates from the `identity` index, without decoding tracks (B8, D8)   |
| 3.1a | 410b1c6          | The shell says that a ride cockpit holds an update back (B5, D9)                     |
| 3.1b | b86653e          | The service worker posts `UPDATE_REFUSED`; merged by the owner (B5, CODEOWNERS path) |
| 3.2  | 5e28f6a          | Other tabs learn that an update replaced their version (B6, D3, D10)                 |
| 3.3  | d4febff          | One `whenIdle` helper starts the analysis queue without idle callbacks (N2)          |
| 4.1  | 3d33fd6          | One trainer channel for workout, course and shifting (S4)                            |
| 4.2a | 4b27a1a          | The ride session moves out of the cockpit page (S1, D11)                             |
| 4.2b | 7bc5f61          | The cockpit page splits into its start form and live cockpit (S1, D12)               |
| 4.3  | ce99e13          | `activity.ts` splits by reason to change (S2, D13)                                   |
| 4.4  | 12dced8, adf8381 | `ScheduleHeatmapRefresh` and `CoachingAutomation` out of `composition.ts` (S3, N3)   |

Deviations from the plan:

- D6 to D13 (see "Decision log") were decided during the steps they name.
- D10 goes beyond D3: a tab replaced by an update turns its next in-app navigation into a full
  page load, so an offline click no longer lands on "500 Internal Error".
- D4 said the `composition.ts` edits (3.3, 4.4) would each come as a PR for the owner to review.
  Under the owner's later instruction to merge and push, both were merged locally instead.
- D13: the boundary test's composition-root list names `ride-capture.ts`, `ride-facades.ts` and
  `activity-queries.ts` in place of `activity.ts`.
- 2.2: the first run after a build had two tasks of 760 ms and 662 ms that did not recur in four
  later runs (see B2, "Measured after the fix").
- 3.2: a flaky test was fixed by waiting until the layout listens before dispatching
  `controllerchange`.
- 4.4: the shared clock is `{ now: () => Date.now() }`. A `{ now: Date.now }` built at import
  ignored `vi.spyOn(Date, 'now')` in `composition.test.ts`.
- 4.4 was finished on a second machine from a handover; the work-in-progress scheduler
  (12dced8) was pushed before its gate, at the owner's request.

Verification: every step passed `npm run check:prepush`. On the first machine Docker was never
running, so those gates skipped the container check. The last gate (step 4.4) ran it: unit 327
files, 1,771 passed and 2 skipped; agentic 37 passed; PWA e2e 12 passed; the container image
built (podman; no Trivy installed, so no image scan). One full e2e run saw `analysis.spec.ts`
"GPS and a paired footpod" fail once under load; it then passed three times.

Open: none from this review. The carried-over 2026-12-15 items stay in
[their todo](../../docs/reviews/2026-12-15-todo.md).

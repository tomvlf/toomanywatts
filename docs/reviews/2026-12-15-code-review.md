# Code review: findings to fix (2026-12-15, main at cc32179)

This file lists problems found in a whole-codebase review. Each finding is a separate,
self-contained task for one agent on one branch.

## How to work a finding

1. Pick one finding. Run `npm run route -- "<finding title>"` and read that context's CONTEXT.md.
2. Create a branch named after the finding ID, for example `riding/ride-1-navigation-guard`.
3. Write the failing test first (each finding names one), then fix.
4. Run `npm run check:prepush` before committing, as AGENTS.md requires.
5. Findings marked **CODEOWNERS** touch owned paths. They need a platform PR and human
   approval, so do not merge them yourself.
6. Findings marked **Verify first** are strongly suggested by the code but were not
   reproduced in a browser. Reproduce them before you change anything, and close the
   finding with a note if you cannot reproduce it.

## Baseline at review time

- `npm run lint` (svelte-check and eslint): 0 errors, 0 warnings across 1,479 files.
- `vitest run src tests/agentic`: 1,202 passed, 3 failed. All 3 failures are 5-second
  timeouts (`tests/agentic/license.test.ts`, `tests/agentic/color-tokens.test.ts`,
  `analysis/domain/terrain/climbs.test.ts`), seen on a laptop running on battery. They are
  environmental, not code bugs. Do not raise timeouts to "fix" them; see TEST-2.

## Summary

| ID | Priority | Context | Title |
| --- | --- | --- | --- |
| RIDE-1 | P1 | riding, app-shell | An unsaved ride is discarded silently when the rider navigates away |
| CSP-1 | P1 | platform | Production CSP likely blocks the service worker's map tile fetches |
| RIDE-2 | P2 | riding | A failed simulator start leaves background analysis paused |
| COMP-1 | P2 | composition | Rejected promises can leave the analysis queue paused or unhandled |
| DEV-1 | P2 | devices | FTMS bike heart rate 0 is stored as a measured 0 bpm |
| SHELL-1 | P2 | app-shell | Coaching and analysis failures are shown as "Offline support unavailable" |
| PERF-1 | P2 | platform | Production serves JS and CSS without HTTP compression |
| SW-1 | P2 | platform | App launch waits on the network with no timeout |
| PERSIST-1 | P2 | persistence | A new IndexedDB connection per operation; a blocked upgrade hangs silently |
| RIDE-3 | P2 | riding | Wake lock is not implemented and ride buffers are memory-only |
| ARCH-1 | P2 | platform | The boundary test skips `src/lib/activity.ts` and `src/routes` |
| CFG-1 | P3 | platform | The `TMW_BASE` base path is only partly supported |
| SEC-1 | P3 | analysis | Leaflet HTML strings in ClimbsMap: CSP-blocked style and a future XSS sink |
| ROBUST-1 | P3 | several | Spreading very large arrays can throw a RangeError |
| ROBUST-2 | P3 | composition | A failed startup is cached until reload |
| PERF-2 | P3 | riding | The live map reprocesses the whole track every second |
| PERSIST-2 | P3 | persistence | Erase captures a full snapshot and then deletes it |
| CLEAN-1 | P3 | several | Unused modules |
| CFG-2 | P3 | platform | `vite preview` binds all interfaces and hardcodes a personal host name |
| TEST-1 | P3 | platform | No browser test runs against the production headers |
| TEST-2 | info | platform | Repository-scanning agentic tests are slow on slow CPUs |

P1 means data loss or a production feature that is broken. P2 means wrong behaviour or a
broken rule in AGENTS.md. P3 means hardening, performance or cleanup.

Two open product decisions are at the end ("Decisions for the owner"). They are not tasks
until the owner decides.

---

## P1

### RIDE-1: An unsaved ride is discarded silently when the rider navigates away

**Context:** riding (cockpit page) and app-shell (navigation). **Status:** confirmed by reading the code.

**Problem.** Nothing in `src` handles `beforeNavigate`, `beforeunload` or `onbeforeunload`.
The navigation bar stays visible and active on `/player` (`src/routes/+layout.svelte:76`;
only the backdrop is hidden). When the rider leaves the page, `onDestroy` stops the cockpit:

- `src/routes/player/+page.svelte:143-148` calls `active?.stop()`.
- `src/lib/activity.ts:182-184` releases device listeners, GPS and the timer.
- The recorded samples exist only in memory (`StartSession.ts:29-30`), so they are gone.

**Failure scenario.** Mid-ride, the rider taps a tab in the bottom navigation, presses the
Android back button or closes the tab. The page changes with no prompt, and the whole ride
is lost with no message. The explicit "Discard session" button asks for confirmation, but
these paths do not.

**Fix.**
- In `player/+page.svelte`, add `beforeNavigate` from `$app/navigation`. While a cockpit
  is active and not saved, cancel the navigation and show the existing discard
  confirmation. If the rider confirms, run `discard()` and then navigate.
- Add a `beforeunload` listener while a ride is active, so closing the tab or reloading
  asks the browser's "Leave site?" question.
- Optionally hide or disable the main navigation while a ride is active (follow DESIGN.md).

**Tests.** Add a mocked browser flow to `e2e/riding.spec.ts`: start a simulated ride, wait
for one recorded second, click a navigation link. Expect to stay on `/player` with the
confirmation visible. Confirming discard must then navigate away.

### CSP-1: Production CSP likely blocks the service worker's map tile fetches

**Context:** platform. **CODEOWNERS** (`scripts/finalize.mjs`, `nginx.conf`). **Verify first.**

**Problem.** `scripts/finalize.mjs:31` builds the policy
`default-src 'self'; script-src ...; img-src 'self' https://tile.openstreetmap.org; ...`.
It has no `connect-src`, so `connect-src` falls back to `'self'`. nginx adds this header to
every response (`nginx.conf:21`), including `service-worker.js`. A service worker is
governed by the CSP of its own script response. The tile route in
`src/service-worker.ts:43-72` calls `fetch(request)` for `https://tile.openstreetmap.org/...`,
which `connect-src 'self'` blocks. `img-src` covers the page's `<img>` tags, but not the
worker's `fetch()`.

**Why tests miss it.** `e2e-pwa/tiles.spec.ts` runs against `vite preview`
(`playwright.pwa.config.ts`), which sends no CSP header. See TEST-1.

**Failure scenario.** In production, a rider opts in to OpenStreetMap tiles. Once the
service worker controls the page, every tile request fails inside the worker, maps show
"Tiles unavailable", and nothing is cached for offline use.

**Verify.** Build and run the container (`npm run check:container`, then
`TMW_IMAGE=tmw:local docker compose up -d`). Open `http://localhost:8080`, turn on tiles in
Settings, import a GPX file and open its track. The DevTools console of the service worker
should show `Refused to connect to 'https://tile.openstreetmap.org/...'`.

**Fix.** Add `connect-src 'self' https://tile.openstreetmap.org` to the policy in
`finalize.mjs`. Keep the tile host in one place, shared with the basemap provider list in
`app-shell/domain/basemap`. The future LLM API origin will need the same treatment.

**Tests.** TEST-1 provides the regression test: run `e2e-pwa/tiles.spec.ts` against the nginx image.

---

## P2

### RIDE-2: A failed simulator start leaves background analysis paused

**Context:** riding. **Status:** confirmed by reading the code.

**Problem.** In `beginActivity` (`src/lib/activity.ts:207-212`), `RideStarted` is emitted and
`RideEnded` is pushed onto `cleanup`. A failed `simulator.connect` then returns without
calling `stop()`:

```ts
const connected = await simulator.connect('simulator');
if (!connected.ok) return connected;   // cleanup never runs
```

`composition.ts:556-557` pauses the analysis queue on `RideStarted` and resumes it only on
`RideEnded`. The simulator's `connect` can fail (`devices/domain/simulator.ts:187-193`: an
unknown sport descriptor or scripted failures). After that, background analysis never runs
again in that tab. The outdoor-tracking failure path (`activity.ts:252-255`) does call `stop()`.

**Fix.** Call `stop()` before every early return after `RideStarted`. A single
`try { ... } finally { if (!started) stop(); }` makes this structural, so later early
returns cannot reintroduce the bug.

**Tests.** In `src/lib/activity.test.ts`, make the simulator connect fail and assert that
`RideEnded` was emitted (or that the queue's `ride` pause was released).

### COMP-1: Rejected promises can leave the analysis queue paused or unhandled

**Context:** composition root (`src/lib/composition.ts`). **Status:** confirmed by reading the code (defensive).

**Problem.**
- `composition.ts:561-574`: `ImportFinished` resumes the queue inside
  `estimateFtp(...).then(...)`. If `estimateFtp` rejects instead of returning a Result,
  `analysisQueue.resume('import')` never runs, and analysis stays paused until reload.
- `composition.ts:546-554`: the `SessionSaved` handler chains
  `adoptSavedRecording(id).then(async ...)` with no `catch`. A throw in `raiseFtp`
  becomes an unhandled rejection, and `kickAnalysis()` is skipped.
- `composition.ts:592`: the same pattern without a `catch`.

**Fix.** Move `resume` and `kick` into `.finally(...)`. Add a `.catch` that emits a
readable error (see SHELL-1 for which event to use).

**Tests.** In `src/lib/composition.test.ts`, inject a rejecting FTP estimation, emit
`ImportStarted` then `ImportFinished`, and assert that the queue runs afterwards.

### DEV-1: FTMS bike heart rate 0 is stored as a measured 0 bpm

**Context:** devices. **Status:** confirmed by reading the code.

**Problem.** `src/lib/contexts/devices/infrastructure/acl/ftms.ts:45` returns the raw byte:
`const hr = has(9) ? read.u8() : null;`. Many trainers set the heart-rate flag and send 0
when no strap is paired. The treadmill decoder in the same file maps 0 to null (`:85`,
`hr: hr || null`), and so does FE-C (`acl/fec.ts:60`). For bikes, 0 flows through
`sensorSample` and `StartSession.receive` (which accepts `value >= 0`) into the recording.
That breaks AGENTS.md rule 4 (missing values are null and show `--`) and skews heart-rate
analysis (Pw:HR drift, heart-rate zones).

**Fix.** `hr: hr || null` in `decodeIndoorBikeData`, as in the treadmill decoder.

**Tests.** Add a case to the FTMS decoder tests: a packet with flag bit 9 set and heart rate
0 decodes to `hr: null`.

### SHELL-1: Coaching and analysis failures are shown as "Offline support unavailable"

**Context:** app-shell. **Status:** confirmed by reading the code.

**Problem.** `src/routes/+layout.svelte:41,84` renders every `pwa:error` as
`Offline support unavailable: {error}`. `pwa:error` has 14 emitters, and most are not about
offline support. `composition.ts` alone sends "Coaching review failed", "Background analysis
stopped", "Cannot estimate FTP" and "Coaching replan failed" through it. Only the latest
message is shown, and it cannot be dismissed.

**Failure scenario.** An FTP estimate fails after an import. The athlete reads "Offline
support unavailable: Cannot estimate FTP: ..." and concludes the app no longer works offline.

**Fix.** Add a separate event for background-task failures to the EventMap (per AGENTS.md:
extend `EventMap` in that context's `domain/events.ts`, do not edit shared registries).
Emit it from composition instead of `pwa:error`, and render it with an accurate label and a
dismiss button. Keep `pwa:error` for service-worker and cache problems only.

**Tests.** A component test of the layout (or an app-shell UI test with jsdom): a
background failure must not render the "Offline support unavailable" text.

### PERF-1: Production serves JS and CSS without HTTP compression

**Context:** platform. **CODEOWNERS** (`nginx.conf`, `Caddyfile`). **Verify first.**

**Problem.** `nginx.conf` has neither `gzip on` nor `gzip_static on`, and nginx compresses
nothing by default. The `Caddyfile` reverse proxy has no `encode` directive. So every
`/_app/immutable/*.js` and `.css` file is likely sent uncompressed: roughly 3 to 4 times
more bytes on first install, which matters for the low-power GSM phones AGENTS.md targets.
`finalize.mjs` already measures the gzip size, but nothing serves it.

**Verify.** Against the running container:
`curl -sI -H 'Accept-Encoding: gzip' http://localhost:8080/_app/immutable/<some>.js`. Expect
no `Content-Encoding` header.

**Fix.** Either precompress at build time (in `finalize.mjs`, write `.gz` and ideally `.br`
next to each asset) and enable `gzip_static on;` in nginx, or add `encode zstd gzip` to the
Caddyfile. Precompressing is better: nginx is CPU-limited to 0.5 CPU in `compose.yaml`.
Keep `Cache-Control` and `Vary: Accept-Encoding` correct.

**Tests.** Add a step to the CI `container` job that asserts `Content-Encoding: gzip` on
one immutable asset.

### SW-1: App launch waits on the network with no timeout

**Context:** platform. **CODEOWNERS** (`src/service-worker.ts`). **Status:** confirmed by reading the code.

**Problem.** `src/service-worker.ts:21-33` handles navigations network-first and falls back
to the precached shell only when `fetch` rejects. On a weak GSM signal, `fetch` often does
not reject quickly; it stalls. Launching the installed app then shows a blank screen until
the browser's network timeout, even though a complete offline shell is precached.

**Fix.** Race the network request against a short timeout (for example 3 seconds) and
serve `matchPrecache('/')` when the timeout wins. Alternatively, serve the precached shell
first: the shell is a SPA with hashed assets, and the update prompt already handles new
versions.

**Tests.** In `e2e-pwa`, route navigations to a handler that never answers and expect the
shell to render within the timeout.

### PERSIST-1: A new IndexedDB connection per operation; a blocked upgrade hangs silently

**Context:** persistence. **Status:** confirmed by reading the code; the performance cost is not measured.

**Problem.**
- `src/lib/contexts/persistence/infrastructure/db.ts:196-206`: `withTrainingDB` opens a new
  connection for every operation and closes it afterwards. Each open also calls
  `indexedDB.databases()` (`:138`). Activity lists, analysis jobs (`RunAnalysisQueue`
  calls `jobs.list()` for `status()`, `job()`, `retryFailed()` and each reconcile) and
  every repository pay that cost on every call. On low-end phones each open costs several
  milliseconds or more.
- `db.ts:167-169`: when another tab holds an older version open, `blocked()` only logs to
  the console. The open promise stays pending, so every page waits forever with no message.
  That breaks AGENTS.md rule 4 (report failures).

**Fix.** Keep one shared connection per tab. Close it on `versionchange` (the existing
`blocking` handler) and on `close`, and reopen it lazily. Call `databases()` once at first
open. Surface `blocked` as a user-visible message through the bus ("Close other Too Many
Watts tabs to finish the update").

**Tests.** With fake-indexeddb, count opens across 10 repository calls (expect 1). Hold a
second connection at an older version and assert that the blocked event fires.

### RIDE-3: Wake lock is not implemented and ride buffers are memory-only

**Context:** riding. **Status:** confirmed missing; the scope needs an owner decision before building.

**Problem.**
- AGENTS.md rule 2 allows a wake lock with opt-in, but `src` has no `wakeLock` code.
  Outdoors with the screen off, Android Chrome throttles the page and its timer worker and
  stops GPS delivery to a hidden page, so the recording gets gaps or stops.
- All samples and GPS points stay in memory until save (`StartSession.ts:29-30`). The track
  store persists only when a segment closes (`StartOutdoorTracking.ts:41-45`). If the OS
  kills a backgrounded tab (common on low-memory phones), the whole ride is lost.

**Fix (two separate branches).**
1. An opt-in "Keep screen on during rides" checkbox on the cockpit that requests
   `navigator.wakeLock.request('screen')` at Start, re-requests it on `visibilitychange`,
   and releases it on save or discard.
2. Checkpoint the ride buffers to IndexedDB about every 60 seconds (batched, never on the
   1 Hz path), and offer "Recover unsaved ride" on the next visit to `/player`. This needs
   a persistence migration (`riding-NNN.ts`) in a coordinated PR.

**Tests.** (1) A jsdom test with a fake `navigator.wakeLock`: requested only when opted in,
released on save and discard. (2) A unit test: checkpoint, simulate a reload, recover the
same samples.

### ARCH-1: The boundary test skips `src/lib/activity.ts` and `src/routes`

**Context:** platform (`tests/agentic`). **Status:** confirmed by reading the code.

**Problem.** `tests/agentic/boundaries.test.ts:8-15` skips (`continue`) every file outside
`src/lib/contexts/`, apart from a check on `formats` and `shared-kernel`. As a result,
`src/lib/activity.ts` acts as a second composition root with no checks. It imports
infrastructure from four contexts: `persistence/infrastructure/repositories/ride-session.idb`,
`outdoor/infrastructure/acl/polyline`, `devices/infrastructure/gateways/clock` and
`analysis/infrastructure/performance-in-worker` (`activity.ts:16, 29-42`). Route components
import it directly (`routes/player/+page.svelte`, `routes/activity/[id]/+page.svelte`), so
UI reaches infrastructure, against AGENTS.md step 2 ("UI calls application only").

**Fix.** Either fold the infrastructure binding in `activity.ts` into `composition.ts` and
expose bound operations (as `application()` already does), or treat `activity.ts` as part
of the composition root explicitly. Then extend the boundary test: `src/routes/**` follows
the UI-layer rules, and only the composition root may import foreign infrastructure.

**Tests.** The extended `boundaries.test.ts` must pass after the refactor and fail if a
route imports a context's `infrastructure/` directly.

---

## P3

### CFG-1: The `TMW_BASE` base path is only partly supported

**Context:** platform. **CODEOWNERS** (service worker, `vite.config.ts`). **Status:** confirmed by reading the code.

`kit.config.js:6` and `scripts/finalize.mjs:7` honour `TMW_BASE`. These places assume the
site root:

- `src/service-worker.ts:18, 25, 30, 100`: `/_app/immutable`, `/api/`, `matchPrecache('/')`, `/player`
- `vite.config.ts`: manifest `start_url`, `scope`, icon `src`
- `src/lib/contexts/workouts/infrastructure/gateways/workout-library.http.ts:27`: `'/workouts/'`
- `src/lib/contexts/app-shell/infrastructure/pwa/register.ts:16`: `'/service-worker.js'`
- `src/routes/+layout.svelte:54, 75, 86`: `startsWith('/player')`

Under a base path, the cockpit update guard never matches, so an update could activate
during a ride (AGENTS.md rule 2), and the workout library returns 404. Either remove
`TMW_BASE` or route every path through `base`/`resolve`. Ask the owner which. No deployment
documentation mentions `TMW_BASE`.

### SEC-1: Leaflet HTML strings in ClimbsMap: CSP-blocked style and a future XSS sink

**Context:** analysis. **Status:** confirmed by reading the code; not exploitable today.

`src/lib/contexts/analysis/ui/climbs/ClimbsMap.svelte`:
- `:60` builds `divIcon({ html: '<span style="background:...">' })`. Leaflet inserts it as
  HTML, and the production CSP has no `style-src 'unsafe-inline'`, so the inline style
  attribute is likely dropped and the markers lose their category colour.
- `:67` passes a string to `bindTooltip`, which Leaflet inserts with `innerHTML`. Climb
  names are generated (`"Climb N"`, `analysis/application/queries/climbs.ts:120-127`), so
  this is safe today. The comment says renaming is planned, and once a user or file can
  set a name, this becomes an HTML injection sink.

**Fix.** Create the marker and tooltip as DOM nodes: `document.createElement`, set colours
with `element.style.background` (CSSOM, allowed by CSP) and text with `textContent`. Pass
the element to `divIcon({ html: element })` and `bindTooltip(element)`.

**Tests.** A jsdom test: a climb named `<img src=x>` renders as literal text in the tooltip.

### ROBUST-1: Spreading very large arrays can throw a RangeError

**Context:** several. **Status:** confirmed pattern; the size limit depends on the engine.

V8 throws `RangeError: Maximum call stack size exceeded` when an array of more than roughly
100,000 elements is spread into call arguments. A 1 Hz GPS track of a 24-hour event, or a
long ultra imported from Strava, reaches that.

- `analysis/application/use-cases/terrain/AnalyzeTrackTerrain.ts:33`: `points.push(...segment.points)`
- `src/lib/activity.ts:350-351`: `splice(0, n, ...active.samples.map(() => null))`
- `analysis/ui/climbs/ClimbProfile.svelte:102-103`, `app-shell/ui/PerformanceChart.svelte:48-56`:
  `Math.min(...array)` / `Math.max(...array)`

**Fix.** Use loops, `Array.prototype.concat`, `fill`, or a reduce for minimum and maximum.

**Tests.** A unit test of `AnalyzeTrackTerrain` with one 200,000-point segment must not throw.

### ROBUST-2: A failed startup is cached until reload

**Context:** composition. **Status:** confirmed by reading the code.

`src/lib/composition.ts:730-732` caches `compose()` with `ready ??= compose()`. If startup
rejects once, every later `application()` call returns the same rejection until a reload.
Several callers do not handle the rejection
(`routes/player/+page.svelte:89-96, 106-123` use `void application().then(...)` with no
`catch`). Fix: clear `ready` when the promise rejects, and add `catch` handlers that show
the error.

### PERF-2: The live map reprocesses the whole track every second

**Context:** riding. **Status:** confirmed by reading the code; not measured.

`routes/player/+page.svelte:126-133` recomputes `displayPath(active.track())` on every
reading tick, and `active.track()` maps every recorded point (`activity.ts:341`). The work
grows linearly with ride length on the main thread, while AGENTS.md caps ride tasks at
50 ms. Measure first: profile a simulated 6-hour outdoor track on a throttled CPU. If a
tick approaches the budget, keep an incrementally decimated path in the cockpit instead.

### PERSIST-2: Erase captures a full snapshot and then deletes it

**Context:** persistence. **Status:** confirmed by reading the code; the intent needs confirming.

`persistence/infrastructure/erase.ts:115-123` captures a compressed snapshot of the whole
database, adds it to `persistence.snapshots`, and then clears every store, that one
included, in the same transaction. The comment says this is deliberate ("must not outlive
the transaction"). On a large history it adds seconds of CPU and a full copy in memory to
an erase that keeps nothing. Confirm with the persistence CONTEXT.md. If the snapshot has
no purpose, drop the capture.

### CLEAN-1: Unused modules

**Context:** several. **Status:** nothing in `src`, `scripts`, `tests` or `e2e` imports these.

- `ai-chat/infrastructure/acl/prompt-builder.ts`: also exports a second `buildPrompt`, which clashes with `SendMessage.ts`
- `ai-chat/infrastructure/repositories/conversations.idb.ts` (2 lines)
- `analysis/infrastructure/repositories/recordings.idb.ts` (2 lines)
- `devices/infrastructure/gateways/ble/index.ts`
- `workouts/ui/duration.ts`
- `formats/index.ts`: a barrel; `boundaries.test.ts:57-72` exists mainly to police it
- `shared-kernel/physics.ts` (3 lines), `shared-kernel/worker-rpc.ts`

The `domain/memory.ts` files and `__fixtures__` are test fakes required by AGENTS.md; keep
them. Before deleting a file, grep for it again, and check whether a CONTEXT.md lists it as
planned.

### CFG-2: `vite preview` binds all interfaces and hardcodes a personal host name

**Context:** platform. **CODEOWNERS** (`vite.config.ts`).

`vite.config.ts:11` sets `preview: { host: '0.0.0.0', allowedHosts: ['<personal host>'] }`.
That exposes previews on every network interface and puts one developer's host name in
shared config. Read both values from environment variables, with `localhost` as the default.

### TEST-1: No browser test runs against the production headers

**Context:** platform. **CODEOWNERS** (`.github/workflows/`).

Every PWA test runs on `vite preview`, so the CSP, `Cache-Control`, `Permissions-Policy`
and compression from `nginx.conf` and `finalize.mjs` are never exercised in a browser. That
is how CSP-1 went unnoticed. `playwright.pwa.config.ts` already supports `TMW_ORIGIN`. In
the CI `container` job, after `docker compose up -d --wait`, install Chromium and run
`TMW_ORIGIN=http://localhost:8080 npm run test:e2e:pwa`. Note that the service worker
needs a secure context: `localhost` counts as one.

### TEST-2: Repository-scanning agentic tests are slow on slow CPUs

**Context:** platform. **Informational.**

`license.test.ts` and `color-tokens.test.ts` read every source file synchronously and took
over 5 seconds on a battery-throttled laptop. The project's policy is not to raise
timeouts. If this recurs in CI, read the files once in `tests/agentic/files.ts` and share
the cached contents between tests.

---

## Decisions for the owner (not tasks yet)

1. **UTC dates versus the athlete's local day.** Coaching "today", wellness check-ins and
   threshold dates use UTC days on purpose (`coaching/CONTEXT.md:32`,
   `analysis/CONTEXT.md:199`). The activity calendar uses the device's local days
   (`analysis/CONTEXT.md:124`). In Belgium, between 00:00 and 01:00 (02:00 in summer),
   Coach still shows yesterday's session, a check-in is filed under yesterday, and the
   calendar and load chart put the same ride on different days. Decide whether this is
   acceptable or whether athlete-facing "today" should use the local date.
2. **Large Strava exports.** The whole archive is read into memory, capped at 256 MiB
   (`formats/limits.ts:5`, `formats/zip.ts:206`). Multi-year exports are often larger and
   get a clear error. AGENTS.md asks for streamed Strava ZIP imports. Decide whether to
   raise the cap, stream the ZIP directory from a `File` with `Blob.slice`, or document
   the limit.

## Checked and found sound

These areas were reviewed and need no work: the ZIP parser's validation (expansion ratio,
overlap and name checks, bounded inflation), the gzip handling in Strava decoding, the
normalized power, stress and best-effort math, the analysis queue's pause and resume
logic, the atomic restore and erase transactions, FTMS bike and treadmill field layouts
(apart from DEV-1), the container hardening (read-only filesystem, dropped capabilities,
non-root user), and the absence of `{@html}` in Svelte components. Svelte's dynamic `style`
attributes go through `style.cssText`, which the CSP allows.

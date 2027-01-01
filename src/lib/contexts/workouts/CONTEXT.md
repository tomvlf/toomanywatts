# workouts

## Glossary, subdomains, aggregates and invariants

Workout: immutable, stable ID; append missing records only. The editor generates a local UUID.
`SaveWorkout(repository, bus, registry?)` validates the entire workout before writing and
publishes `WorkoutAdded` only after verifying the stored row.

- `trainingIntensity` is optional explicit metadata (`easy`/`hard`). Missing custom values stay
  unclassified; legacy built-in rows may recover canonical metadata by stable ID. Neither names
  nor target steps are used to guess it. The steady-endurance built-in is explicitly tagged `easy`.
- `ReadWorkoutCatalog` exposes stable ID, title, sport, minutes, explicit training intensity
  and, for library rows only, calibrated TSS at threshold, intensity factor, difficulty and
  emphasis. It never exports workout steps or fabricates TSS; local workouts keep null load
  estimates. Optional authored goal-specificity metadata (`surface`, `terrain`, `elevationM`)
  and scalable duration variants (`scalableMinutes`, prescribed under the same stable ID) are
  projected only as authored on the row and validated (known values, positive finite minutes);
  malformed metadata fails the query. Library rows keep them null: outdoor climbing specificity
  is never inferred from indoor %FTP templates, names, tags or steps.
- A timed step has positive `minutes` and one `target`: `{ kind: 'power', watts }`,
  `{ kind: 'pace', min, max }` in seconds/km (fastest first), or `{ kind: 'hr', min, max }`
  in bpm. A swimming step may instead be `{ metres, percent, restSeconds? }`, with intensity
  as % CSS and rest afterwards in seconds. Distance steps are refused for other sports.
  The sport's unit enables power or pace; its HR sensor enables heart rate.
- Keep original `Ride`/`Run` labels and `{ minutes, percent }` rows unchanged.
  Resolve descriptors for display only. Never infer watts, speed or pace from percentages.
- The build-time ZWO conversion accepts explicit `bike` files only. `SteadyState` and `IntervalsT`
  keep their relative FTP targets. Reject unsupported blocks instead of approximating them.
- Shared FIT/GPX/ZIP codecs are available via ACL/codec-worker boundaries, but do not change
  workout storage or catalog classification.
- SWF (SweatStack 0.4.0) is the interchange schema. Its zod schema lives in `lib/formats/swf.ts`
  (the converter and index build need it, and the domain may not import zod-backed formats);
  `domain/model.ts` mirrors the types. `npm run workouts:zwo-to-swf` converts one `.zwo`.
- Library: every usable domestique `.zwo` ride, native running SWF files 20 authored swimming and 22 authored rowing SWF files under `data/`. Rowing workouts are in minutes and
  percent of rowing's own FTP.
  `npm run workouts:curate <checkout>` copies them; FreeRide files (no target) and files the ZWO
  conversion rejects are skipped and listed with their reason under `skipped` in `SOURCE.json`.
  Originals are immutable. `npm run workouts:index` (run by `predev`/`prebuild`) simulates each at
  FTP 100, 1 s resolution, and writes `static/workouts/index.json.gz`, one chunk per category and
  a manifest (generated, not committed). Categories follow calibrated emphasis, not upstream file
  names. Runs use rTSS from pace, not power TSS. Duplicate IDs or unknown categories fail the build.
- Library IDs are `library:<file stem>`. The index is fetched lazily by `WorkoutLibrary`
  (`httpWorkoutLibrary`); only successful loads are memoized. `GetWorkout` falls back to the
  library for `library:` IDs and appends the opened workout locally so it opens offline later.
- `ListCatalog(filter)` takes `sport` and optional `difficulty`, `emphasis`, `minDuration`,
  `maxDuration` and `targetTss`; invalid filters return `err`. Rows sort by distance to the
  target TSS, then ID; unknown TSS sorts last. `ReadWorkoutCatalog` merges local rows with library
  rows (a library row wins for the same ID) and exposes `estimatedTss`, `loadMethod`, `if`
  (intensity factor), `difficulty` and `emphasis`; local rows keep null load and difficulty.
- `/library` opens on a `LibraryPreset` (sport, effort, minutes) from page state when another page
  sends one, read once; minutes snap to the slider (`sliderMinutes`).
- Offline: the service worker precaches `/workouts/*.json.gz`, so the catalog and library
  workouts load offline once the app is installed. Before the first install, or if a chunk cannot
  load, the catalog lists local workouts only and says the library is unavailable. The native
  build packs these files decompressed as `.json`, so the gateway retries the `.json` name on a
  404 (see docs/android-release.md).
- Events: WorkoutAdded
- Use cases/queries: ListWorkouts GetWorkout SaveWorkout ListCatalog ReadWorkoutCatalog GetWorkoutProfile ReadWorkoutExport
- `ReadWorkoutExport(ids)` is the one query that intentionally exposes workout steps: it projects
  them for the workout files attached to calendar events pushed to Intervals.icu. Library workouts
  load read-only through the library like `GetWorkoutProfile`; IDs that cannot be resolved are
  absent from the result, and the caller skips those sessions with a reason.
- `GetWorkoutProfile(workoutId, ftp, paceSeconds)` samples the stored steps (SWF-shaped in
  `domain/services/profile.ts`) to a 1 s target series per sport with per-step segments for tiles.
  Zones use the calibrated floors (%FTP for rides, % of threshold speed for runs); swimming and
  rowing have no zone table and keep their outline zones null. Missing athlete FTP keeps rides on
  the % threshold axis; runs with pace targets invert the axis (faster up) and never invent
  watts or paces. Distance swims need CSS for time and pace, otherwise those values stay null. Invalid or uninterpretable
  steps fail the profile instead of being smoothed. The calendar uses
  compact block tiles (`WorkoutTile`).
- The workout page (`ui/WorkoutDetailPage.svelte`) draws the profile large with `WorkoutPicture`, the same
  drawing the lists show small (`drawingOf`): heights are a share of threshold, or of the workout's
  hardest step when there is no threshold. The picture is a keyboard slider over the time, and the step
  under it stands out in the list. `stepRows` folds repeats and even staircases into one row. The editor
  draws the complete steps of the draft the same way (`draftDrawing`). Cadence is optional metadata from
  ZWO/SWF sources; without it nothing is shown, never zero.
- `/library` (`ui/library/`) asks for a length and an effort and answers with one pick and more rows
  (`pickWorkouts`); search and Yours (recent, saved, own, basics) are dialogs. `ReadLibrary` serves
  it and turns the stored `Ride`/`Run` labels into sport IDs, because the page filters on those.
  Every list uses `WorkoutRow`: names repeat, so a row always names the effort, and draws the
  `outline` when there is one. Local rows never invent load, effort or target measurements.
  The look is the prototype's to the pixel (`docs/prototypes/library/1-time-and-legs.html`, search
  from `9-just-type.html`): `TimeAndEffort` draws the scene and lays the range input over it, and
  `library.css` holds the shared type, controls and sheets, all under `.lib`. Small drawings use the
  page's own bands (`viz/outline.ts`), where sweet spot has a color of its own.
  `/workouts` and `/workouts/[id]` redirect to `/library` and `/workout/[id]`.
- `/pool/[id]` (`ui/pool/`) shows a swim offline as lanes, one for each step. The place is kept for
  one day under `tmw:pool-progress:` in localStorage, outside backups and cleared by a full local
  erase. It records no activity; "Type it in" opens the sheet of Analysis. The screen wake lock is
  requested only by the button for it, through `composition/screen-wake.ts`; leaving the page releases it.
- Ports: WorkoutReader WorkoutRepository WorkoutLibrary

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=workouts npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

# Too Many Watts v2 scaffold

## Working

- Shared formats now provide strict FIT activity parsing/encoding, segmented GPX parsing/building
  and bounded ZIP decoding/export, with synthetic binary round-trip/corrupt-input fixtures.
  `Formats` and individual functions are exported; contexts may use them only through ACLs
  (or codec workers). FIT/ZIP stream adapters bound input collection to 256 MiB. The upstream FIT
  decoder requires a full buffer; GPX's feature generator still requires a full XML DOM, so
  neither is a constant-memory streaming parser. Run them in lazy codec workers, never on a ride's
  main thread. XML works in workers without a browser DOM. ZIP decoding inflates in 1 KiB input
  chunks after directory validation, checks actual sizes and CRCs, and rejects unsafe/duplicate
  paths, encryption, unsupported methods and ZIP64/multi-disk archives. Limits: 8,192 entries,
  256 MiB/entry, 2 GiB total expansion, 200:1 per-entry ratio; FIT/GPX accept at most 5,000,000 points.
  All parsers return `Result`; `buildGpx`/`zipEntries` have the requested direct-return signatures
  and throw on invalid export input (`encodeFit` and async `writeZip` return `Result`).
  FIT preserves only the normalized ride/run subset, not device/developer metadata; unknown
  sport/start time remains null and prevents export rather than defaulting to cycling.
  GPX accepts one track/route with two or more points per segment and keeps gaps separate.
  These codecs do not yet provide end-user import/export flows.
- Calibrated workout catalog: SWF schema and ZWO→SWF converter, 303 curated domestique rides and
  10 native runs, and a build-time index (about 46 KiB gzip, lazy, chunked by category) with
  TSS at threshold, IF, zone split, difficulty and emphasis. The Library page lists and filters
  it; the planner prescribes from it with audited `catalog-selection` rules. The service worker
  precaches the index and category chunks, so the library works offline from first install.
- Nine bounded contexts with registration, event-map extensions, agent routes and contracts. `workouts` is the vertical slice: append missing defaults in one IndexedDB transaction, list and look up stable IDs, view duration and threshold blocks, report missing data or storage errors. `tmw` has seven ordered migrations, eight aggregate stores and a migration ledger. Only workouts have a complete storage adapter.
- Terrain analysis of saved outdoor tracks runs in the terrain worker: 10 m resampling,
  60 m smoothing, hysteresis turning points, dip merging and lead-in trimming detect
  climbs (30 m over 300 m at 3% floor) with length, rise, average grade, steepest
  100 m/500 m/1 km stretches, FIETS index and Strava-style category; uninterrupted
  spans of at least 300 m register as segments and later rides are recognized
  geometrically, direction-free, with one idempotent ride entry each. The `/climbs`
  overview uses a customize drawer for name/category/distance filters, a lazy capped
  Leaflet marker map with category colours and the existing opt-in OSM basemap, plus
  a sortable result table with grade bands, recurring ride count and best time.
  Detail routes resolve stored climb geometry and surrounding track context. Read-only
  `GetClimbs`, `GetClimb`, `GetClimbAttempts` and
  `GetClimbMapPoints` projections serve sorted/filterable summaries, full track context,
  capped map points and null-safe attempt aggregates to the climbs routes. Everything stays local; no altitude means no climbs, never
  invented values. Detail pages show exact steepest windows, FIETS and surrounding tracks;
  repeated sightings add a sortable attempt table and capped lazy uPlot power/speed overlay,
  while the first sighting remains an honest "ride it again" empty state.
- The `/heatmap` page replaces the old canvas grid: all saved tracks of one sport
  aggregate into heat cells in the terrain worker from streamed fix batches
  (latitude-degree grid at 0.04/0.02/0.01 degrees, at most 200,000 fixes with a
  reported cap, mean measured speed per cell), cached in `analysis.heatmap` per
  sport and resolution and invalidated by an FNV-1a hash of track ids and fix
  counts. The page renders them with a lazy Leaflet.heat canvas on the blank
  offline basemap (inferno-style ramp, busiest-cells draw cap, resolution and
  sport selectors, explicit empty state). No tiles, no GPS permission, no H3 or
  d3 dependency: the all-JS budget could not absorb either, so the grid and ramp
  are local; the cells never enter the service-worker precache and offline reload
  serves the local cache.
- Local Strava import is implemented end to end. A user-chosen bulk export ZIP (activities.csv plus per-activity `.fit.gz`/`.gpx`) or one single FIT/GPX file decodes in the strava codec worker: Strava localizes the archive by athlete locale, so the manifest resolves structurally — known header aliases, then language-independent value shapes and the wide GDPR generation's fixed column order — and localized type labels map through an alias table, with the machine activity file's own sport winning over the manifest label. CSV activity types map onto registered sports (unknown types are honest skips), GPS segments split at position gaps, GPX points without timestamps fail rather than invent times, and each recording commits with its optional track in one IndexedDB transaction. Duplicates are detected by (startedAt, sport), so re-imports are skipped. Settings has an Import section with a two-step progress bar (reading the archive's files in the worker, then saving; each step shows its count, measured rate and rounded time left), per-entry reasons and a link to the imported activity history; the flow works fully offline from the precached shell. Shipping the FIT codec worker moved the all-JS gzip cap to 400,000 bytes and the offline precache cap to 1,331,200 bytes.
- Workout visualization ships behind the `/workouts` routes. `GetWorkoutProfile` samples the stored SWF-shaped steps to a 1 s target series with a zone per sample (calibrated floors, %FTP rides / % threshold-speed runs); the detail page renders it as a lazy uPlot stepped target area with zone bands, hover readout, keyboard legend and an LTTB point cap, plus the calibrated TSS/IF/difficulty/emphasis row. Per DESIGN.md rules 1 and 6 the chart has a sortable steps table of the same segments (start, phase, duration, target, named zone; missing targets stay `--`), and the readout is a keyboard slider: arrows jump between steps, Home/End to the ends, with the readout as its value text instead of a chattering live region. Durations read as people say them ("20 s", "1 min 30 s", "21 min") on both detail routes, and expanded ramp percentages label to 0.1% while the stored step stays exact. The catalog list filters by sport, difficulty and length from one customize drawer (a modal `<dialog>`: bottom sheet on phones, side panel on wide screens, Escape closes and focus returns), says when an unfiltered sport has no workouts and points to the editor or the library, and shows each workout as a `WorkoutTile` (SVG blocks: duration is width, intensity is height, ramps are trapezoids, zone colors). Missing athlete FTP keeps rides on the % threshold axis and run pace axes are inverted — no watts or paces are invented. Shipping the chart moved the all-JS gzip cap to 410,000 bytes and the offline precache cap to 1,343,000 bytes; the catalog's customize drawer moved the precache cap to 1,346,000 bytes, and the Strava import progress bar doubled it to 2,692,000 bytes. The precache cap has since been removed; only the all-JS gzip cap remains.
- The `/library` list follows the reference library layout: “Find your next session” heading,
  desktop filter rail, collapsed mobile filter disclosure, local rows first and a dense card grid
  with lazy block-profile previews. Card detail lookups run only for local workouts; unselected
  library rows are not opened or appended by the list.
- Responsive SPA with a prerendered privacy page, platform warning, install/update UI and offline shell. The build externalizes Kit's inline bootstraps, adds integrity hashes and generates nginx CSP. The build reports the gzip size of **all** shipped JS for information; the former all-JS cap (295,000 bytes, then 410,000 bytes after the FIT codec worker and the uPlot profile chart) has been removed. Decode stays off the main thread and nothing is eager. Chromium checks that the offline app cache holds only same-origin code and static assets, same-origin traffic, installation eligibility, a simulated prompt, offline reload and update deferral. The 50 ms test measures the idle cockpit, not a sensor-loaded ride.
- Opt-in map tiles: maps draw the offline grid by default. Settings > Map background turns on OpenStreetMap standard tiles after a disclosure of what tile.openstreetmap.org learns (viewed area, IP, app origin). The choice is a closed provider list in app-shell, stored in localStorage (outside backups, cleared by erase); routes pass a `TileLayerDto` to MapPane, ClimbsMap and HeatmapMap. The CSP adds `img-src 'self' https://tile.openstreetmap.org`; tiles send `referrerpolicy=origin` (the OSM tile policy rejects requests without a Referer), are fetched with CORS and kept in a capped service-worker cache (`tmw-tiles-v1`, 1,000 tiles, refreshed after 30 days) so viewed areas work offline; turning tiles off or erasing deletes it, and a failed tile round shows "Tiles unavailable" over the grid.
- The live ride cockpit follows DESIGN.md's workout-time rule: a dark, AA-checked panel with the elapsed clock and power or pace first, a state-only status line (no per-second announcements), ≥48 px controls, minus/plus target steps that send immediately (also on the - and + keys), one bold Finish action, a two-step discard, and visible simulated and local-only labels.
- `/progress` offers each PMC chart's data as a sortable table one disclosure down (DESIGN.md rules 1 and 6): date, CTL, ATL and TSB per day, newest first, `--` for gaps; rows render only while it is open.
- Device connect follows DESIGN.md rule 5: next to Connect, one sentence per device type says what the browser's picker will list and that readings stay local (the simulator says it needs no prompt). After a cancelled picker, a blocked permission or missing Web Bluetooth, the browser's words stay visible with a plain next step and what still works (simulator, riding without sensors).
- The shell follows DESIGN.md rules 3, 5 and 6: going offline shows an icon-and-text notice in a polite live region saying what still works (training, history, analysis) and what waits (uploads, AI chat, new map tiles); reduced motion stops every animation, transition and smooth scroll, maps included; and a refused GPS on an outdoor start keeps the browser's words with a plain next step, naming Discard when the refusal arrives mid-ride and Indoor as the way to record without location.
- `/settings` groups everything into cards on one page with a jump list (chips on phones, a sticky
  side list from 900 px), so no section hides behind a tab: Athlete (dated thresholds, with links
  to Progress and Coach), Devices and permissions (pairing plus read-only Bluetooth and location
  state with a next step for every refusal; Settings never requests a permission), AI assistant
  (provider state and what a key would send, replacing the disabled key field), Activities (import
  and the analysis queue), Data & privacy (local-only note, storage, backups, snapshots, map tiles),
  App (installed, offline-ready, update waiting; the actions stay on the shell's own buttons) and a
  red-bordered Danger zone holding erase. The section shells live in `src/lib/ui/settings` and hold
  no state; each embedded control saves on its own and keeps its typed confirmation. Theme and
  language were cut (one value each). Restore from backup stays in Data & privacy behind `RESTORE`
  until persistence splits it out of `BackupSettings`.
- A saved activity says plainly that it is saved on this device only and leaves it only through a chosen upload (DESIGN.md rule 7); the coach and AI advisor already state they are deterministic and not medical advice, and read-only, respectively.
- UI/UX design rules live in [docs/DESIGN.md](docs/DESIGN.md): page anatomy, progressive disclosure, offline honesty, workout-time screens, permissions in context, accessible charts and data-first tone, with a PR self-check.
- Typed test fakes, architecture scans, per-context Vitest line floors, Playwright, static nginx image, Compose variants and CI/release definitions. Empty contexts start at zero coverage. Local verification does not publish a release or enforce remote branch policy.

## Compatibility choices

- `npx sv create` with TypeScript, Vitest, Playwright, static adapter, ESLint and Prettier. Kit 3 rejects a root `svelte.config.js`; `kit.config.js` is passed through Vite instead. `$lib` is explicitly mapped for the requested event declarations.
- `@vite-pwa/sveltekit` 2 exports `withPwa` and rejects TypeScript input for `injectManifest`. `buildSW` compiles `src/service-worker.ts` and injects `self.__WB_MANIFEST` into `service-worker.js`. Kit's separate worker registration is disabled. Preview uses Vite's static mode against the finalized build rather than Kit's intermediate server output.
- CI runs the small full unit suite even for single-context PRs so cross-context coverage floors remain meaningful. The three context browser shards use HTTPS dev; PWA tests use production assets.

## Deliberately not implemented

Trainer protocols, live per-sample ride charting, planning and adaptation, editing, quota, snapshots and destructive controls remain contracts or shells. Saved-track analysis is implemented end to end: terrain climbs and segments in the worker with the climbs page (uPlot profile, sortable table, Leaflet map, segment history, CSV export) and the worker-computed, locally cached heat-cell map on `/heatmap`. Outdoor tracking is implemented end to end: permission-gated ~1 Hz watch, worker-side cleaning with auto-pause, batched writes, GPX/ZIP route import, saved track pages and the lazy Leaflet map on the offline grid or opt-in OpenStreetMap tiles. Tracks and routes stay local and never enter the service-worker precache. There is no training upload, provider endpoint, usable API-key field, model call or chat persistence. Chat streams only in tests; its production gateway fails closed. Knowledge notes and attachment contracts are not yet connected to a provider. All sensor and advice paths need real-device testing before use.

## Next tasks

1. Implement the riding timer worker, session checkpoints and ride lifecycle update lock; profile under sustained load on a low-powered phone.
2. Add route navigation to the cockpit: follow a planned route with high-accuracy GPS and off-course hints.

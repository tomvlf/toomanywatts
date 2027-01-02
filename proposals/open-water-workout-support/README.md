# Open-water workout support

Status: **proposal only**. No application source, catalog file, workout import, commit or push is
approved or made by this document. Written 2027-01-02 against `main` at `710a5c88` in the isolated
`tmw-open-water-workout-support` worktree, branch `vibe/open-water-workout-support`.

Related research: `proposals/swim-row-workout-sources/` on branch
`vibe/swim-row-workout-research`. That record contains the source ledger, the adapted fixtures and
the follow-up probe. In particular, `swimming-open-water-steady.json` is a **rejected-current-ui**
fixture, not a workout approved for import. The rowing research is out of scope here.

## Recommendation in one page

1. **Make environment explicit and app-owned.** Add an optional sibling source field
   `environment: 'pool' | 'open-water'`, stripped before the pinned strict SWF parser runs, just as
   `planningMinutes` is stripped today. Carry it through the generated index, ACL decoder, domain
   DTOs and the small amount of local workout state needed for offline routing. Reuse the existing
   `ActivityKind` values and labels; do not create a second taxonomy and do not infer environment
   from a title, description, tag, sport name or step.
2. **Keep executable steps and authored presentation separate.** The strict SWF chunk already
   contains the authored title, description, section phases and notes. Add a read-through detail
   projection for those fields instead of widening the executable `WorkoutStep` union or aligning
   notes with expanded steps. Preserve the authored source tree/source paths so repeats, ramps and
   swim-rest folding cannot attach a note to the wrong effort.
3. **Do not put the whole presentation on `workouts.items` rows.** Those rows are append-only and
   existing local rows win. A row cached before this change would never gain the new fields, and a
   row cached afterwards would freeze that day's text. Read current presentation from the versioned
   library index/chunk even when an executable local row already exists. The static chunk is
   precached for the installed offline app; if neither the chunk nor an acceptable local copy is
   available, say that authored details are unavailable and show `--`, never invented text.
4. **Add a separate `/open-water/[id]` guide.** Keep `/workout/[id]` as the canonical detail page
   and `/pool/[id]` for explicitly pool swims. Route only explicit `open-water` metadata to the new
   guide. The new guide is a detail/workout-time screen, not a new menu tab and not a GPS recorder.
5. **Extend typed entry only for the open-water flow.** The current sheet and use case require a
   positive distance, so they cannot be reused unchanged for a time-based session whose distance is
   unknown. Reuse their structure, but add an explicit open-water mode with nullable distance and
   `Recording.kind: 'open-water'`. Duration and RPE remain honest; unknown distance, speed and load
   stay null/`--`.
6. **Do not import anything in this proposal.** A later, separately reviewed change may opt one
   source into this machinery. No intensity, rest, pace, safety or coaching conversion is approved
   here.

## 1. What the code already supports

### 1.1 Explicit activity kinds already exist

`src/lib/shared-kernel/activity-kind.ts:14-24` already registers `pool`, `open-water` and `on-water`.
Its swim labels are already localized (`activity-kind.ts:96-105`): English `Pool swim` /
`Open-water swim`, French `Nage en bassin` / `Nage en eau libre`, and Dutch `Zwemmen in bad` /
`Openwaterzwemmen`. `kindLabel` treats these as display refinements, not new sports
(`activity-kind.ts:118-133`). FIT, Strava and Intervals.icu already map source values to the same
IDs (`src/lib/formats/fit.ts:70-97`, `src/lib/formats/strava.ts:178-204`,
`src/lib/contexts/integrations/domain/history.ts:101-133`).

`Recording.kind?: ActivityKind` already exists at
`src/lib/contexts/analysis/domain/model.ts:124`. `SwimDetails.distanceM` and
`durationSeconds` are nullable (`src/lib/shared-kernel/swim.ts:14-19`), and
`ActivitySummary.distanceM` / `avgSpeedKmh` are nullable
(`src/lib/contexts/analysis/domain/activity-summary.ts:11-28`). Thus the recording model does not
need a new “unknown distance” concept.

There are already open-water **goal templates** (`open-water-3` and `open-water-5` in
`src/lib/contexts/coaching/domain/services/goal-templates.ts:196-218`), but no open-water workout
route, workout environment field or open-water guide. A goal template is not evidence that a
workout's environment or intensity model is supported.

### 1.2 The exact current failure

The research follow-up reproduced the following path with the app's own parser and adapter:

| Authored source fact | Current result | Evidence |
| --- | --- | --- |
| Title `Steady Open Water` | Generated index title **`1 × 25 min`**; `GetWorkout` overlays that generated title | `src/lib/formats/workout-naming.ts:281-334`; `src/lib/contexts/workouts/application/use-cases/GetWorkout.ts:26-44` |
| Description explaining time-based prescription | Dropped by `swfToWorkout`, which returns only `{ name, sport, steps }` | `src/lib/contexts/workouts/infrastructure/acl/swf.ts:78-96` |
| Note `Sight every 8-10 strokes` | Dropped: `FlatSwfStep` has no note and the adapter emits no presentation field | `src/lib/formats/swf.ts:155-221`; `src/lib/contexts/workouts/infrastructure/acl/swf.ts:78-96` |
| Warm-up/main/cool-down sections | Flattened for execution; native profile creates fresh unsectioned steps | `src/lib/formats/swf.ts:185-221`; `src/lib/contexts/workouts/domain/services/profile.ts:506-557` |
| `swimming.open_water` taxonomy | Outside the pinned parser subset; the research adaptation removed it rather than claiming support | `src/lib/formats/swf.ts:20-21,146-153` |
| Start action | Every swim goes to `/pool/[id]` and says `At the pool` (`À la piscine`, `In het zwembad`) | `src/lib/contexts/workouts/ui/library/LibraryPage.svelte:100-105,188-193`; `src/lib/contexts/workouts/ui/WorkoutDetailPage.svelte:97-103,256-262`; `src/lib/contexts/workouts/ui/messages/en.ts:55` |
| Pool guide | Lanes contain only `far`, `pace`, `rest`; the page records nothing | `src/lib/contexts/workouts/ui/pool/pool-lanes.ts:12-71`; `src/routes/pool/[id]/+page.svelte:1-5,119-140` |

The strict schema is intentional: `swfWorkout` is a `z.strictObject`, unknown fields are refused,
and the accepted sports are only `cycling | running | swimming | rowing`
(`src/lib/formats/swf.ts:146-153`). The adapter also refuses absolute/HR/RPE targets for this
built-in library path, refuses distance steps except for swimming, requires swim rest to follow a
distance step, executes ranges at their midpoint and splits ramps into constant steps of at most 60
seconds (`src/lib/contexts/workouts/infrastructure/acl/swf.ts:20-96`). None of those rules may be
silently changed to make a source fit.

### 1.3 Typed entry is not currently distance-optional

`TypedSwimSheet.svelte:64-86` rejects an empty distance before calling the application.
`AddTypedSwim.ts:55-72` requires finite positive `distanceM`, checks top speed from distance/time,
and `AddTypedSwim.ts:84-110` writes a positive distance and calculated average speed. It writes
`poolLength: null` and no `kind`. Therefore reusing the sheet unchanged is **not safe for the
unknown-distance open-water case**.

The lower layers are already null-safe: `typedLoad` returns no load when distance is null
(`src/lib/contexts/analysis/application/use-cases/performance/AnalyzeRecording.ts:73-86`), and
`isTypedSwimReplacement` refuses a match when either distance is null
(`src/lib/shared-kernel/typed-swim.ts:37-58`). That strictness must remain: a null-distance typed
swim will not be auto-replaced by a watch swim, so a same-day duplicate is possible and the UI must
say so. Do not loosen matching to same-day-only merging, which could fuse two different swims.

## 2. Goals and non-goals

### Goals

- Preserve explicit environment from authoring through index, read models, routing and offline
  fallback.
- Preserve authored title, description, notes and phases without changing executable targets or
  rest semantics.
- Give open-water swimmers a readable, keyboard-operable, offline-honest guide with visible
  source-reviewed safety context.
- Allow an explicitly open-water typed activity to have unknown distance without fabricating
  distance, speed, load or a watch replacement.
- Keep all training data local, all new UI copy localized, and all permissions gesture-driven.

### Non-goals

- No swim or row workout catalog addition, including the open-water fixture and every `web-erg`
  rowing file.
- No change to CSS/FTP/threshold formulas, intensity calibration, rest conversion, coaching rules,
  goal templates or AI command ports.
- No automatic open-water GPS recording, route/map matching, emergency dispatch, sighting
  detection, or wake lock without an explicit button.
- No inference from titles/descriptions/tags, no yards-to-metres conversion, no subjective-effort
  to `%CSS`/`%FTP` conversion, and no stroke-rate/count to power conversion.
- No editor redesign, no new shared activity-kind registry, no service-worker cache for user data,
  and no in-place rewrite of applied migrations or immutable workout rows.

## 3. Alternatives considered

| Decision | Alternatives | Recommendation |
| --- | --- | --- |
| Environment channel | Extend SWF with `swimming.open_water` / `pool_length`; infer from text; app-owned sibling metadata | **App-owned sibling.** Extending the pinned SWF subset is a separate format/version proposal. Text inference is forbidden and unreliable across locales. |
| Presentation location | Add all text to executable steps; cache all text on `workouts.items`; read it from the versioned SWF chunk | **Read-through chunk projection.** Keep steps executable and avoid stale append-only rows. A versioned presentation cache is the fallback if the owner requires old local-only rows to retain full text offline. |
| Display title | Replace every generated title; keep generated titles everywhere; explicit opt-in `displayTitle` | **Explicit opt-in `displayTitle`.** Existing rows keep byte-identical generated titles. For an opted-in source, require the sibling value to equal the SWF `title`, so there are not two competing authored titles. |
| Route | Relabel `/pool/[id]`; use one generic swim route; separate open-water guide | **Separate `/open-water/[id]`.** Pool lanes, pool progress and pool copy are not safe open-water defaults. |
| Unknown environment | Treat null as pool; treat null as open water; require an explicit choice | **Never infer open water.** For backward compatibility, legacy null rows may temporarily use the existing pool route with neutral `Swim guide` copy; new sources must be curated with explicit environment. A neutral Pool/Open-water chooser is the safer owner-approved alternative (D3 below). |
| Typed sheet | Reuse unchanged; make distance optional everywhere; explicit open-water mode | **Explicit open-water mode.** Existing pool/generic entry keeps its current required-distance behavior. |

## 4. Recommended architecture

### 4.1 Source and generated index

The source document remains strict SWF. App-owned sibling keys are removed before `parseSwf` in
`scripts/build-workout-index.mjs:73-86`, validated in `src/lib/formats/workout-index.ts`, and
emitted only into the generated index entry. The category chunk continues to contain only the
strict SWF document (`workout-index.ts:427-430,484`), so runtime strict parsing never sees the
app-owned keys.

```ts
// Illustrative contract, not a workout file or an approved source addition.
type WorkoutSourceMetadata = Readonly<{
	planningMinutes?: number;
	environment?: 'pool' | 'open-water';
	displayTitle?: string; // opt-in; must equal the SWF title when present
}>;
```

Rules:

- `environment` is valid only for a swimming source and only for the two existing swim kind IDs.
  Absent means `null`/unknown, not `pool`. A malformed value, a non-swim use, or a display title
  that differs from the SWF title fails the build/query; it is never repaired by guessing.
- Reuse `ActivityKind` values through a narrow local type/guard. Do not edit the shared registry or
  add `open_water` as a new sport.
- Add optional `environment` and `displayTitle` to `IndexSource`, `IndexEntry`/`CatalogEntry`, the
  ACL decoder and the catalog/library DTOs. Missing fields in an old index decode as null/absent;
  new required fields would break old indexes and are not allowed.
- Keep the existing generated `title` for sources without `displayTitle`. UI title consumers use
  one shared projection, `displayTitle ?? title`, including `GetWorkout.ts`, the `readLibrary` /
  `ListWorkouts` projections, the detail page, `planned-workout.ts` and Coaching's
  `workout-title-reader.ts`. `LibraryWorkoutDto.name` and `WorkoutCatalogItemDto.title` must use the
  same projection. Calibration and emphasis continue to use the original SWF title exactly as they
  do now; do not let a display rename change training classification. Environment is routing/display
  metadata in this phase, not a new Coach filter, goal rule or intensity input.
- The manifest content hash (`scripts/build-workout-index.mjs:99-123`) must change when any emitted
  metadata changes. Add a reproducibility/size check: the main index stays small; full descriptions,
  notes and section trees stay in the lazy category chunk rather than being duplicated into every
  index row.

This follows the existing `planningMinutes` precedent (`build-workout-index.mjs:73-82`;
`workout-index.ts:438-439,477-479`) and the authored-metadata contract in
`src/lib/contexts/workouts/domain/model.ts:41-76` and
`src/lib/contexts/workouts/application/queries/workout-catalog.ts:30-35,60-121`.

### 4.2 Authored presentation read model

Add a separate application detail query/port, for example `GetWorkoutDetail`, returning:

```ts
type WorkoutPresentation = Readonly<{
	title: string | null;
	description: string | null;
	environment: 'pool' | 'open-water' | null;
	sections: readonly PresentationSection[] | null;
	availability: 'authored' | 'unavailable';
}>;
```

`PresentationSection` retains `warmup | main | cooldown`, its optional note, and its authored
children. Children retain their source path and optional note; the projection may omit intensity
and volume because the executable DTO already supplies those. When availability is `unavailable`,
title and sections are null rather than an empty or plausible substitute. The projection must not be
a flat `notes[i]` array aligned with `Workout.steps[i]`: ramp expansion, repeat flattening and
swim-rest folding change those indices.

The detail query resolves the executable workout and presentation from the **same library
manifest/chunk read** for `library:` IDs. It overlays current `displayTitle`/presentation even when
`repo.get(id)` found an older local executable row. Existing `GetWorkout` callers that only need
steps can remain unchanged; the UI detail/guide uses the new detail query. Local/custom workouts
have no authored presentation unless a future editor explicitly creates it.

For offline behavior, the installed service worker already precaches static workout assets
(`src/lib/contexts/workouts/CONTEXT.md:52-56`; `src/service-worker.ts:20-43,99-100`). The acceptance
test must open an opted-in workout online, wait for the service-worker precache to complete, go
offline, and reopen both detail and guide with the same authored text. If a device has only an old local row and no usable index/chunk, the UI shows
`Authored details unavailable offline` (localized) and `--` for unknown facts; it does not pretend
that the text was preserved.

### 4.3 Persistence and versioning

- Add only the small optional `environment` field to the executable/local `Workout` row when it is
  needed for offline routing. `decodeLibraryWorkout(entry, document)` can attach `entry.environment`
  while projecting steps; `GetWorkout` can then cache that small field with the existing
  `appendMissing` path. Do not add the full presentation tree to the row in the recommended phase.
- Optional fields on the schemaless `'workouts.items'` rows need **no IndexedDB migration**
  (`src/lib/contexts/persistence/infrastructure/db.ts:66-68`;
  `src/lib/contexts/workouts/infrastructure/repositories/workouts.idb.ts:10-35`). Existing rows
  remain valid with null/absent environment. `SaveWorkout`'s read-back JSON equality check must
  round-trip any new field exactly
  (`src/lib/contexts/workouts/application/use-cases/SaveWorkout.ts:38-43`).
- Do not edit `workouts-001`/`workouts-002` or any applied migration. If the owner chooses the
  stronger versioned presentation cache alternative, add a new additive `workouts-003.ts`, keyed by
  workout ID **and library manifest/version**, with an invalidation/read-latest rule and the
  persistence checkpoint rules in `src/lib/contexts/persistence/CONTEXT.md`; that is a larger,
  separate implementation decision.
- Backups/snapshots stream whole rows. Add round-trip fixtures for environment, nullable distance,
  `kind: 'open-water'`, and any approved presentation cache. Avoid credential-like field names.
  Additive optional fields should remain backup-compatible; if the backup shape/version must change,
  make that an explicit versioned change rather than silently dropping fields
  (`src/lib/formats/backup.ts:347-360,507-520`).
- Existing local rows win over seeding
  (`src/lib/contexts/persistence/infrastructure/database.ts:13-37`). Therefore a read-time overlay
  is required for old rows; merely adding fields to the adapter is not enough.

### 4.4 Routing and navigation

Add a lazy `src/routes/open-water/[id]/+page.svelte` and a workout UI guide component. Register its
browser title in `src/lib/contexts/app-shell/ui/page-titles.ts`, its ownership in
`src/lib/contexts/app-shell/ui/nav.ts` (`BELONGS.library`, with the Train ownership documented if the
full-screen guide hides navigation), and its localized messages in all three workout/app-shell
message catalogs. It stays out of `PAGES`/`NAV_GROUPS` as a detail page, per `docs/DESIGN.md`
“Getting around”.

Use one shared swim destination resolver for all entry points:

- explicit `pool` → `/pool/[id]`;
- explicit `open-water` → `/open-water/[id]`;
- null/unknown → the approved compatibility/chooser behavior in D3, never an inferred open-water
  route.

For `library:` IDs the resolver is **index-first**, with the local row's environment only as an
offline fallback; an append-only row never overrides a newer explicit index value. Presentation and
environment must come from the same manifest version. An offline row fallback is labelled as the
last local copy, not as the current library. Changed executable content requires a new stable
ID/revision rather than an in-place update.

Update `WorkoutDetailPage.svelte`, `LibraryPage.svelte`, `TrainSheet.svelte`,
`src/routes/pool/navigation.ts`, and the Home/Calendar/Coach planned-session call sites. The current
pure `plannedSessionDestination` only knows `sport` and `workoutId` (`navigation.ts:15-27`), so its
input/query must supply the explicit environment; do not make it guess from the ID or title.

The guide has a visible `h1`, a `BackButton` whose fallback is the canonical workout detail, and
real links for navigation. Planned effort/session state stays in page state, not in the URL. Back
returns to the originating list/place; a deep link has a fixed fallback.

### 4.5 Guide behavior and safety copy

The guide answers **“What do I do now in open water?”** with the current authored phase/step, the
next step, duration/distance when known, and the authored note. It does not use pool lanes or pool
progress unchanged. Use a new local-only progress namespace (or a generic namespaced progress
port), retained for one local day and cleared on erase, just as `pool-progress.local.ts` does for
`tmw:pool-progress:`.

- One primary **Next** action; no auto-advance, auto-skip or rewritten targets. **Type it in** and
  **Close** are quiet secondary actions. Every workout-time target is at least 48 px and text is at
  least 16 px in `rem`.
- Missing distance, pace, load or threshold values show `--`. Phase 1 shows the authored relative
  target and duration, not an absolute open-water pace derived from CSS. Any future estimated pace
  needs separate coach/UI approval and an explicit label that it is not GPS-measured speed.
- The screen-wake lock is requested only by its explicit button and released on leave. No GPS,
  Bluetooth, Serial, notification or AI request is made by the guide. No service-worker update
  activates while this workout-time screen is open; extend the existing ride/update guard
  (`src/service-worker.ts:130-142`) rather than assuming `/player` is the only such screen.
- Any visual prototype uses the owner's default **Sage Light** scheme (`data-color-scheme="sage"`)
  and design tokens, with light/dark, 390×844, 360×640 and 1392×850 checks. No mockup is included in
  this proposal.

**Source-backed safety input, not approved UI copy.** The USA Swimming Open Water Workout Examples
PDF (<https://www.usaswimming.org/docs/default-source/open-water-resources/open-water-workout-examples.pdf>)
warns:

> “NEVER SWIM ALONE – SWIM WITH A PARTNER OR IN-WATER ESCORT!”

A plain-language draft for coach/safety review is: **“Never swim alone. Swim with a partner or an
in-water escort.”** The candidate's **“Sight every 8-10 strokes”** is an author cue, not a complete
safety policy; preserve it only as an authored note after coach review. Do not add claims about
currents, temperature, weather, buoys, emergency response or supervision without sources and
reviewer approval. Confirm the source's reuse/attribution terms and do not mirror the PDF. All final
safety and button copy needs English, French and Dutch review; do not machine-translate it silently.

### 4.6 Typed open-water activity flow

Reuse the sheet/use-case structure, not their current distance validation unchanged:

1. The open-water guide opens `TypedSwimSheet` with an explicit `mode: 'open-water'` (or a small
   wrapper with the same fields). The sheet says distance is optional and explains that an unknown
   distance prevents automatic watch replacement. Existing pool callers keep required distance.
2. `TypedSwimInput.distanceM` becomes `number | null`; `kind` accepts only the explicit swim kind
   supplied by this flow. Validate positive distance/top speed only when distance is non-null;
   duration remains required and RPE remains 0–10.
3. Save `Recording.kind: 'open-water'`, `swim.distanceM: null` when unknown, `durationSeconds`, and
   `summary.distanceM: null`, `summary.avgSpeedKmh: null`. Do not calculate distance from duration,
   CSS, GPS or a plausible pace. `typedLoad` already leaves load null in this case.
4. Keep `isTypedSwimReplacement` strict for null distance. Test both the known-distance replacement
   path and the unknown-distance duplicate warning. Current `withTypedAnswers` preserves plan/RPE
   answers but not `kind` (`src/lib/shared-kernel/typed-swim.ts:84-93`; D7). Do not silently inherit
   `open-water` from the typed row when the watch source did not say it.

This is a user-set activity kind, not a new inference from the workout title. No GPS permission is
needed for typed entry.

## 5. Decisions required before implementation

| ID | Decision | Recommendation / why it matters |
| --- | --- | --- |
| D1 | May an opted-in source use its authored title instead of the generated structural title? | Yes, via checked `displayTitle`; keep all existing titles unchanged. Also decide how source-language titles/descriptions are labelled until authorized fr/nl translations exist. |
| D2 | Must full authored presentation survive on a device with only an old local row and no library chunk? | Recommended phase 1 says no: read-through static chunk plus an honest unavailable state. If yes, approve the versioned presentation store/migration instead of mutable row fields. |
| D3 | What happens for legacy/null swim environment? | Preferred safety behavior is a neutral Pool/Open-water chooser. The smaller compatibility option is legacy pool routing with neutral `Swim guide` copy and a curation rule requiring explicit metadata for every new source. Never default null to open water. |
| D4 | Are the safety sentence, sighting cue and duplicate-warning copy approved? | Require named coach/safety/rights review and fr/nl review before UI implementation. The USA Swimming quotation is evidence, not blanket approval of a safety policy or reuse licence. |
| D5 | Is the unknown-distance duplicate behavior acceptable? | Yes only with visible warning and no automatic same-day merge; otherwise do not offer unknown-distance typed entry yet. |
| D6 | Is the separate guide's visual direction approved? | Prototype first in Sage Light and review it against `docs/DESIGN.md`; no visual implementation is authorized by this document. |
| D7 | May a replacing watch row inherit the typed row's `open-water` kind? | Recommended no: keep the watch source's explicit kind, or null when it did not say. Current `withTypedAnswers` copies plan/RPE only. Any inheritance rule is a separate contract change requiring tests and owner approval. |

## 6. Phased implementation and verification plan (future work only)

### Phase 1 — metadata and projection tests, no catalog changes

- Add the source sibling stripping/validation, index/ACL/DTO fields and narrow environment guard.
- Add the presentation projection from the raw SWF tree, preserving source paths through repeats,
  sections, ramps and rest folding.
- Test absent, null, malformed and wrong-sport metadata; old index/chunk compatibility; deterministic
  output and manifest hashing; unchanged executable-step golden files; and proof that no title or
  description is used to derive environment.
- Run the impacted workout/format tests, then `CTX=workouts npm run test:unit:ctx`,
  `npm run test:agentic` and `npm run lint` as applicable.

### Phase 2 — read-through detail and persistence

- Add the detail query/port and shared title projection; update catalog/library/coach consumers.
- Test a newly cached row, a pre-existing row without environment/presentation, online refresh,
  offline installed-chunk reading, and the honest old-row/no-chunk fallback.
- Test IndexedDB read-back equality and backup/restore round trips. Do not add a migration unless D2
  selects the versioned cache.

### Phase 3 — route and guide UI

- Add the lazy route, page title, ownership, shared destination resolver and every entry point.
- Build the guide and localized copy only after D1/D3/D4/D6 approval. Add mocked browser flows for
  pool versus open-water routing, Back, keyboard operation, reduced motion, offline/error states,
  missing values, wake-lock opt-in/refusal and update refusal.
- Check 390×844, 360×640 and 1392×850 in light/dark schemes, AA contrast, visible focus, ≥48 px
  workout-time targets and ≥16 px `rem` text. Run the impacted e2e specs; use the full e2e suite only
  when requested by the repository workflow.

### Phase 4 — typed open-water entry

- Add the explicit sheet mode, nullable input validation, kind and null summary fields.
- Test unknown distance with/without CSS, known distance, invalid values, duplicate warning, watch
  replacement, plan/RPE links, backup/restore and localized validation copy.
- Run `CTX=analysis npm run test:unit:ctx` and the impacted persistence/e2e tests.

### Phase 5 — separate content review

Only after the above is approved may a specific source be adapted and reviewed for catalog inclusion.
That change must record its source, licence, transformations, coach review and validation in
`proposals/<topic>/`. It is not part of this proposal and must not include the rejected rowing files.

## 7. DESIGN.md and repository self-check for the future UI PR

- [ ] Look: one data-drawn picture, shared frame, one main button; Sage Light prototype compared at
  390×844, 360×640 and 1392×850 in light and dark.
- [ ] Getting around: detail page out of the menu, correct tab ownership, page title, BackButton and
  Back restoration; no training data in URLs.
- [ ] Anatomy/disclosure: one question, current/next step and at most three key numbers; details in
  rows/sheets, with safety and failure information never hidden.
- [ ] Offline: static route/chunk behavior tested; stale/unavailable states in text; `--` for missing
  values; no zero-fill, fabricated pace or premature success; no user data in service-worker caches.
- [ ] Workout-time: one screen, ≥48 px targets, ≥16 px `rem` text, one primary action, keyboard
  controls, reduced motion and no update mid-guide.
- [ ] Permissions: wake lock only from its button; no GPS/BLE/Serial/notification request without a
  separate explicit need and rationale; refusal/unsupported paths remain usable.
- [ ] Charts/accessibility: AA contrast, meaning not carried by color alone, equivalent text/list,
  visible focus and keyboard readout.
- [ ] Tone/privacy: plain localized copy, local-only storage disclosure, deterministic coach content,
  no medical advice and no AI entry point during the guide.
- [ ] Repository constraints: no ride/main-thread task over 50 ms, lazy route/data, no server or
  telemetry, no in-place immutable-row rewrite, and impacted tests plus `npm run check` pass before
  any requested landing.

## 8. Proposal validation

These proposal artifacts are application-independent: `README.md` records the design,
`proposal.json` records its scope and status, and `validate.mjs` / `validation.json` record the
hygiene check. From the repository root, run:

```sh
node proposals/open-water-workout-support/validate.mjs
```

The check parses the JSON, resolves relative Markdown links and existing file references, validates
cited line ranges (while listing the proposed future route separately), verifies the proposal-only
status, and checks that
`git status` contains no application or catalog modification. No workout parser, adapter, browser
or safety approval is claimed by those checks.

The adapted fixture and its follow-up outputs live in the separate research worktree/branch named
at the top; they are not silently treated as files in this checkout. Before any content phase,
re-run `node proposals/swim-row-workout-sources/validate.mjs` and
`node proposals/swim-row-workout-sources/follow-up.mjs` from that research worktree, and re-check
the external USA Swimming source and its reuse terms. This proposal's validator checks hygiene and
local code references only; it does not prove those external observations.

# Sync the coach's plan to Intervals.icu, and import it back on a new instance

Ticket: requested in session 2026-12-28 ("plans created by the tmw coach can be synced to intervals,
also it must be possible on a new instance of tmw to import the plan"). Status: **implemented 2026-12-28; archived with the execution record at the end.** One step stays
open: 3.3 (real-API verification, needs the owner's test key). Owner decisions 2026-12-28 (all four confirmed by
the owner in the planning session):

1. **Push trigger:** automatic — plan push is a step of the existing background `SyncIntervals` run,
   plus a manual "Sync plan now" button.
2. **Import source:** from Intervals.icu (round-trip). A fresh instance that only has an API key
   configured pulls the plan back from the WORKOUT events TMW previously pushed. (Backups already
   contain `coaching.plan`; this feature is the key-only path.)
3. **Remote edits:** update **and** delete — re-sync upserts events carrying TMW's marker and deletes
   marked remote events whose local session no longer exists. Events the athlete created themselves
   on Intervals.icu (no TMW marker) are never touched.
4. **Event content:** full events **with workout files** attached (ZWO/ERG), not just name/date/load.

Researched 2026-12-28 on branch `plan_integration_interval` (worktree
`toomanywatts-a85740a2859d/plan_integration_interval`). Intervals.icu API facts were researched on
the public forum/API docs and **must be verified against the real API before Phase 3 merges** (see
"Not yet specified").

## Ground rules for the implementing agent

Read these before writing any code, in this order:

1. `AGENTS.md` (repo root) — the blocking constraints. The ones that bite this feature most:
   - Rule 3: no Intervals.icu request without a saved key, **never during a ride**, key only to
     `https://intervals.icu`, never in URLs/logs/backups. A saved key is consent to sync both ways.
   - Rule 4: missing values stay `null` and are reported — never zero-fill or fabricate (applies to
     `estimatedTss`, workout names, FTP, everything).
   - Rule 8: every plan write appends a versioned revision with an atomic audit entry.
2. `src/lib/contexts/integrations/CONTEXT.md` and `src/lib/contexts/coaching/CONTEXT.md` — and update
   them when this plan says so. The integrations CONTEXT currently says "this app never writes to
   the Intervals.icu calendar"; **this feature reverses that invariant** (Phase 0 records the owner
   decision that allows it).
3. `docs/DESIGN.md` before any UI change (Phase 5), and do its PR self-check.
4. The sections of `src/lib/contexts/coaching/REFERENCE.md` for every use case you touch.

Working agreements:

- Return `Result`, never throw. Every new port gets an in-memory fake next to it (see the fakes at
  the bottom of `integrations/domain/ports.ts` for the style).
- Tests never reach the network: use `scriptedIntervalsGateway` and extend it.
- Cross-context access only through domain/ports, application/dto and application/queries. The
  established pattern to copy is Analysis → integrations: the consuming context declares a port in
  its domain, an ACL adapter in its `infrastructure/acl/` wraps the foreign context's application
  query/command, and `src/lib/composition/integrations.ts` wires it with closures (see
  `morning.analysisMorningReadings({...})` there and `integrations/infrastructure/acl/analysis-morning.ts`).
- **No IndexedDB migration is needed for this feature.** All new local state lives in localStorage
  beside the connection, like `UploadLedger`/`ImportState`/`SyncStatus`. Do not add files under
  `persistence/migrations/`.
- Extend `EventMap` in the owning context's `domain/events.ts`; register locally via `module.ts`.
- New applied-rule IDs need a row in `docs/coach-evidence.md` or `tests/agentic/coach-evidence.test.ts`
  fails. This plan adds one: `imported-from-intervals`.
- Run only impacted tests per step (`npm run test:impacted`, `-- --list` to see the choice);
  `CTX=<ctx> npm run test:unit:ctx` for the context you touched; `npm run test:agentic` and
  `npm run lint` before each phase commit. Commit once per phase, not per step. Never lower floors in
  `tests/coverage.json`; raise them when coverage improves.
- Check `.github/agents/routes/integrations.json` / `coaching.json` / `workouts.json`: if your new
  files no longer match your context's route keywords (e.g. "plan" is not an integrations keyword
  today), add the keyword to **your own context's** route file only.
- Work on a fresh branch from `main` (e.g. `integrations/plan-sync`) in your own worktree. When all
  phases are done, move this file to `plans/archive/` and append the execution record, like
  `plans/archive/coach-automation.md` does.
- If a step's acceptance criteria cannot be met as written, stop and ask — do not silently redesign.

## What the code says today

| # | Area | Where | Finding |
| --- | --- | --- | --- |
| 1 | Plan aggregate | `coaching/domain/model.ts` | `Plan` = goal + startDate + revision + weeks (`PlanWeek`) + sessions (`PlannedSession`: id, date, status, phase, workoutId, minutes, intensity, estimatedTss, sport via `LoadSource`). **No workout steps in a plan** — sessions reference workouts by stable ID only. |
| 2 | Plan persistence | `persistence/infrastructure/repositories/plan.idb.ts`, stores `coaching.plan` + `coaching.audit` | `PlanRepository` port in `coaching/domain/ports.ts`; in-memory fake in `coaching/domain/memory.ts`. Writes check `expectedRevision`; plan + audit save atomically. |
| 3 | Backups | `persistence/domain/model.ts` `aggregateStores` | `coaching.plan` and `coaching.audit` **are already backed up** — file restore can already bring a plan to a new instance. This feature adds the key-only Intervals path. |
| 4 | Read-only invariant | `integrations/CONTEXT.md` | "Planned workouts from Intervals.icu are read-only: never push plans" and "this app never writes to the Intervals.icu calendar". **Reversed by owner decision 2026-12-28** — rewrite in Phase 0/6. |
| 5 | Gateway | `integrations/domain/ports.ts` `IntervalsGateway`, `infrastructure/gateways/intervals.http.ts` | Read-only today: `athlete`, `upload`, `activities`, `fitFile`, `plannedWorkouts`, `rideFtp`, `latestWeight`, `weights`, `wellness`. One `request()` helper with Basic auth (`API_KEY:<key>`), `credentials: 'omit'`, `redirect: 'error'`, `cache: 'no-store'`, 60 s timeout, per-status failure messages. Test fake: `scriptedIntervalsGateway`. |
| 6 | Planned workouts read | `integrations/domain/planned.ts`, `application/use-cases/RefreshPlannedWorkouts.ts`, `infrastructure/acl/intervals-json.ts` `parsePlannedWorkouts` | `GET /athlete/{id}/events?category=WORKOUT&oldest&newest&fields=id,start_date_local,name,type,moving_time,icu_training_load`, window = today-7…today+56, kept in localStorage `PlannedStore`, shown read-only on the Calendar via `ui/IntervalsCalendarBar.svelte`. `PlannedWorkout` has **no externalId/description today** — both are needed for this feature. |
| 7 | Background sync | `integrations/application/use-cases/SyncIntervals.ts`, `src/lib/composition/integrations.ts` `startIntervalsSync` | Runs on idle start, reconnect, hourly; skips during a ride (`RideInProgress`), an import, offline. Ops order: importHistory → refreshPlanned → importThresholds → `more` (wellness, pastWeights) → uploads. First server-scope failure ends the run; outcome kept in `SyncStatusStore` (`tmw.intervals.sync`). `SyncOperations` is the seam to add a step to. |
| 8 | ExternalId convention | `integrations/CONTEXT.md` | Activities upload with `external_id = toomanywatts:<local activity id>`; repeats update instead of duplicating. **Reuse this convention for plan events.** |
| 9 | Workout catalog | `workouts/application/queries/workout-catalog.ts`, `workouts/application/dto.ts` | Catalog DTOs deliberately expose **IDs, never steps** ("expose IDs, never steps", line ~119). `GetWorkoutProfile` (`workout-profile.ts`) reads one workout incl. library workouts via `WorkoutLibrary` and samples it — the model for a new export query. |
| 10 | Workout steps | `workouts/domain/model.ts` | `WorkoutStep` = `{minutes, target: power watts / pace sec-per-km range / hr range, cadence?}` **or** `{minutes, percent, cadence?}` (percent of threshold). Library workouts are swf-based and %-of-threshold (see `workouts/infrastructure/acl/swf.ts`). |
| 11 | ZWO/ERG codecs | `src/lib/formats/zwo.ts`, `zwo-swf.ts` | ZWO exists **parse-only** (`parseZwo`: XML → `{seconds, fraction}` blocks, rejects >256 KiB and DOCTYPE). **No encoder exists** — write one. `parseZwo` gives a free round-trip test seam: encode → parse → same blocks. |
| 12 | Local stores | `integrations/infrastructure/repositories/connection.local.ts` | localStorage adapters live here (`localConnectionStore`, `localUploadLedger`, `localImportState`, `localSyncStatus`, `localPlannedStore`, …). New plan-sync state goes here too. |
| 13 | E2E mocking | `e2e/integrations.spec.ts` `fakeIntervals(page)` | Playwright `page.route('https://intervals.icu/**')` stand-in that checks the Basic auth header and answers per path; `seed(page, rows)` writes IndexedDB rows directly. Extend it for event writes. |
| 14 | Audit | `coaching/domain/model.ts` `AuditEntry` union, `coaching/domain/events.ts` | Kinds today: `plan-generated`, `coach-decision-made`, `session-reviewed`, `plan-adapted`, `goal-warnings`. Import needs a new kind (Phase 4). |
| 15 | Coach evidence | `docs/coach-evidence.md`, `tests/agentic/coach-evidence.test.ts` | Every rule id/method number needs a sourced row; the agentic test fails otherwise. |

## Intervals.icu API facts (researched 2026-12-28 — verify before Phase 3, see "Not yet specified")

- `POST /api/v1/athlete/{id}/events` creates one event; `POST /api/v1/athlete/{id}/events/bulk?upsert=true`
  takes an array and **upserts by `external_id`** (works with personal API keys over Basic auth,
  not only OAuth). Use athlete id `0` or the connected `athleteId`.
- Event fields: `category: "WORKOUT"`, `start_date_local` (ISO, `T00:00:00` for planned workouts),
  `name`, `description`, `type` (e.g. `"Ride"`, `"Run"`), `moving_time` (seconds), `icu_training_load`,
  `external_id`.
- Workout file attachment: include `filename` + `file_contents` (forum also mentions
  `file_contents_base64`) in the event object; accepted extensions include `.zwo`, `.mrc`, `.erg`, `.fit`.
- `DELETE /api/v1/athlete/{id}/events/{eventId}` deletes one event.
- `GET /athlete/{id}/events` supports `oldest`/`newest`/`category`/`fields`; whether `fields` accepts
  `external_id` and `description` must be confirmed (the app already requests a `fields` list).

## Design (decision log)

| Decision | Chosen option | Why |
| --- | --- | --- |
| Remote identity | `external_id = "toomanywatts:plan:<planId>:session:<sessionId>"` per session event | Mirrors the activity `ExternalId` convention; upsert-by-external_id makes re-sync idempotent; keeping the original plan/session IDs on import means a re-push from the new instance updates the same remote events instead of duplicating them. |
| Marker payload | Every pushed event's `description` carries a fenced machine-readable JSON block (shape below), repeated in full per event | Each event is self-contained; import needs no extra manifest event (which would litter the athlete's calendar); human-readable text stays around it. |
| What is pushed | Sessions with `status === 'planned'` dated **today or later**, sports `ride` and `run` only | Past/completed/missed sessions are noise on a planning calendar; other sports have no workout-file encoder in v1 (skipped with a reported reason, like `UploadActivity` refuses unsupported sports). |
| Update/delete policy | Bulk upsert desired events; then list remote events in the sync window, and `DELETE` those with our prefix whose external_id is not in the desired set (cap 20 deletes per run, remainder next run) | Owner decision 3. Only our prefix is ever deleted; athlete-created events are untouchable. A session completed locally disappears from Intervals on the next sync. |
| Skip when unchanged | `PlanSyncStore` (localStorage) remembers `{athleteId, planId, revision, syncedAt}`; a background run skips the push when they match, unless forced | Hourly bulk-pushing an unchanged plan would waste rate limit. Plan revisions increment on every coach write, so any change re-triggers. |
| Sync order | `SyncIntervals` ops: importHistory → **syncPlan** → refreshPlanned → importThresholds → more → uploads | Plan push is a first-class op (its server failures end the run like the others), placed before refreshPlanned so the refreshed read-only copy sees the just-pushed state. |
| Own events on the Calendar | `PlannedWorkout` gains `externalId` + `description`; the read-only calendar bar **filters out** rows whose external_id starts with `toomanywatts:plan:` | The athlete's own coach sessions are already drawn by the coaching calendar; showing them twice (once as gray Intervals bars) would confuse. Other athletes'/own Intervals-native planned workouts still show. |
| Import refusal | Import refuses when **any** local plan exists (`PlanRepository.getLatest()` non-null), with a message pointing at the existing Reset-plan flow | Replacing a local plan is destructive; constraint 5 spirit (typed confirmation for destructive local ops). Refusing is simpler and safer than a new confirmation flow; the athlete can reset first. |
| Import reconstruction | Weeks re-derived by grouping session dates into 7-day microcycles from `startDate`; week `targetMinutes`/`targetTss` = the scheduled sums (targets were not carried over); `evidence` = missing (`sufficiency: 'missing'`, all values null) → `confidence: 'low'`; `availability: []`; `polarizationTargets: null`; `appliedRules: [{id: 'imported-from-intervals', explanation: …}]`; every session `status: 'planned'`; local `revision` restarts at 1; `generatedAt` = import time; original `planId`/`sessionIds`/`goal` kept | Honest reconstruction: nothing fabricated (constraint 4), the audit entry states what was not carried over, and ID stability preserves the remote upsert identity. |
| Import audit | New `AuditEntry` kind `plan-imported` + `PlanRepository.saveImported(plan, audit)` (atomic, rejects an existing plan ID) + `PlanImported` event | Constraint 8: every write is versioned and audited; an import is not a `plan-generated`, so it gets its own kind. |
| Workout files v1 | Ride workouts only: all-percent steps → `.zwo`; all-absolute-watts steps → `.erg`; anything else (pace/HR targets, mixed, run) → event **without** a file, reason reported in sync status | No FTP dependency needed (percent stays percent in ZWO; absolute watts go into ERG as-is). Run-file encoding and pace/HR targets are follow-ups (see "Not yet specified"). Cadence rides along in ZWO; ERG drops it (comment in code). |
| Encoder placement | Pure functions in `integrations/domain/workout-file.ts` (string building, no I/O) | Formats are pure and testable; payloads are small (a few hundred KB worst case) and sync never runs during a ride, so no worker is needed in v1 — measure and move to a worker only if a build exceeds 50 ms. |
| Local state | `PlanSyncStore` in localStorage via `connection.local.ts` (`tmw.intervals.planSync`), keyed per athlete like `ImportStateStore` | No IndexedDB migration, no backup content, erased with the connection like the other local stores. |
| Consent | Connect-form disclosure names plan push explicitly; integrations CONTEXT invariant rewritten; AGENTS.md rule 3 wording tweak proposed but **needs owner approval** (CODEOWNERS) | A saved key already consents to "sync both ways"; naming the plan makes the new data category explicit (rule 3 disclosure spirit). |

### Marker block shape (exact)

Inside the event `description`, after the human-readable text, one fenced line block:

```
---tmw-plan---
{"v":1,"plan":{"id":"<planId>","revision":3,"goal":{"id":"<id>","name":"<name>","date":"YYYY-MM-DD","priority":"A"},"startDate":"YYYY-MM-DD","phase":"base","periodization":"linear","generatedAt":1720000000000},"session":{"id":"<sessionId>","date":"YYYY-MM-DD","workoutId":"<id>","workoutName":"<title>","sport":"ride","minutes":60,"intensity":"hard","phase":"build","estimatedTss":75}}
---end-tmw-plan---
```

- `estimatedTss` is `null` when unknown — never 0. `sport` follows the plan glossary: absent means ride.
- Parse rules (untrusted input, constraint: remote data passes an ACL): missing/ malformed fence or
  JSON → treat as "not a TMW event" (skip silently for display; count + reason for import).
  Unknown `v` → skip with reason. Validate every field; invalid day/ID → skip that event with a reason.
- Human-readable text before the fence, e.g.
  `Too Many Watts coach plan "<goal name>" — <phase> phase, <intensity> session. Synced from TMW; edits here are overwritten on the next sync.`

## Phases

Each phase is one commit on the feature branch. Run `npm run test:impacted` after each step and the
phase's verification commands before committing. Sizes are estimates for planning only.

### Phase 0: owner decision and consent wording (Size: XS)

Verified when: the repo no longer states "never push plans" as an unqualified invariant, and the
Connect form tells the athlete that the coach plan is sent to Intervals.icu.

#### Step 0.1: Record the decision and update the invariants (Size: XS)

- Acceptance criteria:
  - `integrations/CONTEXT.md`: the PlannedWorkout paragraph and the "Do not" section are reworded —
    planned workouts from Intervals.icu stay read-only **except** events carrying the
    `toomanywatts:plan:` external_id prefix, which TMW creates, updates and deletes; athlete-created
    events are never touched; plan push runs only with a saved key and never during a ride; import
    refuses when a local plan exists. Record "Owner decision 2026-12-28" with the four decisions at
    the top of this plan.
  - The Connect form (in `integrations/ui/`, find the form that already states the both-ways consent
    before the key is saved) adds one sentence: coach plans and workout files are sent to the
    Intervals.icu calendar, and edits made there are overwritten on the next sync.
  - `AGENTS.md` rule 3 wording proposal is written down in the phase commit message / PR description
    for owner approval (do **not** edit AGENTS.md itself without owner approval — CODEOWNERS).
    Proposed wording: append to the Intervals.icu consent parenthetical: "including pushing the
    coach's plan (planned workouts with workout files) to the Intervals.icu calendar".
- Verification command: `npm run test:agentic`, `npm run lint`
- Files likely touched: `src/lib/contexts/integrations/CONTEXT.md`, the Connect form component in
  `src/lib/contexts/integrations/ui/`, this plan file (progress table).
- Test seams: none (docs/UI text); agentic rule tests must stay green.
- Blocked by: none

### Phase 1: pure domain and gateway extensions (Size: M)

Verified when: marker codec, plan↔event mapping, stale detection and the ZWO/ERG encoders are pure
functions with unit tests, and the gateway can upsert and delete events against the scripted fake.

#### Step 1.1: Marker codec and plan↔event mapping (Size: M)

- Acceptance criteria:
  - New `src/lib/contexts/integrations/domain/plan-sync.ts` (pure, no I/O) with:
    - `PLAN_EXTERNAL_PREFIX = 'toomanywatts:plan:'` and `planExternalId(planId, sessionId)`.
    - `encodeMarker(plan, session): string` and `parseMarker(description: string | null): Result<PlanSyncMarker | null>`
      implementing the exact block shape above (null → `ok(null)`; malformed → `ok(null)` for
      display paths; a strict variant or flag for import that returns the reason instead).
    - `PlanSyncDto` type (what the push needs from coaching): plan id, revision, goal, startDate,
      phase, periodization, generatedAt, and sessions `{id, date, workoutId, sport, minutes,
      intensity, phase, estimatedTss, status}`.
    - `planToEvents(plan: PlanSyncDto, workoutNames: ReadonlyMap<ID, string>, today: Day)` →
      `{events: PlannedEventDraft[], skipped: string[]}`: keeps only `status === 'planned'` sessions
      dated ≥ today; maps sport `ride`→`"Ride"`, `run`→`"Run"`; `movingSeconds = minutes * 60`;
      `load = estimatedTss` (null → field omitted, never 0); `start_date_local = date + 'T00:00:00'`;
      name = workout title (a session whose workout name is missing goes to `skipped` with a reason —
      never fabricate a name); description = human text + marker block.
    - `PlannedEventDraft` type: `{externalId, day, name, type: string | null, movingSeconds: number | null, load: number | null, description, filename?: string, fileContents?: string}`.
    - `staleRemoteIds(remote: readonly {id: string; externalId: string | null}[], desired: ReadonlySet<string>)`
      → remote event ids with our prefix not in `desired` (pure; the cap of 20/run is applied by the
      use case, not here).
    - `eventsToPlanDraft(events: readonly ParsedMarkerEvent[], importedAt: number)` →
      `Result<ImportedPlanDraft>`: groups by plan id, picks the highest `(revision, generatedAt)`,
      dedupes sessions by id, rebuilds weeks (7-day microcycles from `startDate`, last may be
      shorter; `targetMinutes` = scheduled sum, `targetTss` = sum of known loads or null when any is
      null, `rampRate` 0, `appliedRules` = the `imported-from-intervals` rule), evidence missing,
      confidence low, availability `[]`, sessions `status: 'planned'`, local revision 1. Full
      reconstruction rules in the decision log above.
  - Collocated `plan-sync.test.ts` covers: round-trip encode→parse; null TSS stays null; malformed
    JSON/fence/wrong version; past and non-planned sessions excluded; stale detection ignores
    foreign external_ids; week grouping across month boundaries; two plans on the remote → highest
    revision wins.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `src/lib/contexts/integrations/domain/plan-sync.ts` (new), `plan-sync.test.ts` (new).
- Test seams: everything is pure — no fakes needed.
- Blocked by: none

#### Step 1.2: Workout file encoders (Size: M)

- Acceptance criteria:
  - New pure `src/lib/contexts/integrations/domain/workout-file.ts`:
    - `WorkoutExportDto` type: `{id, name, sport, steps: readonly ExportStep[]}` where `ExportStep =
      {minutes: number; kind: 'percent'; percent: number; cadence?: number} | {minutes: number; kind: 'power'; watts: number; cadence?: number} | {minutes: number; kind: 'pace' | 'hr'; …}`
      (mirror `workouts/domain/model.ts` `WorkoutStep`/`StepTarget` structurally; the ACL adapter does
      the mapping, this domain never imports workouts internals).
    - `encodeWorkoutFile(workout: WorkoutExportDto): Result<{filename: string; contents: string} | {skip: string}>`:
      - sport `ride` + every step percent → `.zwo` XML (`<workout_file>` with `<intervals_t>` /
        `<interval><duration>sec</duration><power>fraction</power></interval>`; cadence attribute
        when present; name escaped).
      - sport `ride` + every step absolute watts → `.erg` text (minutes/watts pairs; document the
        exact ERG dialect you target in the file header comment and verify it against the real API
        in Phase 3's verification step).
      - anything else (run, pace/HR targets, mixed kinds, zero steps) → `{skip: reason}`.
    - No FTP lookup anywhere in v1 (percent stays percent; watts stay watts).
  - Collocated `workout-file.test.ts`: ZWO output round-trips through the existing
    `parseZwo` (`src/lib/formats/zwo.ts`) to the same `{seconds, fraction}` blocks; ERG output
    parses back to the same minutes/watts pairs (write a tiny test-side parser); skip reasons for
    run/pace/mixed/empty; XML escaping of names.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `src/lib/contexts/integrations/domain/workout-file.ts` (new),
  `workout-file.test.ts` (new).
- Test seams: pure functions + the existing `parseZwo` as an independent reader.
- Blocked by: 1.1 (uses `PlannedEventDraft`'s filename/fileContents slots — actually independent;
  may run in parallel with 1.1)

#### Step 1.3: Gateway write operations (Size: M)

- Acceptance criteria:
  - `IntervalsGateway` (in `integrations/domain/ports.ts`) gains:
    - `upsertEvents(connection, events: readonly PlannedEventDraft[]): Promise<ItemResult<{created: number; updated: number}>>`
      — one `POST /athlete/{id}/events/bulk?upsert=true` with the JSON array (each event carries
      `category: 'WORKOUT'`, `external_id`, and `filename`/`file_contents` when present).
    - `deleteEvent(connection, eventId: string): Promise<ItemResult<void>>` — `DELETE /athlete/{id}/events/{eventId}`.
  - `plannedWorkouts` request `fields` gains `external_id,description`; `PlannedWorkout`
    (`integrations/domain/planned.ts`) gains `externalId: string | null` and `description: string | null`;
    `parsePlannedWorkouts` (`infrastructure/acl/intervals-json.ts`) parses them (missing → null,
    malformed rows still dropped per the ACL rule).
  - `intervals.http.ts` implements all three with the existing `request()` helper (same auth,
    timeout, failure messages; JSON body with `Content-Type: application/json` — extend the helper's
    header merge without breaking the existing GETs).
  - `scriptedIntervalsGateway` (ports.ts fake) records `upsertEvents`/`deleteEvent` calls and answers
    from new scripted fields; `memoryPlannedStore` and any other fake implementing `IntervalsGateway`
    are updated (search for every implementation — the compiler will find them).
  - HTTP tests in `infrastructure/gateways/intervals.http.test.ts`: correct path/method/body/auth
    header; key never appears in URL or error message; 401/429/500 map to the existing failure
    messages; offline → the existing offline error.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/domain/ports.ts`, `integrations/domain/planned.ts`,
  `integrations/infrastructure/acl/intervals-json.ts` (+ test),
  `integrations/infrastructure/gateways/intervals.http.ts` (+ test),
  `integrations/application/queries/planned.ts` if the DTO projection needs the new fields.
- Test seams: scripted gateway + fetch stand-in (`HttpDeps`), exactly like the existing tests.
- Blocked by: 1.1 (for `PlannedEventDraft`)

### Phase 2: cross-context reads and stores (Size: M)

Verified when: integrations can read the latest coach plan and workout structures through ports,
with ACL adapters over the owning contexts' application queries, all wired in composition.

#### Step 2.1: Coaching publishes a plan-sync query (Size: S)

- Acceptance criteria:
  - New `src/lib/contexts/coaching/application/queries/plan-sync.ts`: `readPlanForSync(plans: PlanRepository)`
    → `Promise<Result<PlanSyncDto | null>>` returning the newest plan (`getLatest()`) projected to
    the `PlanSyncDto` shape from Step 1.1 (sessions flattened from weeks, in date order). Null when
    no plan exists. The DTO type lives in `coaching/application/dto.ts` (or beside the query, matching
    local convention) and is structurally identical to the integrations-side type — the ACL adapter
    maps between them.
  - Collocated test over the in-memory `PlanRepository` fake (`coaching/domain/memory.ts`): latest
    plan wins; no plan → null; sessions flattened with sport defaulting per the glossary (absent
    sport = ride); null `estimatedTss` preserved.
- Verification command: `CTX=coaching npm run test:unit:ctx`
- Files likely touched: `coaching/application/queries/plan-sync.ts` (new + test),
  `coaching/application/dto.ts`, `coaching/REFERENCE.md` (add the query to the use-case reference list).
- Test seams: in-memory repository fake.
- Blocked by: 1.1

#### Step 2.2: Workouts publishes an export query (Size: S)

- Acceptance criteria:
  - New `src/lib/contexts/workouts/application/queries/workout-export.ts`:
    `readWorkoutExport(reader: WorkoutReader, library?: WorkoutLibrary)` →
    `async (ids: readonly ID[]): Promise<Result<readonly WorkoutExportDto[]>>`.
    Model it on `GetWorkoutProfile` (`workout-profile.ts`): local store first, `library:` IDs load
    read-only through `WorkoutLibrary`; a missing workout is an error for that ID (the caller skips
    the session with a reason — see 3.1). Steps are projected to the export DTO (minutes, kind,
    percent/watts/pace/hr, cadence) — this is the one query that intentionally exposes steps, and its
    file header comment says so.
  - Collocated test: local workout, library workout, missing ID, step projection incl. cadence and
    each target kind.
- Verification command: `CTX=workouts npm run test:unit:ctx`
- Files likely touched: `workouts/application/queries/workout-export.ts` (new + test),
  `workouts/application/dto.ts`, `workouts/CONTEXT.md` if it lists queries.
- Test seams: in-memory `WorkoutReader`/`WorkoutLibrary` fakes (see `workout-profile.test.ts`).
- Blocked by: 1.2 (for the DTO shape)

#### Step 2.3: Integrations ports, fakes, local store and ACL adapters (Size: M)

- Acceptance criteria:
  - `integrations/domain/ports.ts` gains, each with an in-memory fake beside it:
    - `PlanSource { latest(): Promise<Result<PlanSyncDto | null>> }` (+ `memoryPlanSource`).
    - `WorkoutExportSource { get(ids: readonly ID[]): Promise<Result<readonly WorkoutExportDto[]>> }`
      (+ fake). The integrations-side DTOs are declared in `integrations/domain/plan-sync.ts` /
      `workout-file.ts` — ports depend only on integrations domain types.
    - `PlanImporter { import(draft: ImportedPlanDraft): Promise<Result<{planId: ID}>> }` (+ fake
      recording calls). `ImportedPlanDraft` is declared in integrations domain (mirror of the
      coaching command input; the ACL adapter maps).
    - `PlanSyncStore { read(): Result<PlanSyncState | null>; write(state: PlanSyncState): Result<void> }`
      with `PlanSyncState = {athleteId, planId, revision, syncedAt, remoteIds: Readonly<Record<sessionId, remoteEventId>>}`
      (+ `memoryPlanSyncStore`).
  - `integrations/infrastructure/repositories/connection.local.ts` gains `localPlanSyncStore()`
    (localStorage key `tmw.intervals.planSync`, one state per athlete like `localImportState`;
    cleared on Disconnect/Erase exactly like the other `tmw.intervals.*` keys — find and follow the
    existing clear paths).
  - New ACL adapters (copy the style of `infrastructure/acl/analysis-morning.ts`):
    - `infrastructure/acl/coaching-plan-source.ts` — wraps a `readPlanForSync` closure.
    - `infrastructure/acl/workout-export-source.ts` — wraps a `readWorkoutExport` closure, maps
      workouts DTO → integrations DTO.
    - `infrastructure/acl/coaching-plan-importer.ts` — wraps the coaching `ImportPlan` command
      closure (created in Phase 4; create the adapter skeleton now or in 4.3 — your choice, keep the
      port in this step either way).
  - `src/lib/composition/integrations.ts` wires the new deps into `mod.integrations({...})` with
    lazy `import()`s added to the existing `Promise.all` (follow the existing pattern; coaching and
    workouts app access goes through the same `application()`-style closures used for analysis —
    check `src/lib/composition/application.ts` and `coaching.ts` for how the coaching app is exposed;
    if it is not exposed there yet, expose the two needed closures with minimal surface).
  - `integrations/module.ts` `IntegrationsDeps` gains the new ports.
- Verification command: `CTX=integrations npm run test:unit:ctx`, `npm run lint` (type-check finds
  every implementation of the widened interfaces)
- Files likely touched: `integrations/domain/ports.ts`, `integrations/infrastructure/repositories/connection.local.ts`
  (+ test), `integrations/infrastructure/acl/coaching-plan-source.ts` (new),
  `integrations/infrastructure/acl/workout-export-source.ts` (new),
  `integrations/infrastructure/acl/coaching-plan-importer.ts` (new), `integrations/module.ts`,
  `src/lib/composition/integrations.ts`, possibly `src/lib/composition/application.ts` /
  `coaching.ts` (minimal exposure of the two closures).
- Test seams: memory fakes; ACL adapter tests over scripted closures; localStorage adapter test like
  `connection.local.test.ts`.
- Blocked by: 2.1, 2.2

### Phase 3: push use case and background wiring (Size: M)

Verified when: with a saved key and a plan, a sync run upserts the plan's future sessions as WORKOUT
events (with workout files where encodable), deletes stale marked events, skips when the revision is
unchanged, sends nothing during a ride, and reports failures in SyncStatus.

#### Step 3.1: `SyncPlanToIntervals` use case (Size: M)

- Acceptance criteria:
  - New `src/lib/contexts/integrations/application/use-cases/SyncPlanToIntervals.ts`:
    - Refuses during a ride (`err('Intervals.icu waits until the ride ends.')`, same wording as
      `RefreshPlannedWorkouts`); without a connection → `err('Connect Intervals.icu in Settings first.')`.
    - No local plan → `ok(null)` (nothing to push is not an error).
    - Reads `PlanSyncStore`; if `athleteId`+`planId`+`revision` match the stored state and not
      forced → `ok(null)` (already synced).
    - Loads workout exports for the plan's workout IDs; sessions whose workout is missing or
      unencodable still push their event, with the file skipped and the reason collected
      (`encodeWorkoutFile`'s `skip`); sessions whose workout row is missing entirely go to `skipped`
      with a reason (no fabricated name).
    - Builds events via `planToEvents` + `encodeWorkoutFile`, upserts via `gateway.upsertEvents`.
    - Lists remote events in the sync window (constants `PLAN_SYNC_DAYS_BACK = 31`,
      `PLAN_SYNC_DAYS_AHEAD = 370` in `domain/plan-sync.ts`; one GET, category WORKOUT, fields incl.
      `external_id`), computes `staleRemoteIds` against the desired external_id set, deletes up to 20
      per run via `gateway.deleteEvent` (remainder waits for the next run; note it in the outcome).
    - Writes `PlanSyncStore` `{athleteId, planId, revision, syncedAt, remoteIds}` only after the
      upsert succeeded (deletes may be incomplete — record what was deleted).
    - Emits `IntervalsPlanSynced` `{pushed, deleted, skipped: readonly string[]}` (extend
      `integrations/domain/events.ts` `EventMap`; register in `module.ts` per repo rule 4).
    - Any server-scope failure → `err` with the gateway's message (the sync run reports it; never
      shown as success). Per-event delete failures are collected into the outcome, not silent.
  - Collocated test with `scriptedIntervalsGateway` + memory fakes + fixed clock: happy path
    (upsert payload contents incl. marker JSON and filename/file_contents for a percent-based ride
    workout); unchanged revision → no gateway calls; forced → calls; ride → refusal; no connection →
    refusal; no plan → `ok(null)`; stale remote event deleted, foreign event untouched; delete cap;
    upsert failure → error and **no** store write; null TSS → field omitted from the payload.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/application/use-cases/SyncPlanToIntervals.ts` (new + test),
  `integrations/domain/events.ts`, `integrations/domain/plan-sync.ts` (window constants).
- Test seams: scripted gateway records every call; memory stores.
- Blocked by: 2.3

#### Step 3.2: Wire into `SyncIntervals` and the module (Size: S)

- Acceptance criteria:
  - `SyncIntervals.ts` `SyncOperations` gains `syncPlan: () => Promise<Result<...>>`, run after
    `importHistory` and before `refreshPlanned` (decision log). A server-scope failure ends the run
    like the other ops; the ride check between ops already exists.
  - `SyncOutcome` (`integrations/domain/sync.ts`) gains `planPushed: number` and `planDeleted: number`
    (0 when no plan / nothing to do) so Settings can show it; `SyncStatus` unchanged otherwise.
  - `integrations/module.ts` composes `syncPlan` and passes it into `SyncIntervals(deps, {...})`;
    the returned app exposes `syncPlan` (for the manual button) next to `sync`.
  - Update `SyncIntervals.test.ts` for the new op order and outcome fields.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/application/use-cases/SyncIntervals.ts` (+ test),
  `integrations/domain/sync.ts`, `integrations/module.ts`, `src/lib/composition/integrations.ts`
  (only if the manual trigger needs a new entry point — the existing `startIntervalsSync(force)`
  already covers "sync now").
- Test seams: existing sync tests with a scripted `syncPlan` op.
- Blocked by: 3.1

#### Step 3.3: Real-API verification gate (Size: XS, owner + implementer together)

- Acceptance criteria (before merging Phase 3 to main):
  - Against a real Intervals.icu account (owner supplies a test key; the implementer must never
    commit it): confirm `POST /events/bulk?upsert=true` upserts by `external_id` with a personal
    API key; confirm the workout-file field name (`file_contents` vs `file_contents_base64`) and that
    a generated `.zwo` from Step 1.2 renders as a structured workout on the Intervals calendar;
    confirm `GET /events` `fields` accepts `external_id,description`; confirm `DELETE /events/{id}`
    response shape.
  - Any deviation found → fix the gateway/encoder in a follow-up step on this branch before merge;
    record what was verified in the phase commit message.
- Verification command: manual + `CTX=integrations npm run test:unit:ctx` re-run after any fix
- Files likely touched: gateway/encoder fixes only.
- Test seams: none (live verification).
- Blocked by: 3.2

### Phase 4: import on a new instance (Size: L)

Verified when: a fresh instance with only an API key can import the plan from the Intervals.icu
calendar into `coaching.plan` with a `plan-imported` audit entry, and refuses when a local plan exists.

#### Step 4.1: Coaching `ImportPlan` command (Size: M)

- Acceptance criteria:
  - `coaching/domain/model.ts`: `AuditEntry` union gains `PlanImportedAuditEntry`
    (`kind: 'plan-imported'`, plus base fields and `source: 'intervals.icu'`, `remoteRevision: number`).
  - `coaching/domain/ports.ts` `PlanRepository` gains `saveImported(plan: Plan, audit: PlanImportedAuditEntry): Promise<Result<void>>`
    — atomic plan + audit, rejects an existing plan ID (same contract style as `saveGenerated`).
  - Implementations: `persistence/infrastructure/repositories/plan.idb.ts` and the memory fake in
    `coaching/domain/memory.ts`, both with tests (fake-IndexedDB for the idb one, like
    `plan.idb.test.ts`).
  - New `src/lib/contexts/coaching/application/use-cases/ImportPlan.ts`:
    `ImportPlan(deps: {plans: PlanRepository; clock: Clock; bus: EventBus})` →
    `async (draft: ImportedPlanDraft): Promise<Result<{planId: ID}>>`.
    Rebuilds the `Plan` exactly per the decision-log reconstruction rules (weeks re-derived,
    targets = scheduled sums, evidence missing, confidence low, availability `[]`, sessions
    `planned`, local revision 1, original IDs kept, `appliedRules` = `imported-from-intervals` with
    an explanation naming the import day and that targets/evidence/availability were not carried
    over), saves via `saveImported` with the audit entry, emits `PlanImported` (extend
    `coaching/domain/events.ts` `EventMap`).
  - `docs/coach-evidence.md` gains a row for rule id `imported-from-intervals` (label: product
    choice or record — pick the honest one and cite this plan) **in the same commit**, or
    `tests/agentic/coach-evidence.test.ts` fails.
  - Refusal when a plan already exists is enforced here too (defense in depth): `getLatest()`
    non-null → `err('A coaching plan already exists on this device. Reset it before importing.')`.
  - Collocated tests: happy path reconstruction (week grouping, null TSS handling, ID stability),
    existing-plan refusal, duplicate save rejection, audit entry contents, event emitted.
- Verification command: `CTX=coaching npm run test:unit:ctx`, `npm run test:agentic`
- Files likely touched: `coaching/domain/model.ts`, `coaching/domain/ports.ts`,
  `coaching/domain/memory.ts`, `coaching/domain/events.ts`,
  `coaching/application/use-cases/ImportPlan.ts` (new + test), `coaching/application/dto.ts`
  (`ImportedPlanDraft` input type), `persistence/infrastructure/repositories/plan.idb.ts` (+ test),
  `docs/coach-evidence.md`, `coaching/REFERENCE.md`, `coaching/CONTEXT.md` (glossary: imported plan).
- Test seams: memory repository; idb repository over fake IndexedDB.
- Blocked by: 2.1 (DTO shapes align)

#### Step 4.2: `ImportPlanFromIntervals` use case (Size: M)

- Acceptance criteria:
  - New `src/lib/contexts/integrations/application/use-cases/ImportPlanFromIntervals.ts`:
    - Ride → refusal; no connection → refusal (same wordings as 3.1).
    - Local plan exists (via `PlanSource.latest()`) → `err` pointing at the reset flow (the coaching
      command also refuses; this one gives the UI a pre-check so the button can be disabled with an
      explanation).
    - `GET` remote WORKOUT events, window today-7…today+370 (reuse the Step 3.1 constants), fields
      incl. `external_id,description`; parse markers with the strict parse (malformed marked events
      are counted with reasons, not silently dropped); no marked events →
      `err('No Too Many Watts plan was found on the Intervals.icu calendar.')`.
    - Builds the draft via `eventsToPlanDraft`, calls `PlanImporter.import(draft)`, emits
      `IntervalsPlanImported` `{planId, sessions}` (EventMap), returns the outcome.
    - After a successful import, write `PlanSyncStore` for the imported `(athleteId, planId,
      remoteRevision)` so the first background push after import does not immediately re-upsert
      everything — unless the local revision differs, which it does (local revision restarts at 1):
      simplest correct behaviour is to **not** write the store and let the first sync re-upsert
      (idempotent by external_id). Pick the simple option and comment why.
  - Collocated tests: happy path; no connection; ride; existing local plan; no marked events;
    malformed marker reasons; multiple plans → highest revision; importer failure propagates.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/application/use-cases/ImportPlanFromIntervals.ts` (new + test),
  `integrations/domain/events.ts`, `integrations/module.ts` (expose `importPlan`).
- Test seams: scripted gateway + memory `PlanSource`/`PlanImporter`.
- Blocked by: 4.1, 2.3

#### Step 4.3: Composition wiring for import (Size: XS)

- Acceptance criteria:
  - `src/lib/composition/integrations.ts` wires `PlanImporter` through the
    `coaching-plan-importer.ts` ACL adapter with a closure over the coaching app's `ImportPlan`
    (expose it from `src/lib/composition/coaching.ts` / `application.ts` with minimal surface, the
    same way the analysis commands are exposed).
  - `integrations/module.ts` constructs `importPlan` and exposes it on the app object.
- Verification command: `npm run lint`, `CTX=integrations npm run test:unit:ctx`,
  `CTX=coaching npm run test:unit:ctx`
- Files likely touched: `src/lib/composition/integrations.ts`, `src/lib/composition/coaching.ts` /
  `application.ts` (minimal), `integrations/module.ts`.
- Test seams: composition tests (`src/lib/composition*.test.ts`) if they enumerate the app surface.
- Blocked by: 4.2

### Phase 5: UI and end-to-end flows (Size: M)

Verified when: Settings shows plan-sync status with a manual sync and an import button, the Calendar
no longer double-shows the athlete's own synced events, and the mocked-browser e2e proves push,
import-on-fresh-instance, and stale delete. Read `docs/DESIGN.md` first and do its PR self-check.

#### Step 5.1: Settings panel (Size: S)

- Acceptance criteria:
  - `integrations/ui/IntervalsSettings.svelte` (or wherever the sync status and buttons live today)
    gains a "Coach plan" block: last synced plan revision + time (from `PlanSyncStore` via a small
    query beside `readPlannedWorkouts`), pushed/deleted counts from the last `SyncOutcome`, last
    error (already surfaced via SyncStatus), a **Sync plan now** button (calls the forced sync —
    check how the existing refresh/sync buttons trigger `startIntervalsSync(true)` and reuse that
    path), and an **Import plan from Intervals.icu** button that is disabled with an explanation
    when a local plan exists.
  - All new strings follow the app's minimal-UI-text style; ≥16 px targets, keyboard focus, AA
    contrast, reduced motion (DESIGN.md self-check).
- Verification command: `npm run lint`, `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/ui/IntervalsSettings.svelte`,
  `integrations/application/queries/planned.ts` or a new small query for the plan-sync status,
  the page that embeds the settings panel (find it via the existing import of
  `IntervalsSettings.svelte`).
- Test seams: query tests over memory stores; UI verified in e2e (5.3).
- Blocked by: 3.2, 4.3

#### Step 5.2: Calendar de-duplication (Size: XS)

- Acceptance criteria:
  - The read-only Intervals planned-workout display (`ui/IntervalsCalendarBar.svelte` +
    `application/queries/planned.ts`) filters out rows whose `externalId` starts with
    `toomanywatts:plan:` (they are the coach's own sessions, already drawn by the coaching
    calendar). Other planned workouts still show exactly as today.
  - `integrations/CONTEXT.md` PlannedWorkout paragraph updated to state the filter.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `integrations/application/queries/planned.ts` (+ test),
  `integrations/ui/IntervalsCalendarBar.svelte`, `integrations/CONTEXT.md`.
- Test seams: query test with a mixed remote list.
- Blocked by: 1.3

#### Step 5.3: E2E flows (Size: M)

- Acceptance criteria (extend `e2e/integrations.spec.ts`; reuse `fakeIntervals` and `seed`):
  - `fakeIntervals` learns `POST /api/v1/athlete/i77/events/bulk` (record body, answer
    created/updated counts), `DELETE /api/v1/athlete/i77/events/{id}` (record), and its
    `GET .../events` answer gains `external_id`/`description` support. Extend the CORS allow-methods
    header for DELETE.
  - **Push flow:** seed a plan row into `coaching.plan` (with one future ride session referencing a
    real library workout ID and one past session), connect with the test key, trigger a forced sync,
    assert the bulk request body contains exactly the future session with the
    `toomanywatts:plan:` external_id, the marker JSON in `description`, and `filename`/
    `file_contents` for the ride workout; assert a second forced sync with an unchanged revision
    sends no bulk request; assert the past session is absent.
  - **Stale delete flow:** the fake remote holds a marked event whose session is not in the seeded
    plan → assert a DELETE request for it; a foreign event (no prefix) → no DELETE.
  - **Import flow (new instance):** fresh page context with no plan, fake `GET /events` returns
    marked events (reuse the marker builder from the unit tests — export it or inline a fixture),
    press Import → assert `coaching.plan` now holds the reconstructed plan (sessions, statuses
    `planned`) and `coaching.audit` holds a `plan-imported` entry; press Import again → refused
    message shown.
  - **Ride hold:** with the simulator ride running (existing `startRide`/`useSimulator` helpers),
    a forced sync sends no event requests.
  - Add a row to `e2e/impact.json` for any new/changed page code per repo rule 7.
- Verification command: `npx playwright test e2e/integrations.spec.ts` via
  `npm run test:impacted -- --no-e2e` off, or the repo's one-at-a-time wrapper
  (`node scripts/one-at-a-time.mjs playwright test e2e/integrations.spec.ts`) — use the npm scripts,
  never bare npx, and give it a long timeout (the tests lock is shared).
- Files likely touched: `e2e/integrations.spec.ts`, `e2e/impact.json`.
- Test seams: the mocked origin; no real network.
- Blocked by: 5.1, 5.2

### Phase 6: docs wrap-up (Size: S)

#### Step 6.1: Context docs and plan archive (Size: S)

- Acceptance criteria:
  - `integrations/CONTEXT.md`: use-case list gains `SyncPlanToIntervals` and `ImportPlanFromIntervals`;
    ports list gains the new ports; events list gains `IntervalsPlanSynced`/`IntervalsPlanImported`;
    the SyncIntervals paragraph names the new op order; the glossary gains `PlanSyncState` and the
    external_id scheme for plan events.
  - `coaching/CONTEXT.md` + `REFERENCE.md`: `ImportPlan` and `readPlanForSync` listed; glossary note
    that an imported plan carries missing evidence and low confidence by construction.
  - `workouts/CONTEXT.md` (if it enumerates queries): `readWorkoutExport` listed with its
    steps-exposing exception noted.
  - `docs/coach-explained.html` only if it enumerates plan origins — check, don't guess.
  - Move this plan to `plans/archive/intervals-plan-sync.md` and append the execution record
    (phases, commits, deviations, verification totals), following `coach-automation.md`'s format.
- Verification command: `npm run check` (full gate before the phase merge)
- Files likely touched: the four CONTEXT/REFERENCE files, `docs/coach-evidence.md` (already in 4.1),
  this plan file.
- Blocked by: all previous phases

## Always / Never

- Always: Result over exceptions; in-memory fake per port; null stays null (TSS, names, FTP); key
  only to `https://intervals.icu`, never in URLs/logs/errors/backups; ride-in-progress check before
  every network step; audit entry atomic with every plan write; impacted tests per step, full
  `npm run check` per phase merge; one commit per phase.
- Never: touch remote events without the `toomanywatts:plan:` prefix (update or delete); push during
  a ride or without a saved key; fabricate workout names, targets or weekly targets on import;
  overwrite an existing local plan on import; add an IndexedDB migration for this feature; edit
  AGENTS.md without owner approval; lower coverage floors; retry failures silently; push without the
  owner asking (repo rule 9 — `npm run land` only on request).

## Not yet specified (verify or decide during implementation)

1. **Real-API behaviour** (Step 3.3 is the gate): upsert-by-`external_id` with a personal key;
   `file_contents` vs `file_contents_base64`; `fields` support for `external_id,description` on
   `GET /events`; DELETE response shape; maximum bulk payload size (a full season of events with
   files may need chunking — if the real API rejects large bulks, chunk by week and record it here).
2. **Athlete edits on Intervals.icu**: if the athlete edits a marked event there, the next sync
   overwrites it (local plan wins — owner decision 3 implies this). If Intervals preserves
   `external_id` but the athlete deletes the event, the next sync recreates it. Confirm this is
   acceptable to the owner at Step 3.3 demo time.
3. **Run-sport workout files** and pace/HR-target encoding: deferred — v1 pushes run events without
   files (reason reported). Needs research into what Intervals accepts for running workouts.
4. **Past-session history round-trip**: completed/missed statuses and session reviews are NOT
   carried through Intervals; a new instance re-imports activity history via the existing
   `ImportHistory`, and re-matching to imported sessions is out of scope for this plan.
5. **Multiple plans on the remote**: import picks the highest `(revision, generatedAt)` and reports
   the others as skipped; a picker UI is a follow-up if the owner wants it.
6. **ERG dialect**: the exact ERG/MRC text dialect Intervals accepts for absolute-watts ride
   workouts must be confirmed at Step 3.3; if it rejects the generated file, fall back to ZWO-only
   (percent steps) and skip absolute-target files with a reason.

## Progress

| Step | Status |
| --- | --- |
| 0.1 | done (e3a4d70b) |
| 1.1 | done (a97df9b2) |
| 1.2 | done (a97df9b2) |
| 1.3 | done (a97df9b2) |
| 2.1 | done (5ae6fd79) |
| 2.2 | done (5ae6fd79) |
| 2.3 | done (5ae6fd79) |
| 3.1 | done (4a66f105) |
| 3.2 | done (4a66f105) |
| 3.3 | open: needs the owner's Intervals.icu test key |
| 4.1 | done (8361a12e) |
| 4.2 | done (8361a12e) |
| 4.3 | done (8361a12e) |
| 5.1 | done (bf8c2487) |
| 5.2 | done (bf8c2487) |
| 5.3 | done (bf8c2487) |
| 6.1 | done (this commit) |

## Definition of done

- [ ] All phase acceptance criteria met; progress table filled with commit hashes.
- [ ] `npm run check` green on the final phase; `npm run test:impacted` green per step.
- [ ] Step 3.3 real-API verification recorded (or explicitly waived by the owner).
- [ ] e2e push / stale-delete / import / ride-hold flows green against the mocked origin.
- [ ] `integrations/CONTEXT.md`, `coaching/CONTEXT.md`, REFERENCE files and `docs/coach-evidence.md`
    updated; AGENTS.md wording decided by the owner.
- [ ] Plan moved to `plans/archive/` with the execution record.
- [ ] Nothing pushed without the owner asking (`npm run land` only on request).

## Execution record

Every phase was committed on branch `plan_integration_interval`; nothing was pushed.

| Phase | Commit | What shipped |
| --- | --- | --- |
| 0.1 | e3a4d70b | Owner decision recorded; the never-push invariant removed from integrations/CONTEXT.md; Connect disclosure names the plan, workout files and overwritten edits |
| 1 | a97df9b2 | `domain/plan-sync.ts` (prefix, marker codec, plan↔event mapping, stale detection, flat import draft), `domain/workout-file.ts` (ZWO/ERG encoders), gateway `upsertEvents`/`deleteEvent`, `plannedWorkouts` reads `external_id`+`description` |
| 2 | 5ae6fd79 | Coaching `readPlanForSync` + serialized `ImportPlan` exposure, Workouts `readWorkoutExport`, the four ports with fakes, localStorage `PlanSyncStore`, three ACL adapters, composition wiring |
| 3 | 4a66f105 | `SyncPlanToIntervals` (bulk upsert with files, capped stale deletes, store written only when clean) wired into `SyncIntervals` after the history import; outcome carries `planPushed`/`planDeleted` |
| 4 | 8361a12e | Coaching `ImportPlan` + `saveImported` + `plan-imported` audit kind (backup codec and coach-evidence row included), integrations `ImportPlanFromIntervals`, app exposes `importPlan` |
| 5 | bf8c2487 | Settings panel (plan status, Sync plan now, Import plan with local-plan refusal), calendar de-dup of own events, in-flight guard on pushes, stateful e2e fake + push/import flows |
| 6 | this commit | CONTEXT/REFERENCE/doc updates and this archive |

### Deviations from the plan

1. **ZWO shape**: written in the standard Zwift attribute shape (`<workout><SteadyState
   Duration="…" Power="…"/>`), which the repo's own `parseZwo`/`zwoToSwf` read; the plan's
   `<workbook><intervals_t>` sketch is rejected by those readers. The round-trip test through
   `parseZwo` passes. Cadence is omitted in both formats.
2. **upsertEvents answers status-only** (`ItemResult<void>`) instead of created/updated counts; the
   counts are not needed and the reply shape is verified at step 3.3 anyway.
3. **Week reconstruction lives in coaching's ImportPlan**; the codec's `eventsToPlanDraft` returns a
   flat draft (corrected during implementation so coaching owns `PlanWeek` semantics).
4. **PlanSyncState** is `{athleteId, planId, revision, syncedAt}` — no remoteIds map; deletes work
   from the remote listing by external ID. Use-case deps are named `planSource`/`workoutExport`/
   `planSync` to match `IntegrationsDeps`.
5. **Import ownership by marker, not prefix**: `ImportPlanFromIntervals` scans descriptions for
   readable marker blocks; damaged marked events and older plans are reported in the outcome's
   `skipped` list, never silently dropped.
6. **In-flight guard** on `SyncPlanToIntervals` (concurrent calls share one run), added after the
   e2e run exposed a manual-push/background-push race that double-deleted a stale event.
7. **No ride-hold e2e** was added; ride refusal is covered by unit tests, and the existing sync e2e
   already covers ride holds for the whole background run.
8. The **ERG dialect remains UNVERIFIED** against the real Intervals.icu API (marked in the encoder
   and in "Not yet specified" #6); run-sport workout files are still deferred.

### Verification

- Per phase: `npm run lint` (svelte-check 0 errors, eslint clean), `npm run test:agentic` (100
  passed), `npm run test:impacted -- --no-e2e` green.
- Context unit suites: integrations 206 passed, coaching 719 passed + 1 skipped, workouts 204
  passed, persistence 140 passed.
- `e2e/integrations.spec.ts`: **9 passed**, including the new push flow (event payload with marker
  and ZWO file, null load omitted, only stale marked events deleted) and the fresh-instance import
  flow (plan and `plan-imported` audit stored, second import refused).
- Full `npm run check` passed on 2026-12-28: lint clean, all 548 unit test files green
  (3 skipped), agentic 100 passed, production and PWA builds green.

### Open

- Step 3.3 real-API verification against the owner's Intervals.icu test account is **done**; its
  findings — including why the marker design was replaced by the manifest, see the addendum below —
  are recorded there. The ERG dialect for run workouts remains unverified. Nothing was pushed;
  `npm run land` is only for when the owner asks.

---

## Addendum 2026-12-28: manifest redesign (Option A, owner-approved)

Real-API verification (step 3.3) showed the per-session description-marker design cannot work:

1. Attaching a workout file (`filename` + `file_contents`) makes Intervals overwrite the event
   `description` with workout-generated text (e.g. `- 1m 75%`), destroying the marker block.
2. Any description update without the file (bulk upsert by `external_id` or `PUT /events/{id}`)
   wipes `workout_doc.steps` (full-replace semantics); `POST /events/{id}` returns HTTP 405. So a
   custom description and a workout file cannot coexist on one event.

Owner decision (Option A): one **manifest NOTE-category event per plan** holds the full plan JSON in
its description; session events keep their stable external IDs and workout files; import reads only
the manifests. Verified against the real API: NOTE events are accepted and excluded from
`category=WORKOUT` queries but returned by a `category=NOTE` query; a 20 000-char description
persists, so a full plan fits; bulk upsert by `external_id` works with a personal key.

Implementation rework on top of `25e22e8d`:

- `domain/plan-sync.ts`: the old fence codec (`encodeMarker`/`parseMarker`/`eventsToPlanDraft` and
  the fence constants) removed; new `planManifestExternalId`/`isManifestExternalId`,
  `encodeManifestPayload` (deterministic one-line JSON, `v: 1`, null load stays `null`),
  strict field-by-field `parseManifestPayload`, `newestManifest` (highest revision, then
  `generatedAt`), `manifestToPlanDraft` (dedupe by id, first keeps; sort by day then id; every
  session 'planned'). `planToEvents` returns `{events, skipped, sessions}`; session descriptions
  are human lines only.
- `SyncPlanToIntervals`: appends the manifest draft to the same bulk upsert — only when at least
  one session is pushable; with no pushable session no manifest is pushed and the stale delete
  removes the previous one. The stale listing reads **both** categories so stale manifests of
  removed plans are deleted too. The outcome's `pushed` count includes the manifest.
- `ImportPlanFromIntervals`: reads only `category=NOTE`, parses manifests whose external ID is
  TMW's manifest ID, imports the newest, and reports damaged manifests and other plans in
  `skipped`.
- Gateway: `plannedWorkouts` takes an optional `category` (default WORKOUT); `upsertEvents` maps
  `draft.category ?? 'WORKOUT'`. The scripted fake answers NOTE reads from `plannedNotes`.
- Tests rewritten for the manifest codec and both use cases; the e2e fake filters `/events` by
  category and the push/import flows use a manifest event.

Verification of the rework: `npm run lint` clean (svelte-check 0 errors, eslint clean),
`npm run test:agentic` 100 passed, context unit suites green (integrations 39 files / 211 tests,
coaching, workouts and persistence unchanged and green), `e2e/integrations.spec.ts` **9 passed**,
including the push flow (bulk body with the session WORKOUT event + ZWO file **and** the NOTE
manifest, null load omitted, only the stale event deleted) and the fresh-instance import flow
(manifest NOTE event → plan and `plan-imported` audit stored, second import refused).

---

## Review fixes 2026-12-28 (owner-approved recommendations)

A full implementation review (three independent read-only reviewers plus a main-agent pass) found
design-level issues; the owner approved all four recommendations. Implemented:

1. **Import never re-pushes until the plan changes.** `ImportPlanFromIntervals` now writes
   `PlanSyncState` for the imported revision (the importer answers `{planId, revision}`), so the
   unchanged-revision skip stops the next background sync from rewriting or wiping the remote copy
   a fresh instance just imported. A marker-write failure is reported in `skipped`, not fatal.
2. **Local read failures never delete remote data.** `planToEvents` returns `deferred` external IDs
   for sessions that passed every filter but whose workout title is unknown locally. The push keeps
   them desired (no stale delete), does not rewrite the manifest without them, and does not write
   the store, so a healed read is retried on the next run.
3. **Reset cleans the calendar.** With no local plan but a marker for the account, the sync deletes
   every marked event (desired set empty, capped per run) and clears the marker once clean; the
   reset dialog warns that Intervals.icu calendar events are deleted on the next sync too.
4. **Import window and newest-wins fixed.** Import reads NOTE manifests from today-370
   (`PLAN_MANIFEST_DAYS_BACK`) because the manifest dates from its last push; `newestManifest` ranks
   by `generatedAt` first (revision counters are per-plan and never compare across plans), revision
   breaking exact ties.

Verified: integrations 218 tests, coaching 719, workouts 204, persistence 140, lint clean,
agentic 100 passed, impacted tests green, `e2e/integrations.spec.ts` 9 passed (the import flow now
also asserts no bulk push happens after an import).

---

## Addendum 2026-12-28: reset deletion fix (PR #59)

Owner report: the plan did not always get deleted on Intervals.icu when resetting the coach.
Root cause: remote deletion lists events in a window that slid with today (31 days back), so the
manifest (dated at its last push) and aged session events were never listed; the marker was then
cleared and no later sync retried them. Second cause: nothing listened to `PlanReset`, and the
next sync no-opped inside the one-hour window or shared the in-flight run.

Fix (owner approved both recommendations):

1. `PlanSyncState` records the written event days (`oldestDay`/`newestDay`, optional so older
   markers still read); every delete listing reaches them via `planDeleteWindow`, never narrower
   than the standard window. Legacy markers fall back to their last push day plus the 370-day
   manifest window; imports record the listed range; the localStorage parser drops a damaged
   optional day instead of voiding the marker, which would skip the cleanup.
2. Composition answers `PlanReset` by joining any in-flight run and then forcing a fresh sync, so
   the cleanup sees the reset; ride/offline/no-key guards unchanged, and the existing
   idle/online/15-min triggers retry a skipped run. Reset dialog wording updated to match.

Verified: full unit suite with coverage exits 0 (integrations stays at 100% lines), lint and
build clean, 114 agentic tests, integrations e2e 12/12 including a new flow that resets the coach
and sees both marked events deleted on the fake Intervals.icu without pressing any sync button,
coaching reset e2e green.

Known limit: events orphaned by the old bug (marker already cleared while they remained) are
tracked by no marker, so no sync can find them; the owner checks the calendar once by hand after
the merge. Everything pushed from now on is covered by the recorded day range.

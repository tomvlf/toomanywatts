# Code review 2026-12-22: findings and resolutions

Ticket: none. Fix steps are not tracked in `TODO.md`; this document is the record.
Status: **resolved** on branch `fix/code-review-2026-12-22` (12 commits on top of the reviewed
`main` @ `86ae9fc`; local only, not pushed). See [Resolutions](#resolutions).

Reviewed on `main` @ `86ae9fc` on 2026-12-22. This follows the
[2026-12-18 review](../archive/code-review-2026-12-18.md). Findings that review lists are not
repeated here; its fixes were checked and hold (see "Carried over and re-checked").

## Baseline

- `npm run lint`: svelte-check **0 errors, 0 warnings** across the workspace; ESLint clean.
- `npx vitest run src tests/agentic`: **390 files and 2,224 tests passed, 2 skipped**.
- Rules that came back clean this round: no `@ts-ignore`, no `eslint-disable` except two
  documented ones, no `any` in `src/`, no `{@html}`/`innerHTML`/`eval`, no `Date.now()` or
  `new Date()` in any `domain` or `application` file, no telemetry, and every `publish`ed event
  name exists in an `EventMap`.

Severities: **P1** data loss or a broken production feature, **P2** wrong behaviour or a broken
AGENTS.md rule, **P3** hardening, performance or cleanup.

Two P1s were reproduced with a throwaway probe (`zod` against the real row shapes) before being
written down; both are marked **proven**. Everything else was traced through the code by reading
it end to end, and is marked **read** where it was not executed.

## Findings

| ID   | P   | Context              | Title                                                                      |
| ---- | --- | -------------------- | -------------------------------------------------------------------------- |
| BK1  | P1  | persistence          | A backup taken after any outdoor track or route cannot be restored         |
| BK2  | P1  | persistence          | A backup containing any goal-warnings audit entry cannot be restored       |
| RID1 | P1  | outdoor, riding      | An outdoor ride that never received a GPS fix cannot be saved at all       |
| CO1  | P2  | coaching             | Demonstrated capacity is taken from whichever sport sorts first            |
| CO2  | P2  | coaching             | Adaptation drops a session completed earlier the same day                  |
| CO3  | P2  | coaching             | Guardrail windows are UTC days while goal plans store local days           |
| CO4  | P2  | coaching             | Today's session is decided on the UTC day, so it can be the wrong day      |
| CO5  | P2  | coaching             | Changing a goal plan keeps the previous template's per-day sport           |
| CO6  | P2  | coaching             | A stale preview lets the athlete save an unassessed plan                   |
| CO7  | P2  | coaching             | `AdaptGoalPlan` has no `Result` boundary and its domain throws             |
| PRV1 | P2  | app-shell            | The privacy notice says AI requests are disabled and names two origins     |
| TR1  | P2  | riding               | A workout ride never shows that the trainer refused or stopped answering   |
| TR2  | P2  | riding               | The ERG-off hand-off is sent once; a refusal leaves the trainer in ERG     |
| IM1  | P2  | integrations         | A manual and a background history import share one import session          |
| OU1  | P2  | outdoor              | A failed track batch is re-buffered forever, so recording stalls           |
| AN1  | P2  | analysis             | The heatmap band budget is charged on simplified points, not emitted ones  |
| UI1  | P2  | app-shell            | There is no `+error.svelte`, so an offline route miss shows a bare error   |
| AI1  | P2  | ai-chat, coaching    | The AI's `create_plan` write records no source, model or tool call         |
| DV1  | P3  | devices              | A protocol stuck in `reconnecting` is a dead end, and refused picks leak   |
| RID2 | P3  | riding               | `follow()` silently drops a workout controller, unlike its siblings        |
| CO8  | P3  | coaching             | Every `/coach` visit appends another identical goal-warnings audit         |
| CO9  | P3  | coaching             | An unknown high-zone total is reported as a measured zero                  |
| CO10 | P3  | coaching             | Every week and session of a goal plan is labelled `base`                   |
| CO11 | P3  | coaching             | `determineStatus` has identical branches and two unreachable statuses      |
| UI2  | P3  | app-shell            | `MapPane` never destroys its Leaflet map                                   |
| UI3  | P3  | app-shell            | The runtime asset cache is never pruned                                    |
| UI4  | P3  | app-shell            | Coach swallows a failed re-read while it shows the empty state             |
| UI5  | P3  | app-shell            | The HR field's only validation makes Start silently do nothing             |
| UI6  | P3  | app-shell            | Three fake radio groups have no arrow-key handling                         |
| DB1  | P3  | persistence          | Two migrations declare `version = 9`, and nothing enforces uniqueness      |
| DB2  | P3  | persistence          | An export embeds every retained snapshot and can exceed its own cap        |
| DB3  | P3  | persistence          | Snapshot retention deserializes every retained snapshot's bytes            |
| DB4  | P3  | persistence          | `looksLikeSecret` is dead code whose contract says it guards exports       |
| AN2  | P3  | analysis             | A `postMessage` throw wedges the kept-worker queue permanently             |
| AN3  | P3  | analysis             | A heatmap tile request never answers after the worker dies                 |
| AN4  | P3  | formats              | Nested `.gz` names recurse without a depth cap (withdrawn — does not hold) |
| WO1  | P3  | workouts             | The catalog reports every library failure as "Offline"                     |
| WO2  | P3  | workouts             | The ZWO import ACL has no production caller                                |
| AC1  | P3  | ai-chat              | The AI settings disclosure contradicts what chat sends                     |
| AC2  | P3  | ai-chat, persistence | `ChatRepository` has no fake, no consumer, and conversations are lost      |
| PL1  | P3  | platform             | Two same-origin static fetches have no timeout                             |
| PL2  | P3  | platform             | An application use case mints an ID with `crypto.randomUUID()`             |
| PL3  | P3  | platform             | Two `ai-chat` ports have no in-memory fake                                 |
| PL4  | P3  | platform             | Coverage floors exclude every `ui/**/*.ts`, so five modules are unmeasured |
| PL5  | nit | platform             | A pure Node test opts into jsdom                                           |

## Resolutions

Every finding above is fixed on `fix/code-review-2026-12-22`; the write-ups below are kept as the
record of what was reviewed. Verification on the branch: `npx vitest run src tests/agentic` —
2,342 passed, 2 skipped; `npm run lint` clean.

| Commit    | Findings                                                     |
| --------- | ------------------------------------------------------------ |
| `acd5ba6` | BK1, BK2, RID1                                                |
| `71428a1` | PRV1, TR1, TR2, IM1, OU1, AN1, UI1, AI1                       |
| `581ebbf` | CO1–CO7                                                       |
| `bee35ed` | DV1, RID2, UI2, UI3, UI5, UI6, DB4, AN2, AN3, WO1, AC1, PL1, PL2, PL5 |
| `7b337b5` | WO2, AC2, PL3                                                 |
| `705bf79` | DB2, DB3                                                      |
| `b1acc16` | CO8–CO11                                                      |
| `e12de15` | UI4                                                           |
| `20cc656` | PL4                                                           |
| `030853e` | OU1 follow-up: test for the processor `failed()` accessor     |
| `8d5cbf3` | Typecheck corrections from the full lint run                  |
| `514b33d` | DB1                                                           |

Notes on specific findings:

- **AN4** was withdrawn (does not hold); no change was made.
- **BK2**: the audit-kind list is restated in `formats/backup.ts` with a sync test
  (`tests/agentic/backup-audit-kinds.test.ts`); deriving it from `AuditEntry` is blocked by the
  boundaries test.
- **DB1**: `persistence-002` was renumbered to 31 and marked additive — not `coaching-002`, whose
  store `coaching-003` depends on. `tests/agentic/migration-versions.test.ts` enforces unique
  declared versions and `docs/architecture.md` now describes the real version rule.
- **AC2**: the unused `ChatRepository` port/repository was deleted; the applied
  `ai-chat.conversations` store migration was left untouched.
- **AC1**: one shared disclosure string in `ai-chat/ui/disclosure.ts`, used by both settings and
  chat.

Two caveats: the full coverage run still reports the pre-existing workouts/outdoor 100%-floor
failures from uncovered lines in files this review did not touch (all added lines are covered),
and the "Not established, need a decision or a probe" section below lists separate observations
that were outside the fix scope and remain open.

### BK1: A backup taken after any outdoor track or route cannot be restored

**Status:** proven with a probe against the real row shapes.

`outdoor.tracks` and `outdoor.routes` rows are stored compactly: `tracks.idb.ts:44` writes
`encodeTrack(track)`, whose row is `{ id, sport, startedAt, status, segments: [{ poly, at,
paused, … }] }` (`outdoor/infrastructure/acl/polyline.ts:70-77`). The backup schemas require the
older point-array shape:

```ts
// formats/backup.ts:239-240
['outdoor.routes', z.object({ sport, path: z.array(point) })],
['outdoor.tracks', z.object({ sport, points: z.array(z.nullable(point)) })],
```

Export copies the store verbatim (`persistence/infrastructure/backup.ts:36`
`readAggregateRows(aggregateStores, (name) => tx.objectStore(name).getAll())`), and restore
refuses the file at the first row that fails the schema
(`persistence/infrastructure/workers/backup.codec.worker.ts:166-167`):

```ts
if (!rows.success || !rows.data.every((row) => isBackupAggregateRecord(name, row)))
	throw new Error(`Backup contains invalid records in ${name}.`);
```

**Probe.** `isBackupAggregateRecord('outdoor.tracks', encodeTrackRow)` → `false`;
`isBackupAggregateRecord('outdoor.routes', encodeRouteRow)` → `false`; a legacy `{ id, points }`
row → `true`. Every existing backup test writes the legacy shape
(`persistence/infrastructure/backup.test.ts:285`), which is why CI is green.

**Failure scenario.** The athlete records one outdoor ride (or saves one route), exports a
backup, erases local data with the typed confirmation, then tries to restore: "Backup contains
invalid records in outdoor.tracks." The popup is refused before the transaction, so nothing is
corrupted, but their only copy is unreadable. The same decoder validates every recovery
checkpoint (`verifySnapshot` → `decodeSnapshot` → `decodeDocument`), so after the erase the
pre-erase checkpoint is refused too: the data is gone and the recovery copy is worthless.

**Fix.** Accept the compact shape as well as the legacy one (`segments` with `poly`, or
`points`/`path`), requiring exactly one of the two, and add a round-trip test that exports and
restores real `encodeTrack()`/`encodeRoute()` rows. Extend the same test to a restore from a
pre-erase snapshot.

### BK2: A backup containing any goal-warnings audit entry cannot be restored

**Status:** proven with a probe.

`AuditEntry` has five kinds (`coaching/domain/model.ts:310-336`), including
`GoalWarningAuditEntry` with `kind: 'goal-warnings'` (`:335`), written by
`EvaluateGoalWarnings.ts:83` into `coaching.audit`. The backup schema lists four:

```ts
// formats/backup.ts:206
kind: z.enum(['plan-generated', 'coach-decision-made', 'session-reviewed', 'plan-adapted']),
```

**Probe.** `isBackupAggregateRecord('coaching.audit', { ...row, kind: 'goal-warnings' })` →
`false`; the four listed kinds → `true`.

**Failure scenario.** The guardrail evaluation runs automatically on every `/coach` visit and
after every session review, so any goal-directed plan produces several of these rows within
minutes. From then on, every backup that athlete takes is unrestorable, by the same throw as
BK1.

**Fix.** Derive the `kind` list from `AuditEntry` instead of restating it, and add a round-trip
test that covers **one audit entry of every kind** (this is the test that would have caught both
BK1 and BK2).

### RID1: An outdoor ride that never received a GPS fix cannot be saved at all

**Status:** read, traced end to end.

```ts
// ride-capture.ts:97-99
if (!samples.length) return err('Wait for a recorded second before saving.');
if (session.trackId && !points.length)
	return err('No GPS fixes recorded. Check location permission.');
```

`trackId` is set unconditionally for outdoor mode (`ride-capture.ts:336`
`...(outdoor && { trackId: crypto.randomUUID() })`), and `points` fills only from accepted
processed fixes (`ride-capture.ts:409` `onBatch: (points) => append(active.points, points)`).

A ride can run a full session with zero fixes without anything stopping it: after the start,
`StartOutdoorTracking.ts:90` treats every non-`refused` failure
(`POSITION_UNAVAILABLE`, `timeout` — a cold start in a garage, a tunnel, or location switched
off at OS level) as an `onError` report and keeps recording sensors. Only a refusal ends the
session (`ride-capture.ts:412-415`).

**Failure scenario.** The rider taps Outdoor indoors, or starts under cover. Power, HR and
cadence record for 45 minutes; `points` stays empty. The live "Finish and save" button is
disabled for outdoor rides with no fixes (`RideCockpit.svelte:350`), so the recording can only be
discarded. The recovery copy takes the same path (`saveInterruptedRide` → `saveRecorded`,
`ride-capture.ts:179-191`), so after a reload the "No GPS fixes recorded" error surfaces there
too and it still cannot be saved. That is a whole recorded ride lost, and the recovery copy
cannot rescue it.

**Fix.** Save the recording without a track (and without `trackId`) when no fix was processed,
or ask before starting outdoor mode without a fix ("record without a map?"). The recovery path
must not repeat the refusal either way.

### CO1: Demonstrated capacity is taken from whichever sport sorts first

**Status:** read.

```ts
// coaching/domain/services/goal-assessment.ts:58-61
const sorted = [...history].sort((a, b) => `${a.sport}:${a.loadMethod}`.localeCompare(...));
const primary = sorted[0]!;
```

`Analysis`'s history query returns one entry **per sport and load method**
(`analysis/application/queries/goal-history.ts:34-37,50,124`), and the goal sport is never passed in.
`GoalPlan.ts:204` and `AdaptGoalPlan.ts:118` both feed the whole history. The same file then
builds the saved evidence by filtering on the goal sport and says so:

```ts
// GoalPlan.ts:234-235
// The saved evidence describes the goal sport's own history; another
// sport's history is never borrowed for it.
```

**Failure scenario.** An athlete rides 6 h/week and runs 2 h/week and picks a marathon template
(360 min/week required). `sorted[0]` is `ride:powerTSS`, so the marathon is projected from
cycling volume, and `prescribeWeek` derives long-run durations from it while the stored evidence
correctly records `recentWeeklyMinutes: 120` for `run`. Preview and saved plan contradict each
other, and the audit claims the template was applied to a sport it never assessed.

**Fix.** Give `demonstratedFromHistory` the goal sport (or filter at the call sites) and return
all-null capacity when that sport has no entry. Test with a two-sport history.

### CO2: Adaptation drops a session completed earlier the same day

**Status:** read; the trigger runs after every session review (`composition.ts:518-530`).

```ts
// coaching/application/use-cases/AdaptGoalPlan.ts:167-170
...(index === todayWeekIndex
	? savedSessions.filter((session) => session.date < today && weekOf(session.date) === index)
	: []),
...future.filter((session) => weekOf(session.date) === index)
```

A **saved** session dated **exactly** `today` is in neither the kept set nor `future` (which is a fresh
prescription starting `startDay: today`, `:124`). The rewrite only happens when the change
signature differs, but the trigger is the hot path: the review sets `status: 'completed'` and
`completedBy` on today's session (`domain/services/session-review.ts:140-148`), then adaptation
re-runs on the post-ride history, so the signature normally does change.

**Failure scenario.** The rider completes today's session. Review commits, adaptation rewrites
the weeks, and today's completed session disappears: it is replaced by a fresh `planned` session
with a different id (or by nothing when today is not a selected day). The calendar no longer
shows the ride as done, "today's session" becomes an outstanding workout, and
`UnlinkSessionMatch` can no longer find the pair. The comment above the loop claims "today's
week keeps its past sessions".

**Fix.** Keep every session of today's week that is not still `planned` (or use
`session.date <= today`), and regenerate only `date > today`. Test: review a session dated today,
then adapt, and assert its id and `completedBy` survive.

### CO3: Guardrail windows are UTC days while goal plans store local days

**Status:** read.

```ts
// coaching/domain/services/goal-warnings.ts:88 (`today`), :118 (`yesterday`)
const today = new Date(at).toISOString().slice(0, 10);
const yesterday = addDays(today, -1);
```

Goal plans are written with `dateFrame: 'local'` (`goal-plan-record.ts:74`) and their sessions
come from `expandGoalSlots(..., timeZone)` (`domain/services/goal-slots.ts:61-64`), so
`week.startDate`, `week.endDate` and `session.date` are the athlete's local days. Every window
in `goal-warnings.ts` is a UTC midnight pair, and the duplication in
`application/use-cases/EvaluateGoalWarnings.ts:65` has the same bug.

**Failure scenario.** Pacific/Auckland, local 2027-01-05 09:00 → `today = '2027-01-04'`, so
`yesterday` is Jan 3 and the hard-day guardrail compares the plan week holding Jan 3 against
recordings in the UTC window, which is local Jan 3 13:00 – Jan 4 13:00. A long hard ride ridden
on the evening of local Jan 4 is outside the window and its week, and no warning fires. In
Europe/Amsterdam the same code is wrong between local 00:00 and 01:00/02:00; in UTC−5/−8 it
drops the local evening. Tests miss it because `EvaluateGoalWarnings.test.ts:47` uses
`timeZone: 'UTC'`.

**Fix.** Derive the day with `epochToCalendarDay(at, plan.timeZone)` — as `GoalPlan.ts:194`
already does for `evidence.asOf`; neither `goal-warnings.ts` nor `EvaluateGoalWarnings.ts`
currently uses `plan.timeZone` — and add a non-UTC test.

### CO4: Today's session is decided on the UTC day, so it can be the wrong day

**Status:** read.

```ts
// coaching/application/use-cases/GetTodaysSession.ts:19
const date = new Date(at).toISOString().slice(0, 10);
```

compared against `session.date === date` (`:22`), where `session.date` is a **local** day for goal
plans (CO3). `dateFrame` is written at `goal-plan-record.ts:74` and read nowhere outside tests
(`rg dateFrame src` → the write, the type, a comment at `goal-plan-record.ts:11`, and three
test files).

**Failure scenario.** UTC−5, local 20:00 → the UTC day is already tomorrow, so the coach
recommends _tomorrow's_ session tonight; the cockpit starts it and closes it a day early. In
Auckland (+13) every morning until 13:00 local it recommends the previous day's session and
never shows today's. The decision audit id (`:94`, audit `id` at `:125`), `CoachToday` and `seasonClimb` all follow
the wrong day.

**Fix.** When `dateFrame === 'local'`, compute the day from `plan.timeZone`; keep UTC for legacy
plans.

### CO5: Changing a goal plan keeps the previous template's per-day sport

**Status:** read.

```ts
// coaching/ui/GoalForm.svelte:120-123
.map((d) => ({
	weekday: d.weekday,
	sport: current?.days.find((c) => c.weekday === d.weekday)?.sport ?? selectedTemplate?.sport
}))
```

`current` wins over the newly selected template, and the planner prefers the slot sport:
`goal-season-planner.ts:151` `const sport = sportId(prescription.slot.sport ?? goal.sport)`; the
session stores it (`:94`). `composeGoalCoaching` only overrides `goal.sport` from the template
(`composition/goal-coaching.ts:139,152`).

**Failure scenario.** Change a run goal plan into a ride goal plan: the form posts
`days: [{ weekday, sport: 'run' }]` with `goal.sport: 'ride'`, so a "ride" plan is prescribed run
workouts (or empty slots when nothing fits), its evidence describes the ride history, and the
audit says the ride template was applied.

**Fix.** Take the day sport from the selected template (a goal plan is single-sport by
construction), or drop `sport` from the day objects.

### CO6: A stale preview lets the athlete save an unassessed plan

**Status:** read.

`previewResult` is cleared by `toggleDay` (`GoalForm.svelte:126-130`) and on a failed preview
(`:168`), but the goal name, template and both dates change without clearing it, while the submit
button's only gate is `disabled={saving || previewing || !previewResult}` (`:264`).

**Failure scenario.** Preview with `holiday-rides` (panel shows 180 min/week, 120 min long ride),
switch the template to a five-stage event, press "Create goal plan": `buildInput()` reads the live
state, so a 720 min/week plan is saved while the panel still shows the holiday numbers. The
preview panel is the only evidence shown before an irreversible save, and the plan record's own
comment says "the saved plan shows what the preview showed" (`goal-plan-record.ts:7-9`).

**Fix.** Clear `previewResult` on every input change, or store the previewed input and require it
to equal the current input before enabling submit.

### CO7: `AdaptGoalPlan` has no `Result` boundary and its domain throws

**Status:** read.

```ts
// domain/services/goal-slots.ts:40-54 — four throws
if (totalDays <= 0) throw new Error('Goal day must be after the start day.');
...
// domain/services/goal-trajectory.ts:94,98 — two more
```

AGENTS.md rule 2 says domain code returns `Result`, not exceptions, and the 2026-12-18 review
recorded "no `throw` in any domain or application source file" as a clean check. These are the
only throws in domain/application code (infrastructure and the other format parsers throw too).

`AdaptGoalPlan` is declared `Promise<Result<AdaptGoalPlanResult | null>>` (`:83`) and contains no
`try` at all, unlike its three siblings in `GoalPlan.ts:66,125,184`. Its body can reject:
`const timeZone = plan.timeZone ?? 'UTC'` (`:110`) lets an empty string through, and
`epochToCalendarDay(at, '')` throws (`shared-kernel/calendar-core.ts:48`), so a plan restored from an
older backup rejects instead of returning `err`.

Honest scope: every current call site sits inside a `catch` (`composition.ts:526`), so today the
symptom is a generic background message instead of the use case's own error, not a crash. The
rule violation is real; the blast radius is currently contained by luck.

**Fix.** Return `Result` from the two domain services (or validate their inputs into a
non-throwing type), wrap `AdaptGoalPlan` like `GoalPlan`, and reject a blank `plan.timeZone`
explicitly.

### PRV1: The privacy notice says AI requests are disabled and names two origins

**Status:** read.

```
// routes/privacy/+page.svelte
:22   Only two optional features contact other servers: OpenStreetMap map tiles and Intervals.icu.
:107  AI requests are disabled. If they are enabled in a future version, nothing will be sent …
:199  … allows connections only to this site, OpenStreetMap tiles and Intervals.icu.
```

The assistant is shipped: `routes/chat/+page.svelte:11` renders `<ChatPanel {ask} />`,
`composition.ts:1262` routes `ask()` through the Mistral gateway
(`ai-chat/infrastructure/gateways/mistral.ts`), Settings offers the key (`settings/+page.svelte:87`),
and the generated CSP lists a third origin — `scripts/finalize.mjs:52-53` includes
`https://api.mistral.ai` in `connect-src`.

**Failure scenario.** An EU user reads the prerendered notice, concludes no conversation content
can leave the device, saves a key, and `/chat` streams their text plus tool-read plan and load
data to Mistral — content the notice says cannot be sent. AGENTS.md rule 3 requires a truthful
disclosure of what leaves.

**Fix.** Rewrite the AI section and the two "only" sentences to name `api.mistral.ai`, the BYOK
key and what one request contains; bump "Last updated".

### TR1: A workout ride never shows that the trainer refused or stopped answering

**Status:** read.

`RunWorkout` publishes refusals into `snapshot.trainer`
(`RunWorkout.ts:95` `trainer: { sent: …, error: trainer.error() }`), and `trainer-channel.ts:57-59`
keeps the refusal there. Two panels render it — `GearCard.svelte:47` and `CourseCard.svelte:114`.
`WorkoutCockpit.svelte` never mentions `trainer` (grep over the file: no match); its only alert is
`{#if message}` (`:226`), set by step actions alone.

The session-level error line (`routes/player/RideCockpit.svelte:361`) does not cover this: a
workout's commands go through `trainerChannel`, not the cockpit's own control path, so a refusal
sets `snapshot.trainer.error` and nothing else.

**Failure scenario.** An FTMS reply times out: `command-channel.ts` marks the channel stalled and
refuses every later command. For the rest of the workout the trainer holds the last watts, every
ramp, intensity tap and ERG toggle is refused, and the rider sees nothing — while the same
failure on a gear or course ride would show an alert. This breaks AGENTS.md rule 4 ("report
failures").

**Fix.** Render `snapshot.trainer.error` in the workout panel as a `role="alert"` line, and add a
test that asserts it appears.

### TR2: The ERG-off hand-off is sent once; a refusal leaves the trainer in ERG

**Status:** read.

```ts
// application/use-cases/RunWorkout.ts:154
if (!on) trainer.send({ mode: 'resistance', value: MANUAL_RESISTANCE });
```

Every later tick calls `control()` → `desiredCommand(view, bailout)`, which returns `null` as soon
as `!view.erg` (`domain/trainer-control.ts:52`), so the resend and retry machinery
(`shouldSend`, `RETRY_MS`) never applies to this command again. The UI meanwhile assumes success:
`ui/ride-session.svelte.ts:316-319` sets `target = MANUAL_RESISTANCE` before any reply, so
`TargetCard` shows "20 %" while the trainer still holds ERG watts.

**Failure scenario.** The rider turns ERG off while the channel is stalled (TR1) or the link is
dropping. The trainer keeps holding the last ERG target for the rest of the ride, the cockpit
shows 20 % as the current target, and nothing reports a failure. Only a later manual Apply
recovers it, if that command is accepted.

**Fix.** Keep the hand-off as a pending intent and re-send it from `control()` while `!view.erg`
and the accepted command is not the resistance one, honouring `failedAt`/`RETRY_MS`; set the
displayed target only after an accepted reply.

### IM1: A manual and a background history import share one import session

**Status:** read.

```ts
// integrations/infrastructure/acl/outdoor-importer.ts:16
let session: Promise<Result<ImportSession>> | null = null;
// :39-45 — every run ends the shared run, whoever opened it
async finish() { const current = session; session = null; if (!current) return; … close(); }
```

`ImportHistory` is built once (`integrations/module.ts:54`) and the same instance serves the
background sync and the Settings page; `composition.ts:1336` also builds a single importer.
`ImportHistory.ts:180` runs `await deps.importer.finish()` in a `finally`, and `ImportHistory`
itself has no in-flight guard. The only gate is on the background trigger
(`composition.ts:1364`).

**Failure scenario.** A 15-minute or idle sync starts, and the athlete opens Settings and presses
Continue. Whichever run finishes first closes the shared session and emits `ImportFinished`
while the other is still storing files: the analysis hold is released and the FTP estimate runs on
a half-imported history — the exact thing the shared session exists to prevent. The other run
then opens a second session and a second `ImportStarted`, and each run's whole-object
`state.write` can drop IDs from `seen`, so those activities are downloaded again.

**Fix.** Guard `ImportHistory` with an in-flight flag shared by both callers, and make `finish()`
a no-op unless the caller opened the session.

### OU1: A failed track batch is re-buffered forever, so recording stalls

**Status:** read.

```ts
// outdoor/application/use-cases/RecordTrackPoint.ts:44-48
const arrived = pending.splice(0);
append(append(pending, batch), arrived);
return processed;
```

`record()` re-flushes whenever `pending.length >= cap` (`:65-68`), and outdoor rides start with
`batchSize: 1` (`ride-capture.ts:405`), so after one failure every new 1 Hz fix retries the whole
doomed buffer.

**Failure scenario.** Two traced cases. (a) A worker transport failure: `track-processor.ts`
marks itself failed and returns `err` for every later request, so `pending` grows by one fix per
second for the rest of the ride while the rider is told the same error every second. (b) A
data-level failure: the out-of-order branch in `tracking.ts` is unreachable through the worker
(its 900 ms spacing filter, `track.worker.ts:10-11,44-47`, admits only strictly increasing `at`
values); the reachable data-level failure is the invalid-fix check (`tracking.ts:60-64`), which
makes the retried batch fail forever. The processor never recovers within a session (`failed` is
one-way), so the buffered retry succeeds in neither case.

**Fix.** Drop and count a batch that failed for a data reason, and stop buffering once the
processor reports a transport failure.

### AN1: The heatmap band budget is charged on simplified points, not emitted ones

**Status:** read; the invariant is structural.

```ts
// analysis/domain/terrain/heatmap-lines.ts:236-239
if (band.points + lx.length * 2 > budget) { band.capped = true; return; }
// :249-252
const pieces = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay)) / maxPiece));
for (let p = 0; p < pieces; p++) { … band.points += 1; … }
```

The pre-check charges the simplified polyline (`lx.length * 2`), while the loop emits `pieces`
points per segment and increments `band.points` for each. `pieces` has no cap: `maxPiece` is
`0.5 / 2**15 = 1.5e-5` for the 15–18 band (`:40`, `:242`), so one long segment emits tens of
thousands of points. `MAX_LINE_POINTS_PER_BAND` is 2,000,000 (`:23`).

Long segments are reachable without a hand-crafted file: imported tracks keep a segment
containing a null-island fix (GPX/FIT exports do this), because teleport splitting exists only in
live tracking (`RecordTrackPoint.ts:51`), not on import. A single artifact fix then spans
thousands of kilometres. A measured harness during this review emitted ~390,000 points from one
636-fix track in the zoom-15 band — under a fifth of the 2,000,000 budget — so one such track does
not by itself fill the band or cap later tracks; the defect is that a single polyline's emission
is unbounded (the loop never re-checks the budget), so a track with many long segments can emit
millions of points and blow the budget, after which later tracks are dropped as `capped`.

**Fix.** Cap `pieces` per segment (drop a leg longer than one bucket, or clamp to `2 * cells` and
mark the band capped) and count the emitted points inside the loop rather than estimating
`lx.length * 2`.

### UI1: There is no `+error.svelte`, so an offline route miss shows a bare error

**Status:** read.

`src/routes/` has no `+error.svelte` (`find src -name '+error*'` → nothing), while
`docs/DESIGN.md:104-105` requires "the app shell's own offline page when a lazy route cannot load,
never the browser's default". SvelteKit falls back to its built-in error component, which renders inside the root layout: the
offline navigation is answered by the service worker with the precached shell, the route chunk
import rejects, and the user gets "500 Internal Error" with no navigation or offline guidance. The 2026-12-18 review's own probe recorded exactly this hybrid (see its B6).

**Fix.** Add `src/routes/+error.svelte` in the app's look: state the cause, say whether the browser
is offline, and offer Home and Reload.

### AI1: The AI's `create_plan` write records no source, model or tool call

**Status:** read.

```ts
// composition.ts:1216-1218
createPlan: (command: CreatePlanCommand, toolCallId: string) =>
	app.generatePlan({ id: `ai-plan-${toolCallId}`, …
```

`GeneratePlan` builds a `PlanGeneratedAuditEntry` (`GeneratePlan.ts:52-60`) whose type has no
`source` field (`domain/model.ts:310`), unlike `PlanAdaptedAuditEntry` (`:330`). `revise_plan` does
it correctly (`composition.ts:1245-1252` passes `source: { kind: 'ai', model, toolCallId }`), and
the system prompt promises the model's writes are audited (`ai-chat/application/use-cases/
AskAdvisor.ts:42`).

**Failure scenario.** The athlete asks the advisor to build a plan. The stored audit is
indistinguishable from one the athlete generated in the Coach form; neither the review page nor a
later audit can tell a model wrote it, or which model. AGENTS.md rule 8 requires source, model and
tool call on every AI write.

**Fix.** Add an optional `source` to `PlanGeneratedAuditEntry`, thread it through
`GeneratePlanInput`, and record `command.reason` in the explanation.

### DV1: A protocol stuck in `reconnecting` is a dead end, and refused picks leak the link

**Status:** read.

```ts
// devices/application/use-cases/ConnectDevice.ts:15-16
const current = board.get(protocol)?.state;
if (current && current !== 'disconnected') return err('Disconnect the current device first.');
```

The detector has already opened and adopted the picked device by the time `ConnectAnyDevice`
calls this, and only its failure path disconnects. So a refused connect leaves an untracked GATT
link open until a reload. Worse, `ConnectDevice.ts:53,67` sets `state: 'reconnecting'` on every
drop, so after a mid-ride trainer dropout the cockpit's "Connect a device" always answers
"Disconnect the current device first." — and there is no Disconnect control in the cockpit
(`routes/player/RideCockpit.svelte:107-111`), while Settings is unreachable during a recording.
The message names a device that is not connected.

**Fix.** Disconnect the adopted link when the use case refuses, and either offer disconnect for the
reconnecting protocol in the cockpit or let a new pick replace the retrying link.

### RID2: `follow()` silently drops a workout controller, unlike its siblings

**Status:** read, latent.

```ts
// ride-capture.ts:538-539
follow: (next) => { if (outdoor || course || shifting) return; },
```

against `followCourse` (`:520`, returns `err`) and `followShifting` (`:532`). `Cockpit.follow`
returns `void`, so `ride-facades.ts:69` cannot report a refusal: the controller is started, the
panel renders one frozen snapshot, no tick-driven command is sent after the drop (the creation-time
`publish()`/`control()` at `RunWorkout.ts:167-168` runs before `follow()` and can send the initial
ERG target), and the saved session silently has no `workout`. Today the start form keeps the modes mutually exclusive, so there is no reachable
path — this is a trap, not a live bug.

**Fix.** Return `Result<void>` from `follow` and report it, like its two siblings.

### CO8: Every `/coach` visit appends another identical goal-warnings audit

**Status:** read.

`composition.ts:1018` builds `evaluationId` from an incrementing sequence plus
`crypto.randomUUID()`, and `EvaluateGoalWarnings.ts:48-63` de-duplicates only by the derived audit
id, so each automatic recheck on `/coach` writes a new row carrying the full warnings and
explanation. The rows are not byte-identical (unique audit id and `at` differ), but the warnings
and explanation are identical when nothing changed. `listAudit` reads every row on each evaluation, adaptation, revision and match, so
the `coaching.audit` store grows without bound on a phone.

**Fix.** Key the automatic recheck on the plan revision and local day, and keep the random id for
the explicit "recheck" button only.

### CO9: An unknown high-zone total is reported as a measured zero

**Status:** read.

```ts
// goal-warnings.ts:178-182
const z5Plus =
	!hasMeasuredSpans && last48Covered
		? sumRecordings(evidence.recordings, last48Start, at, (item) => item.z5plusMinutes)
		: null;
const highZoneMinutes = hasMeasuredSpans ? measuredSeconds / 60 : (z5Plus ?? 0);
```

`sumRecordings` returns `null` if any selected recording lacks `z5plusMinutes`, so an unknown
total becomes `0`, which `evaluateHighZoneTime` passes whenever coverage and zone data look
complete — "High-zone time (0 min) is under the 25-minute limit" for a window whose total is
unknown. This is AGENTS.md rule 4 in reverse (an unknown reported as a measured value) and can
suppress a real breach. Dropping spans that start before the cutoff also loses their in-window
part.

**Fix.** Keep the sum nullable and report `unavailable`, and clip straddling spans to the window.

### CO10: Every week and session of a goal plan is labelled `base`

**Status:** read.

`goal-plan-record.ts:64,117,161` (and `AdaptGoalPlan.ts:55,189`) hard-code `phase: 'base'`. The
goal path never consults `phase-policy.ts`, which legacy planning uses
(`season-planner.ts:16,819,885`), so a 20-week plan shows "Week 19 of 20, base phase"
(`routes/coach/+page.svelte:107`), the calendar labels every session `base`, and
`goal-session-prescription.ts` has no phase parameter anywhere (`deriveIntensity`, `:195-207`), so it can never see a build week.

**Fix.** Derive the week phase from its distance to the goal day with the existing phase policy.

### CO11: `determineStatus` has identical branches and two unreachable statuses

**Status:** read.

```ts
// goal-assessment.ts:147-149
// If projected cannot close gaps and the gap is about weekly volume vs available days, it could
// be a calendar gap. That determination needs planner context; here we report 'behind' …
return projectedClosesAll ? 'behind' : 'behind';
```

`projectedClosesAll` is computed and discarded. `'calendar-gap'` and `'catalog-gap'` are declared
(`domain/goal-model.ts:60`), documented in the `goal-assessment.ts:10-16` doc comment (and
`docs/coach-evidence.md`) and labelled in `GoalAssessmentView.svelte:32-33`, but can never be produced. The real calendar gap is reported
under the rule id `goal-assessment` (`goal-season-planner.ts:124`), whose documented meaning is
"compares required, demonstrated and projected capacity" (`goal-templates.ts:253`), so an audit
reader cannot tell the two apart. The evidence docs (`docs/coach-evidence.md`) require a stable rule id with its real reason.

**Fix.** Delete the dead ternary and either compute the two statuses or remove them and give the
planner rule its own id.

### UI2: `MapPane` never destroys its Leaflet map

**Status:** read.

`onMount` creates the map (`app-shell/ui/MapPane.svelte:104-109`) and there is no `onDestroy` and
no `map.remove()` in the file (the `remove()` calls at `:48,67-69` are layers). Leaflet binds a
`window` resize listener in the `Map` constructor and unbinds it only in `remove()`, so each mount
keeps the map, its tile layer, polylines and the closure over the detached container alive.
`/activity/[id]` (`ActivityExplorer.svelte:220`), `/tracks/[id]` (`+page.svelte:64`) and the cockpit
(`player/RideCockpit.svelte:301`) each mount one — `/climbs/[id]` uses `ClimbDetailMap.svelte`,
which does clean up — so a session that opens a dozen activities keeps a dozen orphans and every
resize touches all of them.

**Fix.** Clean up in `onMount`'s return: `map?.remove()`, then clear the layer references.

### UI3: The runtime asset cache is never pruned

**Status:** read.

`service-worker.ts:15` names the cache `'tmw-assets-v1'` and `:98-106` deletes caches whose name
`startsWith('tmw-assets-') && key !== assets` — a branch that never fires, because the app only
ever creates the constant-named cache. `cleanupOutdatedCaches()` only removes `-precache-` caches, so every
`/_app/immutable/*.js` ever fetched (each deploy adds new hashed chunks) stays in the cache
forever, counted against quota, until the athlete erases local data.

**Fix.** Version the cache name per build and repopulate on activate, or prune entries not in
`__WB_MANIFEST`.

### UI4: Coach swallows a failed re-read while it shows the empty state

**Status:** read.

```ts
// routes/coach/+page.svelte:266-269
} catch (error: unknown) {
	if (!active || state === 'empty') return;
	errorMessage = String(error); state = 'error';
}
```

against the same file's own contract at `:50`: "Only a successful lookup without a plan is an
empty state. A failed read needs its own message." `readOverview` is re-run from four bus
listeners, so a failed read while the athlete has no plan leaves the page asserting "no plan" with
no error.

**Fix.** Drop the `state === 'empty'` exception and show the failure.

### UI5: The HR field's only validation makes Start silently do nothing

**Status:** read.

`start()` validates the primary threshold by hand (`RideStartForm.svelte:100-109`) but not `hr`,
which is passed straight through (`:184-187`). Its only guard is `min="1"` (`:315`) inside a
`<details>` (`:303`) on a form without `novalidate` (`:212`), so an out-of-range value makes
Chrome refuse the submit; when the `<details>` is collapsed the invalid control cannot be focused
either, `start()` never runs, no alert appears, and the Start button is inert (with the details
open, Chrome focuses the field and shows its own validation bubble).

**Fix.** Validate `hr` in `start()` like the threshold, or add `novalidate` so `start()` is always
the reporter.

### UI6: Three fake radio groups have no arrow-key handling

**Status:** read.

`RideStartForm.svelte:217,238,271` declare `role="radiogroup"` with `role="radio"` children and
`aria-checked`, but the file has no `onkeydown`: every option is its own tab stop and arrows do
nothing, so a screen reader announces a radio group that does not behave like one. This is the
screen a rider reaches with gloves on (AGENTS.md rule 6).

**Fix.** Either implement roving `tabindex` with Arrow/Home/End, or drop the roles and use
`aria-pressed` buttons that match the behaviour.

### DB1: Two migrations declare `version = 9`, and nothing enforces uniqueness

**Status:** read.

`coaching-002.ts:5` and `persistence-002.ts:6` both declare `version = 9`. With eight unversioned
baselines, `VERSION` is `Math.max(...)` = **29** for **30** files, so `docs/architecture.md:25`
("the IndexedDB version is the count of append-only migration files") is false. Eligibility is
`version > from` and ordering is by filename, so today the duplicate is harmless (both shipped in
one commit). It is a trap: a future file declaring the current max would hold `VERSION` still and
be **silently skipped on every device already at that version**, while running on older ones — a
split database with no error. No test asserts unique or contiguous versions.

**Fix.** Add an agentic test that fails on a duplicate `version` (and when `VERSION !==
migrations.length`), then correct `docs/architecture.md` or renumber in a new migration.

### DB2: An export embeds every retained snapshot and can exceed its own cap

**Status:** read.

`persistence/infrastructure/backup.ts:37-44` copies `persistence.snapshots` wholesale, and
`backup.codec.worker.ts:65-80` base64s each snapshot's bytes into the same JSON before checking
`backupSizeLimit` (1 GiB). With `snapshotLimit = 50` (`persistence/domain/model.ts:58`) and each
snapshot a full-history gzip, an athlete with ~20 MB of history and ~50 retained snapshots hits
the cap: the export throws after materialising everything, so the users with the most data cannot
export at all, and well before the cap the tab holds several copies of the data in memory on a
low-power phone.

**Fix.** Export snapshot metadata only (or a chosen subset) and bound the export by snapshot
bytes with an explicit message.

### DB3: Snapshot retention deserializes every retained snapshot's bytes

**Status:** read.

`snapshot-data.ts:65` does `(await store.getAll()).sort(newestFirst).slice(snapshotLimit - 1)` to
decide which rows to drop, which deserializes up to 50 full-history gzip blobs. It is called from `db.ts:170` (`upgrade()`, invoked from the `openDB` upgrade callback at
`db.ts:204-208`) **inside the version-change transaction**, so an upgrade holds that transaction
(blocking every other tab) while it reads all of them.

**Fix.** Read keys and `at` values only (key cursor or an `at` index) and delete by key.

### DB4: `looksLikeSecret` is dead code whose contract says it guards exports

**Status:** read.

`persistence/domain/backup-codec.ts:63` documents itself as complementing `isCredentialField` "so a
credential stored under an unexpected field name is still caught on export and refused on
import". `rg looksLikeSecret src` finds only the definition and its test; no export or import path
calls it. Its test (`backup-codec.test.ts:47-56`) asserts a base64 gzip payload is *not* flagged — a true
negative for one low-entropy sample; real high-entropy snapshot bytes could still trip the 4.5
bits/char heuristic, so wiring it in later needs a test proving real gzip payloads pass.

**Fix.** Delete it and its test, or wire it in deliberately with a test proving gzip payloads are
not redacted; either way remove the false comment.

### AN2: A `postMessage` throw wedges the kept-worker queue permanently

**Status:** read, latent.

```ts
// analysis/infrastructure/kept-worker.ts:97-100
return new Promise((resolve) => {
	waiting.push(resolve);
	running.postMessage(message, transfer);
});
```

`postMessage` throws synchronously on a clone/transfer failure, so the promise rejects while the
resolver it just pushed stays first in `waiting`; replies are matched positionally (`:78`), so
from then on each reply is consumed by the stale resolver of the previous request — every request
receives the reply to the *next* request, its own reply is swallowed by the dead promise, and the
last request never settles. `send()`
has the mirror problem: it is typed `Result<void>` but lets the throw escape. No current call site
passes a non-cloneable payload, so this is latent, not user-visible today.

**Fix.** Push the resolver inside a `try` around `postMessage`, or settle with `err(...)` on a
clone failure; return `err` from `send`.

### AN3: A heatmap tile request never answers after the worker dies

**Status:** read.

`heatmap-tiles-in-worker.ts:31-43` resolves open requests with `null` in `onerror`, but leaves
`closed` false, and `closed` is set only by `close()`. Every `tile()` requested afterwards posts
into a dead worker, so its promise never settles; `route-lines-layer.ts:20-27` then never calls
Leaflet's `done()`, and the map shows blank tiles with no message.

**Fix.** Set `closed = true` (and terminate) inside the failure handler, and add a `.catch` path
that calls `done()`.

### AN4: Nested `.gz` names recurse without a depth cap

**Status:** does not hold on re-check — withdrawn.

`formats/strava.ts:332-340` recurses with `decodeStravaFile(name.slice(0, -3), …)`, stripping
exactly `.gz`. The recursed name ends in `.gpx`/`.tcx` and matches a terminal branch (`:343`,
`:354`), so depth is at most 1: no name can have `.gpx.gz` as a suffix both before and after
removing its last three characters. The claimed ~21,800 layers and the resulting `RangeError`
cannot occur, and `decodeStravaFile` returns `Result`s and catches internally (`gunzipBounded`,
fatal `TextDecoder`), so `rows.next()` in `pump()` cannot throw from nested `.gz` names either. The
contract quote at `strava.ts:377-381` exists but is not violated here.

### WO1: The catalog reports every library failure as "Offline"

**Status:** read.

```svelte
<!-- workouts/ui/WorkoutCatalog.svelte:95 -->
<p role="status" class="offline">Offline · not downloaded yet</p>
```

`library.available === false` covers every index failure mode — HTTP error, network error,
oversize/corrupt index file, parse error, invalid index rows
(`workouts/infrastructure/gateways/workout-library.http.ts`, `acl/workout-library.ts:76-91`) — and
the DTO carries `error` (`application/dto.ts:62`), which this page never renders. (Chunks load
only on the detail view, so "corrupt chunk" is not a catalog failure mode.) An online athlete whose catalog is
silently thin is told they are offline and that a download will fix it.

**Fix.** Render `library.error` and say "Offline" only when the browser is offline.

### WO2: The ZWO import ACL has no production caller

**Status:** read.

`workouts/infrastructure/acl/zwo.ts:13` `importZwo(...)` is referenced only by its own test; the
reachable ZWO conversion is the build script. The workouts `CONTEXT.md` describes ZWO ingestion as
an ACL of the context, so the docs overstate what ships.

**Fix.** Wire it through a use case and the editor, or delete it and keep ZWO a build-time concern.

### AC1: The AI settings disclosure contradicts what chat sends

**Status:** read.

`ai-chat/ui/AiSettings.svelte:97` says "Chat sends only your question and the sports you pick",
while `ChatPanel.svelte:68-70` says it sends "one attached item" and that the advisor may read the
plan, catalog and activity summaries — which the code does
(`infrastructure/acl/advisor-tools.ts:73-96,122-125`).

**Fix.** One shared disclosure string, used in both places.

### AC2: `ChatRepository` has no fake, no consumer, and conversations are lost

**Status:** read.

`ai-chat/domain/ports.ts:19` `export type ChatRepository = Reader<Conversation>`; the only
implementation is `persistence/infrastructure/repositories/training.ts:31`, never bound in
`composition.ts`. `ChatPanel` keeps the reply in component state, so nothing is stored — yet
`AiSettings.svelte:87` promises "your conversations stay" after disconnecting. Meanwhile rule 2
("every port needs an in-memory fake") is unmet, and `ConnectAiProvider.test.ts:13-15` hand-rolls
its own stub.

**Fix.** Persist conversations through the port (with a memory fake and a consumer), or change the
string and delete the port and its store.

### PL1: Two same-origin static fetches have no timeout

`workouts/infrastructure/gateways/workout-library.http.ts:26` and
`analysis/infrastructure/gateways/named-climb-catalog.http.ts:33` are bare `fetch(url)`, unlike
every other outbound call (`intervals.http.ts:63-70`, `mistral.ts:60` set
`AbortSignal.timeout`, `redirect: 'error'`, `cache: 'no-store'`). On a stalled GSM link the fetch
neither resolves nor rejects, the memoised promise (`workout-library.http.ts:49-55`) stays pending,
and the catalog and climb names sit in a loading state with no message. Offline is handled (the
fetch rejects fast); the connected-but-stalled case is not.

### PL2: An application use case mints an ID with `crypto.randomUUID()`

`analysis/application/use-cases/terrain/AnalyzeTrackTerrain.ts:177` stores a segment with
`id: crypto.randomUUID()`, while the row written from the same input uses a derived, reproducible
id (`:54`). Ids are normally injected (`outdoor/application/dto.ts:121`, `composition.ts:586`), though
`ride-capture.ts:331-336`, `WorkoutEditor.svelte:35` and `backup.codec.worker.ts:92` also mint
directly outside context application layers. The test cannot assert the stored id and falls back to a length assertion,
so the segment ledger's key is untested.

### PL3: Two `ai-chat` ports have no in-memory fake

`ChatRepository` (see AC2) and `AiModelCatalog` (`ai-chat/domain/ports.ts:71`) both lack one; the
other nine contexts (there are 10) co-locate fakes beside their ports.

### PL4: Coverage floors exclude every `ui/**/*.ts`

`vite.config.ts:71` instruments `src/lib/contexts/**/{domain,application,infrastructure}/**/*.ts`,
so the per-context floors say nothing about `ui/` modules that hold real logic —
`analysis/ui/activities/heat.ts` (`formatMinutes` → `--`, constraint 4),
`analysis/ui/climbs/palette.ts`, `analysis/ui/heatmap/route-lines-layer.ts`,
`workouts/ui/viz/chart-config.ts`, `app-shell/ui/ride-focus.svelte.ts`. None has a test.

### PL5: A pure Node test opts into jsdom

`workouts/infrastructure/acl/zwo.test.ts:2` sets `@vitest-environment jsdom`, but `importZwo` uses
`@xmldom/xmldom`, which is pure JS and is tested in Node in `formats/zwo-swf.test.ts`. The pragma
buys nothing and hides any accidental DOM dependency.

## Checked and clean

Checked this round by reading the code (no probes except where a finding above says otherwise);
recorded so the next review does not repeat the work:

- **Trainer command channel** (`riding/application/trainer-channel.ts`, `infrastructure/gateways/
ble/command-channel.ts`): request/reply pairing, one write at a time, 30 s reply timeout,
  `close()` settling the pending reply, `stalled` blocking later commands, fresh control requested
  after reconnect. The 2026-12-18 B1 fix holds: `erg(false)` sends behind the in-flight command and
  `inFlight` counts both.
- **BLE codecs** (`devices/infrastructure/acl/{ftms,gatt-sensors,fe-c}.ts`): FTMS indoor-bike and
  treadmill flag order (inverted speed bit, 5-byte energy block, midnight-safe ordering), feature
  bit indices, range rejection instead of clamping, CSC/CPS wraparound clocks, HR `0 → null`.
- **Ride totals and timing** (`riding/ui/cockpit.ts`): energy and distance only from measured power
  and speed, no fill for paused or jumped ticks, `null` kept as `--`; the session clock (not tick
  count) drives elapsed time, and the timer runs in a worker.
- **Analysis maths** (`shared-kernel/load-math.ts`, `analysis/domain/performance/compute.ts`): rolling
  windows reset on nulls and time jumps so the index cannot go negative, the 80 % coverage gate
  blocks a bogus NP, the rate scaling matches "3600 s at threshold = 100", non-positive thresholds
  and non-monotonic timestamps are refused, and empty windows yield no row instead of `-Infinity`.
- **Parsers and codecs** (`formats/{zip,fit,polyline,swf}.ts`, `strava.ts` bounds): directory
  overlaps, CRC, expansion ratio, UTF-8 names, data descriptors, `unchunk` bounds, iterative
  simplification, SWF depth/repeat/step caps. `parseFit` is genuinely synchronous.
- **Restore atomicity** (`persistence/infrastructure/restore.ts`, `backup.ts`): clear + re-add in
  one transaction with a post-count, pre-restore checkpoint taken only after full validation, a
  Web Lock across capture → replace, and typed tokens enforced in the application layer. (The row
  _schemas_ are BK1/BK2; the transaction logic is sound.)
- **Key handling**: Intervals key and Mistral key in `localStorage` only, never in a URL, query,
  backup or error message, header-only with `credentials: 'omit'`, `redirect: 'error'`,
  `no-referrer`. CSP `connect-src` matches every call site exactly; `tests/agentic/csp.test.ts`
  derives it from source.
- **Ride refusal of remote I/O**: all six Intervals use cases check `riding()` before their first
  request, `AskAdvisor`/`providerGateway`/`ConnectAiProvider` refuse before any I/O, no ride screen
  links to `/chat`, and the service worker refuses a waiting update while `/player` is open.
- **Goal-plan integrity**: `plan.idb.ts` refuses a stale `expectedRevision`, returns `ok(false)` for
  a replayed audit id, and `saveGenerated` checks both keys before either insert in one
  transaction; `RevisePlan` replays by `toolCallId`, caps changes at 10 and takes workout metadata
  from the catalog, never the model.
- **Dates**: `shared-kernel/calendar-core.ts` rejects invalid zones rather than falling back to
  UTC and handles 23/25-hour days; `coaching/domain/services/dates.ts` is UTC arithmetic with
  `getUTCDay`. (The mixed UTC/local _usage_ is CO3/CO4; the primitives are right.)
- **Layering and events**: cross-context imports stay on `domain/ports`, `application/dto` and
  `application/queries`; all 47 emitted event names exist in an `EventMap`; no applied migration
  body was ever edited (only headers and flag comments).
- **UI main-thread budget**: the live map path is the capped LTTB window (600 points), Canvas
  draws once per snapshot, no DOM/SVG per sample, and no `setInterval`/`rAF` loop exists in ride
  code other than the timer worker.

## Carried over and re-checked

The 2026-12-18 findings B1, B2, B3, B4, B5, B7, B8, S1-S4 and N1-N3 were spot-checked where this
review touched their code; the fixes hold (see the trainer channel and heatmap notes above). Its
B6 (a tab on an older shell) is now covered by `+error.svelte` being missing (UI1) rather than by a
banner.

## Not established, need a decision or a probe

- **`displayPath` ignores longitude** (`outdoor/application/queries/display-path.ts:20` feeds LTTB
  only `[index, lat]`). An east-west excursion at near-constant latitude could be cut from the
  chart. No probe was built; worth a fixture test before changing it.
- **`decodeSegment` fabricates `at: 0`** for a short `at` sidecar (`acl/polyline.ts:58`), i.e. a 1970
  timestamp, against rule 4. Reachable only with a hand-corrupted row.
- **`openTrainingDB` calls `indexedDB.databases()`** with no feature test (`db.ts:183`). Fine for
  a Chromium-only target, but `persistence/CONTEXT.md` promises to report unsupported platforms.
- **The pre-upgrade capture connection has no `blocking` handler** (`db.ts:186-197`), so a second
  tab can block an upgrade while the first is still capturing, and the shell tells the user to
  close tabs that are about to release on their own.
- **Two tabs each running `SyncIntervals`** rely on the `lastRunAt` write at run start to stay
  apart; there is a small window for duplicate requests (Intervals.icu de-duplicates by external
  id, so no duplicate activity was shown).
- **`ImportState.seen` grows unbounded** in one `localStorage` value; ~100k activities would be
  needed to hit quota, which is not realistic today.
- **`AiSettings` claims the key is "sent only to its approved origin"** — true, but the settings
  panel also lets the model be chosen per conversation, so the disclosure should name the model,
  not just the origin.

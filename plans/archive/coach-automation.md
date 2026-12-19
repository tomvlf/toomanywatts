# Coach automation: deduce what the coach needs from saved activities

Ticket: requested in session 2026-12-19 ("plan all 1-7"). Status: **approved 2026-12-19 ("all yes": every
recommendation Q1-Q12 accepted, Q8 replaced by Phase 0). Done 2026-12-19; archived with the execution record at the end.** Owner decision 2026-12-19: giving an Intervals.icu API
key is consent to sync with Intervals.icu in any way, in the background (Phase 0).

Researched 2026-12-19 on `main` @ `d413005` (threshold heart rate estimates for rides and runs
already merged: `hrCurve`, `hrPower`, `hrSpeed` stored per activity, PERFORMANCE_VERSION 4).

## What the code says today, per item

| #   | Item                                          | Where it lives now                                                                                                                                  | Finding                                                                                                                                                                                                                                                                                                                      |
| --- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Match imported activities to planned sessions | `coaching/application/use-cases/ReviewSession.ts`, `coaching/application/queries/plan-calendar.ts`, `acl/analysis-activity-reader.ts`               | A session closes only from `SessionSaved` with explicit `planId` + `plannedSessionId` (cockpit rides). Strava and Intervals.icu imports never close one. The calendar already lays activities beside sessions by **local** day (`localDay`), display only.                                                                   |
| 2   | Missed sessions under declared coverage       | `AdaptAfterMissedSessions.ts`, `ConfirmMissedSessions.svelte`, `analysis/domain/model.ts` (`recordingCoverageId`)                                   | Misses need explicit confirmation. CONTEXT: "absence of a recording is never taken as proof". The coverage model already says: "Only this statement lets absence of a recording mean no training." Nothing uses it for misses yet.                                                                                           |
| 3   | Suggest threshold updates without a tap       | `analysis/application/queries/threshold-overview.ts`, `analysis/ui/ThresholdSummary.svelte`                                                         | FTP raises itself (EstimateFtpHistory, RaiseFtpFromRecording). The Athlete strip suggests FTP or pace (critical speed). Threshold HR has estimates (`readHrEstimates`) but no suggestion in the strip and nothing on Coach.                                                                                                  |
| 4   | Prefill plan setup from history               | `coaching/ui/CreatePlan.svelte`, `TrainingDays.svelte`                                                                                              | A first plan starts with empty days; `dailyMinutes`/`dailySport` come only from a saved plan. `DoneActivityReader` already lists activities with local days.                                                                                                                                                                 |
| 5   | Intervals.icu wellness                        | `integrations/infrastructure/acl/intervals-json.ts` (`parseLatestWeight`), `ImportThresholds.ts`, `analysis.wellness` (Hooper only, `analysis-002`) | Wellness is fetched today only for weight. Every Intervals.icu request is one the athlete chose (integrations CONTEXT). The OpenAPI `Wellness` schema has `restingHR`, `hrv`, `hrvSDNN`, `sleepSecs`, `sleepScore`, `sleepQuality`, `soreness`, `fatigue`, `stress`, with **no documented scale** for the subjective fields. |
| 6   | Session RPE prefill                           | `analysis/ui/SessionEffortRating.svelte` on `/activity/[id]`                                                                                        | CR-10 integer 0-10 or null, typed by the athlete. The 3-day RPE guardrail reads it.                                                                                                                                                                                                                                          |
| 7   | Heart rate drift and aerobic base             | `Performance.decoupling`, `hrPower`, `hrSpeed`, `coaching/ui/RoadReport.svelte`                                                                     | Decoupling is stored per activity but read by nothing on Coach. The steady stretches stored for threshold HR give "heart rate at a given effort" per activity for free.                                                                                                                                                      |

## Phases

Each step is one branch (`<ctx>/<task>` in its own `../tmw-<task>` worktree), merged locally into
`main` with `--no-ff` after `npm run check:prepush` passes; nothing is pushed unless the owner asks.
Every automatic change the coach makes carries a stable rule ID and its reason in the audit, like
the existing rules. Each step that changes a coach rule also updates `docs/coach-explained.html`
and the coaching CONTEXT.md.

### Phase 0: background Intervals.icu sync (owner decision, replaces Q8)

Verified when: with a key saved, new Intervals.icu activities, wellness, planned workouts,
thresholds and weight arrive without a tap, new local activities upload by themselves, and
nothing is sent during a ride or without a key.

#### Step 0.1: Platform rule change (Size: XS)

- Acceptance criteria:
  - AGENTS.md rule 3 and the integrations CONTEXT say: a saved Intervals.icu key is consent to
    sync with Intervals.icu in both directions in the background; still never during a ride,
    still only to `https://intervals.icu`, still nothing without a key. Disconnect or Erase stops
    it.
  - The Connect screen states this once, before the key is saved (AGENTS rule 3 disclosure).
- Verification command: `npm run test:agentic`, `npm run lint`
- Files likely touched: `AGENTS.md` (CODEOWNERS: its own branch, owner approval),
  `integrations/CONTEXT.md`, the Connect UI.
- Test seams: agentic rule tests.
- Blocked by: none

#### Step 0.2: Background sync runner (Size: M)

- Acceptance criteria:
  - With a key, one sync runs when the app becomes idle after start, when the device comes back
    online, and at most once an hour while open: import new activities (the existing resumable
    ImportHistory, last 7 days rechecked), refresh planned workouts, thresholds and weight, and
    wellness (Step 4.1), then upload new local rides and runs not yet in the UploadLedger.
  - Holds while a ride runs (RideInProgress) and while an import runs; never on a ride page;
    yields between files like the analysis queue (no main-thread task over 50 ms).
  - Failures (offline, refused key, rate limit) are reported once in the Intervals.icu panel and
    retried at the next trigger, never shown as success; a refused key stops syncing until
    reconnected.
- Verification command: `CTX=integrations npm run test:unit:ctx`, an integrations e2e with a
  mocked Intervals.icu origin
- Files likely touched: `integrations/application/use-cases/SyncIntervals.ts` (new),
  `UploadActivity.ts` (upload many), `ImportHistory.ts` (background mode),
  `integrations/module.ts`, `composition.ts`, the Intervals.icu panel (last sync, last error).
- Test seams: the runner over fake gateway, ledger, clock and ride-in-progress; one e2e.
- Blocked by: 0.1

### Phase 1: the plan follows your training (items 1, 2)

Verified when: an imported activity closes its planned session with no tap, and under declared
coverage a past session with no activity turns missed by itself; both show their rule in the audit.

#### Step 1.1: Match activities to planned sessions (Size: M)

- Acceptance criteria:
  - After an import or any analysis run, each `planned` session dated today or earlier is closed by
    an unlinked, non-simulated activity of the same sport on the same local day (Q1); several
    candidates pair by closest duration to the planned minutes, ties by ID. One activity closes at
    most one session.
  - The review is the same `SessionReview` as a cockpit ride (duration and load deltas,
    `SessionReviewed`, adaptation after review) with rule `date-sport-match` instead of
    `planned-session-match`.
  - A wrong match can be undone from the plan view; that pair never matches again (Q2).
- Verification command: `CTX=coaching npm run test:unit:ctx`, `npx playwright test e2e/coaching.spec.ts`
- Files likely touched: `coaching/domain/services/session-match.ts` (new, pure),
  `coaching/application/use-cases/MatchActivitiesToPlan.ts` (new), `ReviewSession.ts` (extract the
  review builder into the domain), `coaching/domain/model.ts` (rejected pairs on the plan),
  `coaching/module.ts`, `composition.ts` (subscribe to `AnalysisQueueDrained`), `PlanWeek.svelte`
  (unlink), `coaching/CONTEXT.md`, `docs/coach-explained.html`, `e2e/coaching.spec.ts`.
- Test seams: the pure matcher (`session-match.test.ts`); the use case over the in-memory plan
  repository and a fake `DoneActivityReader`; one e2e flow seeding a plan plus an imported ride.
- Blocked by: none

#### Step 1.2: Inferred misses under declared coverage (Size: M)

- Acceptance criteria:
  - A `planned` session dated on or after the coverage date, with no matching activity once the
    grace period has passed (Q3), turns missed through `AdaptAfterMissedSessions` with rule
    `coverage-inferred-miss`. It runs on app start, after matching and on
    `RecordingCoverageDeclared`. Without coverage, nothing changes.
  - An activity that arrives later closes an inferred miss as completed; a miss you confirmed
    stays missed (Q4). Missed work is still never made up.
  - The CONTEXT invariant is reworded: absence counts as a miss only under the coverage statement.
- Verification command: `CTX=coaching npm run test:unit:ctx`, the coaching e2e spec
- Files likely touched: `coaching/application/use-cases/InferMissedSessions.ts` (new),
  `AdaptAfterMissedSessions.ts` (accept an inferred reason), `coaching/domain/model.ts` (miss
  origin), `composition.ts`, `ConfirmMissedSessions.svelte` (inferred misses shown as such),
  `coaching/CONTEXT.md`, `docs/coach-explained.html`.
- Test seams: the use case with a fixed clock and coverage on/off; the existing adaptation tests.
- Blocked by: 1.1

### Phase 2: prefills and proactive suggestions (items 4, 3, 6)

Verified when: a first plan opens with your usual days filled in, Coach points at a threshold that
moved, and the effort rating opens on a guess you can accept with one tap.

#### Step 2.1: Prefill the plan setup from history (Size: S)

- Acceptance criteria:
  - A first plan's days are prefilled from the last 8 full weeks (Q5): a weekday is on when you
    trained on it in at least 3 of them; its sport is the most frequent there; its minutes are the
    75th percentile of that weekday's daily minutes, rounded up to 15. Fewer than 4 weeks of
    history prefill nothing.
  - Changing a saved plan still starts from the saved plan.
- Verification command: `npx vitest related <changed files> --run`, coaching e2e "create plan" flow
- Files likely touched: `coaching/domain/services/availability-suggestion.ts` (new, pure),
  `coaching/application/queries/suggest-availability.ts` (new), `CreatePlan.svelte`,
  `routes/coach/+page.svelte`, `composition.ts`.
- Test seams: the pure suggestion function; one e2e assertion on the prefilled form.
- Blocked by: none

#### Step 2.2: Threshold suggestions for heart rate, shown on Coach (Size: M)

- Acceptance criteria:
  - `ThresholdOverview` gains an HR suggestion (heart rate at FTP or at threshold pace first, else
    best 20 minutes), compared as higher, lower or similar (not stronger/weaker).
  - The Athlete strip shows it with "Use", which fills the HR field (the form already keeps the
    other values).
  - Coach shows one link row to Athlete when any threshold estimate differs from the saved value
    by more than 2% (Q6). Nothing is saved without a tap; FTP keeps raising itself as today.
- Verification command: `CTX=analysis npm run test:unit:ctx`, `npx playwright test e2e/analysis.spec.ts e2e/coaching.spec.ts`
- Files likely touched: `threshold-overview.ts`, `threshold-review.ts`, `ThresholdSummary.svelte`,
  `ThresholdHistory.svelte` (`fill` for HR), `routes/athlete/+page.svelte`, a coaching query/ACL for
  the Coach row, `CoachToday.svelte` or the "where you stand" block.
- Test seams: `threshold-overview.test.ts`; e2e on Athlete and Coach.
- Blocked by: none

#### Step 2.3: Session RPE guess (Size: S)

- Acceptance criteria:
  - An unrated activity with TSS and duration opens its rating on a guess (Q7): intensity factor
    `sqrt(TSS / (hours x 100))` mapped onto CR-10 after Coggan's level table (under 0.56 -> 1,
    under 0.76 -> 3, under 0.91 -> 4, under 1.06 -> 6, under 1.21 -> 8, else 9), at least 7 when the
    activity holds 10 or more minutes above 105% of threshold.
  - The guess is saved only when you press Save; the RPE guardrail reads saved values only.
    Without TSS there is no guess.
- Verification command: `npx vitest related <changed files> --run`, the activity e2e spec
- Files likely touched: `analysis/domain/rpe-estimate.ts` (new), the activity detail query/DTO,
  `SessionEffortRating.svelte`, `analysis/CONTEXT.md`.
- Test seams: the pure mapping; one e2e on `/activity/[id]`.
- Blocked by: none

### Phase 3: heart rate drift and aerobic base (item 7)

Verified when: Coach shows how your heart rate at a given effort compares with your usual, and
whether your last long session shows an aerobic base, without changing the plan.

#### Step 3.1: Aerobic signals on Coach, informational (Size: M)

- Acceptance criteria:
  - Per sport, each recent activity with at least 3 steady stretches gets its mean offset from the
    90-day heart-rate-at-effort line fitted without it ("bpm vs usual"). Coach flags when the last 3
    such activities are each 5 bpm or more above (Q11).
  - The newest session of at least 90 minutes shows its decoupling against Friel's 5% mark.
  - No planning or guardrail rule reads either (Q11); the CONTEXT says so.
- Verification command: `CTX=analysis npm run test:unit:ctx`, coaching e2e
- Files likely touched: `analysis/domain/aerobic-signals.ts` (new, reuses the `hr-estimate.ts`
  fit), `analysis/application/queries/aerobic-signals.ts` (new), a coaching ACL + query,
  `RoadReport.svelte` or the "where you stand" block, `docs/coaching-knowledge.md` (Buchheit 2014,
  Friel), `docs/coach-explained.html`.
- Test seams: the pure offset/flag function; the query over a memory reader; one e2e.
- Blocked by: none

### Phase 4: Intervals.icu wellness (item 5)

Verified when: one tap brings resting HR, HRV and sleep from Intervals.icu into the app, and the
HRV guardrail fires or reports unavailable in the road report.

#### Step 4.1: Fetch wellness from Intervals.icu (Size: S)

- Acceptance criteria:
  - Run by the background sync (Step 0.2) and on Refresh: `GET /athlete/{id}/wellness` for the
    last 60 days (after the first run, from the newest stored day); the ACL keeps
    `restingHR` (30-120), `hrv` as rMSSD ms (5-300), `sleepSecs` (0-86 400) and `sleepScore`
    (0-100), dropping out-of-range values to null. Subjective fields are not read (Q9).
  - Failures (offline, refused key, rate limit) are reported, never retried silently.
- Verification command: `CTX=integrations npm run test:unit:ctx`
- Files likely touched: `intervals-json.ts`, `intervals.http.ts`, `integrations/domain/ports.ts`,
  `ImportWellness.ts` (new), the Calendar/Settings refresh UI, `integrations/CONTEXT.md`.
- Test seams: ACL parse tests on a recorded reply; the use case over a fake gateway.
- Blocked by: 0.2

#### Step 4.2: Store morning readings (Size: M)

- Acceptance criteria:
  - A new `analysis.morning` store (migration `analysis-014.ts`, appended, coordinated) holds one
    reading per local day with its source; the Hooper check-in store and its "entered only here"
    completeness rule stay as they are.
  - Backups include the readings; erase removes them.
- Verification command: `npm run check` (migration tests), `CTX=analysis npm run test:unit:ctx`
- Files likely touched: `persistence/migrations/analysis-014.ts`, an analysis repository + memory
  fake, `RecordMorningReadings.ts` (new), `formats/backup.ts`, the integrations ACL into analysis.
- Test seams: migration test on fake IndexedDB; backup round-trip test.
- Blocked by: 4.1

#### Step 4.3: HRV guardrail (Size: M)

- Acceptance criteria:
  - Rule `hrv-below-baseline` (Q10): when the 7-day mean of ln rMSSD falls below the 60-day mean
    minus 0.5 SD, today's planned hard session becomes the existing easy substitution. It needs at
    least 14 readings in 60 days and one in the last 3 days; otherwise it is reported unavailable.
  - Resting HR is shown, not acted on. The road report lists the new check.
- Verification command: `CTX=coaching npm run test:unit:ctx`, coaching e2e
- Files likely touched: `coaching/domain/services/adaptive.ts`, the adaptation evidence ACL and
  DTO, `road-report.ts`, `RoadReport.svelte`, `docs/coaching-knowledge.md` (Plews et al. 2012;
  Kiviniemi et al. 2007), `docs/coach-explained.html`, `coaching/CONTEXT.md`.
- Test seams: the guardrail as a pure rule with fixed readings; one adaptation test.
- Blocked by: 4.2

## Decision log

| Decision                           | Chosen option                                                                         | Why                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Who links an activity to a session | Coaching keeps the match in its own review/audit; Analysis recordings are not written | Cross-context rule: reference foreign data by ID only                                              |
| Day used for matching              | The activity's local day, as the Calendar already shows it                            | The athlete sees the same pairing the coach uses                                                   |
| Order                              | 0.1 -> 0.2 -> 1.1 -> 1.2 -> 2.1 -> 2.2 -> 2.3 -> 3.1 -> 4.1 -> 4.2 -> 4.3 (Q12)       | Biggest gap first; the migration and the new guardrail last                                        |
| Intervals.icu consent (Q8)         | A saved key is consent to background sync both ways; never during a ride              |                                                                                                    |
| "bpm vs usual" baseline (3.1)      | The line through the 90 days without the last three compared activities               | Fitting each without only itself let a run of raised days lift its own baseline (found in testing) |

## Not yet specified

- Phase 4: the scale of Intervals.icu's subjective wellness fields is undocumented in its OpenAPI
  spec (no enum, range or direction). Only relevant if Q9 is answered "map them".
- Phase 2.3: whether the Coggan table fits interval sessions; the zone bump is a guess to verify
  against a few of the owner's rated activities at pickup.

## Always / Never

- Always: rule ID and reason in the audit for every automatic change; missing data stays null and
  reported unavailable; one branch per step; prepush before merging; minimal UI text.
- Never: Intervals.icu requests during a ride or without a saved key; saving a pace or HR threshold without a tap; deriving
  the Hooper check-in; make-up load for misses; changing plan phases from decoupling or drift;
  pushing without the owner asking.

## Progress

| Step | Status                                                                                                                               |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 0.1  | done (6aaec50)                                                                                                                       |
| 0.2  | done: SyncIntervals; holds on rideInProgress and a running import (no separate ride-page check)                                      |
| 1.1  | done: MatchActivitiesToPlan after analysis and PlanGenerated; Unlink in the week view only                                           |
| 1.2  | done: InferMissedSessions on start, after analysis and on coverage; inferred misses keep missedBy, no extra UI marker                |
| 2.1  | done: SuggestAvailability prefills a first plan; sport counted once per day                                                          |
| 2.2  | done: hrSuggestion on the overview; Coach shows one link row per planned sport that moved                                            |
| 2.3  | done: guessSessionRpe in the activity detail; preselected, saved only on Save                                                        |
| 3.1  | done: readAerobicSignals; the last 3 compared against a baseline without them (not each against all others)                          |
| 4.1  | done: ImportWellness as a SyncIntervals step (background and on connect; no separate Refresh button)                                 |
| 4.2  | done before 4.1: analysis.morning (analysis-014, v29), RecordMorningReadings; 4.1 writes into it                                     |
| 4.3  | done: rule `guardrail-hrv-below-baseline`; adaptation also rechecks on new morning readings; needs 3 readings in the last 7 days too |

## Execution record

Every step was merged into local `main` with `--no-ff`; nothing was pushed.

| Step | Merge   | What shipped                                                                                    |
| ---- | ------- | ----------------------------------------------------------------------------------------------- |
| 0.1  | 6aaec50 | AGENTS.md and integrations CONTEXT: a saved Intervals.icu key is consent to background sync     |
| 0.2  | 877c0bb | `SyncIntervals`: on idle start, on reconnect and hourly; holds during a ride or an import       |
| 1.1  | 6b2adce | `MatchActivitiesToPlan`: an activity closes the planned session of its local day and sport      |
| 1.2  | 1b3e89b | `InferMissedSessions`: under declared coverage an absent session counts as missed after 2 days  |
| 2.1  | e8a3c99 | `SuggestAvailability`: a first plan's days start from the last 8 weeks                          |
| 2.2  | 3059e9a | Threshold heart rate suggestion on Athlete; Coach links to a threshold that moved               |
| 2.3  | 44c9ea7 | `guessSessionRpe`: the effort rating opens on a guess, saved only on Save                       |
| 3.1  | 6852dc9 | `readAerobicSignals`: heart rate against your usual and decoupling on Coach, information only   |
| 4.2  | 098e7ef | `analysis.morning` store (migration analysis-014, v29) and `RecordMorningReadings`              |
| 4.1  | 3e8ed94 | `ImportWellness`: resting HR, HRV and sleep from Intervals.icu as a sync step                   |
| 4.3  | 2941f10 | `guardrail-hrv-below-baseline`: low 7-day HRV against your 60 days makes today's hard work easy |

Deviations from the plan:

- 0.2: the ride hold uses the app's ride-in-progress flag; there is no separate check on the ride page.
- 1.1: Unlink exists in the Calendar week view only.
- 1.2: an inferred miss keeps `missedBy: 'coverage'` but has no separate marker on screen.
- 2.2: Coach shows one link row per planned sport whose threshold moved.
- 3.1: the last 3 activities are compared against a baseline without them, so a run of raised
  days cannot lift its own baseline.
- 4.2 was built before 4.1, so the sync had a store to write into.
- 4.1: wellness is fetched only as part of the background sync and on connect; there is no
  separate Refresh button.
- 4.3: the HRV check also needs 3 readings in the last 7 days, so a 7-day mean of one morning
  is never acted on. New morning readings recheck the newest plan. The `0.5 × SD` threshold is
  cited from Plews et al. 2013 (Sports Med, doi:10.1007/s40279-013-0071-8).

Verification: every step passed `npm run check:prepush` before its merge, with the PWA e2e on
port 4191 because another session held 4173. The last gate (4.3): unit 352 files, 1,891 passed
and 2 skipped; agentic 37 passed; PWA e2e 12 passed; the container image built (Trivy is not installed, so no image scan).

Open: none from this plan. Not pushed.

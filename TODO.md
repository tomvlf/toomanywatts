# Todo

Every open task, with what blocks it. Details live in the linked plans. Mark a task done in the same
branch that finishes it.

Plans: [december backlog](plans/pending/december-backlog.md) (DB),
[named climbs](plans/pending/named-climbs.md) (NC),
[goal-based coaching](plans/pending/goal-based-coaching.md) (GB),
[question-driven coach research](proposals/question-driven-coach/README.md),
[code review 2026-12-18](plans/archive/code-review-2026-12-18.md) (CR, done),
[code review 2026-12-22](plans/archive/code-review-2026-12-22.md) (done).

## December backlog

| Step    | Task                                                                                                                                                                                    | Blocked by                    | Status |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------ |
| DB 0.1  | This todo list                                                                                                                                                                          | –                             | done   |
| DB 1.1  | Clean-room behaviour spec from public sources (FTMS, simulator; FE-C parked)                                                                                                            | –                             | done   |
| DB 1.2  | Simulator rewrite                                                                                                                                                                       | DB 1.1                        | done   |
| DB 1.3  | FTMS start sequence rewrite                                                                                                                                                             | DB 1.1                        | done   |
| DB 1.3b | FTMS control robustness from the spec: show a refused Start, 30 s reply timeout, no commands after a timeout until reconnect, re-request control after Control Permission Lost or Reset | –                             | done   |
| DB 1.4  | FE-C over BLE rewrite                                                                                                                                                                   | owner: FE-C sources (parked)  | parked |
| DB 1.5  | Remove WCPS, "Reconnect as FTMS" for saved devices                                                                                                                                      | DB 1.1                        | done   |
| DB 1.6  | Close the GPL debt (five non-permissive rows left: FE-C ×2, reconnector, FTMS, gatt-sensors); owner's hardware test                                                                                                                               | DB 1.4                        | open   |
| DB 2.1  | Pure protocol detection                                                                                                                                                                 | DB 1.5                        | done   |
| DB 2.2  | One picker, then detect                                                                                                                                                                 | DB 2.1                        | done   |
| DB 2.3  | One Connect button; reconnect permitted devices                                                                                                                                         | DB 2.2                        | done   |
| DB 3.1  | Year heatmap fits the width                                                                                                                                                             | –                             | done   |
| DB 3.2  | Persistent storage by default                                                                                                                                                           | –                             | done   |
| DB 3.3  | Calendar under Plan                                                                                                                                                                     | –                             | done   |
| DB 3.4  | Climb map shows only the climb                                                                                                                                                          | –                             | done   |
| DB 3.5  | Climb page without the power diagram                                                                                                                                                    | –                             | done   |
| DB 3.5b | Remove the "random info" heading on the climb page — heading no longer exists in the page or its history; nothing to remove                                                                                              | –                             | done   |
| DB 3.6  | Climb pages follow the theme                                                                                                                                                            | –                             | done   |
| DB 4.1  | Coarser, banded climb profile                                                                                                                                                           | DB 3.6                        | done   |
| DB 4.2  | Diagnose low climb counts                                                                                                                                                               | owner: climbs and export (Q6) | done   |
| DB 4.3  | Fix the low-count cause                                                                                                                                                                 | DB 4.2                        | done   |
| DB 5.1  | Plan calendar read model                                                                                                                                                                | –                             | done   |
| DB 5.2  | Calendar page                                                                                                                                                                           | DB 5.1, DB 3.3                | done   |
| DB 5.3  | Coach page redesign                                                                                                                                                                     | DB 5.2                        | done   |
| DB 5.4  | Home dashboard                                                                                                                                                                          | DB 5.1                        | done   |
| DB 6.1  | Cockpit focus layout                                                                                                                                                                    | –                             | done   |
| DB 6.2  | Live power, gap gauge, zone pill                                                                                                                                                        | DB 6.1                        | done   |
| DB 6.3  | Workout profile and control bar                                                                                                                                                         | DB 6.1                        | done   |
| DB 7.1  | Intervals.icu platform branch (CSP, privacy)                                                                                                                                            | owner approval                | done   |
| DB 7.2  | Connect and upload rides                                                                                                                                                                | DB 7.1                        | done   |
| DB 7.3  | Import history                                                                                                                                                                          | DB 7.2                        | done   |
| DB 7.4  | Planned workouts and thresholds                                                                                                                                                         | DB 7.3, DB 5.2                | done   |
| DB 8.1  | Heatmap renderer prototype (measurements)                                                                                                                                               | –                             | done   |
| DB 8.2  | Line index in the worker                                                                                                                                                                | DB 8.1                        | done   |
| DB 8.3  | Tile renderer                                                                                                                                                                           | DB 8.2, owner: colours (Q14)  | done   |
| DB 8.4  | Heatmap page and dependencies                                                                                                                                                           | DB 8.3                        | done   |

## Named climbs

| Step       | Task                                                   | Blocked by           | Status |
| ---------- | ------------------------------------------------------ | -------------------- | ------ |
| NC 2.1     | Catalog schema and build script                        | –                    | done   |
| NC 2.2a    | CycleTrip import                                       | NC 2.1               | done   |
| NC 2.2b    | Belgian hellingen done; Ventoux from Sault still missing from the catalog | NC 2.1               | partial |
| NC 2.3     | Calibration on real rides                              | owner: Strava export | done   |
| NC 3.1–3.4 | Attempt store, catalog gateway, worker matching, queue | NC 2.x               | done   |
| NC 4.1–4.3 | Projections, UI, docs                                  | NC 3.x               | done   |
| NC 5.1     | Offline packs                                          | –                    | done   |
| NC 6.1     | "Name this climb"                                      | NC 4.x               | done   |

## Goal-based coaching

| Step   | Task                                                                | Blocked by                | Status |
| ------ | ------------------------------------------------------------------- | ------------------------- | ------ |
| GB 0.0 | Goal-based coaching plan and TODO entry                             | –                         | done   |
| GB 0.1 | Decision record and versioned goal-template/evidence contract       | ~~owner: template constants~~ | done   |
| GB 0.2 | Extract pure guardrail evaluators without changing legacy behaviour | –                         | done   |
| GB 0.3 | Form/composition seams and characterization tests                   | –                         | done   |
| GB 1.1 | Goal domain contracts, DTOs, ports and in-memory fakes              | GB 0.1                    | done   |
| GB 1.2 | Shared UTC/local calendar core with DST coverage                    | –                         | done   |
| GB 2.1 | Analysis rolling 56-day local goal-history query                    | GB 1.1, GB 1.2            | done   |
| GB 2.2 | Coaching goal-history ACL, port, fake and registration              | GB 2.1                    | done   |
| GB 3.1 | Pure Required/Demonstrated/Projected goal assessment                | GB 1.1, GB 2.2            | done   |
| GB 3.2 | Versioned goal trajectory, templates and checkpoints                | GB 0.1, GB 3.1            | done   |
| GB 3.3 | Read-only goal assessment preview and UI                            | GB 0.3, GB 3.2            | done   |
| GB 4.1 | Local slots, session prescription and deterministic goal planner    | GB 3.2                    | done   |
| GB 4.2 | Goal generation, planning worker and atomic audit                   | GB 4.1                    | done   |
| GB 4.3 | Mode selection, days-only UI and replacement-plan flow              | GB 0.3, GB 3.3, GB 4.2    | done   |
| GB 5.1 | Workout metadata/scalable-variant plumbing; no values authored      | GB 1.1                    | done   |
| GB 5.2 | Goal workout-catalog ACL and core planner integration               | GB 4.2, GB 5.1            | done   |
| GB 6.1 | Warning-only evaluation/audit/UI plus temporary goal-mode mutation guard | GB 0.2, GB 4.2       | done   |
| GB 6.2 | Goal replanning, goal-sport history, `PlanGenerated` and mode dispatch | GB 2.2, GB 4.2, GB 6.1 | done — replanning lives in `AdaptGoalPlan` with full mode dispatch on main; `PlanGenerated` emission and load-method filtering landed in `feat/goal-coaching-completion` |
| GB 6.3 | AI command contract, saved-mode dispatch and structured question intake | GB 4.3, GB 6.2       | done (contract + dispatch in `feat/goal-coaching-completion`); question-driven free-text intake stays a proposal |
| GB 7.1 | Backup/restore, offline existing catalog, question-driven E2E and docs | GB 4.3, GB 5.2, GB 6.3 | partial — goal-field backup round-trip test added; activity-driven replanning E2E still open |
| GB 7.2 | Full verification and staged rollout with legacy default            | GB 7.1                    | open   |

GB 5.1/5.2 (`eeb0da9`) and GB 6.1 (`2717252`) are on `origin/main`. Session 5's open corrections
were superseded by the template-based redesign (specificity removed, explicit template choice);
the two that remained — `PlanGenerated` emission and load-method filtering — are implemented in
`feat/goal-coaching-completion`. See the
[session plan](plans/pending/goal-based-coaching.md#sessions) and
[the reconciliation proposal](proposals/todo-reconciliation/README.md).

## Code review 2026-12-18

| Step    | Task                                                                    | Blocked by                  | Status |
| ------- | ----------------------------------------------------------------------- | --------------------------- | ------ |
| CR 1.1  | ERG off hands the trainer to the rider even mid-command (B1)            | –                           | done   |
| CR 1.2  | An emptied number field counts as absent (B3, B4)                       | –                           | done   |
| CR 1.3  | The cockpit reports every read failure (B7, N1)                         | –                           | done   |
| CR 2.1  | Measure the heatmap refresh (B2)                                        | –                           | done   |
| CR 2.2  | Decode tracks in the heatmap worker (B2), only if 2.1 finds over 200 ms | CR 2.1                      | done   |
| CR 2.3  | Named-climb pass dates without track decoding (B8)                      | –                           | done   |
| CR 3.1a | Say why an update waits, shell half (B5)                                | –                           | done   |
| CR 3.1b | The service worker posts `UPDATE_REFUSED` (B5)                          | owner: platform PR approval | done   |
| CR 3.2  | Other tabs learn about an applied update (B6, verify first)             | –                           | done   |
| CR 3.3  | Startup analysis fallback without `requestIdleCallback` (N2)            | –                           | done   |
| CR 4.1  | One trainer command channel (S4)                                        | CR phases 1–3               | done   |
| CR 4.2a | Ride session controller out of the cockpit page (S1)                    | CR phases 1–3               | done   |
| CR 4.2b | Start form and cockpit view as components (S1)                          | CR 4.2a                     | done   |
| CR 4.3  | Split `activity.ts` by reason to change (S2)                            | CR 4.2a                     | done   |
| CR 4.4  | Scheduling policies out of `composition.ts` (S3, N3)                    | CR 2.2                      | done   |

## Scaffold

| Task                                                                                               | Blocked by | Status |
| -------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Riding timer worker, session checkpoints, ride lifecycle update lock — all implemented; only the low-power phone profile (manual measurement) remains | –          | partial |
| Route navigation in the cockpit (planned route, high-accuracy GPS, off-course hints)               | –          | open   |

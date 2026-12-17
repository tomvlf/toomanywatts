# Todo

Every open task, with what blocks it. Details live in the linked plans. Mark a task done in the same
branch that finishes it.

Plans: [december backlog](plans/pending/december-backlog.md) (DB),
[named climbs](plans/pending/named-climbs.md) (NC).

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
| DB 1.6  | Close the GPL debt (FE-C row left); owner's hardware test                                                                                                                               | DB 1.4                        | open   |
| DB 2.1  | Pure protocol detection                                                                                                                                                                 | DB 1.5                        | done   |
| DB 2.2  | One picker, then detect                                                                                                                                                                 | DB 2.1                        | done   |
| DB 2.3  | One Connect button; reconnect permitted devices                                                                                                                                         | DB 2.2                        | done   |
| DB 3.1  | Year heatmap fits the width                                                                                                                                                             | –                             | done   |
| DB 3.2  | Persistent storage by default                                                                                                                                                           | –                             | done   |
| DB 3.3  | Calendar under Plan                                                                                                                                                                     | –                             | done   |
| DB 3.4  | Climb map shows only the climb                                                                                                                                                          | –                             | done   |
| DB 3.5  | Climb page without the power diagram                                                                                                                                                    | –                             | done   |
| DB 3.5b | Remove the "random info" heading on the climb page                                                                                                                                      | owner: which heading (Q4)     | parked |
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
| NC 2.2b    | Belgian hellingen and Ventoux from Sault               | NC 2.1               | done   |
| NC 2.3     | Calibration on real rides                              | owner: Strava export | done   |
| NC 3.1–3.4 | Attempt store, catalog gateway, worker matching, queue | NC 2.x               | done   |
| NC 4.1–4.3 | Projections, UI, docs                                  | NC 3.x               | done   |
| NC 5.1     | Offline packs                                          | –                    | done   |
| NC 6.1     | "Name this climb"                                      | NC 4.x               | done   |

## Scaffold

| Task                                                                                               | Blocked by | Status |
| -------------------------------------------------------------------------------------------------- | ---------- | ------ |
| Riding timer worker, session checkpoints, ride lifecycle update lock; profile on a low-power phone | –          | open   |
| Route navigation in the cockpit (planned route, high-accuracy GPS, off-course hints)               | –          | open   |

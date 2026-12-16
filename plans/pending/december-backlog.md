# December backlog: licence debt, devices, Plan section, climbs, cockpit, Intervals.icu, heatmap

Ticket: `TODO.md` (Q7). Requested 2026-12-16 as 17 items. Status: **approved 2026-12-16 (first
gate answered, see the decision log). Executing.** Q4, Q6 and Q14 are parked by the owner; their
steps wait.

Researched 2026-12-16 on `main` @ `a2bbc5f`, with v1 (`tomvlf/too-many-watts` @ HEAD, AGPL-3.0) and
OpenAthlete (`openathleteorg/openathlete`, AGPL-3.0) read as references only. Both are copyleft, so
only ideas and UX patterns carry over, never code (THIRD-PARTY.md policy, `license.test.ts`).

## What the code says today, per item

| # | Request | Where it lives now | Finding |
| --- | --- | --- | --- |
| 1 | Year heatmap always fits the screen width, no scrollbar | `analysis/ui/activities/YearHeatmap.svelte` | Cells are a fixed `1rem` in a `max-content` grid inside `overflow-x: auto`. 53–54 week columns need about 900 px, so phones and narrow windows scroll. Fitting a year on a 390 px phone leaves cells of about 5 px, below AGENTS rule 6 (≥16 px targets). Q3 decides |
| 2 | Repo todo list | none | Q7: `TODO.md` in the repo |
| 3 | Rewrite the GPL code from qdomyos-zwift | THIRD-PARTY.md "Ported sources" | Four qdomyos-zwift (GPL-3.0-only) ports: the simulator (`devices/domain/simulator.ts`), the FTMS start sequence (`gateways/ble/ftms.ts`), WCPS (`acl/wcps.ts`, `gateways/ble/wcps.ts`) and FE-C over BLE (`acl/fec.ts`, `gateways/ble/fec.ts`). The fixtures `wcps.json` and `fec.json` name qdomyos-zwift as a source too, and `devices/CONTEXT.md`, `credits.json` and `static/licenses.txt` describe its behaviour. Five more rows are v1 (AGPL-3.0-only) ports; v1 has other contributors (Q2), so those stay out of this backlog |
| 4 | Detect the device instead of making the rider choose a type | `devices/ui/DevicePicker.svelte`, `gateways/ble/ble-gateway.ts` | The rider picks one of nine protocols, then the browser picker is filtered on that protocol's services. Web Bluetooth can filter on all supported services at once and read the primary services after connecting |
| 5 | Intervals.icu integration | none in v2 | AGENTS rule 3 already allows "chosen Intervals.icu uploads". The CSP in `scripts/finalize.mjs` has no `connect-src`, so `default-src 'self'` blocks intervals.icu today (CODEOWNERS file) |
| 6 | Better ride cockpit, after v1 | `src/routes/player/+page.svelte`, `riding/ui/WorkoutPanel.svelte` | v2 shows the cockpit as a dark card under the page heading, with the app nav still on screen |
| 7 | Coach UI/UX after OpenAthlete | `src/routes/coach/+page.svelte` | Without a plan the page is one long form |
| 8 | Planned workouts in a calendar on the Calendar page | `src/routes/calendar/+page.svelte` | A placeholder. `PlannedSession` and `readActivityCalendar` already hold the data |
| 9 | Move Calendar to the Plan section | `app-shell/ui/nav.ts` | Calendar sits in the "Train" group; "Plan" holds only Coach |
| 10 | Climb page: remove the power diagram and the heading with random info | `src/routes/climbs/[id]/+page.svelte` | The power diagram is `ClimbAttemptChart`. The heading is parked (Q4) |
| 11 | Persistent storage on by default | `persistence/ui/StorageQuota.svelte`, `GetStorageQuota.ts` | `persist()` runs only from the Settings button. Nothing remembers the last result |
| 12 | Home: v1's dashboard with goals and next training | `src/routes/+page.svelte` | Home is a banner plus the built-in workout list |
| 13 | Climb map: only the climb | `analysis/ui/climbs/ClimbDetailMap.svelte` | The map draws `contextLines` for every track that rode the climb, plus the climb |
| 14 | Climb details follow the chosen theme | `climbs/[id]/+page.svelte`, `ClimbProfile.svelte` | Fixed dark hero and `theme="dark"` profile |
| 15 | Climb details less fine-grained | `ClimbProfile.svelte`, `queries/track-profile.ts` | Whole ride, per-segment grade colours |
| 16 | Some climbs still have a low count | `domain/terrain/climbGroups.ts`, `queries/climbs.ts` | Needs the athlete's data (Q6, parked) |
| 17 | Route heatmap that looks like Strava's | `analysis/ui/heatmap/HeatmapMap.svelte`, `domain/terrain/heatmap.ts` | Radial splats; colours parked (Q14) |

## Phases

Execution order (Q16): 0 → 3 next to 1 → 2 → 4 → 5 → 6 → 7 → 8. Each step is one branch, merged
locally into `main` with `--no-ff` after `npm run check:prepush` passes; nothing is pushed unless the
owner asks. Platform files (CODEOWNERS) go on their own branch and wait for the owner's approval.

The step details (acceptance criteria, verification commands, files, seams) are as researched on
2026-12-16; `TODO.md` lists every step with its blockers and status.

### Phase 0: Tracking
- 0.1 `TODO.md` with every step, its `Blocked by:` line, `SCAFFOLD.md`'s next tasks and the open
  named-climbs steps.

### Phase 1: qdomyos-zwift clean-room rewrite (licence debt)
Verified when: THIRD-PARTY.md has no GPL-3.0-only row, `license.test.ts` no longer allows
`GPL-3.0-only`, the devices suite passes, and the owner's FTMS trainer passes the hardware test.

Clean-room method. This session has read the derived files, so it does not write the new code. One
agent writes a behaviour spec from public sources only and never opens qdomyos-zwift or the current
derived files. Fresh agents implement from that spec and the existing ports and DTOs alone. The
derived files are deleted in the same branch as their replacement. Not legal advice.

- 1.1 Behaviour spec from public sources (`docs/clean-room/trainer-control.md`): FTMS 1.0, ANT+
  FE-C, Martin et al. (1998). No code; names reviewer and date. Owner reviews.
- 1.2 Simulator rewrite (`SimulatedTrainerGateway`), e2e simulator flows unchanged.
- 1.3 FTMS start sequence rewrite; the treadmill never starts automatically.
- 1.4 FE-C over BLE rewrite: pages 16, 25, 48, 49, 51; fixture from public documents only.
- 1.5 WCPS removed (Q1); a saved WCPS device shows "Reconnect as FTMS".
- 1.6 Close the debt: rows leave THIRD-PARTY.md, `credits.json`, `licenses.txt`, `license.test.ts`
  and `devices/CONTEXT.md`. Owner runs `TMW_HARDWARE=1 npx playwright test e2e/devices.spec.ts`.

### Phase 2: Detect devices instead of asking for a type
- 2.1 Pure `detectRoles(services, characteristics)`: FTMS before FE-C, CPS, CSCS, HRS, RSCS; one
  connection for a trainer that also exposes CPS.
- 2.2 `ConnectDevice('auto')`: one picker on every supported service, read primary services,
  detect, hand the GATT server to the gateway; unsupported devices are disconnected and reported.
- 2.3 One "Connect a device" button; type list behind "Advanced". Q15: permitted devices
  (`getDevices()`) reconnect on Start without a picker.

### Phase 3: Quick wins
- 3.1 Year heatmap fits 320–2560 px; Q3: under 16 px cells the grid is one tap surface with ≥48 px
  previous/next-day buttons; arrow keys as now.
- 3.2 Persistent storage requested at launch, outcome remembered; Settings shows the button only
  after a failed attempt; erase clears the key.
- 3.3 Calendar under Plan in the nav; URL unchanged.
- 3.4 Climb map draws only the climb, with start and top markers.
- 3.5 `ClimbAttemptChart` leaves the climb page; the heading part waits for Q4.
- 3.6 Climb pages follow the theme; `ClimbProfile` reads scheme tokens; AA checked.

### Phase 4: Climb data quality
- 4.1 Q5: profile of the climb only (+10% lead-in/run-out) in 250 m / 500 m / 1 km grade bands with
  labels, banded in the query.
- 4.2 Diagnose low counts on the athlete's export. Done: the archive replay exposed paths
  that bridged previously separate climb groups, plus compressed GPS-bearing GPX/TCX
  activities the importer rejected.
- 4.3 Fix the cause. Done: bridged groups are merged in stored climb history, and compressed
  GPX/TCX activities use the same local, bounded decode path as other Strava files.

### Phase 5: Plan section (Q8, Q9, Q10)
- 5.1 `GetPlanCalendar(from, to)` read model shared by Calendar, Coach and Home.
- 5.2 Calendar page: month grid from 700 px, week list on phones, "Ride this".
- 5.3 Coach page after OpenAthlete's athlete Plan view; stepper without a plan.
- 5.4 Home dashboard after v1's Overview; the workout list leaves Home.

### Phase 6: Ride cockpit after v1 (Q11: follow the theme)
- 6.1 Focus layout without app nav; v1's field order.
- 6.2 Live power, gap gauge and zone pill.
- 6.3 Workout profile with "Now" marker and fixed ≥48 px control bar.

### Phase 7: Intervals.icu (Q12, Q13)
- 7.1 Platform branch: CSP `connect-src`, AGENTS.md, privacy page, new `integrations` context.
  Owner approval.
- 7.2 Connect and upload rides (stable `toomanywatts:<id>` external ID).
- 7.3 Import history in resumable 31-day batches.
- 7.4 Planned workouts read-only in the calendar; FTP/weight as dated thresholds.

### Phase 8: Strava-style route heatmap
Q14 answered 2026-12-16: orange lines on the normal map, stronger where more rides share a road.

## Decision log

| Decision | Chosen option | Why |
| --- | --- | --- |
| References | v1 and OpenAthlete for ideas and UX only | Both are AGPL-3.0; v2 policy forbids copying copyleft code |
| Clean-room roles | Spec writer reads public specs only; fresh implementers get only the spec and the ports | This session has read the derived files |
| Q1 Trainer protocols | Rewrite simulator, FTMS start, FE-C; remove WCPS. Owner rides an FTMS trainer | Owner, 2026-12-16 |
| Q2 v1 code | Not relicensed: v1 has other contributors. The v1 rows stay | Owner, 2026-12-16 |
| Q3 Year heatmap | Fit the width; small cells become one tap surface with prev/next-day buttons | Owner, 2026-12-16 |
| Q4 Climb heading | Parked | Owner skipped |
| Q5 Climb profile | Climb only, fixed labelled grade bands | Owner, 2026-12-16 |
| Q6 Low counts | Parked | Owner skipped |
| Q7 Todo list | `TODO.md` in the repo | Owner, 2026-12-16 |
| Q8–Q10 Plan section | Calendar, OpenAthlete-style Coach, v1 Overview on Home; workout list leaves Home | Owner, 2026-12-16 |
| Q11 Cockpit colours | Follow the theme | Owner, 2026-12-16 |
| Q12–Q13 Intervals.icu | Full scope in a new `integrations` context; no plan push | Owner, 2026-12-16 |
| Q14 Heatmap colours | Strava-like: one orange, fewer to more activities, on the normal map in every scheme | Owner, 2026-12-16, from a Strava screenshot |
| Q15 Remembered devices | Reconnect permitted devices on Start | Owner, 2026-12-16 |
| Q16 Order | 0 → 3 next to 1 → 2 → 4 → 5 → 6 → 7 → 8 | Owner, 2026-12-16 |
| Landing a step | Branch per step, `check:prepush`, local `--no-ff` merge into `main`, no push | Owner, 2026-12-16 |
| Plan read model | One `GetPlanCalendar` query shared by Calendar, Coach and Home | Three pages must never disagree about a session |
| Compliance colours | From the coach's own session status | No second compliance rule beside the coach's |
| Heatmap renderer | Worker-rendered line-density tiles | Matches Strava's look; keeps the main thread free |
| Heatmap tiles (8.1) | 256 px tiles; four zoom bands 0–9, 10–12, 13–14, 15+ with 1 px Douglas-Peucker tolerance at each band's deepest zoom; buckets are the tiles of zoom 6, 10, 13, 15; 2 M points per band | Prototype, 2026-12-16, synthetic history around one town with drifting ~3 m GPS error: 5 M fixes keep 1.6 M points (14.6 MB as Float32 polylines), index built in 0.8 s; worst tile (zoom 8–10 over the busiest spot) 10–14 ms, median under 4 ms. CDP CPU throttling does not reach workers, so ×4 gives about 3.3 s build and 57 ms worst tile on a slow phone, off the main thread. 512 px tiles cost twice as much for no gain. Per-fix random noise (unrealistic) keeps 83% in the deepest band, hence the per-band budget |
| Line index storage (8.2) | New device-local store `analysis.heatmapLines` (migration analysis-010), outside backups like `riding.checkpoints`; erase clears it | Backups are JSON: a 15 MB typed-array index would bloat every file and not round-trip. The index is derived and rebuilt from the tracks |

## Always / Never

- Always: `--` for missing values, `Result` instead of exceptions, colocated tests, one branch per
  step, `npm run check:prepush` before commits, the DESIGN.md self-check for UI steps, platform
  files on owner-approved branches.
- Never: code from qdomyos-zwift, v1 or OpenAthlete; uploads nobody chose; Intervals.icu or any
  network call during a ride; AI changing plans; lowering coverage floors; editing applied migrations.

## Progress

See `TODO.md`.

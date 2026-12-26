# Second full review, 2026-12-25

Status: step 1 (review) in progress. Branch `platform/full-review-2`, worktree `../tmw-full-review-2`,
based on `origin/main` c113f191. No app code changed yet.

"Proven" means a test or measurement showed it. "Read" means seen in the code only.

## Baseline on c113f191

| Check | Result |
| --- | --- |
| `npm run lint` | pass, 0 errors, 0 warnings |
| `npm run test:unit` | pass: 3,491 passed, 3 skipped (also with the coverage floors) |
| `npm run test:agentic` | pass: 88 tests |
| `npm run build` | pass |
| e2e, PWA, container, speed | not run yet |

## Findings

| # | Severity | Where | What goes wrong | Evidence | Fix and risk |
| --- | --- | --- | --- | --- | --- |
| 1 ✔ | medium | `analysis/application/use-cases/jobs/RunAnalysisQueue.ts` and `jobs.ts` (`requeueForThresholds` skips pending jobs) | A threshold (FTP, pace, heart rate) changed while an activity is being analysed is lost for that activity. It keeps the load of the old threshold for good: 50 instead of 32 in the test | proven (queue test) | Remember the running job; put it back in the queue when a change arrived during the run. Low risk |
| 2 | high | `analysis/application/queries/coaching-planning-history.ts:90-101` | The coach reads FTP only from the snapshot saved with a ride recorded in this app. Someone who imports rides and enters an FTP on the Athlete page has power loads, but the coach reports "no FTP" and "limited" evidence: easy sessions only, 90 minutes in week one, low confidence. Running does use the entered pace | proven (12 imported rides, FTP 250: `ftpWatts` null, `limited`) | Use the FTP in effect from the history first, then the newest session FTP. Changes which plans get hard sessions, so **ask the user** |
| 3 ✔ | low | `EditThreshold.ts`, `RecordThresholdEntry.ts` | Changing only a body weight analyses every activity of the sport again from that date, although weight never changes a load | read | Emit the weight-only event that `RecordPastWeights` uses. Check the listeners first |
| 4 | none | `checkThresholdEntry`, `DeclareRecordingCoverage` | "Today" is the UTC day. Shortly after local midnight east of UTC today's date is refused as "in the future" | disproved: the date fields offer the same UTC day, so nobody is refused | None |
| 5 ✔ | medium | `analysis/application/queries/climbs.ts` (`getClimbAttempts`) | Reads up to 200 tracks and their samples one after another on the main thread for a climb ridden often | read, not measured | Fixed: the climb shows at once and its attempts follow, so the page no longer waits for them |
| 6 ✔ | low | same function | Without a track, or without its points, the whole ride's average power and heart rate are shown as the climb's | read | Return null, so `--` is shown |
| 7 | **high** | `coaching/domain/services/goal-session-prescription.ts` (`deriveIntensity`, long above 30 intensity minutes is hard) and `goal-season-planner.ts` (`matchWorkout`) | Every plan for an event. Once the week asks for more than 30 intensity minutes (from about week 3), the **long session becomes a hard workout**. A gran fondo plan then has a 196-minute interval workout plus a 98-minute one: 294 of 477 minutes (62%) in hard workouts, while the template asks for 20%. For runs the longest hard workout is 55 minutes, so the **long run disappears**: a marathon plan has none from week 4 and gives 190 of 330 minutes | proven (real planner, full catalogue, 12 weeks) | Keep the long session easy. Changes a training rule: **ask the user** |
| 8 | medium | `goal-workout-catalog-reader.ts` drops `emphasis`; `matchWorkout` looks only at duration | Event plans pick any hard workout of the right length: FTP tests are scheduled as training, "Holiday rides" gets anaerobic sprints nearly every week, the same workout returns five weeks in a row. The season planner excludes tests and varies | proven (same run) | Pass the emphasis on, leave out tests, prefer the phase's emphasis. Changes a training rule: **ask the user** |
| 9 ✔ | medium | `coaching/application/queries/road-report.ts:NOT_A_GUARDRAIL_RUN` misses `athlete-undo` | After taking back an AI change in a fitness plan, the undo's audit entry counts as a run of the safety checks. All nine checks then show "clear" although none ran, and a real warning of today disappears | read | Add the rule to the list, or mark real runs positively. Low risk |
| 10 | low | `coaching/domain/services/adaptive.ts` (`replaceHardSession`, `spaceHardSessions`) | In a fitness plan the athlete moves a hard session next to another one. The app warns and saves it, but the next automatic check replaces it with an easy workout | read | Report only; the evidence file says checks still apply. Question for the user |
| 11 ✔ | medium | `devices/infrastructure/gateways/ble/ble-gateway.ts` (`open`) | A Bluetooth connect that takes longer than 20 seconds is given up, but not cancelled. When the device comes back later, the old attempt still opens its own session beside the new one. A controller press then counts **twice** (two gears per press) and a trainer gets two control requests | proven (gateway test: 2 presses for 1) | Drop a session that opens after its deadline. Low risk |
| 12 ✔ | medium | `gatt-sensors.ts` (`heartRateProfile`) | A strap without skin contact sends 0. The app records 0 bpm instead of "no reading", so averages, drift and heart-rate load come out too low. The FTMS and FE-C readers already treat 0 as missing | proven | Emit null for 0. Low risk |
| 13 ✔ | medium | `ride-capture.ts` (`freeze`) | Finish stops the timer, sensors and GPS before the analysis runs. When the analysis fails, the page says so and offers Resume, but a resumed ride **records nothing more**. The seconds up to then are kept | read | Stop only after the analysis succeeded, with recording held meanwhile. Needs a test |
| 14 ✔ | low | `riding/ui/record/ride-pieces.ts` (`unplannedDisc`) | On a ride without a plan longer than an hour the drawn minutes shift one place each minute while the needle moves on, so the needle points at the wrong minutes | proven | Place each minute at its own spot in the hour |
| 15 | low | `StartSession.ts` (`receive`) | With a trainer and a power meter both connected, each second takes whichever sent last, so the recorded power jumps between the two. The same goes for cadence and speed | read | Pick one source per reading. Which one wins is a choice: **ask the user** |
| 16 ✔ | low | `ride-session.svelte.ts` (`pause`, `proceed`, `finish`) | A tap on Pause while a trainer command waits for its answer is ignored without a word. A silent trainer takes 30 seconds | read | Let pause pass while a command waits |
| 17 ✔ | low | `LiveRecord.svelte` (`recent`) | Outside, the last power stays on screen for as long as the ride is auto-paused, as if it were measured now | read | Clear it when a tick brings no sample |
| 18 ✔ | low | `ride-capture.ts` (finish figures) | The finish screen computes normalized power on the raw seconds, the activity page on the one-second grid, so one missed tick can make the two differ | read | Use the same grid |
| 19 ✔ | **high** | `persistence/domain/model.ts` (`backupSizeLimit`), `formats/backup.ts` | A large history cannot be backed up. 3,000 one-hour rides at 1 Hz fail with "Backup exceeds the 1 GiB decoded size limit". Recovery snapshots fail the same way, and because a restore first makes a snapshot, a restore fails too. The limit is reached near 2,700 recorded hours | proven (generated history; 200 rides give 14 MB compressed and work) | Raise the limit for the decoded size: writing already streams. Reading must then not hold everything at once, see 20 |
| 20 ✔ | medium | `backup.codec.worker.ts` (`decodeDocument`), `restore.ts` | A restore parses the whole history into memory, copies it to the page in one message and adds every row at once. 200 rides cost about 260 MB, so a few thousand cost gigabytes: a phone kills the page | proven for memory per ride, read for the crash | Hand the rows over store by store in small batches |
| 21 ✔ | medium | `snapshots.ts` (`list`) | Opening Settings loads the full bytes of all recovery copies (at most 50) to show a date and reason; with a large history each copy is over 100 MB | read | Walk with a cursor and keep only the metadata; prune with a key cursor |
| 22 ✔ | **high** | `outdoor/domain/tracking.ts` (gap of 3,000 ms) | Outside, position updates more than 3 s apart each start a new segment, so the ride has no distance, no moving time and no auto-pause. 4.2 km ridden gives 0 m with a fix every 3.1, 4, 5 or 10 s | proven | Bridge a gap while the straight-line speed is plausible, up to a longer limit |
| 23 | **high** | `ride-capture.ts` (`start({…})` without `highAccuracy`), `gateways/location.ts` | No code ever asks for precise GPS: every outdoor ride is recorded with the browser's low-power position, which on Android can come from Wi-Fi and phone masts, without altitude or speed | read, needs a real phone to measure | Ask the user: AGENTS.md says high accuracy only while navigating. Recommended: also while recording outside |
| 24 | medium | `outdoor/domain/services/rollup.ts` (`CLIMB_THRESHOLD_M` 2 m) | Phone GPS altitude wanders. A flat hour with 4 m of slow noise counts 312 m climbed. The 2 m step fits a barometer, which phones often do not use | proven with made-up noise | Ask the user, because past totals change. Recommended: 10 m for tracks recorded by the phone |
| 25 ✔ | **high** | `integrations/domain/upload.ts`, `formats/fit.ts` (`timeField`) | Rides recorded in the app cannot be uploaded to Intervals.icu. The FIT file takes whole seconds only and a ride starts at any millisecond, so 999 of 1,000 rides fail, by hand and in the background, and the sync stops there with an error | proven | Round the times down to whole seconds in the upload |
| 26 ✔ | **high** | `integrations/domain/thresholds.ts` | An FTP typed today is overwritten within the hour by the older FTP on Intervals.icu, also when that one is lower. The user decided a lower FTP is only suggested | proven (270 W typed, 250 W written over it) | Remember the last FTP seen there and take it over only when it changed there |
| 27 ✔ | medium | `ImportHistory.ts`, `SyncIntervals.ts` | One activity whose file Intervals.icu cannot deliver (404, empty or damaged) stops the import at that activity every hour, for good. Planned workouts, FTP, weight and uploads then never sync either. One activity that cannot be uploaded blocks all later uploads in the same way | proven for the import, read for the upload | List that activity as failed and go on; stop only for offline, refused key and rate limit |
| 28 ✔ | medium | `ImportHistory.ts` (`seen`) | An activity that could not be stored, for example with full storage, is marked as handled and never tried again | read | Mark it only when it was stored, skipped or refused for its content |
| 29 ✔ | medium | `ImportStravaArchive.ts`, `imported-activity.idb.ts` | A duplicate is recognised only when the start is equal to the millisecond. A ride recorded here and later imported from another service starts up to a second or more apart, so it counts twice in fitness and fatigue | read; the FIT rounding of finding 25 makes it certain | Treat the same sport starting less than two seconds away as the same activity. A longer tolerance would drop a real ride that follows a short false start |
| 30 ✔ | low | `composition/shared.ts` (`rideInProgress`) | "No Intervals.icu or AI request during a ride" holds only in the tab that rides; a second tab keeps syncing | read | Also look at the ride's Web Lock |
| 31 ✔ | low | `outdoor/infrastructure/gateways/track-processor.ts` (`terminate`) | Stopping the GPS worker leaves waiting calls unanswered forever | read | Answer them with an error |
| 32 ✔ | low | `ride-checkpoints.idb.ts` (`list`) | One unreadable recovery slice hides every other unsaved ride | read | Report it, but still offer the readable rides |
| 33 ✔ | medium | `formats/zip.ts`, `StravaImport.svelte` | A Strava export over 256 MiB, or with more than 8,192 files, is refused whole. Photos and videos are in the same ZIP, so long histories pass this easily. The file is also read into memory at once | read | Read the ZIP from the file in slices, count only the files that are used |
| 34 ✔ | medium | `service-worker.ts` (cache-first on `/climbs/`), `build-climb-catalog.mjs` | The climb files per country keep the same name (`be.json.gz`) in every version. An installed app that loaded one keeps it forever, so rides are never matched to climbs added later, while the climbs map (hashed name) shows them | read | Put the hash in the file name, as the map file has, and drop files the manifest no longer names |
| 35 ✔ | medium | `routes/coach/+page.svelte`, `routes/calendar/+page.svelte` | Left open overnight, Coach and Calendar keep showing yesterday as today. Home, Athlete and Time machine do refresh | read | Read again when the page returns on another day |
| 36 ✔ | low | `workouts/infrastructure/repositories/workouts.idb.ts` (`seeded`) | One failed first write of the built-in workouts is remembered, so the library fails until a reload | read | Forget a failed attempt |
| 37 ✔ | low | `composition/workouts.ts` (`readRecentWorkouts`) | Opening Search reads every ride with a workout one after another to find five | read | Read newest first and stop, or read together |
| 38 | low | `composition/saved-workouts.ts` | Workouts saved for later are in local storage and in no backup, without saying so | read | Mention it, or add them to the backup |
| 39 ✔ | medium | `analysis/application/queries/track-timeline.ts` (`measureProgress`) | Metres climbed per kilometre split and for a selected part of an activity add up every tiny rise, without the 2 m step the activity total uses. A nearly flat hour with 0.8 m of ripple shows 0 m in total and 130 m over its splits | proven | Use the climb rule of `rollup.ts` for the progress array |
| 40 ✔ | low | `getClimbAttempts` (`members.slice(0, 200)`) | A climb done more than 200 times shows 200 attempts in storage order, not the newest 200, while the count says more | read | Sort by date first |
| 41 ✔ | low | `coaching/ui/road/SeasonHill.svelte` | The rider's circle has no outline: it asks for a colour that exists only per poster (`--poster-ground-3`). The hill also always draws a bike, also for a running plan | read | Use the poster's own colour and the sport's icon |
| 42 | low, question | `analysis/application/queries/progress.ts:73` | Form is today's fitness minus today's fatigue. TrainingPeaks, the source of the method, uses yesterday's values, so its Form does not drop on the day of a hard ride | proven: source read, code recalculated | Changes past numbers: ask |
| 43 | low, question | `analysis/domain/performance/compute.ts` (`drift`) | Decoupling divides average power by heart rate. The source divides normalized power (runs: hill-adjusted pace) by heart rate. In my examples of 1 and 2 hours the difference is 0.2 to 0.3 points; for runs with hills it can be more | proven | Changes past numbers: ask |
| 44 ✔ | low | `coaching/application/use-cases/goal-plan-record.ts:118-127` (`goalEvidence`) | Leftover of A12: for someone who rides with and without power, a goal plan stores the weekly load of only one of the two methods. Minutes are added up correctly | proven: 210 of 420 a week | Add the methods up, or drop the field when nothing reads it |
| 45 ✔ | medium | `analysis/ui/athlete/AthletePanel.svelte:170` | On the Athlete page both buttons of the Ride/Run switch show a bicycle, so nobody can see which one is running | proven: seen in the browser | Give each button its own sport's icon |
| 46 | **high**, question | `ImportStravaArchive.ts:42` and every reader of `durationMinutes` (Home, Calendar, Coach, Time machine, goal history) | For imported activities the duration runs from start to finish, stops included. A 3-hour ride with a 1-hour café stop counts as 4 hours of training. Activities counts moving time, so the same week shows two totals. For the coach, the longest session and weekly minutes are too high, so it allows longer sessions than the safety rule means | proven: the same week shows 7 h 05 on Home and 4 h 08 on Activities with test data that has long stops | Use moving time everywhere when it is known. Changes past numbers: ask |
| 47 ✔ | low | `analysis/ui/time-machine/DayPicker.svelte` (`months`) | With less than a year of history the month names repeat ("AugAugSepSepSep") | proven: seen in the browser | One name per month |
| 48 ✔ | low | `/climbs/…` and `/tracks/…` maps, empty Time machine, day buttons | Screen readers: a map is marked as one button with buttons inside, the empty Time machine has no main heading, and spoken names of day buttons do not contain the visible text | proven with axe | Fixed: the maps are groups, the empty page has a heading. Open: the spoken day names |
| 49 ✔ | medium | Calendar, Activities, Athlete, Time machine, Train, Settings, Home (styles) | With text at 200% on a phone, content is cut off or overlaps: the weekend columns of the Calendar, the Run button on Train, the labels on Athlete and the tabs of the Time machine. `app.html` follows the phone's own text size, so this reaches people with large system text | proven: screenshots at 390 px; desktop is fine except 54 px on Privacy | Let rows wrap and give fixed sizes a `rem` base; affects only large text |

### Leads still to check

- Heart rate 0 in hrTSS and drift; exact timestamp match of grades; rides that skip the one-second grid.
- Duplicates: UTC midnight and week helpers, best-window loops, `FTP_RANGE`, grid and box helpers, small query helpers.

## Plan

Each phase is one commit, with a test that failed first for every bug.

1. **Lost data and wrong numbers**: 22 (distance with slow GPS), 25 (upload), 26 (typed FTP), 27 and 28
   (import that stops or forgets), 12 (0 bpm), 1 (lost threshold), 39 (climbed metres per part), 13
   (resume that records nothing), 19 (backup limit), 29 (duplicates).
2. **Other bugs**: 9, 11, 14, 16, 17, 18, 30, 31, 32, 34, 35, 36, 40, 41, 44, 45, 47, 48, 6, 4.
3. **Memory and speed**: 20, 21, 33, 5, 37, 3, and the pages over the goals (Climbs, Named climbs, Activities, Athlete).
4. **Large text**: 49.
5. **Cleanup**: files nobody uses, duplicate helpers, outdated plan status.

Waiting for the user: 2, 7, 8, 10, 15, 23, 24, 38, 42, 43, 46.

## Plans compared with the app

Compared: status, recorded choices and allowed differences of each plan with the code, and the pages in
the browser. The pixel comparison with each prototype was not repeated.

| Plan | In the app | Missing or different |
| --- | --- | --- |
| Your body (`/athlete`) | built | Sport switch shows two bicycles (45). Labels do overlap at 200% text, against commit 6730cef1 (49) |
| Sunny side (`/time-machine`), replaces `compare-page` | built, four tabs | Month names repeat with a short history (47) |
| Chat | built | Not tried with a real key. The "no AI during a ride" check works per tab (30) |
| Calendar: Month and day | built | Weekend columns cut off at 200% text (49) |
| Climbs: Map and list | built | Phase 7 "Want to ride" not started; hill shapes still to be fetched; slowest page to open (speed table) |
| Activities: Blocks and rail | built | Counts moving time, other pages count elapsed time (46) |
| Heatmap: Watch it grow | built | Two empty old stores wait for a migration; not tried on a real phone |
| Library: Time and legs | built, plan still says "not built" | "Saved for later" is stored outside the backup (38); the plan asked for the database |
| Library crash fix | built, plan still says "not started" | The promised `e2e/library.spec.ts` was never made |
| Ride cockpit: Record | built, plan still says "not built" | Findings 13 to 18 |
| Coach: Pull the road | built | The card's "Your week" button and pull-down to close are missing; the hand-over asked the owner, no answer is recorded |
| Home: Tiles | built, plan still says "not built" | Uses elapsed time (46) |
| Goal-based coaching | built | Sessions become too hard (7) and unvaried (8); the AI cannot create an event plan (GB 6.3) |
| Named climbs | built | Ventoux from Sault is not in the catalogue |
| December backlog | parked by the owner where open | Some device code still under a copyleft licence, listed in `THIRD-PARTY.md` |
| Train page load delay | A, B, F built | C, D, E not started |
| One app, running workouts, search close race, announcer fix | built | nothing found |

## Calculations

"Checked" means: recalculated with separate Python code from the app's own input, equal to at least
six digits unless noted. Cases: 1 and 2 hours, a reading every 2, 4, 5, 8 and 10 s, a 3-minute and an
18-minute hole, a 10-minute pause, 20 seconds, no power, no thresholds, no data.

| Calculation | Rule in the app | Result | Kind | Source, and what was opened |
| --- | --- | --- | --- | --- |
| Normalized power | 30 s average, 4th power, 4th root | right, checked | published | [PMC11985602](https://pmc.ncbi.nlm.nih.gov/articles/PMC11985602/), full text |
| Power load | hours x (NP/FTP)^2 x 100 | right, checked | published | same |
| Best power and pace | best average over 1 s to 60 min, no bridging of holes | right, checked | published | definition |
| FTP from 20 minutes | 95% | right | rule of thumb: 95% is often above real one-hour power | [PMC8783871](https://pmc.ncbi.nlm.nih.gov/articles/PMC8783871/), full text |
| Power zones | 55/75/90/105/120/150% | right, checked | published practice, not physiology | Friel and Coggan guide of TrainingPeaks, read |
| Heart-rate and pace zones | Friel's percentages of threshold | right, checked | published practice | same |
| Heart-rate load | TRIMP with e^(1.92 r), 100 per hour at threshold | right, checked | published formula; the scaling to 100 is a product choice. 1.92 is the value for men, women 1.67 | Morton 1990, abstract only; exponent from a secondary page |
| Hill-adjusted pace | Minetti's cost of running, up to 45% | right, checked, polynomial identical | published, but measured on 10 elite mountain runners; ordinary runners pay more downhill | Minetti 2002, full text |
| Running load | hours x (adjusted speed / threshold speed)^2 x 100 | right, checked | published practice, not validated here | derived |
| Critical speed | line through best 5, 10 and 20 minutes | right, checked (244.4 s/km, shown as 245) | published model; 20 minutes is outside the 2 to 15 minutes where it fits best | Galbraith 2014 and Drake 2024, abstracts |
| Fitness and fatigue | 42 and 7 days, all sports, rest days count | right, checked over 120 and 800 days | published method; 42 and 7 are habit, not proof | TrainingPeaks help, read |
| Form | today's values | differs from the source, finding 42 | published method | TrainingPeaks help, read |
| Form bands | -30/-10/5/20% | as intended | rule of thumb, says the maker of Intervals.icu | forum post, read |
| Decoupling | average power per heartbeat, two halves | right as coded, differs from the source, finding 43 | published practice, 5% limit is a rule of thumb | TrainingPeaks help, read |
| Monotony | mean / spread of 14 days | right, checked | published over 7 days; the limit of 2 is individual | Foster 1998, abstract, 25 athletes |
| Strain | weekly load x monotony | right, checked, shown only | published | same |
| Taper | shorter volume, same intensity, about 2 weeks | fits | published | Bosquet 2007, abstract |
| Longest session at most 10% longer | over the longest in 30 days | fits | published for runners only; for riding it is a product choice | Frandsen 2025, abstract, 5,205 runners |
| HRV rule | average of several mornings | fits | published idea, own limits | Plews 2013, abstract; Buchheit 2014, partly |
| Distance | great circle, radius 6,371 km | right, checked | published | definition |
| Climbed metres | rises of 2 m or more | right, checked | rule of thumb: Strava uses 2 m only with a barometer, else 10 m (finding 24) | Strava help, read |
| Moving time | 0.5 m/s or faster | right, checked | product choice | none |
| Climb category | length x gradient, 8,000 to 80,000 | right, checked | published by Strava | Strava help, read |
| FIETS index | climb^2 / (length x 10) | right, without the extra for tops above 1,000 m | published | Runalyze help, read |
| Simulator speed | gravity, air, rolling and bearing resistance, 97.5% drivetrain | right, checked: 5 cases return the input watts within 0.1 W | published model (Martin 1998, abstract, R2 .97); air drag 0.28 and rolling 0.004 are product choices | abstract only |
| Predicted times | Riegel, exponent 1.06 | formula right | rule of thumb, made for running, not for riding | secondary page only |

Findings A1 to A13 of the previous review: tested again with my own examples, all solved, except the
small leftover in finding 44. New Year, week 53 and the clock change give the right weeks and days.

## Speed before the changes

Production build of c113f191, opened from the menu, 390 x 844, processor slowed 6 times, 3,000
activities and 6,000 climbs. A slowed-down desktop is not a real phone. Goals: usable within 500 ms,
no freeze over 100 ms. Bold is over the goal.

| Page | Content (ms) | Settled (ms) | Longest task (ms) | Nodes |
| --- | --- | --- | --- | --- |
| `/` | 317 | 317 | 66 | 164 |
| `/activities` | 255 | 255 | **157** | 1,572 |
| `/activity/…` | 124 | 386 | 57 | 213 |
| `/calendar` | 126 | 175 | 0 | 191 |
| `/coach` | 227 | 1,522 | 65 | 244 |
| `/athlete` | 163 | 204 | **132** | 224 |
| `/time-machine` | 161 | 647 | 55 | 200 |
| `/climbs` | **1,102** | 1,102 | **132** | 147 |
| `/climbs/…` | 217 | 315 | 81 | 287 |
| `/named-climbs` | **530** | 530 | **112** | 147 |
| `/heatmap` | 152 | 250 | 55 | 107 |
| `/library` | 122 | 122 | 50 | 486 |
| `/player` | 97 | 337 | 51 | 511 |
| `/settings` | 85 | 125 | 52 | 243 |

## Checked and fine

- Bluetooth byte layouts (FTMS bike and treadmill, cycling power, speed and cadence, running, FE-C pages 16, 25, 48, 49, 51) read field by field; not tried on a real device.
- Reconnect policy: treadmills never restart by themselves, a closed link does not come back, targets return only for cycling.
- Recovery copy: written in order, kept on a failed write, dropped only after a save or a confirmed discard.
- Activity page numbers use the same one-second grid as the stored analysis (`activity-streams/protocol.ts:39`).

## Coverage

| Area | State |
| --- | --- |
| `shared-kernel` | read |
| `analysis/domain` (performance, estimates, climbs, streams) | read |
| `analysis/application/use-cases/{performance,jobs}`, `queries/{progress,goal-history,activity-detail,zones}` | read |
| `coaching/domain/services`, `domain/{ports,events,memory}`, `application`, `infrastructure` | read |
| `riding` (all of domain, application, infrastructure, ui) | read, styles skimmed |
| `devices` (all of domain, application, infrastructure, ui) | read, styles skimmed |
| `ride-capture.ts`, `ride-facades.ts`, `activity-queries.ts`, `routes/player` | read, styles skimmed |
| `persistence` (all) | read |
| `outdoor` (all) | read |
| `integrations` (all) | read, styles skimmed |
| `ai-chat` (all) | read, styles skimmed |
| `app-shell` (all) | read, styles skimmed |
| `workouts` (all code; the generated and copied workout data files are not read one by one) | read, styles and `scenes.ts` skimmed |
| `formats` (all) | read |
| `composition` | read |
| `src/routes` except the workout data | read, styles skimmed |
| `service-worker.ts`, `vite.config.ts` | read |
| `analysis/application/queries`, `use-cases/{terrain,thresholds}`, `infrastructure/workers`, `domain/terrain` | read |
| `analysis/ui` | logic (`.ts`) of activities, activity, athlete and time-machine read; components partly read; styles skimmed |
| `coaching/ui` | components read, styles and poster drawings skimmed |

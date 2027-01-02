# Swimming and rowing as full sports

Requested 2027-01-01: two new sports, complete, with coach and pictures.

| What            | State                                                                     |
| --------------- | ------------------------------------------------------------------------- |
| Plan            | Approved by the owner on 2027-01-01, with every advice below              |
| Pictures        | Phase 4 done: style approved 2027-01-01, every page drawn as a prototype  |
| App             | Built, all phases. Live rowing is not tried on a real machine             |
| Code read on    | `main` @ `abfc57f0` (2027-01-01)                                          |
| Goal minutes    | Approved by the owner on 2027-01-02, as built in                          |
| Not tried yet   | Real watch files, a phone in a pool bag, the Android app                  |
| Cannot be tried | Live rowing: there is no rowing machine. Phase 7 stays marked "not tried" |

"Full sport" means: everything a run can do today, a swim and a row can do too. Import, activity page,
thresholds, zones, load, library, coach with goals, Train, upload, drawings, three languages.

Code paths are below `src/lib/`, and a path that starts with the name of a context, such as `coaching/`, is
below `src/lib/contexts/`.

## What makes these two different

|              | Swimming                                                    | Rowing                                            |
| ------------ | ----------------------------------------------------------- | ------------------------------------------------- |
| Measured in  | Pace per 100 m                                              | Watts, shown with the split per 500 m             |
| Threshold    | Critical swim speed (CSS), from a 400 m and a 200 m         | Power for an hour (FTP), from a 30-minute test    |
| Load         | `sTSS`: named in `sports.ts`, not built                     | `powerTSS`: exists                                |
| Workouts     | In metres with rest: 10 × 100 m. The app only knows minutes | In minutes or metres                              |
| Recording    | Not by phone: a phone does not go in the water              | Rowing machine over Bluetooth, or GPS in the boat |
| Hardest part | Distance workouts and pool files                            | The rower's Bluetooth                             |

Rowing is close to what exists. Swimming is most of the work.

## Decisions of the owner (2027-01-01)

1. A swim gets in by import from a watch, or typed in by hand (time and distance, marked as typed).
2. Rowing machine and boat are one sport, with the kinds "indoor" and "on water".
3. Goals. Swim: 1,500 m, open water 3 km, open water 5 km. Row: 2,000 m, head race (about 6 km), half
   marathon.
4. Coach offers all four sports to everybody. Athlete, Time machine and Library show a sport once it has an
   activity, a threshold or a plan.
5. Old swims and rows may change fitness, fatigue and form: these count every sport.
6. No rowing machine to test with. Phase 7 is built against a simulated rower and public documents.
7. Pictures first as a prototype. Done, and the style is approved.
8. A typed swim without CSS keeps its RPE for Coach but its load stays `--`: inspection found no existing RPE-to-TSS formula, so none is invented.

The prototype has "At the pool" as the button for a swim, where a ride has "Start".

Not in this plan: triathlon goals, swim stroke analysis, drag factor, workouts sent to a watch, and
recording a swim with the phone.

## What the code does today

`shared-kernel/sports.ts` is a list of sports, and much already follows it: the coach's sport picker, total
fitness, thresholds per sport, heatmap, calendar. A third sport was expected. These places are still fixed
to ride and run:

**Words, icons and pace (phase 1)**

- `shared-kernel/units.ts` (`formatPace`) and `analysis/ui/activities/labels.ts`: pace is always per kilometre.
- Five sets of icons: `SportIcon.svelte` in `analysis/ui/activities` and in `analysis/ui/athlete`,
  `coaching/ui/SportGlyph.svelte`, `workouts/ui/library/LibraryIcon.svelte`, `ai-chat/ui/ChatIcon.svelte`.
- The words "ride" and "run", with "session" for anything else: `coaching/ui/messages/{en,fr,nl}.ts`,
  `coaching/application/queries/coach-road.ts` (`longestLabel`), `coaching/ui/road/WeekDetails.svelte`,
  `coaching/domain/services/session-spike.ts`, `coaching/ui/PlanSetup.svelte`.
- `outdoor/domain/tracking.ts:30`: the believable top speed is 22 m/s for a ride, 8 for a run and 35 for
  anything else.

**Import and lists (phase 2)**

- `formats/fit.ts:132`, `gpx.ts`, `strava.ts`: other sports become unknown or are refused.
- `integrations/domain/history.ts` (`SPORTS`, `decide`): "Only rides and runs are imported".
- `shared-kernel/activity-kind.ts`: kinds have words for rides and runs only.
- `analysis/ui/activities/{blocks-canvas,month-summary}.ts`, `ActivityBlocks.svelte`, `ActivityRow.svelte`,
  `analysis/ui/ActivitiesPage.svelte`: colors for ride, run and "other"; outdoor totals for ride and run.

**Numbers (phase 3)**

- `analysis/domain/performance/load.ts`: no `sTSS`, and a sport in pace always gets the correction for hills.
- `analysis/domain/zones.ts` (`HR_BOUNDS`, `PACE_SPORTS`, `POWER_SPORTS`): on purpose, so that no sport borrows
  the zones of another.
- `analysis/domain/pace-estimate.ts`: limits for runners, 2:30 to 12:00 per km, and efforts of 5 to 20 minutes.
- `src/routes/+page.svelte:146`: for everything but a run, Home shows watts from the FTP of a ride.

**Workouts and coach (phases 5 and 6)**

- `formats/swf.ts`, `workout-index.ts`, `workout-naming.ts`, `workouts/infrastructure/acl/{swf,workout-library}.ts`:
  `cycling` and `running` only. A step in metres is refused.
- `workouts/domain/model.ts` (`WorkoutStep`): every step has minutes.
- `coaching/domain/services/goal-templates.ts`, `coaching/application/queries/quick-workouts.ts`,
  `coaching/ui/posters/poster.ts`: goals, quick workouts and posters for ride and run.
- `integrations/domain/plan-sync.ts:570`: planned sessions go to Intervals.icu for "only ride and run".

**Live and pictures (phases 7 and 9)**

- `devices/infrastructure/acl/ftms.ts`: bike and treadmill only. `formats/fit-sports.ts`: upload codes for ride and
  run only.
- `app-shell/ui/home/day-view.ts` (`landOf`) and every caller of `ui/art`: the drawings ask "is it a run?".

Four traps:

1. **Skipped swims can stay skipped.** The Intervals.icu import keeps a list (`seen`) of what it handled,
   also of what it skipped, and looks at that list before it looks at the sport. See step 2.4.
2. **Every distance workout looks like a copy.** `buildWorkoutIndex` (`formats/workout-index.ts:299`)
   compares steps by seconds and intensity. Metres are not in that key, so 10 × 100 m and 10 × 200 m would
   count as the same workout.
3. **About 20 test files** use `swim`, `row` or `rowing`, most of them as an example of a sport the app does
   not know. Those get another made-up name, or they stop testing what they say.
4. **Copying the drawings again undoes repairs** that were made in the app. See step 9.1.

## Decisions in the design

**IDs** are `swim` and `row`. They are saved with every activity and never change.

**The sport list learns more**, so pages stop asking "is it a run?". Fields of `SportDescriptor`; `load` and
`unit` exist, the others are new:

| Field                                             | Ride     | Run  | Swim         | Row          |
| ------------------------------------------------- | -------- | ---- | ------------ | ------------ |
| `load`                                            | powerTSS | rTSS | sTSS         | powerTSS     |
| `unit`                                            | watts    | pace | pace         | watts        |
| `paceMetres`: pace is per …                       | 1000     | 1000 | 100          | 500          |
| `topSpeed` in m/s: a faster GPS point is an error | 22       | 8    | 3            | 8            |
| `records`: can be started on Train                | yes      | yes  | **no**       | from phase 7 |
| `coached`: Coach offers it                        | yes      | yes  | from phase 6 | from phase 6 |

`coached` is needed because `planSportOptions` offers every sport with load, so a half-finished sport would
appear in Coach after phase 3. Swimming keeps GPS as a sensor, for open-water files, so `records` must be its
own field. The top speeds of swim and row are our own choice, well above what people reach.

**Threshold pace stays stored in seconds per kilometre** for all sports. Only the screen converts. So no
database change, and old backups keep working.

**Swim load:** (speed ÷ CSS)³ × hours × 100, over the time spent swimming, rest left out, added up per
length. Planned and measured swims use the same calculation. The formula is from TrainingPeaks; that
article contradicts itself about rest (its text leaves rest out, its example counts it), so "rest left
out" is our choice and is recorded as such. Without a CSS it falls back to heart rate, and without that
to `--`.

**Pool files** have no GPS; they list lengths. The import reads pool length and lengths, and keeps both
with the activity. Speed within a length is that length's average. Best 100, 200 and 400 m come from the
lengths, not from the speed per second.

**A workout step may be in metres with a rest.** How long it takes depends on the swimmer, so the library
stores three sums per workout: metres ÷ intensity, metres × intensity², and rest seconds, where intensity is
a share of CSS. With the athlete's CSS `v` in metres per second:

- minutes = (first sum ÷ v + rest) ÷ 60
- load = second sum ÷ v ÷ 36

Without a CSS the minutes show `--`, and Coach plans only the easy swims written in minutes until the test
is done.

**The workout file format** (SWF) says itself that it is for cycling and running and that swim strokes are
out of scope. Our files keep its shape with two extra sport names. That is our own extension and the
code says so.

**Rowing target** is watts, with the split beside it from Concept2's published formula
(watts = 2.80 ÷ pace³, pace in seconds per metre). A measured split comes from the machine's own speed,
never from watts.

**The app never controls a rowing machine.** It shows the target; the rower does the work.

## Order

```mermaid
flowchart LR
  P1[1 Room] --> P2[2 Import] --> P3[3 Numbers] --> P5[5 Workouts] --> P6[6 Coach]
  P5 --> P7[7 Rowing live]
  P5 --> P8[8 At the pool]
  P4[4 Pictures: done] --> P9[9 Pictures in the app]
  P6 --> P9
  P7 --> P9
  P8 --> P9
  P9 --> P10[10 Finish]
```

One branch per step in an own worktree, one commit per phase, each phase leaves a working app. Until phase 9
a swim or a row uses the drawings of a ride. Each step names its context: start with
`npm run route -- "<task>"` and read that `CONTEXT.md`.

### Phase 1: room for more sports (nothing visible)

- 1.1 _Shared kernel, coaching._ The new fields in `sports.ts`, checked by `registerSports`. A function
  `sportNoun` beside `sportName`: one and many, in en, fr and nl. The word lists named above use it.
- 1.2 _Shared kernel, analysis, outdoor._ `formatPace` takes the metres of the sport and writes `/km`,
  `/100 m` or `/500 m`. `tracking.ts` reads `topSpeed`.
- 1.3 _Platform._ One `SportIcon` in `ui/`, used in the five places. The signs for a swim and a row are
  drawn: `ICONS` in `docs/prototypes/water/picture.js`. An unknown sport keeps the round dot.
- 1.4 _Tests._ Free the names `swim` and `row` (trap 3): use `curling`, as `heatmap.test.ts` does.
- 1.5 A test in `tests/agentic` that finds new comparisons with `'run'`, with the allowed files named.

Done when: a test runs the app's lists with an invented extra sport, and every existing screen and word is
unchanged.

### Phase 2: your swims and rows arrive

- 2.1 _Shared kernel._ `swim` and `row` in the list, without load and with `coached` and `records` off.
- 2.2 _Formats._ FIT: `swimming` and `rowing`, and the sub-sports `lap_swimming`, `open_water` and
  `indoor_rowing`; the parser in use knows all five names. GPX: the `<type>`. Strava: its sport names in the
  languages `strava.ts` knows. TCX has no name for either, so those stay unknown.
- 2.3 _Formats, analysis._ FIT pool files: the pool length of the session and the `length` messages (start,
  time, strokes, swimming or rest). Lengths become repeats and rests: an interval list. Distance is the
  number of swum lengths × pool length. A file without lengths keeps the distance of its session.
- 2.4 _Integrations._ The swim and row types in `SPORTS` of `history.ts`, with their kinds. Take the exact
  names from the Intervals.icu API description (expected: `Swim`, `OpenWaterSwim`, `Rowing`, `VirtualRow`).
  Then trap 1:
  - Raise `IMPORT_RULES` to 3, so the whole history is listed once more. Only what is missing is fetched.
  - That alone is not enough. An account that never finished a run under rules 2 still has its swims in
    `seen`, and everybody has those of the last 7 days there. So the state also gets
    `retake: ['swim', 'row']`, set when a state of older rules is taken over and removed when a run reaches
    today. While it is there, a row of those sports is not passed over because of `seen`.
  - Tests: a state of rules 1, of rules 2, one cut short halfway, and a deleted ride that stays away.
  - **Check with real files** whether the bulk download still holds the lengths. If not, fetch the original
    file for swims, one at a time, within the request budget.
- 2.5 _Shared kernel, app shell._ New kinds `pool`, `open-water` and `on-water`; a rowing machine is `indoor`.
  Colors `--color-activities-swim` and `--color-activities-row` in `base.css` and `schemes.css`, in light,
  dark and all nine schemes, AA checked by `color-schemes.test.ts`.
- 2.6 _Analysis._ Activity page: pace per 100 m or 500 m, and the interval list. No climbs, no height. A
  pool swim has no map and no track; open water and boat tracks go on the heatmap of their own sport.

Done when: one pool swim, one open-water swim, one indoor row and one row with GPS, all real files, show
the same distance and time as the watch. Somebody's own training is never committed as a test file.

### Phase 3: the numbers

- 3.1 _Analysis._ `sTSS` in `load.ts`, per length, and plain speed without the hill correction for swims.
  `rTSS` stays for runs only. Load switched on for both sports.
- 3.2 _Analysis._ CSS estimate from the best 200 and 400 m of 90 days, and a longer effort when there is
  one: reviews say 200 and 400 alone come out too fast. Rounded to the slower second. An own file beside
  `pace-estimate.ts`, with a swimmer's limits (0:50 to 4:00 per 100 m, our choice).
- 3.3 _Analysis._ Rowing FTP estimate from the best 20 or 30 minutes on a machine, through the existing
  review of thresholds. Never from a ride's watts, and never the other way round.
- 3.4 _Analysis._ Zone tables for swim pace and row power, each from a source read in full. No source, no
  zones: the page then shows none, as it does now.
- 3.5 _Analysis._ Athlete and Time machine: thresholds, progress and best efforts per sport. Swim 100, 200,
  400, 800 and 1,500 m; row 500, 1,000, 2,000, 5,000 and 6,000 m and the half marathon. The races of the Time
  machine are the three goals of the sport.
- 3.6 _App shell._ Home's target of the first hard part follows the sport: watts from that sport's FTP,
  pace per 100 m from the CSS, nothing without a threshold.
- 3.7 A row per rule in `docs/coach-evidence.md`, which `coach-evidence.test.ts` enforces.

Known limit: a rower who mixes machine (watts) and boat (heart rate) gets no weekly load comparison,
because the two scores do not mix. Riders with one power meter have this today.

### Phase 4: pictures, as a prototype (done)

Open `docs/prototypes/swimming-and-rowing.html`: every day, goal, page and pose, for a man and a woman, on a
phone and a computer. The drawings are in `docs/prototypes/water`, made with the kit of "Your rider".

The rules of the look, for anything drawn later:

- The place is the kind of day, and the hills stay the workout, with metres on them for a swim and minutes
  for a row. They stand behind the water. A harder day has rougher water.
- The effort is in the pose, the form in the bottle, the goal on the sign, which stands on a buoy.
- On the Coach road the road is a lane, a milestone is a buoy, and what stood beside the road stands on an
  island or a quay. Pulling the road makes you swim or row.
- In the Time machine the dark water of a year ago meets the sunny water of today at a lane rope or a line of
  buoys.

Addresses below `docs/prototypes/home/`; for a computer, read `desk-` for `phone-`:

| Page               | Address                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Home               | `18-on-the-water.html?as=` and `swim`, `swimmedium`, `swimhard`, `row`, `rowmedium` or `rowhard` |
| Home, other states | add `&state=done`, `&state=held` ("Not today"), `&hour=19` (evening) or `&who=woman`             |
| At the pool        | `19-at-the-pool.html?as=swimhard`                                                                |
| Goals              | `app/phone-goals.html?sport=swim`                                                                |
| Opened goal        | `app/phone-goal-fondo.html?sport=swim&goal=open3`                                                |
| Coach road         | `app/phone-coach.html?sport=row&goal=head`                                                       |
| Library            | `app/phone-library-easy.html?sport=swim`, also `medium`, `hard` and `all-out`                    |
| Athlete            | `app/phone-athlete-run.html?sport=row`                                                           |
| Time machine       | `app/phone-time-run-numbers.html?sport=swim`, also `run-pace`, `run-bottles`; `phone-race-1`     |
| Train, rowing only | `app/phone-train.html?sport=row`                                                                 |

The goals are `swim1500`, `open3`, `open5`, `row2000`, `head` and `rowhalf`.

Measured on the moving Coach road, with the processor slowed six times, in milliseconds per frame. The limit
is 50; today's gran fondo takes 28 and at most 38.

| Goal              | 1,500 m | 3 km | 5 km | 2,000 m | Head race | Half marathon |
| ----------------- | ------- | ---- | ---- | ------- | --------- | ------------- |
| 95 of 100 frames  | 34      | 30   | 29   | 33      | 34        | 39            |
| The slowest frame | 38      | 38   | 43   | 35      | 44        | 44            |

Spectators and houses cost the most, so `crowd()` and `houses()` in `docs/prototypes/water/goals.js` join them
into few shapes. Keep that.

### Phase 5: workouts

- 5.1 _Formats._ `SwfSport` gets `swimming` and `rowing`. `buildWorkoutIndex` keeps the three sums for
  workouts in metres, and metres and rest are in the copy key (trap 2). Steps in metres stay refused for
  rides and runs.
- 5.2 _Workouts._ `WorkoutStep` gets a third form, `{ metres, percent, restSeconds? }`. Minutes and load of
  such a workout come from one function that takes the CSS, used by the library, the coach and the editor.
  Old saved workouts stay as they are; no migration.
- 5.3 _Workouts._ About 20 swims and 20 rows, written by us as JSON beside `workouts/data/running`, which has 19:
  easy, long, tempo, threshold, VO2max, and the tests (400 + 200 m; 30 minutes). Six easy swims are written in
  minutes, for a swimmer without a CSS.
- 5.4 _Formats._ Calibration per sport in `workout-index.ts` (`PROFILES`), and names in `workout-naming.ts`:
  a swim is "10 × 100 m".
- 5.5 _Workouts._ The editor: a step in metres with a rest, for swims and rows. The Library: both sports, and
  the slider of time works on the minutes for this athlete.

Done when: every workout's group matches its calculated effort, and 10 × 100 m takes longer for a slower
swimmer.

### Phase 6: coach

- 6.1 _Coaching._ Six templates in `goal-templates.ts`. The starting numbers below are **ours, not from a
  source**; this step finds sources or labels them "product choice" in `docs/coach-evidence.md`. **The owner
  approves them before they go in.**
- 6.2 The rules that exist (taper, recovery weeks, longest session, two hard days) applied to both. For the
  10% rule on session length the evidence is from running; the app already says so for other sports.
- 6.3 Intensity: a study in elite rowers found no advantage of polarized over pyramidal training, so
  rowing keeps the existing 20% hard share and claims no more.
- 6.4 Words in en, fr and nl; quick workouts for both; `coached` on. `docs/coach-explained.html` updated.
- 6.5 A swimmer without a CSS gets easy swims and, in the first week, the test. Coach says why in one line.
- 6.6 _Integrations._ `plan-sync.ts` also sends planned swims and rows, with name, time and metres. A workout
  file goes with rides only, as today.
- 6.7 Season simulation (`season-simulation.test.ts`) for a swimmer, a rower, and a week with all four sports.

| Goal                  | ID             | Minutes a week | Longest | Hard |
| --------------------- | -------------- | -------------- | ------- | ---- |
| Swim 1,500 m          | `swim-1500`    | 150            | 60      | 30   |
| Open water 3 km       | `open-water-3` | 180            | 75      | 36   |
| Open water 5 km       | `open-water-5` | 240            | 105     | 48   |
| Row 2,000 m           | `row-2000`     | 240            | 70      | 48   |
| Head race, about 6 km | `head-race`    | 240            | 75      | 48   |
| Row half marathon     | `row-half`     | 270            | 100     | 54   |

A test asks for a poster for every goal, so the six goal tiles of step 9.4 come along with this phase.

### Phase 7: rowing live

- 7.1 _Devices._ Written from public documents only, with a page in `docs/clean-room` beside
  `trainer-control.md`. The Bluetooth standard has a rower message (`0x2AD1`). Whether the Concept2 PM5
  sends it is not proven: a forum says so, Concept2's release notes do not mention it. Build the standard
  message first. Concept2's own published Bluetooth description comes second, if a machine shows it is
  needed.
- 7.2 _Devices._ Power, stroke rate, pace, distance and heart rate; what the machine does not send is null.
  A simulated rower in `devices/domain/simulator.ts`. A test proves that no control command goes to a rower.
- 7.3 _Riding._ Train: watts, split, stroke rate and time left; a free row and a workout. `records` on for
  row.
- 7.4 _Outdoor._ In the boat with GPS: speed and distance. No stroke rate, so it shows `--`.
- 7.5 _Formats, integrations._ Upload as FIT: rowing is 15 and swimming is 5 in `fit-sports.ts`. A typed swim is
  not uploaded.
- 7.6 The release notes and this plan say "not tried on a real machine" until somebody has rowed with it.

Built on 2027-01-01 with the standard message only (`docs/clean-room/rower-data.md`), and tried with the
simulator: **not tried on a real machine.** A few choices made while building:

- The split on screen is the speed the machine or the GPS measured. Only race estimates turn watts into speed.
- A machine that also reports as a bike stays a bike, as before. The app sends a rower no command.
- A row with GPS gets the kind "on the water", unless the file says something else.
- Rowing workouts are in minutes; workouts in metres stay a swimming thing for now.
- The goal tiles read "2,000 m row", "Head race" and "Row half marathon", so that no plan is mixed up with
  the half marathon on foot.

### Phase 8: swimming at the pool

Drawn in `19-at-the-pool.html`; `docs/prototypes/water/pool.js` shows the behavior.

- 8.1 _Workouts._ A page with the whole workout in large letters, opened by "At the pool" on Home, Coach and the
  workout page. It records nothing. Each set is a lane; a tap marks it done and moves on, and the place is
  kept when the phone locks. It works offline. The screen stays on only after a tap on that button
  (`src/lib/composition/screen-wake.ts`).
- 8.2 _Integrations._ "Type it in": date, time, distance, how long, how hard. One use case, stored where
  imports are stored, marked as typed. Load from distance and time when a CSS is known; else from how hard
  it felt, where the app does that for other sports; else `--`. The activity page shows "Typed in".
  Owner decision after inspection: there is no existing RPE-to-TSS rule, so RPE is preserved and load stays `--` without CSS.
- 8.3 _Analysis._ A watch file that arrives later replaces the typed swim, never both: same sport, same day,
  and distance within 20% (our choice). `doubles.ts` only knows recordings that overlap in time. The plan's
  session stays done throughout.
- 8.4 _Coaching._ A typed swim counts as done for the plan, as an import does.

### Phase 9: pictures into the app

The drawings of "Your rider" are in `ui/art`, copied by
`proposals/your-rider-in-the-whole-app/port.mjs`; the checklist in that folder applies. A trial copy of the
water drawings outside the repository worked on 2027-01-01: all ten files load, and the mistakes that
`drawing-code.test.ts` looks for are not in them.

**9.1 First make copying safe (trap 4).** The app repaired three drawings after they were copied. Put the two
open ones into the prototypes, run `port.mjs`, and go on only when it changes nothing but what the water
added:

| File                | Repair in the app                                              | In the prototype |
| ------------------- | -------------------------------------------------------------- | ---------------- |
| `ui/art/athlete.js` | Wide from 700 pixels, not 500: the head was cut off in between | Done             |
| `ui/art/library.js` | A smaller rider: 0.55 and 0.35, not 0.82 and 0.52              | Done             |
| `ui/art/road.js`    | `j: 0` on the hill of the goal                                 | Done             |

**9.2 Copy the water.** Add to `FILES` in `port.mjs`, with paths such as `../water/swimmers.js`:

| App file        | Prototype in `docs/prototypes/water/` | Name           | What it draws                                 |
| --------------- | ------------------------------------- | -------------- | --------------------------------------------- |
| `swimmers`      | `swimmers.js`                         | `W`            | Swimmer, rower and machine, from the side     |
| `waters`        | `waters.js`                           | `WATERS`       | The six places of Home, and what floats       |
| `water`         | `picture.js`                          | `WATER`        | Home's picture, the small days, the two signs |
| `fronts`        | `fronts.js`                           | `FRONTS`       | You from the front, for Athlete               |
| `behind`        | `behind.js`                           | `AFT`          | You from behind, for the Coach road           |
| `water-posters` | `posters.js`                          | `WATERPOSTERS` | The six goals, in three shapes                |
| `water-goals`   | `goals.js`                            | `WATERGOALS`   | The land of each goal: road, season, shore    |
| `water-library` | `library.js`                          | `WATERLIB`     | Eight places of the Library                   |
| `water-time`    | `time.js`                             | `WATERTIME`    | The Time machine                              |
| `water-train`   | `train.js`                            | `WATERTRAIN`   | Three worlds on the record                    |

Each needs a `.d.ts` in the kit; `drawing-code.test.ts` checks that it names what the file offers. The other
files of that folder belong to the prototype and are not copied.

**9.3 Load them only when needed.** Together they are 209 kB, 65 kB packed. No existing drawing imports
them, and it must stay so: pages load them with `import()` when the sport is a swim or a row, through one
small file that chooses the drawings of a sport. The offline copy of the app includes them.

**9.4 Page by page,** in this order, each with a photo next to the prototype:

- **Home** (`app-shell/ui/home/DayPicture.svelte`, `day-view.ts`): `WATER.picture` instead of `HOME.picture`.
  `landOf` gives `swim` for an easy or long swim, `swimmedium` or `swimhard`; the same for a row. Above the
  hills stand metres for a swim, also on medium days. A word behind the goal sign is left out.
- **The week** (`coaching/ui/road/WeekLands.svelte`): `WATER.tile` instead of `HOME.tile`.
- **Goals** (`coaching/ui/posters/poster.ts`, `land.ts`, `PosterTile.svelte`): `WATERPOSTERS.draw` and
  `WATERGOALS`. Colors `--poster-<name>-*` in `base.css`, names in three languages. On a computer the wall in
  `coaching/ui/PlanSetup.svelte` gets two rows, for 15 goals, each 20rem high.
- **Opened goal** (`PosterScene.svelte`, `coaching/ui/road/SeasonHill.svelte`): `SEASON.land` draws the water by
  itself, because the land brings its own `season`. Names stay short, "3 km swim", or a phone cuts them off.
- **Coach road** (`coaching/ui/road/RoadScene.svelte`, `RoadLand.svelte`, `stones.ts`): `look.you(who)` instead
  of `ROAD.rider`, and `look.stroke(element, at)` on every move. `ROAD.stone` gets `lane: look.water.wide`.
  The oars lie under the words of a week.
- **Library** (`workouts/ui/library/TimeAndEffort.svelte`): `WATERLIB.scene`, `stand` and `rider`, with the
  sport as the first value. Also `over`, the water that lies on the swimmer. The handle stands 30 below the
  line, not 24.
- **Athlete** (`analysis/ui/athlete/BodyScene.svelte`): `ATHLETE.room` with `...FRONTS.room(sport, size)`.
- **Time machine** (`analysis/ui/time-machine`): `WATERTIME.numbers(sport, …)`, `power(sport, …)` and
  `place(name, …)`, with `thumb` for the list. `TIME.bottles` gets `behind: WATERTIME.land[sport]`.
- **Train** (`src/routes/player/ShelfDisc.svelte`): `TRAIN.arm` with `world: WATERTRAIN.lake`, `machine` or
  `river`.

The type files `athlete`, `time`, `road`, `season` and `train` in the kit get the new inputs named here.

**9.5 Measure the Coach road again in the app,** six times slowed, for all six goals. No task over 50 ms.

Measured in the app on 2027-01-01 with `npm run test:e2e:performance`: a production build at 390×844, the
processor slowed six times, one press on an arrow key that moves the whole road. The three swim goals passed
24 of 24 runs on a quiet computer, and the 15 runs whose details were kept had no task over 50 ms. Earlier
outliers, up to 94 ms, came with other work running on the same computer, and a gran fondo had them too. So
measure with nothing else running, and never raise the limit to get a pass.

With the three rowing goals added: 24 of 24 runs passed on a quiet computer. One run straight after a build
measured 71 ms for the 1,500 m swim.

### Phase 10: finish

- AI chat knows the sport: its reading tools, its words, and the starters in `src/routes/chat/starters.ts`.
- Welcome page, privacy page and `docs/play-store-listing.md` name the sport.
- The `CONTEXT.md` files, `docs/DESIGN.md`, `docs/ubiquitous-language.md`, `docs/coach-explained.html`.
- Full browser tests.

Done for both sports. Still open, and only to be done outside the code: real watch files, whether the bulk
download keeps the lengths of a pool swim, a phone that locks at the pool, a real rowing machine, the Android app, new pictures for
the welcome page and the store, and a week of real use by the owner. Then this plan goes to the archive.

## Checks in every phase

- `npm run test:impacted`; a coverage floor never goes down.
- Missing values are `--`. No ride task over 50 ms. Photos at 390×844, 360×640 and 1392×850.
- **Somebody who never swims or rows sees no difference**, except the goals in Coach. Existing browser tests
  are not changed to make a phase pass.
- Every new function and type has a plain comment, and screens have no explaining text.

## Risks

| Risk                                               | What we do                                                      |
| -------------------------------------------------- | --------------------------------------------------------------- |
| Fitness jumps when years of swims arrive           | Wanted (decision 5). The release notes say it                   |
| The bulk download drops the lengths of a pool swim | Checked in 2.4, before anything is built on it                  |
| No source for the zones                            | No zones, no invented numbers                                   |
| Coach plans a swim of unknown length               | Without a CSS only swims written in minutes (6.5)               |
| A rowing machine does not follow the standard      | Said openly as "not tried"; the rest of rowing works without it |
| Six of the fifteen goals are new to a rider        | If the wall is too busy: the goals of your own sports first     |

## Sources, and how far they were checked

| For              | Source                                                                                                             | Checked                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Swim load        | [TrainingPeaks, swimming TSS](https://www.trainingpeaks.com/learn/articles/calculating-swimming-tss-score/)        | Read by a helper agent, partly in summary; formula quoted |
| CSS              | [Wakayoshi, 1992](https://www.jstage.jst.go.jp/article/ahs1983/11/3/11_3_301/_article), 8 swimmers                 | Search result only                                        |
| Watts and split  | [Concept2 calculator](https://www.concept2.com/training/watts-calculator)                                          | Read by a helper agent: watts = 2.80 / pace³              |
| Rowing intensity | [Treff et al., 2017](https://www.frontiersin.org/articles/10.3389/fphys.2017.00515/full)                           | Read by a helper agent, partly in summary                 |
| Rowing zones     | [British Rowing matrix](https://plus.britishrowing.org/wp-content/uploads/2023/01/GBRowingTeam_TrainingMatrix.pdf) | Column meaning unclear: not usable yet                    |
| Workout format   | [Structured Workout Format](https://structuredworkoutformat.pages.dev)                                             | Home page read by a helper agent, not the specification   |
| PM5 Bluetooth    | [Concept2 release notes](https://www.concept2.com/support/monitors/pm5/firmware-timeline)                          | Not mentioned; page partly read in summary                |
| FIT codes        | The `fit-file-parser` package the app uses                                                                         | Read: 5 swimming, 15 rowing, and the sub-sports           |

Each is read in full before its number goes into the code.

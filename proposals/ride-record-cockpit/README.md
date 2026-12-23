# The ride cockpit as a record: build plan

Status: **plan, not built**. Written on 2026-12-23 against `main` at 8edf860. Context: `riding`, with the route
`/player` and small parts of `app-shell` and `analysis`.

The owner chose prototype **7. Record** from ten. Build it exactly as it is: the whole ride is wound once round a disc,
now is always under the white needle at the top, and in a workout the label in the middle is the rider's power, which
grows and shrinks against a white ring, the target. The buttons are the ones everybody knows from a player.

Source of truth, in this order:

1. The prototype at commit 8ab1d2e: `docs/prototypes/ride/p07-record.js`, with its shared parts `kit.js` (pause, finish,
   sensors), `base.css` and `engine.js`. Open `docs/prototypes/ride/index.html#record--workout` in a browser, no server
   needed. "Simulate" makes the legs tired or too strong and takes the heart rate away.
2. This plan, for everything the prototype does not draw.
3. `docs/DESIGN.md`, for everything neither of them says. AGENTS.md's blocking constraints always win.

Beside this plan:

| File                 | Use                                                                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `record.ts`          | The drawing, ported and proven. Copy it into the app unchanged.                                                                                             |
| `record.golden.json` | 52 frames (13 states, 4 sizes) with a print of every canvas call. The app's unit test replays them.                                                         |
| `golden.mjs`         | Runs the prototype and compares it with `record.ts`, call by call. Run it once before you start: "52 of 52".                                                |
| `shots.mjs`          | Photographs 12 states at 4 sizes (48 pictures) and writes the numbers behind them to `states.json`. `node proposals/ride-record-cockpit/shots.mjs <folder>` |

## 0. Choices that belong to the owner

Build the default. Name these four in your hand-over, because the owner has not confirmed them one by one.

| Choice                         | Default, as in the prototype                                                                                                                                                                                              | Today                                         |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| What Pause stops               | Everything: workout clock, recording and GPS. It is its own commit (phase 3), so it can be taken out: Pause then stops only the workout clock, the panel says "Recording goes on", and the rest of this plan still holds. | Only the workout clock; the recording goes on |
| Finish and save                | Two steps: Finish shows the ride, Save ride stores it.                                                                                                                                                                    | One tap, then the activity page               |
| Color schemes                  | One dark palette in every scheme.                                                                                                                                                                                         | The rider's chosen scheme                     |
| The full map during a GPS ride | One tap away (section 5.3); the disc shows the track.                                                                                                                                                                     | Always below the numbers                      |

## 1. Before you start

- Own worktree and branch, `riding/record-cockpit`, from the newest `main`. Never edit the main checkout.
- `npm run route -- "redesign the ride cockpit"`, then read `src/lib/contexts/riding/CONTEXT.md`. Read DESIGN.md rules 3
  to 6 and "Map and sheet", which shows how a page gets its own section.
- Run `golden.mjs`, then `shots.mjs` into a folder outside the repository. Look at every picture.
- Run the e2e specs of section 11 once, two or three workers at a time, and write down what already fails.
- Two bugs of today's cockpit disappear with it, so do not fix them first: after Start the page opens scrolled down with
  the power out of view, and the power profile is wider than its column. Prove both gone (section 11).

## 2. Files

UI may not import `domain/` (eslint enforces it): go through `application/`. Anything that combines contexts lives in
the route folder.

**New in `src/lib/contexts/riding/`**

| File                                   | Holds                                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| `domain/workout-steps.ts`              | Which steps are intervals and what each step is called (4.2)                             |
| `domain/ride-review.ts`                | What was ridden per interval, for the finish screen (8)                                  |
| `application/queries/workout-steps.ts` | Publishes the first one, so Activity uses the same rule                                  |
| `ui/record/record.ts`, `.golden.json`  | The two files from this folder                                                           |
| `ui/record/ride-pieces.ts`             | Workout steps, courses and unplanned rides as `Piece[]`, and the place on the disc (4.1) |
| `ui/record/live-view.ts`               | Every text, button and slider for the state of a ride, as plain data (5)                 |
| `ui/record/RecordDisc.svelte`          | The canvas and its redraws (4.3). The only file that touches a canvas.                   |
| `ui/record/LiveRecord.svelte`          | The riding screen: disc, title row, figures, buttons, slider, note                       |
| `ui/record/PausePanel.svelte`          | Paused, and "Discard this ride?"                                                         |
| `ui/record/RideFinish.svelte`          | The finish screen                                                                        |

**New in `src/routes/player/`**: `StartShelf.svelte` (the records on offer), `RideOptions.svelte` (the "Sensors and
options" sheet), `shelf.ts` (what is on offer) and `prepare-ride.ts` (the function `prepare` of `RideStartForm`, moved
out unchanged except that it takes the chosen record). New for tests: `e2e/ride.ts`.

**Changed**: `ride-session.svelte.ts`, `src/lib/ride-capture.ts`, `domain/workout-run.ts` (one field, 4.1),
`HandleControllerButton.ts` and `controller-buttons.ts` (pause for every ride), `player/+page.svelte`, `+layout.svelte`
and `base.css` (full bleed and tokens), `analysis/ui/activity/sheet-rows.ts` (uses the shared step rule),
`vite.config.ts`, `package.json`, `THIRD-PARTY.md`, `credits.json`, `DESIGN.md`, `CONTEXT.md`.

**Removed once unused**: `RideCockpit`, `RideStartForm`, `WorkoutCockpit`, `LivePower`, `PowerProfile`, `TargetCard`,
`CourseCard`, `GearCard` and their tests, and the helpers in `cockpit.ts`, `workout.ts` and `course-profile.ts` that
nothing imports any more. Before you delete a test, move every behaviour it proves to a new one. The riding floor in
`tests/coverage.json` is 99% of lines and counts every `.ts` file, `record.ts` included.

`vite.config.ts` (one precache pattern) and `tests/coverage.json` need the owner's approval (`.github/CODEOWNERS`). Say
so in the hand-over.

## 3. Frame, colors and type

**Full bleed.** `/player` is full bleed in every state, like `/activity/[id]`: add it to `bleed` in `+layout.svelte`.
While riding there is no navigation, so the room for the phone's tab bar must go too:
`:root[data-ride-focus] main.wrap.bleed { margin-bottom: 0; padding: 0; width: 100% }`. `main.bleed > *` sets
`flex: none` and side margins; the page's root overrides both.

**Root.** `.record { container: record / size }`. The prototype's breakpoints look at the window; here they are
container queries with the same numbers: `min-width: 900px`, `max-width: 380px`, `max-height: 480px`, in that order.
Inside it `vw` becomes `cqw` and `dvh` becomes `cqh`. That is the same thing while riding, and right beside the sidebar
on the start screen.

**Sizes** come from the CSS string in `p07-record.js` and, for the pause panel, sheet and finish screen, from
`base.css`. Write font sizes in `rem` (px / 16) so the system's text size counts. The text of 15 px on a phone on its
side becomes 1rem. Every button is at least 48 px. Nothing scrolls or is cut off while riding, at 200% text size on 390
x 844 either: let the disc shrink, down to 150 px, then drop the figures row.

**Colors.** Literal colors are refused outside `base.css` (`color-tokens.test.ts`). Add these to its token block, once,
not in `schemes.css`:

| Token `--color-record-…` | Value                                                                                  | Prototype                     |
| ------------------------ | -------------------------------------------------------------------------------------- | ----------------------------- |
| `bg`, `ink`, `muted`     | `#2a1533`, `#fdf4ff`, `#cdb6d6`                                                        | page, text, quiet text        |
| `panel`, `soft`          | `#3d2248`, `#56345f`                                                                   | panels; lines, quiet buttons  |
| `key`, `key-down`        | `#452852`, `#5b3869`                                                                   | round buttons                 |
| `vinyl`, `fine`, `mark`  | `#1b0b22`, `rgb(255 255 255 / 0.05)`, `#ffffff`                                        | disc, its rings, needle       |
| `on`, `under`, `over`    | `#6d4489`, `#2662cd`, `#c9362c`                                                        | the label                     |
| `bad`, `yes`, `no`       | `#ffb0ac`, `#3fae78`, `#8b96a0`                                                        | Discard, switch on, off       |
| `zone-0` … `zone-7`      | `#a99bb4`, `#9d8fb5`, `#5fa8ee`, `#5fcf94`, `#f3c04a`, `#ff9350`, `#ff6257`, `#d17af0` | `ZR`; 0 is new: no zone known |
| `road-1` … `road-4`      | `#5fcf94`, `#f3c04a`, `#ff9350`, `#ff5a6e`                                             | `SR`                          |

Set `--color-text`, `--color-muted`, `--color-surface`, `--color-border`, `--action`, `--color-on-action`,
`--color-focus` and the others `MapSheet.svelte` sets to these on `.record`, so `ConnectAnyButton`, `GpxRouteImport`,
`InterruptedRides` and `MapPane` fit in. Add the pairs to `color-schemes.test.ts`: as text, `ink` on bg, panel, soft,
key, key-down, on, under and over; `muted` on bg and panel; `bg` on ink; `bad` on soft and panel; as marks, every zone
and road color, and `mark`, on vinyl. All pass; the tightest is `ink` on `over`, 4.8.

**Type.** Gabarito: `@fontsource-variable/gabarito` (OFL-1.1), added the way 9760cf5 added Albert Sans, including the
precache pattern in `vite.config.ts`, `THIRD-PARTY.md` and `credits.json`. Family name `'Gabarito Variable'`.
`font-variant-numeric: tabular-nums` everywhere.

No inline `style="…"` and no `{@html}`: the prototype uses both, the CSP refuses the first. `style:--at={…}` is fine.
Icons: the paths are in `P` in `kit.js`; write them as SVG in the components.

## 4. The record

`record.ts` has all the drawing. Do not re-derive, round differently or "clean up" its numbers. What it does not do:

### 4.1 Pieces and place

| Ride                 | Pieces                                                                                                                                                                                                                                                                                                                         | `total`, `at`                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Workout              | One per step, `gap: true`, heights `[from, to]` as a share of threshold divided by 1.3. Tone: `zoneOfPercent` of the average. Only watts and no FTP: heights against the hardest step, tone 0. No target at all: no piece, the vinyl shows. An extended ramp is two pieces: the ramp without gap, then level at its end value. | Seconds of all steps with their extensions; seconds before this step plus `inStep` |
| Course               | `roadPieces(points.map((p) => p.alt), PROFILE_STEP_M)`                                                                                                                                                                                                                                                                         | `lengthM`, `distanceM`                                                             |
| No plan, and outside | `unplanned: true`. One turn is an hour. One piece per ridden minute, height average power / FTP / 1.3 and its zone. No power or no FTP: tone 0 and 0.6 x speed / the fastest minute. Neither measured: no piece. The minute being ridden grows. Keep the last 59.                                                              | 3600, ride seconds modulo 3600                                                     |

The workout's `at` must not come from `view.elapsed`, because skipped time is missing from it. `RunView` has no length
per step either: add `durations: readonly number[]` (seconds with extensions) to it, the only change to the engine.

`Groove` is for workouts only. Add one point per recorded second, after the tick, with the place it was ridden at and
the power of that second, or null. Not while paused and not after the last step. It needs the FTP (a run: the threshold
speed and the measured speed); without one, no line. Rebuild its `Path2D` when it grew by a second, or when the size or
`total` changed.

### 4.2 Step names

`analysis/ui/activity/sheet-rows.ts` already decides which laps are work (`workLaps`) and what they are called
(`phaseNames`, "Interval 3", "Easy", "Warm-up", "Cool-down"). Move that rule to `riding/domain/workout-steps.ts`. It
takes a list of steps: Activity passes the step of each lap, as it does now, the cockpit passes the whole workout.
Publish it as a query, and let the Activity page use it, so both screens name a step the same way. Its tests must pass
unchanged. Here a title says "Interval 4 of 7". The prototype's "Rung" and "Open the legs" are names from its sample
workout.

### 4.3 Drawing it

`RecordDisc.svelte` takes a frame without its dial, the reading or null, and the sizes. The canvas fills its cell plus
16 px on both sides, as in the prototype, at `min(2, devicePixelRatio)`. It is `aria-hidden`; the texts beside it say
the same.

- **Draw** once per reading (1 Hz), on a resize, and on every action. The disc steps with the second; it does not glide.
- **Between readings** only the label may move: `turnDial` with the real time since the last frame (at most 0.25 s) in
  `requestAnimationFrame`, until `dialRests`. Then stop asking for frames. A steady rider on ERG costs one or two frames
  a second.
- **Reduced motion**: `turnDial(…, Infinity)`, no frames in between.
- The reading is the mean of the power of the last 3 recorded seconds that have one, rounded. The newest second has no
  power: null, `--`, and `dial: null`, which draws the ring around a plain label. Never let a missing sensor look on
  target.
- A dial exists only while there is a target. The first reading with one, after a step without or on a new ride, starts
  from `restDial`.
- Read the colors with `cssColors` once per mount and per scheme change. The three label colors must become numbers;
  parse the hex.
- Smaller than 120 px either way: draw nothing. A negative radius throws.

The prototype took 0.1 to 0.4 ms a frame (95%: 1.1 ms) with the processor 6 times slower. There is room, but nothing
else may join this loop.

## 5. The riding screen

`liveView(state)` returns the texts, buttons and slider; the component only shows them. It is where most unit tests go.

### 5.1 Every ride

| Ride             | In the label                                          | Title, and the line below                                                                           | Large                | Figures                               | Buttons beside Pause                              | Slider                   |
| ---------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------- | ------------------------------------- | ------------------------------------------------- | ------------------------ |
| Workout, watts   | 249 / of 250 W, ring                                  | Interval 4 of 7 / "then 125 W", or in bold white "34 W under", "24 W over"; last step "then Finish" | left in the step     | Cadence, Heart, To go                 | back, skip, "+1 min"                              | Intensity 75 to 125%, 1  |
| Workout, % only  | 249 / of 50% FTP, no ring                             | the same / then 65% FTP                                                                             | the same             | the same                              | the same                                          | the same                 |
| Workout, running | 5:02 / of 5:10 /km, ring                              | the same / "then 6:20 /km", or "0:08 slower", "0:08 faster"                                         | the same             | Cadence, Heart, To go                 | the same                                          | the same                 |
| Workout over     | 120 / watts                                           | Workout done / Keep riding or finish                                                                | ride time            | Cadence, Heart, Time                  | none; the large button is **Finish**              | none                     |
| Course           | 240 / watts                                           | grade "8.8%" / "then 6.1%", the next piece's grade; last "then Finish"                              | distance left        | Cadence, Heart, Gear or Speed         | gear − and +, only with virtual gears             | Slope felt 0 to 100%, 10 |
| Course over      | the same                                              | Course done / Keep riding or finish                                                                 | ride time            | the same                              | none; **Finish**                                  | none                     |
| No plan, gears   | 240 / watts                                           | Free ride / distance                                                                                | ride time            | Cadence, Heart, Gear                  | gear − and +                                      | none                     |
| No plan          | 240 / watts; accepted ERG target: ring and "of 200 W" | Free ride / distance, or under and over                                                             | ride time            | Cadence, Heart, Speed                 | − and + of the chosen control, only if one is set | none                     |
| No plan, running | 5:02 / min/km                                         | Free run / distance                                                                                 | run time             | Cadence, Heart, Speed                 | the same                                          | none                     |
| Outside          | the track (5.3)                                       | Outside / grade and distance "7.9%, 11.5 km"                                                        | speed; running: pace | Power (running: Cadence), Heart, Time | map (5.3)                                         | none                     |

- Missing values are `--` with their label. No target: no "under", no ring, never a guess.
- Units: indoor cadence is rpm, running spm; screen readers get the unit in the name, as `reading()` says it today.
- "Under" and "over" use `feelOf`: 5%, at least 8 W. For running the slack is 3.3% of the target speed, the third of
  `paceGap`'s 10%. A running target in % needs the threshold pace of the start screen: speed = threshold speed x percent
  / 100. Without it: the "% only" row.
- A ramp next: "then 150 to 125 W", with the intensity applied.
- The title row's texts change at most once a second and are not a live region.
- Accessible names: Pause, Finish, Back, Skip, "One minute more", "Easier gear", "Harder gear", "Less", "More", "Map",
  and the sliders "Intensity" and "Slope felt". Keep `aria-keyshortcuts`.

### 5.2 The note

The prototype has no place for messages, and the app may not hide them (DESIGN rule 4). One line between the disc and
the title row, there only when there is something to say; the disc gives up the room. At most two lines, 1rem,
`role="alert"` for the first three, else `role="status"`. First match wins:

1. `session.error`, with `gpsHelp` outside.
2. The trainer refused: of the workout, course or gears, in today's words.
3. An action was refused ("This step is about to end."); gone after the next action.
4. Low cadence: light resistance until you pedal above 60 rpm. (gears: Pedal ≥ 60 rpm to resume ERG)
5. "Waiting for GPS" until the first fix; "Auto-paused".
6. `workoutNotice`, then `controllerNotice`.
7. "ERG off: you set the resistance."
8. The end of the gears, then `session.status` ("Accepted: ERG (W) 205").

Keep today's sentences word for word: tests and riders know them. "Simulated" stands in the pause panel's head, on the
finish screen and in the options, not here.

### 5.3 Outside

The app does not know the road ahead: it cannot follow a saved route. So no climb names, no colored route and no
kilometres to go, unlike the prototype. In the label (`middle: map`): the panel color, the ridden track in `mark` on 105
px per km, north up, the rider in the middle as the prototype's arrow in the direction of the last 60 m, or a dot
without one. `session.active.path()` is already thinned. Draw it on its own small canvas once per second and let `draw`
copy that: drawn per frame, the prototype's map cost 7 to 12 ms.

A "Map" button left of Pause opens today's `MapPane` (track, position, tiles with their credit if opted in) in a full
`<dialog>`. Leaflet loads on that first tap. No tile is requested before it.

### 5.4 Buttons, keys, controller

- Actions go through the calls that exist: `skip`, `back`, `extend`, `bias(delta)`, `harder`, `easier`, `shift`, `step`.
  The Intensity slider calls `bias(value - view.bias)` while it moves, at most 4 times a second, and once on release.
  Slope felt calls `harder()` or `easier()` once per 10.
- ERG off in a workout: the slider becomes "Resistance" 0 to 100%, steps of 5, sent on release through
  `session.apply()`. It shows `--` until the trainer accepted a value. ↑ and ↓ stay on intensity.
- Keys stay as they are: Space, ←, →, +, ↑, ↓ and E in a workout; ↑ ↓ gears; − + difficulty or target. New: Space pauses
  every ride. With the pause panel open, Space and Enter press its focused button.
- A controller's pause and resume (0x33, 0x34) act on every ride through `session.pause()`; the notice "That button
  works during a workout." stays for skip and back.
- Beeps, bailout, resending and refusal handling do not change. The beeps and the workout's keys live in
  `WorkoutCockpit.svelte`, which goes away: move `countdownCue` with its sound, and the key handler, to
  `LiveRecord.svelte`.

## 6. Sensors and options

One `<dialog>` (`K.setup` in `kit.js`), from the start screen and from the pause panel. Escape and a tap beside it close
it, and the focus returns to the button that opened it.

| Row                                         | On the start screen                                          | In the pause panel                                                     |
| ------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| Connected devices, name and Disconnect      | yes, from `devices().status`                                 | yes                                                                    |
| `ConnectAnyButton` with its reason          | yes                                                          | yes                                                                    |
| Simulator                                   | switch; not for a planned session, which cannot be simulated | no                                                                     |
| Trainer holds the target                    | no                                                           | workouts: `erg(on)`, refusal shown under it                            |
| Intensity, or Slope felt                    | no                                                           | only where the screen has no room for the slider (a phone on its side) |
| Control and target                          | no                                                           | no plan, no gears: the select and Apply target                         |
| Course, Import a GPX route                  | riding indoors                                               | no                                                                     |
| Virtual gears, and body weight if asked     | trainers with ERG                                            | no                                                                     |
| Sound cues, Keep screen on                  | yes, remembered as today                                     | no                                                                     |
| FTP or threshold pace, threshold heart rate | fields, prefilled as today                                   | FTP as text                                                            |

The button that opens it on the start screen names what is connected ("KICKR Core, Heart rate"), "Simulator" or "No
sensors". If the last start was refused because of something in here (a bad FTP, a missing weight), the sheet opens
itself with the message at that field.

## 7. Pause

Pause stops the workout clock, the recording and, outside, the GPS watch. The seconds in between are a gap, which
analysis already understands from auto-pause.

- `Cockpit` gets `pause()` and `proceed()`. While paused the timer handler does **not** call `active.tick()`; it does
  call `workout.tick(null)`, `course.tick(null)` and `shifting.tick(null)`, because each measures time since its own
  last tick and would otherwise jump on resuming. It sends `update({ paused: true, … })` without a sample and keeps the
  checkpoints ticking.
- Outside, `pause()` also awaits `tracking.hold()` and `proceed()` `tracking.resume()`. A failed hold is reported and
  the ride stays paused. "Pause GPS" and "Resume GPS" go away.
- `pause()` flushes the recovery copy: a rider may well close the tab here.
- `targets` and `steps` stay lined up with the samples, because they only grow with one.
- The trainer keeps its last target, as a paused workout does today. The screen stays awake if that was chosen.
- `RideSession`: `paused`, `pause()`, `proceed()`. Pausing twice or after Finish does nothing. The status texts "Workout
  paused. The recording continues." disappear.

**The panel** is `drawPause` in `kit.js`: "Paused", the ride time, the options button; Resume, large and focused; Finish
and Discard, both disabled until one second is recorded. Discard asks "Discard this ride?" with "Keep riding" (large,
focused, resumes) and "Discard". Leaving the page mid-ride opens the same question, with "Discard and leave". It is a
`<section>` over the lower half, not a dialog; everything behind it is `inert`.

## 8. Finish and save

`session.finish()` freezes the ride: `stopped = true`, workout, course and gears stopped, screen lock released, then
`active.finish()`. That does what `save()` does today up to and including the last recovery copy, runs
`performanceInWorker` once, and returns the review. `save()` then stores with that same result (`saveRecorded` already
takes a `compute`), so nothing is analysed twice. `save()` without `finish()` keeps working. If the analysis fails, the
screen says so, shows what is known, and Save ride tries again.

The screen is `K.finish`: the record at rest on `panel`, with the line cut into it; the name; one line; three numbers;
the list; Save ride and Discard, always in view. Only the list scrolls.

| Ride    | One line                                             | Three numbers                            | List                                                                                                   |
| ------- | ---------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Workout | "6 of 7 on target"; without watt targets the average | Time, Normalized power, Load             | One row per interval: color, "250 W for 5 min", average, "✓ On target", "−12 W", or `--` and "Skipped" |
| Course  | average power and speed                              | Distance, Time, Climbed                  | none                                                                                                   |
| No plan | average power, or pace                               | Time, Normalized power or Distance, Load | none                                                                                                   |
| Outside | average power, or pace, and speed                    | Distance, Time, Climbed                  | none                                                                                                   |

- A row's average leaves out the first 10 s if the interval has more than 25 s, because the trainer is still catching
  up; `R.sum` is the reference. Its target is the mean of `targetWatts` over the same seconds, so a changed intensity
  counts. On target: within 5% or 8 W. Rows come from the runs of `steps` in the samples, not from the engine's log: an
  interval ridden twice after "back" has two rows, one cut short says "Unfinished", and "Skipped" is only for one
  without a single second.
- Time is recorded seconds. Load is `tss`, "Normalized power" is `normalizedPower` from the shared kernel (the Activity
  page's word). Missing: `--`, never 0.
- Save ride stores and opens the activity page, as today. A failed save stays here with the reason, and the button says
  "Retry save".
- The leave guard holds until the save is committed. Discard asks first, as in section 7.
- A tab closed on this screen loses nothing: the ride is offered as an unsaved ride next time. Test it.

## 9. Start

`start()` in the prototype: "Up next" and a shelf of records, each with a play button in its label, its name and one
line. Phones show one and swipe; from 900 px they stand side by side. More than three: the shelf scrolls sideways, and
arrow keys move between the play buttons. The records, in this order, each only if it exists:

| Record                  | When                                                                                           | Line           | Play starts                        |
| ----------------------- | ---------------------------------------------------------------------------------------------- | -------------- | ---------------------------------- |
| The opened workout      | `page.state.workoutId`, or the planned session it came with                                    | 56 min         | that workout                       |
| Today's planned session | `coachOverview().decision.session` with a workout, if it is not the first one already          | Today, 56 min  | it, with its `plannedSession` link |
| The course              | Indoor, a trainer with slope: the one chosen in the options, else the first of `listCourses()` | 8.4 km at 6.7% | that course                        |
| Free ride, Free run     | always; an empty record: vinyl only                                                            | Indoor         | no plan                            |
| Outside                 | the sport has GPS; empty record                                                                | GPS on         | the GPS ride                       |

- Names for screen readers and tests: "Start Pyramid", "Start free ride", "Start outside". While a start is busy all of
  them are disabled.
- "Ride" and "Run" stand beside "Up next" as two radio buttons, not when a planned session was opened.
- Without location support "Outside" keeps its record, its button is disabled and `GPS_UNAVAILABLE` stands below it.
- Unsaved rides (`InterruptedRides`, unchanged) stand above the shelf. So does the status "Checking your planned
  session..." and, with a link to Coach, the reason it cannot be ridden.
- A failed read of courses, plan or thresholds costs only its own record and says why in one line; the rest can still be
  started.
- The records draw once. A course needs `loadCourse` for its shape: load it for the one on the shelf only.
- `h1` stays "Ride cockpit" or "Run cockpit", visually hidden, in every state. "Up next" is an `h2`.
- The order before a start does not change: checks first, sound inside the tap, then `session.start(…)`. A refused
  location returns here with its reason.

## 10. Phases

One commit per phase. Per step only the impacted tests (AGENTS.md rule 7).

1. **The drawing.** `record.ts`, the golden file and its test, tokens, typeface. The test replays all 52 frames through
   a pen that writes down its calls; `notes`, `same`, `print` and `mine` in `golden.mjs` are the reference (the pen must
   give back what was set). `runs` in the file are seconds that follow on: `unrun` turns them into the line. Add: a
   groove of 20,000 seconds stays under 1,440 points and keeps its gaps; null readings lift the line; one piece; a road
   of 10 m and of 180 km; `unplanned`; `dial: null`. No `NaN` in any call.
2. **The data**, test first. `workout-steps.ts` with Activity moved onto it, `durations`, `ride-pieces.ts`,
   `live-view.ts` (every row of 5.1, every note of 5.2 and their order), `ride-review.ts`.
3. **Pause.** `ride-capture.ts`, `ride-session.svelte.ts`, controller. Prove with a fake clock: 10 s ridden, 60 s
   paused, 10 s ridden gives 20 samples with one gap, a workout 20 s in, a course that did not move.
4. **Workouts.** Full bleed, `RecordDisc`, `LiveRecord`, `PausePanel`, `finish()`, `RideFinish`, `RideOptions` for its
   pause rows. The other rides keep the old cockpit for now. Compare `on`, `under`, `over`, `skipped`, `heart-lost`,
   `paused`, `discard` and `finish` with the pictures.
5. **The other rides**: course, gears, no plan, running, outside with its map. Compare `climb`. **Show the owner
   pictures of an unplanned ride, a run and an outside ride before going on**: the prototype never drew these.
6. **Start.** The shelf and the rest of the options. Compare `start` and `sensors`.
7. **Finish.** Deletions, DESIGN.md, CONTEXT.md, all browser tests, full checks.

DESIGN.md gets a section "The record: the ride cockpit", in the form of "Map and sheet": its own palette and typeface,
one dark scheme, the label that moves (rule 4 says no motion; this movement **is** the reading, it stops when the power
is steady, and reduced motion turns it off), a finish step before saving, and the removed "More controls" exception.
Correct rule 4's two exceptions and the riding row of "Rules by context". CONTEXT.md: pause, finish, the new files.

## 11. Browser tests

Put the common steps in `e2e/ride.ts` first (`openOptions`, `useSimulator`, `startRide(page, name)`, `pauseRide`,
`finishRide`, `saveRide`, `discardRide`), then change the specs. Keep every behaviour the old tests prove; change only
how they reach it.

| Today                                                          | New                                                                      | Used in                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------ |
| radio "Simulator"                                              | options › switch "Simulator"                                             | riding, course-ride, virtual-shifting, app-shell |
| "More options" and its fields                                  | options, same field labels                                               | riding, course-ride, virtual-shifting, analysis  |
| "Start ride"                                                   | "Start free ride", "Start " and the name                                 | those, devices, coaching                         |
| radio "Outdoor GPS", "Start with GPS"                          | "Start outside"                                                          | outdoor, analysis, app-shell                     |
| "Finish and save"                                              | "Pause", "Finish", "Save ride"                                           | riding, course-ride, outdoor, analysis, coaching |
| "Discard session", "Yes, discard", "Keep recording"            | "Pause", "Discard", then "Discard" or "Keep riding"                      | riding, course-ride, virtual-shifting, outdoor   |
| "App", then a link in the navigation                           | the browser's back button; the link case stays in `ride-session.test.ts` | riding                                           |
| region "Workout", "Target 100 W, 50% FTP", "Next", "130 W · …" | region "Live ride", "of 100 W", "then 130 W"                             | riding                                           |
| "More controls", button "ERG on"                               | "Pause" › options › switch "Trainer holds the target"; key E             | riding                                           |
| "Intensity 101%"                                               | slider "Intensity" with value 101                                        | riding                                           |
| "Control", "Target", "Apply target", "+5 W"                    | "Pause" › options for the choice; then "More" and "Less"                 | riding, course-ride, virtual-shifting            |
| region "Course", "Difficulty 50 %", "… m of 1.0 km"            | slider "Slope felt", distance left                                       | course-ride                                      |
| region "Gear", "12/24", "Shift up"                             | figure "Gear 12", "Harder gear"                                          | virtual-shifting                                 |
| "GPS 5 fixes", "GPS paused", "Recording"                       | "Waiting for GPS" gone, distance grows; "Paused"; title "Outside"        | outdoor                                          |

Region "Live ride" and heading "Ride cockpit" stay: `e2e-pwa/shell.spec.ts` and `coaching.spec.ts` need them.

New `e2e/ride-record.spec.ts`, at 390 x 844, 360 x 640, 844 x 390 and 1392 x 850: after Start the disc, the title and
Pause are on screen and nothing scrolls either way; a simulated workout from play to the activity page; skip, back, +1
min; the slider by keyboard; "under" after the intensity goes up quickly; pause for 5 s and the ride time stands still;
a page reload on the finish screen offers the ride again; discard needs two taps; a course with gears; Map opens and
only then asks for tiles; every button has a name and 48 px, focus is visible and comes back after the sheet closes;
reduced motion draws no frames between readings. `e2e-pwa`: the long-task test also during a running simulated workout,
and Gabarito loads offline.

Run the specs in groups that do not share a port, two or three workers each, at the same time: riding with course-ride
and virtual-shifting; coaching with analysis; the rest.

## 12. Proof that it is exact

1. `shots.mjs` pictures and `states.json` are the reference. Make a throwaway route, never committed, that shows
   `LiveRecord`, `PausePanel`, `RideFinish` and `StartShelf` with exactly those numbers. Its workout is `PYRAMID` in
   `engine.js`, FTP 250.
2. Same room: 390 x 844, 360 x 640, 844 x 390 and 1392 x 850 for `.record` itself, device scale 2.
3. Put each pair side by side **and look**. Then measure: the boxes of the hub texts, title row, figures, buttons,
   slider and panel differ by at most 1 px. Only section 13 may explain more.
4. The disc needs no measuring: the unit test proves its calls. Check only that `RecordDisc` hands it the right frame.
5. With the processor 6 times slower, 60 s of a workout on the simulator: no task over 50 ms after the start, and
   `RecordDisc` asks for no frames while the power is steady.
6. One simulated ride of 3 hours (fake clock): the same draw time at the end as at the start.
7. A real phone on a handlebar and a real trainer are the owner's part. Say so; do not claim them.

## 13. Differences that are allowed

Only these. List them in your hand-over; the owner can still change them.

1. The app's own navigation on the start screen, and container queries instead of window ones.
2. The disc steps once a second instead of gliding, which is under 1 px.
3. "Interval" instead of "Rung", "Normalized power" instead of "Weighted power", "on target" without "efforts".
4. The note (5.2), and every row of 5.1 that the prototype does not draw.
5. Outside: no road ahead, minutes instead of terrain, plain ground instead of contour land, a Map button.
6. After the last step the ride goes on until the rider finishes. The prototype ends by itself, which would throw away
   the cool-down.
7. The disc keeps today's zone limits (55, 76, 91 … %), and an extended ramp holds its end instead of stretching.
8. Options: one Connect button for every device, more rows, and "Trainer holds the target" only during a workout.
9. The list on the finish screen only for workouts; the target of a row follows the intensity.
10. Start: Ride and Run, the unsaved rides, up to five records.
11. Saving opens the activity page instead of "Saved on this device".
12. Text of at least 16 px.

## 14. Done when

- [ ] Sections 11 and 12 pass, and you looked at every pair yourself.
- [ ] Every row of 5.1 and every note of 5.2 has a unit test.
- [ ] Nothing a rider can do today is lost, except "Pause GPS" and "App". Go through `CONTEXT.md` line by line.
- [ ] `npm run check` passes, and `npm run check:prepush` before a push. Report failures as they are, with what already
      failed on `main`.
- [ ] DESIGN.md, CONTEXT.md and the self-check are done.
- [ ] Your hand-over lists section 0, section 13, open questions and what you did not test.

Then ask the owner before merging into `main`, before pushing, and before deleting this folder and
`docs/prototypes/ride`. Earlier prototypes were deleted once built and live on in git history.

## 15. Traps

- `RunView.elapsed` leaves out skipped time and `RunView.total` shrinks with it: neither is a place on the disc.
- After `back` the engine drops the last log entry, so the log is not a history of what was ridden. The samples and
  their `steps` are.
- `R.zone` in the prototype puts 55% in zone 1, the app in zone 2. The app is right.
- `R.do('extend')` stretches a ramp; the app holds its end value.
- `session.live.sample` is missing on a paused or late tick. That is not a missing power reading: keep the last reading,
  and show `--` only when a sample has no power.
- The slider is an `<input>`, so `workoutKey` ignores keys while it has the focus. Arrow keys then move the slider,
  which is right; Space does nothing there, which is not: let Space through.
- `inert` on the riding screen also stops its keys: the window's key handler has to know that the panel is open.
- `document.fonts` may finish after the first drawing. Only the texts use the typeface, so the canvas does not care.
- In the app a pen is a real canvas; in tests it is a recorder. `record.ts` never reads a value back from it. Keep it
  that way: a recorder without that value once made two wrong rings look equal.
- `env(safe-area-inset-bottom)` is 0 here, because `app.html` has no `viewport-fit=cover`. Leave it so.
- Another session is building the Coach page and changed the bleed logic on `main` on 2026-12-23. Merge `main` into your
  branch before phase 4 and again before the end, and test the result.

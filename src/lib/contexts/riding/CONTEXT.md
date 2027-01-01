# riding

## Glossary, subdomains, aggregates and invariants

RideSession: indoor ERG or outdoor GPS via LocationGateway with live map. Timer worker and recovery checkpoints. SessionSaved may reference a track ID.

`StartSession` uses sport capabilities rather than IDs. Sensor speed (km/h) takes priority
over GPS (m/s) for 1.5 seconds, never adding both distances. Each device keeps its own latest
reading: a power meter, strap or cadence sensor goes before the trainer's own power, heart rate
and cadence, the trainer goes first for speed, and the other fills in once the first has been
silent for 1.5 seconds. One timer tick records at most
one second; delayed ticks leave gaps. Paused fixes suppress recording. `SaveSession` normalizes
legacy sport omissions to ride and keeps event payloads unchanged.

- `SaveSession` stores an immutable ride session before publishing
  `SessionSaved`. The event references the recording ID and may include both
  `planId` and `plannedSessionId` when explicitly started from a planned
  session; unplanned rides omit both. Identical retries are safe and republish
  the event so local subscribers can recover from an interrupted notification.
- A course is an indoor free ride along a road: a stored GPX route, one of the athlete's own climbs, a climb of
  the catalog whose heights are known, or the road of a saved activity (`COURSE_KINDS` in `domain/course-ride.ts`,
  the only list of kinds). `CourseProfiles` loads it through the ACL
  `infrastructure/acl/course-profiles.ts`, which reads only Outdoor's `GetRouteProfile` and
  Analysis' `GetClimbRideProfile`, `GetCatalogClimbRideProfile` and `GetActivityRideProfile`, and passes their
  refusals through. A Start button elsewhere hands the road over in `PageState.course`; the shelf puts it first.
  A course may hold a `part` (`fromM`, `toM`, at least 500 m): `coursePart` cuts it from the profile, so distance starts at 0
  there, and the session stores it. The position advances only
  by the trainer's measured speed; without a reading it holds. The grade sent is the course grade
  times difficulty (whole percent 0-100, default 50, steps of 10), rounded to 0.1 % and limited
  to the trainer's ±40 %. A slope change of at least 0.3 % is sent at once, a smaller one after
  5 s, and a refusal is retried no sooner than 3 s later. A course never runs beside a workout.
  The sheet offers a course indoors, without a workout, on a sport whose trainer takes a
  slope: stored routes (a GPX file can be imported there) and the athlete's own climbs. A course
  that cannot load stops the start with its reason. On the record the course replaces the
  manual target: the grade under the rider is the title, the distance left is the large figure,
  the road is drawn around the disc's rim and the "Slope felt" slider sets the difficulty
  (also the − and + keys).
  A saved course ride stores `course: {kind, id}` on its session (validated: indoor, non-empty ID,
  never with a workout), adds it to `SessionSaved`, and names the recording after the course.
  `readSessionCourse` gives the activity page "Indoor on <name>". The recorded streams are the
  sensors' own; nothing of the course is stored as a reading. A recovered ride saves without it.
- A rowing machine is not `driven`: `RunWorkout` then tells what to do but sends no command, has no ERG and no
  cadence bailout. The live screen shows the split per 500 m, strokes and heart rate beside the watts.
- `RunWorkout` runs a structured workout beside the recorder (indoor only). `planFromProfile`
  turns the workouts `GetWorkoutProfile` segments into steps; percentages become watts only with
  the FTP confirmed in the sheet, otherwise targets stay in % and ERG is unavailable. The pure
  `domain/workout-run` engine advances by real clock time, interpolates ramps (an extension holds
  the end value) and logs each step. Rider controls: pause (the workout clock only; recording
  continues), skip (refused in a step's last 3 s), back (restart, or previous step within 3 s),
  +1 min, intensity 75–125% in 1% steps, ERG on/off (off sends resistance 20%). Keys: Space, ←, →,
  +, ↑/↓, E. `domain/trainer-control` sends ERG on step changes and ramps (≥5 W or every 5 s; any
  rider change at once), one command in flight, a refusal shown and retried after 3 s. The
  sending itself is `application/trainer-channel`, shared with `RideCourse` and `RideShifting`:
  it keeps the last accepted command and the last refusal; each controller decides what to
  send and when. Cadence
  bailout: under 40 rpm for 3 s → resistance 10% until 60 rpm for 2 s; with no cadence reading it
  stays off and says so. Countdown beeps are opt-in in the sheet and remembered on the
  device (`tmw.cockpit.beep` in localStorage, outside backups, cleared by erase). Keeping the
  screen on is opt-in the same way (`tmw.cockpit.wake`, off by default, uses more battery): the
  cockpit takes the Screen Wake Lock after a successful start, takes it again when the page
  becomes visible, reports a refusal without stopping the ride, and lets go on save, discard
  or leaving. `ChooseCountdownBeep` and `ChooseKeepScreenOn` store both choices in
  `CockpitChoiceStore` (`cockpit-choices.local`); `readCountdownBeep` and `readKeepScreenOn`
  read them back. If a linked
  workout cannot be loaded, the ride still records and says the steps are not running.
- Bike weight (Settings, "Bike"): 3 to 30 kg, rounded to 0.1 kg, 9 kg until set
  (`domain/bike.ts`). `ChooseBikeWeight` checks and stores it in `BikeWeightStore`
  (`tmw.cockpit.bike` in localStorage, outside backups, cleared by erase); `readBikeWeight`
  falls back to 9 kg for a never-set or out-of-range value. The simulator adds it to the body
  weight. `powerAt(speedKmh, grade, massKg)` (`domain/road-physics.ts`) gives the pedal power for
  a steady speed from the shared road model (`shared-kernel/road-model.ts`, the same model the
  simulator solves for speed); a missing speed or mass gives null.
- Virtual gears (`domain/gearing.ts`): TMW's own table of 24 ratios, geometric from 0.75 to 4.8,
  starting in gear 12/24. `shift` stops at the ends and says so; `setGear` refuses an index
  outside the table; `wheelSpeed(cadence, gear)` uses a 2.1 m wheel and gives null without cadence.
- Virtual shifting (`domain/shifting.ts`, `RideShifting`): on a free indoor ride or a course,
  never beside a workout, the trainer holds in ERG `powerAt(wheelSpeed(cadence, gear), grade,
body + bike kg)`, capped at 2000 W. The grade is 0 % on a free ride and the course's scaled
  `target` on a course; the course then sends no slope (`RideCourse(..., controlTrainer = false)`)
  and still moves on the trainer's speed. Without cadence the last target holds and reads `--`;
  the cadence bailout drops to the light resistance as in a workout. A shift is sent at once;
  refusals are reported in the cockpit. The sheet asks for a body weight once when none was
  entered and saves it as today's threshold entry, keeping that day's thresholds.
  On the record the Gear figure shows `12/24` beside the 48 px "Easier gear" and "Harder gear"
  buttons; ArrowUp/ArrowDown shift (`shiftKey`), while − and + stay
  on course difficulty (D11). The end of the table and a bailout are said in words.
- Controller buttons (`domain/controller-buttons.ts`, `HandleControllerButton`): riding listens
  to devices' `ControllerButton` events during a ride and maps the OpenBikeControl IDs (D6):
  0x01/0x02 shift, 0x03 Gear Set (1-based, clamped to the table), 0x30/0x31 course difficulty
  or workout intensity, 0x32/0x36 skip/back, 0x33/0x34 pause/resume a workout. Other IDs are
  ignored. A press that acts buzzes the controller once (`single`); one that nothing takes
  shows a short notice in the cockpit and plays the `error` pattern.
- A session that ran a workout saves `workout`: workout ID, FTP used, laps (completed, skipped
  or unfinished, with extensions), the intensity history and `targetWatts`, one prescribed target
  per recorded sample (null without one). No schema migration: the field is optional and the
  backup format validates it. Retries compare it as part of the immutable session.
  Since December 2026 it also keeps `steps`, the step index in effect for each recorded sample
  (a paused workout keeps its step; null before the start and after the end), so laps can be
  matched to the seconds ridden in them. Older records lack it and their laps show no averages.
- `readSessionWorkout` finds the workout of the session that produced a recording through the
  `recordingId` index on `riding.sessions` (`riding-002`), reading one row; null for an import
  or a ride without a workout. The activity page joins it with the workout's prescribed steps
  (resolved with the FTP the ride used) and hands the aligned targets and steps to Analysis,
  which computes the per-lap averages; Riding never reads samples.
- `readWorkoutRides` lists every stored ride of a workout through the `workoutId` index on
  `riding.sessions` (key path `workout.workoutId`, `riding-003`); sessions without a workout
  stay out of the index. Riding keeps no recording dates: Analysis decides which came earlier.
- Leaving the cockpit releases it, which drops every unsaved second. While a recording exists
  (also after a failed save), any navigation is held: in-app links, back and forward open the
  discard confirmation ("Discard and leave" continues to the chosen page, "Keep recording" stays);
  closing or reloading the tab gets the browser's leave prompt. A committed save opens its
  activity without asking. `ui/ride-session.svelte.ts` (`RideSession`) holds one ride on the
  cockpit, from start to save or discard: what runs on it, manual control, GPS hold and this
  leave guard. On the cockpit page (`routes/player`), `prepare-ride.ts` prepares the start,
  `StartShelf.svelte` offers the records and `RideOptions.svelte` is the sensors and options
  sheet; `ui/record/` renders the ride (`LiveRecord`, `PausePanel`, `RideFinish`). The start
  choices and unsaved rides live with the page, so a discarded ride returns to the same shelf.
  A failed start releases
  everything it acquired, the background-analysis hold (`RideStarted`/`RideEnded`) included.
- `CheckpointRide` keeps a recovery copy of a ride while it records: about once a minute, and
  whenever the page is hidden, it appends the seconds and GPS points recorded since the last
  slice to `riding.checkpoints` (`riding-004`, local only, never backed up), one write at a
  time off the 1 Hz path. A refused write keeps its seconds for the next try and is reported
  once. The slices are dropped after a committed save or a discard, and kept when the tab is
  closed or killed. Each recording tab holds a Web Lock (`tmw:ride:<session id>`, `LiveRides`),
  so `readInterruptedRides` offers only rides no tab is recording. The start screen then offers
  "Save this ride" (saved as recorded up to the last slice, without workout laps or targets) or
  a two-tap discard.
- Events: RideStarted RideEnded SessionSaved (consumes ControllerButton)
- Use cases and queries: StartSession SaveSession RunWorkout RideCourse ReadSessionWorkout
  ReadSessionCourse ChooseBikeWeight ReadBikeWeight RideShifting HandleControllerButton
  CheckpointRide ReadInterruptedRides ChooseCountdownBeep ReadCountdownBeep
  ChooseKeepScreenOn ReadKeepScreenOn
- Ports: ClockPort RideSessionRepository RideSessionReader RideCheckpointStore LiveRides
  CourseProfiles BikeWeightStore CockpitChoiceStore ScreenWakeGateway

The cockpit's screen wake lock has a native counterpart: `nativeScreenWake`
(`infrastructure/gateways/screen-wake-native.ts`) drives the recorder plugin's
`setScreenOn` with the browser gateway's opt-in semantics — a refusal is reported, never
stops the ride, and the hold is retaken when the page becomes visible. The player page
picks the gateway per platform; `screenWake` stays the browser default.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=riding npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

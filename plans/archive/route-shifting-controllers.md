# Indoor course rides (GPX or climb), virtual shifting and OpenBikeControl controllers

Ticket: none yet. Origin: comparison with smarttrainerapps.com (2026-12-18). TMW is missing the
"Map & routes", "Virtual shifting" and "Controller support" categories there.
Status: **plan approved 2026-12-18. Q1 = trainer speed, Q2 = store sensor values, Q3/Q4/Q6 = yes,
Q5 = free rides on a GPX route or a climb only, (b) = bike set in Settings. D8 = only climbs the athlete rode (2026-12-18). Done 2026-12-18: every step merged into `main`, see §10.**

## 1. What exists today (researched 2026-12-18)

- **Trainer control.** `DeviceGateway.setSlope(grade)` exists for FTMS (op 0x11 Indoor Bike
  Simulation, default crr 0.004 / cw 0.51) and FE-C (page 51). `SetTrainerMode('slope', v)`
  validates −40..40 % in `devices/domain/model.ts` and rejects anything outside that range, never clamps.
  The cockpit only offers manual slope (`riding/ui/cockpit.ts`, step 0.5 %).
- **Workout loop.** `RunWorkout` (`riding/application/use-cases/RunWorkout.ts`) is the model to
  copy. It ticks from the timer, sends through an injected `send`, keeps one command in flight,
  throttles with `shouldSend` (`riding/domain/trainer-control.ts`) and reports refusals.
- **Speed.** Riding already records sensor speed (km/h) and gives it priority over GPS. The trainer's
  speed is therefore already the recorded speed and distance indoors.
- **Routes.** `Route` (`outdoor/domain/model.ts`) is a set of segments of `RoutePoint {lat, lng, alt|null,
time|null}`, imported through the GPX ACL and read with `GetRoute`/`ListRoutes`
  (`outdoor/application/queries/routes.ts`).
- **Climbs.** The athlete's detected climbs (`StoredClimb`, `analysis/domain/terrain/rows.ts`) lie on
  their own tracks, so they have measured altitude. `readClimbBandProfile`
  (`analysis/application/queries/track-profile.ts`) already projects a climb onto `distM/ele` runs
  plus lead-in. Named-climb attempts point to such a climb. **Catalogue entries**
  (`NamedClimbCatalogEntry`) have checkpoints, `lengthM` and optionally `published.avgGrade/maxGrade`,
  **but no altitude profile**. See §6.
- **Weight.** `analysis/domain/thresholds.ts` returns the newest rider `weightKg` (nullable). There is no
  bike weight yet.
- **BLE.** Profiles in `devices/infrastructure/gateways/ble/` declare `services` and
  `optionalServices`. The detector builds a picker filter per profile. `Protocol` and `DeviceKind`
  are closed unions in `devices/domain/model.ts`.
- **Player page.** `src/routes/player/+page.svelte` (1135 lines) wires all of the above.

## 2. OpenBikeControl facts (from github.com/OpenBikeControl/openbikecontrol-protocol, MIT)

- BLE: the controller advertises and the app is the central, so Web Bluetooth fits. Service
  `d273f680-d548-419d-b9d1-fa0472345229`. Button State notify `…f681…`. Haptic write `…f682…`.
  App Info write `…f683…`. The mDNS/TCP transport is impossible in a browser and out of scope.
- Button notification: `[0x01, id, state, id, state, …]` ≤ 20 bytes. State 0 = released,
  1 = pressed, 2–255 = analog.
- IDs used here: 0x01 Shift Up, 0x02 Shift Down, 0x03 Gear Set (analog), 0x30/0x31 Increase/Decrease
  Difficulty, 0x32 Skip Interval, 0x33 Pause, 0x34 Resume, 0x36 Previous Interval. All other IDs are ignored.
- App Info: `[0x04, 0x01, len, appId…, len, appVer…, count, ids…]`. Haptic:
  `[0x03, pattern, duration10ms, intensity]`.
- Reach: Zwift Click/Play/Ride, Di2 and AXS normally arrive **through the BikeControl companion
  app**. The Stages SB200 has OBC in firmware. Browser apps (Auuki, DirtWatts, Everycol) list OBC over
  Bluetooth as implemented.

## 3. Design

### Course = the riding view of a GPX route or a climb

Riding defines one type, `CourseProfile { source: {kind:'route'|'climb', id}, name, lengthM,
points: {d, alt, grade}[] }` (10 m grid, grade smoothed over 50 m), plus a port
`CourseProfiles { route(id), climb(id) }` in `riding/domain/ports.ts` with an in-memory fake. The riding
infrastructure ACL implements the port on top of the outdoor query (`GetRouteProfile`) and the
analysis query (`GetClimbRideProfile`). Riding never reads their internals, only their DTOs.
A source without measured altitude gives `err`. Altitude is never invented.

### Shared physics (riding domain, pure)

`riding/domain/road-physics.ts`: `powerAt(v, grade, mass)` with gravity, rolling (crr 0.004)
and aero (CdA 0.32, ρ 1.225). Calm air only. Mass = rider weight (thresholds) + bike weight (Settings).
Every input that is null gives a null output. Only shifting uses it (D4). The route position does not (D1).

### Phase 1: indoor course ride (free ride only)

1. **outdoor** `GetRouteProfile(routeId)`: resampling and smoothing, segment gaps bridged flat.
2. **analysis** `GetClimbRideProfile(climbId)`: built on `readClimbBandProfile`'s altitude runs, the
   climb from its foot to its top (no lead-in), on the same 10 m grid.
3. **riding domain** `course-ride.ts`: holds `{ distanceM, difficulty, done }`. `advance(state, speedKmh, s)`
   moves using **the trainer's measured speed** (D1). Null speed means the position stands still and shows `--`.
   `sentGrade = grade × difficulty`, rounded to 0.1 % and within −40..40 by construction.
4. **riding use case** `RideCourse(profile, clock, send, notify)`: works like `RunWorkout`. It sends `slope`
   when the grade changed ≥ 0.3 % or every 5 s. A structured workout and a course ride cannot run together
   (D5). The start form offers either a workout or a course.
5. **record**: unchanged sensor values (D2). The session also stores `course: {kind, id}` so the activity
   page can show "Indoor on <name>".
6. **UI**: the start form (indoor, ride sport) has a course select with tabs "Routes" and "Climbs". The cockpit
   card shows grade, distance done and left, and a Canvas 2D profile with a marker (≤ 500 points,
   redrawn ≤ 1 Hz), plus difficulty ± (default 50 %).

### Phase 2: virtual shifting (free ride and course ride)

1. **Settings** "Bike": bike weight in kg (default 9, range 3–30, validated in the domain).
   Rider weight comes from thresholds. If it is missing, shifting asks for it on the start form and
   saves it as a threshold entry. Storage: a riding preference next to the cockpit choices.
2. **riding domain** `gearing.ts`: TMW's own table of 24 virtual ratios (geometric 0.75 → 4.8).
   `shift(±1)` and `set(i)` are limited to the table.
3. **mechanism (D4)**: ERG target = `powerAt(cadence × ratio × 2.1 m, courseGrade × difficulty or 0 %,
mass)`. Without cadence the last target holds and the UI shows `--`. The bailout stays in force.
   The course position keeps using the trainer speed (D1).
4. **UI**: ± gear buttons ≥ 48 px and a `12/24` indicator. Keyboard: `↑`/`↓` or `+`/`−`.

### Phase 3: OpenBikeControl (BLE)

1. **devices ACL** `acl/obc.ts`: malformed-safe `parseButtons`, plus `encodeAppInfo` and `encodeHaptic`, and fixtures.
2. **devices gateway** `gateways/ble/obc.ts`: Protocol `'obc'`, DeviceKind `'controller'`,
   no control capabilities. After connect it writes App Info and subscribes to buttons. The reconnector uses the
   existing back-off and restores no commands.
3. **event** `ControllerButton { id, state, deviceId }` in `devices/domain/events.ts`, for the press
   edge and analog Gear Set only.
4. **riding** mapping: 0x01/0x02 → shift, 0x03 → set gear, 0x30/0x31 → difficulty ± (course)
   or ERG bias ± (workout), 0x32/0x36 → skip/back, 0x33/0x34 → pause/resume. A button with no active
   target does nothing and shows a short notice.
5. **UI**: "Controller" in the picker. The permission copy says that a Click/Di2/AXS needs BikeControl as a
   bridge. A haptic `single` for an accepted shift and `error` for a refused one.

## 4. Phases and steps

Each step is one branch in one context (AGENTS.md "one task, one branch, one context").

### Phase 1: indoor course ride

Verified when: the simulator gateway rides a stored GPX route and an own climb indoors, the
sent slopes follow the profile × difficulty, and the mocked e2e flow starts and finishes both.

#### Step 1.1: route profile query (Size: S), context outdoor

- Acceptance: 10 m grid, 50 m smoothing, gaps bridged flat; no altitude → err; DTO in `application/dto.ts`.
- Verification: `CTX=outdoor npm run test:unit:ctx`
- Files: `outdoor/domain/services/route-profile.ts`, `outdoor/application/queries/routes.ts`, `dto.ts`, CONTEXT.md, tests
- Blocked by: none

#### Step 1.2: climb ride profile query (Size: S), context analysis

- Acceptance: from foot to top on the same 10 m grid; a climb without altitude → err; an unknown ID → err.
- Verification: `npx vitest run src/lib/contexts/analysis/application/queries/track-profile`
- Files: `analysis/application/queries/climb-ride-profile.ts`, `dto.ts`, CONTEXT.md, tests
- Blocked by: none

#### Step 1.3: course port, ACL and course ride domain (Size: M), context riding

- Acceptance: `CourseProfiles` port + in-memory fake; ACL maps both DTOs; `advance` uses the trainer speed, null holds the position; `sentGrade` = grade × difficulty.
- Verification: `npx vitest related src/lib/contexts/riding/domain/course-ride.ts src/lib/contexts/riding/infrastructure/acl/course-profiles.ts --run`
- Files: `riding/domain/{course-ride,ports}.ts`, `riding/infrastructure/acl/course-profiles.ts`, `riding/infrastructure/module.ts`, tests
- Blocked by: 1.1, 1.2

#### Step 1.4: RideCourse use case (Size: S), context riding

- Acceptance: slope goes through the throttle; a refused send is reported and retried after 3 s; `done` at the end; exclusive with RunWorkout.
- Verification: `npx vitest related src/lib/contexts/riding/application/use-cases/RideCourse.ts --run`
- Blocked by: 1.3

#### Step 1.5a: GPX route import on the start form (Size: S), context outdoor (UI)

- Added 2026-12-18 during execution (planning miss: `ImportGpxRoute` had no UI, so the route list would be empty).
- Acceptance: a file input "Import a GPX route" next to the course select; uses the existing `ImportGpxRoute` (codec worker); refusals are shown; the new route is selected.
- Verification: `npx vitest related` + `e2e/course-ride.spec.ts` imports a fixture GPX
- Blocked by: 1.4

#### Step 1.5: start form and cockpit card (Size: M), context riding (UI)

- Acceptance: a course select with Routes/Climbs (indoor ride only); profile canvas + marker; difficulty ±; keyboard; `--` without speed.
- Verification: `npx vitest related <changed files> --run` + new `e2e/course-ride.spec.ts` (mocked simulator)
- Files: `routes/player/+page.svelte`, `riding/ui/CourseCard.svelte`, `riding/ui/course-profile.ts`, e2e spec
- Blocked by: 1.4

#### Step 1.6: course reference on the session (Size: S), context riding

- Acceptance: `course: {kind, id}` is stored and published in `SessionSaved`; the activity page shows "Indoor on <name>"; sensor streams are unchanged.
- Verification: `npx vitest related` on SaveSession + the activity e2e
- Blocked by: 1.4
- Checkpoint: `npm run check`.

### Phase 2: virtual shifting

#### Step 2.1: road physics and bike setting (Size: S), context riding

- Acceptance: `powerAt` is monotonic in v and grade; null in → null out; bike weight 3–30 kg is validated and stored; the Settings field has a label and unit.
- Verification: `npx vitest run src/lib/contexts/riding/domain/road-physics` + related settings tests
- Files: `riding/domain/road-physics.ts`, `riding/domain/bike.ts`, a use case `ChooseBike`, query, `routes/settings/+page.svelte`
- Blocked by: none

#### Step 2.2: gear table (Size: S), context riding

- Acceptance: 24 monotonic ratios; shift is limited to the table; `wheelSpeed(null, g)` = null.
- Verification: `npx vitest run src/lib/contexts/riding/domain/gearing`
- Blocked by: none

#### Step 2.3: shifting in the ride loop (Size: M), context riding

- Acceptance: the ERG target follows gear, cadence, grade and mass; the bailout stays in force; it works in free ride and course ride; no weight → the start form asks.
- Verification: `npx vitest related` on ShiftGear/RideCourse
- Blocked by: 2.1, 2.2, 1.4

#### Step 2.4: gear UI and keyboard (Size: S), context riding (UI)

- Acceptance: ± buttons ≥ 48 px, `12/24`, `↑/↓` and `+/−`, a notice at the end of the table.
- Verification: `npx vitest related` + extend `e2e/course-ride.spec.ts`
- Blocked by: 2.3
- Checkpoint: `npm run check`.

### Phase 3: OpenBikeControl

#### Step 3.1: OBC codec (Size: S), context devices

- Acceptance: the spec examples match byte for byte; odd length or a wrong type is rejected.
- Verification: `npx vitest run src/lib/contexts/devices/infrastructure/acl/obc`
- Blocked by: none (can run in parallel with phase 1)

#### Step 3.2: OBC gateway, controller kind, ControllerButton event (Size: M), context devices

- Acceptance: the picker has the OBC service; App Info is written; the press edge is published; reconnect restores no commands. **Pickup: verify that BikeControl exposes OBC over BLE (§7).**
- Verification: `CTX=devices npm run test:unit:ctx`
- Files: `gateways/ble/obc.ts`, `gateways/ble/index.ts`, `domain/model.ts`, `domain/events.ts`, `ui/permission-copy.ts`, fixtures, `.github/agents/routes/devices.json`
- Blocked by: 3.1

#### Step 3.3: button mapping in riding (Size: S), context riding

- Acceptance: the mapping table from §3; no active target → a notice; a haptic for a shift.
- Verification: `npx vitest related` + `e2e/course-ride.spec.ts` with fake OBC frames
- Blocked by: 3.2, 2.3

## 5. Decision log

| #   | Decision                      | Chosen                                                                                                                                                      | Why                                                                                              |
| --- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| D1  | Course position               | Trainer's measured speed; null → position holds                                                                                                             | User choice: the measured value counts; nothing is computed in its place                         |
| D2  | Recording                     | Sensor values as today + a `course` reference                                                                                                               | User choice; constraint 4                                                                        |
| D3  | Difficulty                    | One factor 0–100 %, default 50 %, climbs and descents, adjustable during the ride                                                                           | Approved                                                                                         |
| D4  | Shifting                      | ERG target = `powerAt(cadence × ratio × 2.1 m, grade, mass)`                                                                                                | Approved; works on every ERG trainer                                                             |
| D5  | Scope of course and shifting  | Free rides only, on a GPX route or a climb; never together with a structured workout                                                                        | User choice                                                                                      |
| D6  | OBC                           | BLE only, the listed IDs, haptic on a shift                                                                                                                 | Approved                                                                                         |
| D7  | Mass                          | Rider weight from thresholds (asked once if missing) + bike weight in Settings (default 9 kg); CdA/crr fixed                                                | User choice (b)                                                                                  |
| D8  | Catalogue climbs never ridden | Not offered; only the athlete's own stored climbs                                                                                                           | User choice: the catalogue has no altitude, and a profile is never invented                      |
| D9  | Where the resampler lives     | `shared-kernel/elevation-profile.ts`, used by outdoor and analysis                                                                                          | One algorithm for routes and climbs; riding shares `ProfilePoint` without crossing contexts      |
| D10 | One road model                | The simulator's model moved to `shared-kernel/road-model.ts`; riding's `powerAt` uses it, with CdA 0.28 from the clean-room spec instead of the plan's 0.32 | One physics for simulated speed and shifting power; no second set of constants (2.1, 2026-12-18) |
| D11 | Keys for shifting             | Gears on `↑`/`↓` only; `+`/`−` stay on course difficulty (step 1.5)                                                                                         | Avoids one key doing two things during a course ride (2.1, 2026-12-18)                           |

## 6. Dependent question (second gate)

- Catalogue climbs you never rode have no altitude profile. Proposal: **only offer climbs you rode
  yourself** (own detected climbs and named climbs with at least one attempt). Alternative: also catalogue climbs
  as a constant gradient from `published.avgGrade`, labelled "estimated profile". That is a
  published figure, not a measurement, but it is not the real profile either.

## 7. Not yet specified / fog

- Phase 2, step 2.1: `devices/domain/simulator.ts` already has a road model (`speedFromPower`, power at a
  steady speed, with mass, crr and CdA). Check at pickup whether riding can reuse it through
  `devices/domain/ports` instead of writing `riding/domain/road-physics.ts` again.
- Simulator speed needs a body weight (Athlete thresholds); without one a simulated course ride holds
  its position, which is correct but surprising. The e2e seeds a weight.

- Phase 3: whether BikeControl exposes the OBC **BLE peripheral** to a browser (and not only mDNS) is
  undocumented. Checked at the pickup of 3.2 (openbikecontrol.org, the BikeControl README): still
  not confirmed. The gateway serves any device that advertises the OBC service; the UI promises
  nothing about BikeControl. Confirm with real hardware.
- Fog: two parallel GATT links (trainer + controller) on low-end Android. Measure at 3.2.
- Trainer speed in ERG/slope mode is computed differently per brand. Accepted (D1). The UI says
  nothing about it beyond "speed from your trainer".

## 8. Always / Never

- Always: missing values → null/`--`; refused commands reported; ≤ 50 ms per main-thread task;
  Canvas 2D with a point cap; keyboard equivalents for every controller action; colocated tests.
- Never: a course during a structured workout; 3D world, video, multiplayer; the Zwift-proprietary
  Click/Play protocol; OBC over mDNS; an elevation API or other network traffic for profiles.

## 9. Progress

| Phase | Step                                               | Status                |
| ----- | -------------------------------------------------- | --------------------- |
| 1     | 1.1 route profile + shared resampler               | merged                |
| 1     | 1.2 climb ride profile                             | merged                |
| 1     | 1.3 course domain, port, ACL                       | merged                |
| 1     | 1.4 RideCourse use case                            | merged                |
| 1     | 1.5a GPX import on the start form                  | merged                |
| 1     | 1.5 course select + CourseCard                     | merged                |
| 1     | 1.6 course reference on the session                | merged — phase 1 done |
| 2     | 2.1 road physics + bike weight in Settings         | merged                |
| 2     | 2.2 gear table                                     | merged                |
| 2     | 2.3 shifting in the ride loop                      | merged                |
| 2     | 2.4 gear card and arrow keys                       | merged — phase 2 done |
| 3     | 3.1 OBC codec                                      | merged                |
| 3     | 3.2 OBC gateway, controller kind, ControllerButton | merged                |
| 3     | 3.3 button mapping in riding                       | merged — phase 3 done |

## 10. Execution record (2026-12-18)

Shipped, each as its own branch merged with `--no-ff` into `main` after a green `npm run check:prepush`
(container check skipped: no Docker on this laptop):

| Step | Merge   | What                                                                                |
| ---- | ------- | ----------------------------------------------------------------------------------- |
| 1.1  | c100400 | Route elevation profile; shared resampler `shared-kernel/elevation-profile.ts` (D9) |
| 1.2  | 134f956 | Profile of a climb the athlete rode                                                 |
| 3.1  | 8456ba9 | OBC codec                                                                           |
| 1.3  | 5dfcb9b | Course domain, `CourseProfiles` port and ACL                                        |
| 1.4  | 3436fb6 | `RideCourse` use case                                                               |
| 1.5a | 5179b35 | GPX route import on the start form (planning miss)                                  |
| 1.5  | 01f3f40 | Course select and Course card                                                       |
| 1.6  | 3f7a16a | Course reference on the session, "Indoor on …"                                      |
| 2.1  | f2b77ea | One road model in the shared kernel (D10); bike weight in Settings                  |
| 2.2  | 6517ada | 24 virtual gears                                                                    |
| 2.3  | 4d836e9 | Virtual shifting in the ride loop; body weight asked once                           |
| 2.4  | 26d32e6 | Gear card; ArrowUp/ArrowDown (D11)                                                  |
| 3.2  | 552d2eb | OBC gateway, `controller` kind, `ControllerButton`, `ControllerHaptic`              |
| 3.3  | 027ec0c | Controller buttons steer the ride, with haptics                                     |

Deviations from the plan:

- 1.5a added: `ImportGpxRoute` had no UI, so the route list would have been empty.
- 1.6 added `readSessionCourse`: the activity page did not show a ride's name.
- 2.1 reused the simulator's road model (D10): CdA 0.28, not 0.32.
- 2.4: gears on ArrowUp/ArrowDown only, − and + stay on difficulty (D11).
- 2.3: no lower bound on the shifting target; a trainer that refuses a very low ERG target says so in
  the cockpit. Add a floor if riders see it.
- 3.2: Gear Set is a 1-based gear sent as gear + 1 (`0x02` = gear 1, `0x01` no change), per
  openbikecontrol.org/protocol; the plan had called it analog.
- Merges after 2.3 ran in a separate `main` worktree because the main checkout moved to another branch.

Verification: unit 1709 passed, agentic 37 passed, PWA e2e 9 passed at the last gate; e2e specs
course-ride (4), virtual-shifting (3), riding (9), settings (8), devices (7), activity-detail (5) passed.

Open: OBC through BikeControl and two parallel GATT links on low-end Android need real hardware.

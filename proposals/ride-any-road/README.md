# Ride any road: train on a GPX, a climb or an activity, and make a GPX your goal

Status: **approved** ("yes to all", 2026-12-26); section 9 says what is built. Written on 2026-12-26 against `main` at d7594b01.
Contexts: `riding`, `analysis`, `outdoor`, `coaching`, `app-shell` (menu only).

The owner asked for four things:

1. Use a GPX as indoor training.
2. Use a GPX as the goal of the coach.
3. Start an indoor training from a climb easily.
4. Start a training from an activity.

## 1. What is there already

| Asked            | Today                                                                                                       | Missing                                                      |
| ---------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| GPX indoors      | Works: the trainer follows the slope (`RideCourse`). The import is hidden under Train > Sensors and options | A place to see, choose and remove routes; riding only a part |
| GPX as goal      | Nothing. The coach has eight fixed goals (`goal-templates.ts`)                                              | Everything                                                   |
| Climb indoors    | Works for climbs you rode, but only through the Course list in the same sheet                               | A Start button on the climb; climbs you never rode           |
| From an activity | Nothing                                                                                                     | Everything                                                   |

So 1, 3 and most of 4 are mainly **ways in** to an engine that works. Only the goal needs new coach rules.

Two facts found while reading:

- 984 of the 2,407 climbs in the catalog now have a height shape (61 points each, from Copernicus EU-DEM). The rule
  "catalog climbs carry no altitude and are never offered" dates from before that. Mont Ventoux and the Stelvio
  could be ridden now; Alpe d'Huez and the Koppenberg have no shape yet. The steepest stretch is 9.6% in the
  middle climb and over 25% in only 2 of the 984, so the shapes are calm enough for a trainer.
- The app cannot delete a route: `RouteRepository` only has `list`, `get` and `save`.

## 2. Decisions for the owner

Each has a recommendation. "Yes to all" is a complete answer.

| #   | Question                                                      | Recommendation                                                                                                      |
| --- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| D1  | Do GPX routes get a page of their own?                        | **Yes: Routes**, under Train: a row in the Train sheet and a link in the sidebar. No sixth tab                      |
| D2  | May you ride climbs you never rode, on the satellite heights? | **Yes**, where a shape exists. Your own measured ride wins when there is one. Without a shape: no Start button      |
| D3  | What does Start on an activity do?                            | **The same thing again**: the same workout if it followed one, else the same road. Not a copy of the watts you rode |
| D4  | May the coach size a GPX goal with the rule in section 6?     | **Yes**. It uses only training amounts you already approved. It is a new coach rule, so it needs your explicit yes  |
| D5  | Can you ride a part of a long route?                          | **Yes**, with two handles on the profile. A 120 km GPX is 4 to 6 hours indoors                                      |

Assumptions; correct them or they stand:

1. Rides only. The app sends no incline to a treadmill for a course, and the coach's run goals keep their fixed distances.
2. Start opens the Train page with your road in front, as Start in the Library does. The second tap rides. The
   sensors are connected there.
3. GPX files stay on the device. The coach stores the route's name, length, climbing and estimated time, never its
   coordinates, so an attached plan cannot send a location to the AI.

**Out of scope:** a workout on top of a road, racing your earlier time, finding the climbs in a GPX, treadmill
slopes, opening a GPX from the phone's share menu, the AI choosing a GPX goal, choosing hillier workouts for a hilly goal.

## 3. How it fits together

One new page state carries every way in:

```ts
// src/app.d.ts, PageState
/** The road `/player` opens on, before today's session. */
course?: CourseSource;
```

```ts
// riding/domain/course-ride.ts
export type CourseSource = Readonly<{
	kind: 'route' | 'climb' | 'catalog-climb' | 'activity';
	id: ID;
	/** Only this part, in metres from the start; absent means all of it. */
	part?: Readonly<{ fromM: number; toM: number }>;
}>;
```

`loadShelf` loads that course directly, not through `listCourses`, and puts it first. If it cannot be loaded, the reason
shows as a notice and the other records stay. The same source never appears twice.

`kind` is checked by hand in `SaveSession.ts`, `riding/domain/events.ts`, `shelf.ts` (`courseFrom`) and
`ActivityView.svelte` ("indoor on a climb"). Give them one shared list instead of four copies. Sessions need no
migration: `course` is already an optional field.

## 4. Steps

Work in the worktree `../tmw-ride-any-road`, branch `riding/ride-any-road`. One commit per phase. Every phase can
be merged alone, and the order puts the most use for the least work first.

### Phase 1: Start on a climb you rode

- `src/app.d.ts`, `player/shelf.ts`, `player/+page.svelte`: the page state above; `ShelfInput.course`.
- `analysis/ui/climbs/map/ClimbSheet.svelte`: a "Start" button (`.go`) under the hill. "Save name" becomes `.go.quiet`,
  because a screen has one main button. It uses `climb.climbId`, your own measured ascent.
- `src/routes/climbs/[id]/+page.svelte`: the same button under the title. The layout stays as it is.
- Pass the start action in from the route, so `analysis` does not import `riding`.

Done when: from a climb, Start then play rides that climb on the simulator; Back returns to the open climb; a climb
without measured altitude has no Start.
Check: `npx vitest run src/routes/player/shelf.test.ts`; `e2e/climbs.spec.ts`, `e2e/start-shelf.spec.ts`.
Blocked by: nothing.

### Phase 2: Start on an activity

- New query `analysis/application/queries/activity-ride-profile.ts`: recording > track > the 10 m grid. Share the
  distance loop with `climbAltitudes` in `climb-ride-profile.ts`; do not copy it. Do not use `PlanRoute`: it
  would store every activity a second time as a route.
- `riding/infrastructure/acl/course-profiles.ts`: the `activity` kind.
- New pure function beside `load-activity.ts`, `againFrom(...)`, with this order:
  1. it followed a workout that still exists: `{ workoutId }`;
  2. it followed a course: that same course;
  3. it is a ride with measured altitude: `{ kind: 'activity', id }`;
  4. otherwise null, and there is no button.
- `ActivityView.svelte` and `MapSheet.svelte`: one "Start" button in the sheet, visible at its middle height on a phone.
  A run that followed a workout gets the button too; a run's road does not.

Done when: each of the four cases is unit tested; an imported outside ride can be ridden on the simulator and is saved
as "indoor on <its name>"; preparing a 6-hour ride causes no main-thread task over 50 ms at 6x CPU slowdown
(if it does, build the grid in a worker).
Check: `CTX=analysis npm run test:unit:ctx`; `e2e/activity-detail.spec.ts`, `e2e/course-ride.spec.ts`.
Blocked by: phase 1.

### Phase 3: Climbs you never rode (D2)

- New query `catalogClimbRideProfile(id)` beside `climb-atlas.ts`: `heights` (decimetres, equal distances) and `lengthM`
  into `resampleProfile`. Refuse a climb without heights.
- `ClimbSheet.svelte`: Start uses your own ascent, else the catalog shape, else is absent.
- Update the "never offered" sentences in `analysis/REFERENCE.md`, `riding/CONTEXT.md`, `ride-facades.ts` and
  `composition/terrain.ts`.

Done when: Mont Ventoux from Bédoin starts for someone with no rides; Alpe d'Huez shows no Start; all 984 shapes load
without a refusal in one unit test, and no grade goes past the trainer's 40%.
Check: `npx vitest related` on the changed files; `e2e/climbs.spec.ts`.
Blocked by: phase 1.

### Phase 4: The Routes page (D1, D5)

4a. **Picture first.** One clickable prototype in `docs/prototypes/routes/` with three screens: Routes, choosing a part,
and the "Your route" poster of phase 5. Sizes 390x844, 360x640 and 1392x850, light and dark, with 0, 1 and 12 routes. The
owner approves it before 4b.

- Question: "Which road do I ride?" Picture: the profile of the chosen route, full width. Rider moves: the two handles.
- Words: name, length, metres up. One button: Start. Below: the other routes, "Add GPX", "Make it my goal", "Remove".

4b. **The page.**

- `outdoor`: `ListRouteSummaries` (name, length, metres up, a small profile), `RemoveRoute`, `RenameRoute`;
  `RouteRepository.delete` with its in-memory fake. A route without altitude is listed with `--` and no Start.
- `src/routes/routes/+page.svelte`, UI in `outdoor/ui/routes/`; `PAGES.routes` and the Train group in `nav.ts`, an icon, a title in
  `page-titles.ts`, a row in `TrainSheet.svelte`.
- Reuse `GpxRouteImport`. After an import the new route is chosen. The import in the options sheet stays, so no
  habit breaks.
- Remove asks once ("Remove" > "Remove Kemmel loop?"). Rides already saved on it stay.

4c. **A part.** Slice the profile in the riding ACL and count from 0 again. At least 500 m. The name says the part:
"Kemmel loop, 12 to 34 km". `SaveSession` checks that `0 <= fromM < toM`. The handles are two real
`<input type="range">`, so the arrow keys work.

Done when: a GPX goes from file to riding in at most four taps after Train; the page works offline; a part of a 120 km route
starts at the right altitude.
Check: `CTX=outdoor` and `CTX=riding npm run test:unit:ctx`; new `e2e/routes.spec.ts`; `e2e/navigation.spec.ts`.
Blocked by: phase 1, and the owner's yes to 4a.

### Phase 5: A GPX as goal (D4)

5a. **The rule**, pure and without UI: `coaching/domain/services/route-goal.ts`, as in section 6, with rows in
`docs/coach-evidence.md` and a line in `docs/coach-explained.html`.

5b. **Test it on real rides before building on it.** Estimate at least five of the owner's own outside rides of three hours
or more and compare with their moving time. Go on if the middle error is at most 10%. If not, stop and bring the
owner the numbers. Never commit the rides.

5c. **The plan.**

- Port `GoalRouteReader` in `coaching/domain/goal-ports.ts`, with a fake; its ACL reads Outdoor's `GetRouteProfile`. FTP and
  body weight come from Analysis, bike weight from Riding, all wired in `composition/goal-coaching.ts`.
- `GoalPlanFormInput.routeId`. The use case builds a `GoalTemplate` from the route and hands it to the planner, which does
  not change.
- `Plan.goalRoute`: `{ routeId, name, lengthM, climbedM, estimatedMinutes, required }`. A frozen copy, so removing the
  route or changing FTP never breaks or silently changes a plan. "Change goal or days" estimates again.
- `AdaptGoalPlan.ts:93` looks up the template by ID and would refuse a route plan after the first ride. Give both paths one
  function, `templateOf(plan)`.
- `formats/backup.ts`: an optional shape check for `goalRoute`. No migration.
- Do **not** add the route to `GOAL_TEMPLATES`: that list is also what the AI may choose from.

5d. **The setup.** `PlanSetup.svelte` gets a poster "Your route". It opens your routes and "Add GPX"; after that the
date and the days are as now. "Make it my goal" on Routes opens the setup with the route chosen. The scene
shows the name, "120 km, 1,500 m up" and "about 5 h 27". If weight or FTP is missing, it asks for that and
makes no estimate.

Done when: a plan made from a GPX is saved, survives a backup and restore, is recalculated after a ride, and still works after
its route is removed.
Check: `CTX=coaching npm run test:unit:ctx`; `npm run test:agentic`; `e2e/goal-plan.spec.ts`, `e2e/persistence.spec.ts`.
Blocked by: phase 4.

### Phase 6: Finish

Update the four `CONTEXT.md` files and "Getting around" in `docs/DESIGN.md`. Try the simulator flow of all four ways in on a
phone-sized screen. Run `npm run check:prepush` right before pushing, and push only when the owner asks.

## 5. What each way in looks like

| From             | Taps to riding             | Rides                              |
| ---------------- | -------------------------- | ---------------------------------- |
| A climb          | Start, play                | The climb, foot to top             |
| An activity      | Start, play                | The same workout, or the same road |
| A GPX            | Train, Routes, Start, play | The route, or the part you chose   |
| The coach's goal | Routes, Start, play        | The same route                     |

## 6. The coach rule for a GPX goal

**Step 1: how long will this road take you?** Steady riding at 65% of FTP over the route's own slopes, with the app's road
model (`shared-kernel/road-model.ts`), your weight plus the bike's, tyres 0.005, drag 0.32, and downhill never above 50 km/h.
Solve once per distinct 0.1% of grade: in a test, 120 km took 0.6 ms that way and 7.7 ms when solved per point.

**Step 2: what must you be able to do?** Read it from the goals that were approved on 2026-12-22, placed at the
time they take a 75 kg rider with an FTP of 220 W:

| Approved goal       | Road used                   | Takes   | Longest ride | Week    |
| ------------------- | --------------------------- | ------- | ------------ | ------- |
| Holiday rides       | 60 km, 300 m up             | 139 min | 120 min      | 180 min |
| 100 km ride         | 100 km, 500 m up            | 232 min | 240 min      | 540 min |
| Gran fondo          | 120 km, 1,500 m up          | 327 min | 240 min      | 540 min |
| Mountain stage race | set at 480 min (our choice) | 480 min | 300 min      | 720 min |

Between two rows the numbers slide evenly. Outside the table they hold: no goal asks less than the first row or more than the
last. Hard minutes stay 20% of the week.

What this does:

- A GPX of a known event asks what its fixed goal asks today, for this middle rider.
- The same road takes a slower rider longer, so it asks more. The 120 km road takes 385 min at 180 W and 80 kg, and asks
  for a longest ride of 4 h 23 and a week of 10 h 08.
- A very long day (174 km, 5,000 m up: 683 min for the middle rider) asks no more than the last row. The app must
  not promise that this is enough; it shows the estimated time beside the longest ride.

The "takes" column comes from simple test roads (half the climbing road up at 5%, half down, the rest flat), not from real events.
Step 5b checks the estimate against real rides.

Label in the evidence file: **product choice** for 65%, 50 km/h, the 480 minutes and the sliding; the road model and the
approved amounts keep their own sources. New rule ID: `goal-route`.

## 7. Risks

| Risk                                                                      | What we do                                                                 |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| GPX heights are often noisy, which adds metres up                         | Use the existing 50 m smoothing for the time, the climbing and the trainer |
| A GPX without heights                                                     | Say so, no Start and no goal. Never treat it as flat                       |
| The estimate is off for this rider                                        | Step 5b, before anything is built on it                                    |
| Satellite heights are coarse on long climbs: one point per 350 m on 21 km | Fine for slope; say "about" for the metres up, as the climb sheet does     |
| Another session changes the same files                                    | Look at `git log main` before each merge                                   |

## 8. Always and never

- Always: `--` for a missing value, a reason for every refusal, all of it offline.
- Never: a route's coordinates in a plan, an address or an AI request; a workout and a road at once; a change to the
  fixed goals or the planner.

## 9. Progress

| Phase                   | Status      |
| ----------------------- | ----------- |
| 1 Start on a climb      | Built       |
| 2 Start on an activity  | Built       |
| 3 Climbs you never rode | Built       |
| 4 Routes page           | Built       |
| 5 GPX as goal           | Built       |
| 6 Finish                | Not started |

### What step 5b found (2026-12-26)

`route-goal.archive.test.ts` compared the estimate with the owner's own outside rides of three hours or more. FTP was
95% of the best 20 minutes in the 90 days before each ride. 58 rides could be compared.

| Estimate                                             | Rides | Middle error | Within 10% |
| ---------------------------------------------------- | ----- | ------------ | ---------- |
| The rule of section 6                                | 58    | 19.4%        | 8          |
| The same, corrected by the last 10 long rides before | 55    | 7.7%         | 34         |

The rule is mostly too fast (-18.8% in the middle). By kind: road 8.2% (only 3 rides), gravel 17.7% (5), mountain bike
21.4% (38). The error stays when the watts really ridden are used, so the ground is the likely cause, not the effort.

The limit was 10%, so the rule changed: multiply the estimate by the middle of (moving time /
estimate) over the athlete's last 10 rides of three hours or more, once there are at least 3; without them, show the
plain estimate. The owner approved this, and the design of the Routes page, on 2026-12-26.

### Different from the plan

- Phase 2: a 6-hour ride was too much work for one task, so it is cut into three steps with a pause between them instead
  of a worker: copying the ride to a worker would cost as much. No task over 50 ms at 6x slowdown when Start is pressed.
- Phase 2: the Start button shows at the sheet's middle height on 390x844. On 360x640 the chart leaves no room there; it
  shows once the sheet is fully open.
- Phase 3 found an older bug: a road that is not a whole number of 10 m steps long got a false steep spike in its last
  metres. Fixed in `shared-kernel/elevation-profile.ts` for every course.
- Phase 5: a missing weight or FTP is asked in the setup's own sheet, as in the prototype. The scene behind the season is
  the poster's landscape, not the hills of the route itself as in the prototype.
- Phase 5: `goalTemplateFor` in `route-goal.ts` is the plan's `templateOf`. The form hands over the estimated route itself
  instead of a `routeId`, so the plan that is saved is exactly the one the athlete saw.

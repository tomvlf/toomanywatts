# Your rider, in the whole app

Every drawing in the app becomes as rich as the prototype "Your rider". Home gets the new page first, then the other pages follow one by one.

**Status 2026-12-28: the plan is complete, steps 0 to 10 built in (branch `vibe/your-rider-whole-app`).**

## Continue here

| Step | What                             | State                                                          |
| ---- | -------------------------------- | -------------------------------------------------------------- |
| 0    | Kit into the app                 | **Done**, committed with step 1                                |
| 1    | Home                             | **Done**: built in, all specs green; looked at 390×844, 360×640 and 1392×850, today and another day |
| 2    | Library                          | **Done**: new scene, rider and buttons in `TimeAndEffort.svelte`; looked at phone and desktop, medium and hard |
| 3    | Goal tiles                       | **Done**: `PosterTile` measures and draws `POSTERS.draw` in its own task; the crop `--up` is gone; looked at the wall on phone and desktop |
| 4    | Opened goal and the Coach road   | **Done**: wiring merged from `vibe/part2-coach-road`, the overlaps with steps 3, 8 and 9 hand-merged; looked at 390×844, 360×640 and 1392×850 |
| 5    | Time machine                     | **Done**: all four views draw `TIME.*` with the page's badges, rows, pins and marks on top; list pictures are the prototype's webp thumbnails, precached; looked at all four tabs on a phone |
| 6    | Athlete                          | **Done**: `BodyScene` draws `ATHLETE.room` with the labels' measured boxes; `full` is the newest day's `bottleFill`; `.says .more` keeps 8.2rem up to 500 px of picture; looked at 390×544, 360×640 and 736×850 next to the prototype, man and woman, ride and run, full and empty |
| 7    | Routes                           | **Done**: `RouteLand` draws `ROUTES.land` in three layers (back, the stretch between the handles, front) with the heights as `[land.x(i), land.y(i)]` and `way` measured from `.cut`; without heights `ROUTES.none`; `.cut::before` is gone; handles align with the flags to the pixel; looked at 390×421, 360×640 and 736×850 next to the prototype, whole route, a part, no routes and no heights |
| 8    | Train                            | **Done**: `ShelfDisc` draws `TRAIN.deck` under the record and `TRAIN.arm` over it, for the picture's own box, with the play button scaled .8/.66 to the drawn radius; `world` follows the record's kind (workout and course hills, free room, outside outside); a too-short picture shrinks the whole assembly uniformly; looked at 390×844, 360×640, 844×390 and 1392×850 next to the prototype, all three worlds; the riding screen and the finish are unchanged |
| 9    | Empty pages and "page not found" | **Done**: `EMPTY.meet` draws behind `.empty` in Time machine, `EMPTY.wall` behind `.message` in Activities, `EMPTY.glow` in Heatmap (the map's canvases hide with `display: none`, their inline `visibility` beats `hidden`), `EMPTY.deadEnd` fixed behind `+error.svelte`; the two inks are the tokens `--empty-ink` and `--empty-night`; time machine, heatmap and the error page are pixel-identical to the prototype, activities differs only in the fixed brown inks; looked at 390×844 and 1392×850 next to the prototype |
| 10   | Welcome page, clean-up, docs     | **Done**: the welcome page draws from a bundled `land.js` (merged from `vibe/part2-coach-road`); the clean-up search re-run after steps 8 and 9 landed, see step 10 |

Do the steps in this order, one commit per step. Each step leaves a working app, so you can stop after any of them. When a step is finished, change its state in this table.

## Sources, the first one wins

1. `AGENTS.md`, the blocking constraints.
2. This plan.
3. The prototype `docs/prototypes/home/rider.html`: every drawing, today's next to the new one. Open it in a browser.
4. Home alone: `docs/prototypes/home/16-your-rider-2.html?state=ready|done|rest|new|missed|held|goal|bare|warn&as=hard|easy|long|medium|run&day=0-6&who=woman&hour=20`.
5. The other pages: `docs/prototypes/home/app/phone-<name>.html` and `desk-<name>.html`. Add `?now` to see today's drawing.
6. In each file of `docs/prototypes/home/app/*.js`, the code below the line `/* ==== Only for the copied pages` shows exactly which inputs a drawing gets on the real page. Read it before you wire a page.

## What the owner decided

- "Your rider" is the new Home. Tiles goes.
- All drawings in the app go to the same level.
- Home first, then page by page.
- No explaining text on screens (`docs/DESIGN.md`).
- People must be anatomically right. An arm that bent the wrong way was sent back. Look at every drawn person at large size: elbows, knees, wrists, thumbs.

Choices made in this plan, which the owner may still change:

- No sunset and no bike lights: the app does not know the place, so it cannot know the sunset.
- "Swap with today" uses the calendar's own change of the plan, with Undo.
- A missed workout in the past opens its own page. It cannot move: the app refuses a day that is over.
- Many short repeats share one label, such as "10 × 90 s".
- The rows "Last ride" and the goal show only on wide screens. On a phone they are in the picture and the week.
- On Train the turntable is new, but the record stays the app's own.

## Before you start

1. Make your own worktree and branch from the newest `origin/main`; the main checkout stays clean. Run `npm ci` in it.
2. `npm run route -- "<the step>"`, and read the `CONTEXT.md` it names.
3. Read `docs/DESIGN.md`.
4. Use the npm scripts, or `node scripts/one-at-a-time.mjs npx …`, for tests, `svelte-check` and Playwright. All worktrees share one lock.
5. After each step: `npm run test:impacted`. Push only when the owner asks, with `npm run land`.

## How a drawing gets into the app

- A drawing is a plain JavaScript function that returns SVG as text. `port.mjs` copies it from the prototype to `src/lib/ui/art/<name>.js`, with its types.
- `src/lib/ui/art/Drawing.svelte` is the only place that puts that text on the page. `tests/agentic/drawings.test.ts` guards this.
- Give a drawing only numbers, booleans and fixed names. Never a title, a name or anything from a file.
- Words, numbers, links and buttons stay normal HTML on top of the drawing.
- Change a drawing in `docs/prototypes/home`, then run `port.mjs` again. Never edit the copy.

### Traps, all met while trying this

1. No `{...rest}` and no `class={x}` on an element in new components. Svelte then adds the library `clsx` and `npm run build` stops with "credits.json libraries differ from the bundle". Write `class="a {x}"`.
2. No hex colors in `.svelte` or `.ts`: `tests/agentic/color-tokens.test.ts` refuses them. Add a token to `src/routes/base.css`. Only `src/lib/ui/art/*.js` holds literal colors.
3. `tsconfig.json` needs `"exclude": ["src/lib/ui/art/*.js"]`, else `svelte-check` reads the JavaScript instead of the types.
4. Real workouts have 16 to 79 steps, not 5. Use `hillsOf` from `kit/home/hills.ts`; do not draw the raw steps.
5. A snippet with the same name as a variable in the script hides that variable.
6. A dev server says "Offline support unavailable". That is its certificate, not your change.
7. The browser reports two blocked items (script eval, inline style) on every page of today's app. The drawings add none.
8. Measure an element before you draw: the functions need its width and height in pixels. Do not draw while they are 0.

## Step 0: the kit

1. `node proposals/your-rider-in-the-whole-app/port.mjs home`. Names: home, library, posters, time, athlete, routes, train, empty, welcome. Without a name it copies all. It also brings what a drawing needs, `Drawing.svelte` and the guard test. Copy per step only what that step uses.
2. `tsconfig.json`: the `exclude` of trap 3.
3. `src/routes/base.css`, before `--poster-paper`: `--home-sign: #0f5f4c;` and `--home-shadow: #0d1b2a;`.
4. `src/lib/shared-kernel/format.ts`: export `formatTime(at, timeZone?)`, which returns `format('time', timeZone).format(at)`, with a comment and a test.
5. `e2e/impact.json`: in `code`, a row for `"src/lib/ui/art/"` with home, workouts, coaching, time-machine, analysis, routes, start-shelf, activities, heatmap and app-shell. Follow the form of the rows that are there.
6. `docs/DESIGN.md`: colors come from tokens, except in `src/lib/ui/art`.

Commit together with step 1, so no unused code lands.

## Step 1: Home

Copy from `proposals/your-rider-in-the-whole-app/kit/home`:

| File                                                                                                    | To                                      |
| ------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| `hills.ts`, `hills.test.ts`, `day-view.ts`, `day-view.test.ts`, `HomeFrame.svelte`, `DayPicture.svelte` | `src/lib/contexts/app-shell/ui/home/`   |
| `WeekLands.svelte`, `week-words.ts`                                                                     | `src/lib/contexts/coaching/ui/road/`    |
| `page.svelte`                                                                                           | `src/routes/+page.svelte` (replaces it) |
| `home.spec.ts`                                                                                          | `e2e/home.spec.ts` (replaces it)        |

Then:

1. Remove the old Tiles components in `src/lib/contexts/app-shell/ui/home/` that nothing uses any more. Search for each name in `src`, `tests` and `e2e` first. Do the same for exports of `application/queries/home.ts` that only Tiles used.
2. Let `WeekStrip.svelte` in `coaching/ui/road` use `dayTime` and `daySaid` of `week-words.ts`, so Coach and Home say the same words.
3. Update the Home row in the look table of `docs/DESIGN.md`: prototype 16, and the thing you move is the day.

What each part shows:

| Part             | Meaning                                                   |
| ---------------- | --------------------------------------------------------- |
| Landscape        | The kind of day                                           |
| Hills            | The workout: wider is longer, higher is harder            |
| Pose             | How it will feel                                          |
| Bottle           | Form: empty is tired, full is fresh                       |
| Road sign        | Days to the goal, opens Coach                             |
| Small landscapes | The week: taller is longer, a mark says what became of it |

**Checked** in a trial worktree: `svelte-check`, ESLint, 20 unit tests, a real build, all 14 tests of `home.spec.ts`, and the page with a test season at 390×844, 360×640 and 1392×850 (today, a done day, another day). It looked like the prototype. Swap, Undo, held back, no plan, first visit and an unreadable plan pass their tests.

**Not checked yet**, do this first:

- Look at these states beside the prototype: held back, rest, goal day, first visit and no plan. The tests read their words, but nobody has looked at the pictures in the app.
- Look at 360×640 with a message above the picture. `HomeFrame.svelte` now measures `.room`, so the page should scroll and not squash the picture.
- These may need new words, because they start on Home: `coaching`, `app-shell`, `navigation`, `routes`, `workouts` and `history-reads` in `e2e/`.

Good to know:

- "Swap with today" shows only when the coach's rules let the two days trade places. Else the button says "See the workout". In the test season Saturday can swap and Sunday cannot.
- The coach shortens days, so the test season shows other times on Home than in its own table: Saturday 1 h 24, Sunday 45 min.
- On an unreadable plan there is no picture, so no Form link. The page shows `--` and the message.

## Step 2: Library

`workouts/ui/library/TimeAndEffort.svelte`

- Replace the drawn `scenery`, `ground` and `was` by `LIBRARY.scene(feel, { w, h, y, foot, floor: 'var(--scene-foot)', s })`. `y(x)` is `placed.y((x - PAD) / (w - 2 * PAD))`. `s` is 1.46 when `w > 420`, else 1. `foot` is the y in the path `M-9 <foot>h` that `land()` in `scenes.ts` makes.
- Rider: `LIBRARY.stand` and `LIBRARY.rider`. Move it with the `move` prop of `Drawing`, so dragging does not draw the scene again.
- Another effort: fade between two still scenes instead of the old morph.
- Handle: a chip of 54×26 at `translate(at, y(at) + 24 * s)`, with a ring of 3 px in `var(--scene-foot)`, no middle icon.
- Effort buttons: the same scene with `s: .42, small: true`, viewBox 96×92, `fit="xMidYMax slice"`.
- Sizes: scene 390×469 and 480×850.
- Tests: `scenes.test.ts`, `e2e/workouts.spec.ts` (it counts paths).

## Step 3: goal tiles

`coaching/ui/posters/PosterTile.svelte`, used by the wall in `PlanSetup.svelte`

- Measure the tile and draw `POSTERS.draw(art, w, h)`. CSS: `margin: 0; height: 100%; aspect-ratio: auto`. The crop `--up` goes.
- Adjust the rules `.wall :global(.poster svg)` in `PlanSetup.svelte`. Keep the view transition `setup-poster`.
- Nine goals at once are heavy (752 KB of SVG, 0.3 to 0.4 s on a slow phone). Draw them one by one in separate tasks.
- Sizes: 174×140 and 104×124 on a phone, 110×480 on a desktop. Much taller phone sizes stretch the hills.
- The opened goal (`PosterScene`) keeps the old drawing until step 4.

## Step 5: Time machine

`analysis/ui/time-machine/`. The badges, lines, circles and texts stay as they are, on top. The page inks stay too.

- `RoadView`: `TIME.place(place.id, { w, h: artH, top: low, u: w > 500 ? 1.89 : 1, road: points.map(([x, y]) => ({ x, y, w: wide(y) / 2 })), mount })`. `mount` comes from the `-face` shape in `places.ts`: the x and top of the peak, the base and half the width; null without a mountain.
- `NumbersView`: `TIME.numbers`, with the crest points of `scene.road` mirrored (`w - x`) and the measured rows.
- `PowerView`: `TIME.power`, with the points of both lines, `scale.foot` and the boxes of `.says > *`.
- `BottlesView`: `TIME.bottles`, a pair with a year ago first: `{ x, y, k: s, level }`. `level` is the y in the bottle's `path.level`.
- List pictures: `docs/prototypes/home/app/thumbs/<id>.webp`, imported through Vite. Add `webp` to the files the service worker keeps, in `vite.config.ts`.
- Sizes on a phone: climbs 390×455, numbers 390×500, power 390×468, bottles 390×490. On a desktop all 736×850.

## Step 6: Athlete

`analysis/ui/athlete/BodyScene.svelte`

- `ATHLETE.room({ w, h, floor: box.y(404), pane: { x: box.cx, y: box.y(190), r: box.high * .46 }, who, run: !ride, kg, full, labels })`.
- `labels` come from `placed`: left, top and size. `full` is `bottleFill` of the newest day; pass it from `AthletePanel`.
- The label buttons stay HTML; the drawing makes the dotted lines.
- Up to 500 px wide: `.says .more { max-width: 8.2rem }`.
- Sizes: 390×544 and 736×850. Tests: `e2e/analysis.spec.ts` and the body layout tests.

## Step 7: Routes

`outdoor/ui/routes/RouteLand.svelte`, used in `RoutesPage.svelte`

- The heights become a list of `[land.x(i), land.y(i)]`. `way` is a new prop: the top of `.cut` inside the picture, plus 24.
- `ROUTES.land` returns the back, `part(a, b)` in pixels and the front. Without heights: `ROUTES.none(w, h)`.
- Hide `.cut::before`. Sizes: 390×421 and 736×850.

## Step 8: Train

`src/routes/player/StartShelf.svelte`

- In `.art`, from back to front: `TRAIN.deck(w, h)`, the `RecordDisc` of today, `TRAIN.arm({ w, h, world, button })`, `.hit`.
- The disc is scaled .8 on a phone and .66 on a wide screen. Button radius: 104 × .5 × .8 and 132 × .5 × .66.
- `world`: a workout or a course is `hills`, a free ride is `room`, outside is `outside`.
- The riding screen and the finish do not change: they must stay light.

## Step 9: empty pages

| Page           | Where                                                         | Drawing         |
| -------------- | ------------------------------------------------------------- | --------------- |
| Time machine   | `.empty` in `analysis/ui/time-machine/TimeMachinePage.svelte` | `EMPTY.meet`    |
| Activities     | `.message` in `analysis/ui/ActivitiesPage.svelte`             | `EMPTY.wall`    |
| Heatmap        | the empty message in `analysis/ui/HeatmapPage.svelte`         | `EMPTY.glow`    |
| Page not found | `src/routes/+error.svelte`                                    | `EMPTY.deadEnd` |

The CSS is in the lower part of `docs/prototypes/home/app/empty.js`. Its two inks (`#3a1f0b`, night `#160b28`) become tokens. Sizes: 390×735 and 1152×850, error page 390×787.

## Part 2

### Step 4: opened goal and Coach road

The drawings exist: `app/goals.js` (nine places), `app/road.js` (the moving road) and `app/season.js` (the opened goal and the season card). Look at `phone-coach.html` and `phone-goal-fondo.html` in `docs/prototypes/home/app`, with `?goal=fondo|century|holiday|mountain|half|marathon|trail|route|fitness`, `?week=`, `?who=woman`.

The wiring into the app is in `kit/coach`: four new files and `coach.patch` for the changed ones.
Copy the new files where the table says, then `git apply` the patch after steps 0 and 1.

| File                          | To                                      |
| ----------------------------- | --------------------------------------- |
| `land.ts`                     | `src/lib/contexts/coaching/ui/posters/` |
| `stones.ts`, `stones.test.ts` | `src/lib/contexts/coaching/ui/road/`    |
| `RoadLand.svelte`             | `src/lib/contexts/coaching/ui/road/`    |

`RoadLand.svelte` fixes the fault the first wiring had. `ROAD.land(...)` returns a drawing whose
hills, road and stones are empty paths until `move(svg, at)` writes into them, and `move` looks its
parts up in the page once and keeps them. The first wiring let `{@html}` replace the inside of the
same `<svg>` when a new drawing was made (another size, another season): `move` then wrote into the
old, detached parts, and on the real Coach page only the sky, the rider and the words were drawn.
`RoadLand` holds one drawing for exactly as long as its component lives, and `RoadScene` wraps it in
`{#key land}`, so a new drawing gets a new component and a new piece of page.

Checked in a trial worktree with steps 0 and 1 applied; evidence and probes in `checks/coach/`.
`svelte-check` and ESLint clean, the unit tests green, all 38 tests of `e2e/coach-road.spec.ts` pass,
among them *the land is drawn and follows the road, also after a change of size*, which fails on the
first wiring. With the processor slowed 6× on the production build, moving the road made one task of
50 ms, at the limit; on the dev server 51 ms, 1 ms over. The margin is thin: measure again when
building the step in, and if a task goes over 50 ms while the road moves, keep today's moving road
and use the new drawing only when it stands still. Show the owner the photographs in `checks/coach/`
before building the step in.

### Step 10: welcome page and clean-up

**The welcome page.** `static/welcome.html` keeps its two `<svg class="land">` as the fallback and
gets its pictures from a script made from the drawings at build time. `WELCOME` holds the drawings
(`app/welcome.js`); the glue below its `/* ==== Only for the copied pages` line shows exactly what
they measure. Look at `app/welcome.html` beside the real page.

1. Extend `scripts/finalize.mjs`, which already post-processes `build/`: bundle the modules `WELCOME`
   needs — `welcome` and the closure of its imports (`draw`, `figures`, `places`, `lands`) — into one
   classic script `build/welcome-assets/land.js`, an IIFE without imports, so the CSP's
   `script-src 'self'` admits it without a hash, and inject `<script src="welcome-assets/land.js"
   defer></script>` into `build/welcome.html`. The inline `<svg class="land">` stay as the fallback
   when the script does not run.
2. `land.js` does what that glue does, without its `?now` mode (prototype-only): measure the boxes the
   drawings ask for (`.acts`, the front `.phone`, the `li` steps, the `h2`, the `.go` button), replace
   each `.land` with `WELCOME.opening(...)` in `.hero` and `WELCOME.evening(...)` in `.start`, and draw
   again when a `ResizeObserver` reports another size.
3. Add `client/welcome.html` and `client/welcome-assets/*` to the service worker's `globPatterns` in
   `vite.config.ts`, so the page and its script open offline too. A first visit is always online, but
   a rider who opens `/welcome` later must not get a network error.
4. Add `welcome` to the pages that get the defense-in-depth meta CSP in `finalize.mjs` (`200`,
   `privacy` and `index` today).
5. When every other step has landed, re-shoot the phone screenshots the page shows
   (`welcome-assets/home-phone.webp` and the others whose pages changed) from the built app and update
   their `alt` text; `docs/prototypes/home/app/freeze.spec.ts` shows how pages are photographed.
6. Check at 390×844, 360×640 and 1392×850: words over the pictures readable (AA), every drawn person
   anatomically right at large size, nothing moving with reduced motion.

**Correction, 2026-12-28, on `vibe/pwa-welcome-offline` (chosen with the repo owner).** Item 3 is
reverted: the two `globPatterns` lines are out again. The app-shell context keeps the welcome page
out of the precache and lets `/welcome` through to the network; the cache audit in
`e2e-pwa/shell.spec.ts` admits only listed static paths and turned CI red on the new entries; the
precache added 1.1 MB to every install; and it would not have served `/welcome` offline anyway (only
`/welcome.html`, which nothing links to). The item's goal — a rider who opens `/welcome` later gets
no network error — already holds without it: offline the service worker answers `/welcome` with the
app shell, pinned by a test in `e2e-pwa/welcome.spec.ts`.

**Clean-up.** Search first; remove only what nothing references any more.

- The old scenes and `Shape` drawings: `src/lib/ui/poster/` (`Shapes.svelte`, `shapes.ts`), `WORLDS`
  and `finishShapes` in `coaching/ui/posters/worlds.ts`, the Library's old `scenes.ts` — once steps 2
  to 9 have replaced their users. `ridge.ts` stays: `PosterScene` and `SeasonHill` still take their
  geometry from it.
- The `--poster-*` tokens in `src/routes/base.css` that nothing uses any more.
- `docs/DESIGN.md`: Home is no longer the exception to "no grid of equal tiles" (its row in the look
  table was updated in step 1), and the Color section no longer gives a picture's colors as `--poster-*`
  tokens — pictures hold their colors in `src/lib/ui/art/*.js`, the exception step 0 added to the
  token rule.
- The comment in `CoachIcon.svelte` ("Built as elements, not strings, because the CSP forbids
  `{@html}`") is wrong: the CSP forbids inline scripts and eval, not `{@html}`. What guards `{@html}`
  is `tests/agentic/drawings.test.ts`, which allows it only for our own drawings, as `Drawing.svelte`
  does. Correct the comment.
- Useful but optional: a script that photographs the built app beside the prototype, starting from
  `docs/prototypes/home/app/freeze.spec.ts`.
Found on `vibe/part2-coach-road`, 2026-12-28, with steps 0 to 7 and 4 built in:

- Removed: the dead Tiles leftovers `TodayTile.svelte`, `EffortScene.svelte` and `EffortPicks.svelte`
  in `workouts/ui/library/` (nothing imports them since step 1 rebuilt Home and step 2 rebuilt the
  Library's effort buttons).
- Still used, so kept: `Shapes.svelte` and `shapes.ts` (ai-chat, the climbs map, the Time machine,
  `PlanSetup`), `WORLDS`/`worlds.ts` (the Time machine's `places.ts`, `art/time.js`), `scenes.ts`
  (`TimeAndEffort.svelte` still reads its colors) and the `--poster-*` tokens (Athlete, the Time
  machine's badges, `places.test.ts`). The Color section of `docs/DESIGN.md` therefore keeps its
  `--poster-*` wording for now; reword it when the tokens go.
- Done: the tiles exception is out of `docs/DESIGN.md` (Home has been one landscape since step 1),
  the `CoachIcon.svelte` comment is corrected, and the welcome screenshots are re-shot from the
  built app (`checks/welcome/shoot-welcome.spec.ts`).

Re-run on `vibe/your-rider-whole-app`, 2026-12-28, with every step 0 to 10 built in:

- Removed: `Shapes.svelte` in `src/lib/ui/poster/` (nothing imports it any more; `shapes.ts` stays —
  the Time machine, the posters and the road still take `n`, `paint` and the `Shape` type from it),
  and `art.ts` and `worlds.ts` in `coaching/ui/posters/` (only their own test imported them since
  steps 3 and 4 replaced the goal tiles and the opened goal).
- Kept: `scenes.ts` (`TimeAndEffort.svelte` still reads its profiles, places and colors) and every
  `--poster-*` token. A scan of what live code names found only the ten `*-glow` tokens unused, but
  `tests/agentic/color-schemes.test.ts` keeps them as the posters' accent colors on dark schemes,
  so they are part of the design system, not dead code. `docs/DESIGN.md` keeps its `--poster-*`
  wording.
- `posters.test.ts` keeps the `posterGoals` and `planArt` tests and now guards only the colors live
  code names; the old art's drawing tests went with the art. The Time machine's `places.test.ts`
  still guards its own tokens both ways.

## For every step

- [ ] Looks like the prototype at 390×844, 360×640 and 1392×850.
- [ ] Every drawn person checked at large size.
- [ ] Unknown values show `--`; the drawing never invents a number.
- [ ] Works with the keyboard and a screen reader; the drawing itself is hidden from it.
- [ ] Nothing moves with reduced motion.
- [ ] Words on the picture are readable (AA), targets are at least 44 px.
- [ ] Opens at most 0.15 s later than before with the processor slowed 6×.
- [ ] `npm run test:impacted` and `npm run build` pass.
- [ ] The table at the top is up to date.

Not in this plan: the screen while you ride, Calendar, Settings, and drawings for other sports than riding and running.

# Build "Compare": you against you

Status: **built** on 2026-12-25 as the "Time machine" (`/time-machine`), the owner's name for it. The code is in
`analysis/domain/compare.ts`, `analysis/application/queries/time-machine.ts` and `analysis/ui/time-machine/`; where this plan
says "Compare" on screen, the app says "Time machine". Planned on 2026-12-24 against `main` at `b0ff17b`.
Related contexts: `analysis` (almost all of the work), `app-shell` (one menu item).

The owner asked for one page that joins three ideas: yourself in the past, a known climb or race, and how
long you last at an effort. It is a **new menu item in the Analyse group**. The owner merged the
prototype and then asked for this plan; build it as it is. This file maps it onto the app and its real data.

**Source of truth, in this order**

1. The prototype at commit `36d7639`: `docs/prototypes/athlete/11-compare.html` with `core.js`, `base.css` and
   `places.js` beside it. Open the HTML file in a browser; no server needed. Options: `?sport=ride|run`,
   `?state=ready|new`.
2. This plan, for real data, missing data and the app's own frame.
3. `docs/DESIGN.md` and `AGENTS.md` for everything else. AGENTS.md constraints always win.

A difference from the prototype is allowed only if it is in section 8. Anything else you cannot do goes in your
hand-over as a question.

| File here         | What it is                                                                                                           |
| ----------------- | -------------------------------------------------------------------------------------------------------------------- |
| `compare.ts`      | The calculations, for `analysis/domain/`. Use it unchanged. It **replaces** the prototype's formulas.                |
| `compare.test.ts` | Its 14 tests. They pass when both files stand in `analysis/domain/`.                                                 |
| `shots.mjs`       | Photographs the prototype in 16 states on 3 screens (48 pictures): `node proposals/compare-page/shots.mjs <folder>`. |

## 1. Before you start

1. Work in your own worktree and branch (`analysis/compare-page`, from `main`). Never edit the main checkout.
2. `npm run route -- "analysis compare page"`, then read `src/lib/contexts/analysis/CONTEXT.md` and `docs/DESIGN.md`.
3. Run `shots.mjs` and look at every picture. Keep them for section 10.
4. Look at `/athlete` in the app first. It is built the same way (full bleed, sport switch, fixed-colour scene, slider)
   and lives in the same context.

## 2. The menu

`/compare` already exists as a route, but it only says "This view is not available yet" and nothing links to it. The
new page takes its place, so no address changes.

In `src/lib/contexts/app-shell/ui/nav.ts`, add the page and put it in the Athlete group; its line in `BELONGS` goes:

```ts
compare: { href: '/compare', label: 'Compare' },
{ pages: ['athlete', 'compare'], side: ['settings'] }
```

- From 1100 px: in the sidebar, right after Athlete. Below: in the switch above the Athlete page; the tab bar keeps its
  five tabs.
- `NavIcon.svelte` gets `compare`: `M9 4v16M15 4v16M9 8H4v12h5M15 4h5v16h-5`. Look at it at 22 px beside the others
  and adjust it if it reads as a chart.
- Tests that list the menu: `nav.test.ts` and `e2e/app-shell.spec.ts` (sidebar list and page switch).
- `.github/agents/routes/analysis.json`: add `"compare"`.

## 3. Files

New, in `src/lib/contexts/analysis/`:

| File                                    | Job                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------ |
| `domain/compare.ts`, `compare.test.ts`  | Copies of the files here.                                                                  |
| `application/queries/compare.ts` + test | `readCompare` (one read) and the pure functions the page calls for a day (section 4).      |
| `ui/compare/ComparePage.svelte`         | The frame: tabs, score, stage, day picker, and which sport, tab, place and day are chosen. |
| `ui/compare/NumbersView.svelte`         | The tug of war: rows and the coral edge.                                                   |
| `ui/compare/RoadView.svelte`            | A place's poster, the road, the two of you, the gap, and the place chips.                  |
| `ui/compare/HowLongView.svelte`         | The seven bands and the hand you drag.                                                     |
| `ui/compare/DayPicker.svelte`           | The year of fitness as a slider, and the three quick buttons.                              |
| `ui/compare/road.ts` + test             | Pure drawing: `smooth`, `strip`, dots, the place of rider and gap, the tug-of-war edge.    |
| `ui/compare/places.ts` + test           | The nine posters, ported from `places.js` to `Shape[]`.                                    |
| `ui/compare/words.ts` + test            | Texts: "A year ago", "4 h +", "< 5 s", spoken values.                                      |

Changed: `src/routes/compare/+page.svelte` (thin: load, `setBleed`, render `ComparePage`), `src/lib/composition.ts`
(one binding, `compare`), `base.css` (tokens, section 5), the menu files of section 2, `docs/DESIGN.md`,
`docs/coach-evidence.md`, analysis `CONTEXT.md` and `REFERENCE.md`.

UI may not import domain: `application/queries/compare.ts` hands on what the page needs. Do not import coaching's
posters (another context's UI). The shared parts are `src/lib/ui/poster/shapes.ts` and `Shapes.svelte`; use them.
`workouts/ui/library/scenes.ts` shows how a prototype's scene was ported before.

## 4. Data

No new storage, no migration, no worker, no samples read. Everything comes from saved summaries and dated thresholds.

### 4.1 One read, then everything in memory

`readCompare(recordings, thresholds, clock, registry)` returns a `Result` with:

- `today` and `from`, as UTC day numbers. `from` is `today - 365`, or the first day with fitness if later.
- `days`: per day `fitness` (the `ctl` of `readCombinedProgress`, every sport) and `minutes` (sum of
  `durationMinutes`, every sport; null if one activity of that day has no duration).
- per sport: `efforts` (`DatedEfforts[]`) and `thresholds` (day and value), and once for all sports `weights`.

Efforts come from `performance.powerCurve` (watts, from 5 s) or `performance.paceCurve` (`1000 / pace` = m/s, from
60 s). Read back to `from - 90` days. Leave out simulated and undated recordings. Dragging then only calls pure functions
on this object; it must never read storage.

`sideOn(data, sport, day)` gives one side: threshold in effect, weight in effect, measured bests, and
`holdCurve(bests, threshold)`. Threshold and weight follow `resolveThresholds` and `bodyWeightAt`: the newest entry on or
before the end of that day, never a later one.

A sport is **known** on a day if that day has a threshold in effect or a measured best of 20 minutes or more.

### 4.2 Numbers

| Row          | Ride                                     | Run                            |
| ------------ | ---------------------------------------- | ------------------------------ |
| Fitness      | that day's `fitness`, all sports         | the same                       |
| Hours a week | `minutes` of the 28 days up to it, / 240 | the same                       |
| Threshold    | "FTP"                                    | "Pace"                         |
|              | "W per kg" = FTP / weight                | "1 min": best pace of 90 days  |
|              | "Sprint": best 5 s of 90 days            | "5 min": best pace of 90 days  |
|              | "1 min", "5 min": best of 90 days        | "20 min": best pace of 90 days |

These are **measured** values (`bestsOn`), not read from the curve. Hours need all 28 days inside the history, otherwise
`--`. A row counts for the score only if both sides have a value and the **shown** texts differ. Lower pace wins.

### 4.3 Climbs and races

Time = `eventSeconds(curve, metres, speedOf)`. For a run `speedOf` is the identity. For a ride it is `speedFromPower`
from `$lib/shared-kernel/road-model` (km/h, so divide by 3.6), with `massKg` = weight + 9 kg bike, `crr` 0.005, `cdA`
0.36 on a climb and 0.30 on the flat. Grade is rise over **run**: `100 * gain / sqrt(length² - gain²)`.

| Place           | Length   | Up     | Catalogue entry                               |
| --------------- | -------- | ------ | --------------------------------------------- |
| Mont Ventoux    | 21,000 m | 1569 m | `cycletrip:mont-ventoux:from-b-doin`          |
| Alpe d'Huez     | 14,400 m | 1103 m | `cycletrip:alpe-dhuez:from-le-bourg-d-oisans` |
| Col du Galibier | 17,000 m | 1168 m | `cycletrip:col-du-galibier:from-valloire`     |
| Mur de Huy      | 1391 m   | 128 m  | `tmw:ardennes:mur-de-huy` (no published gain) |
| 40 km flat      | 40,000 m | 0      |                                               |

Runs: 5,000, 10,000, 21,097.5 and 42,195 m. Keep these as constants in `queries/compare.ts`, with the entry id beside
them; do not fetch the climb packs. A test compares lengths and published gains with the packs.

With an FTP of 263 W and 72.6 kg this gives 1:34 for Mont Ventoux and 1:04 for Alpe d'Huez. The prototype shows longer
times because its formula was a stand-in. Do not tune the numbers towards it.

What the estimate leaves out: thinner air up high (so the high climbs come out a little fast), wind, steeper and flatter
parts, drafting, and hilly runs (a best pace set downhill counts as it is).

### 4.4 How long

`holdTime(curve, output)`. Bands are today's zones (`zonesFor`), with the prototype's plain names. The ends of the scale:

- ride: from 28% of FTP to today's best 5 s, at least 200% of FTP
- run: from 165% to 58% of threshold pace

Both sides are asked at the same effort, so the bands stay today's when the day changes.
Words: "45 s", "12.5 min" (half minutes under 10 min, whole ones above), "1 h 40" (tens of minutes from 90 min), `over`
becomes "4 h +" or "5 min +", `under` becomes "< 5 s".

### 4.5 Missing data

| Situation                            | What shows                                                                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| No fitness and no known sport at all | "Ride for a month, then meet yourself here", with a link to `/activities`; no tabs                                                         |
| Chosen sport not known on any day    | Numbers still shows fitness and hours; the other tabs show `--` and the link "Add your FTP" (run: "Add your threshold pace") to `/athlete` |
| Sport unknown on the chosen day      | `--` on that side; that rider is not drawn; no gap                                                                                         |
| No weight on that day                | Today's weight, and the page says so. If today has none: link "Add your weight" to `/athlete`                                              |
| A quick button's day is unknown      | the button is disabled                                                                                                                     |
| The read fails                       | the error text in the stage, nothing else                                                                                                  |

Never use today's threshold for an older day. The owner decided on 2026-12-25 that a day without a known weight
uses today's; the page says so.

## 5. Frame, colours, type

**Room.** Full bleed like `/athlete`: `setBleed(true)` on mount, `false` on leaving; the layout needs no change. The root
is `.compare` with `flex: 1; min-height: 0; margin-inline: 0`.

**Two layouts.** The prototype switches at a 900 px window with a 208 px sidebar, so at **692 px of page**. The app's
sidebar is 240 px: use a container query on `.compare` (`min-width: 43.25rem`), not the window. Wide: choices in a 23 rem
column on the left, the picture fills the rest. Narrow: everything on one screen, no page scroll at 390 x 844 and at
360 x 640 minus the app's bars. If the small one does not fit, the page may scroll; do not shrink text or targets.

**Title.** Since `9e02027` the app hides page titles: `<h1 class="visually-hidden">Compare</h1>`. The sport switch moves
to the end of the tab row on wide; on narrow it keeps its own row, at the right.

**Tokens.** New in `base.css`, fixed in every scheme like `--athlete-*` and `--poster-*`:

- `--compare-now: #ff7350`, `--compare-now-ink: #2c0b02`, `--compare-then: #123f47`, `--compare-then-ink: #ffffff`
- `--poster-<place>-<role>` for the nine posters, roles as in the existing posters (`sky-1`, `sky-2`, `ink`, `ground-1..3`,
  `road`, `edge`, `front`, `flag` and the landmark's own). `places.js` has 158 colours: merge near-equal ones first.

Everything else (tabs, picker, page) takes the scheme's own tokens, so it works in all schemes, dark ones included. The
bands use `--color-zone-1..7`; check their text for AA and pick dark or light ink per band. Add the pairs now/ink, then/ink,
and `ink` on both skies of each poster to `tests/agentic/color-schemes.test.ts`.

**CSP.** No `style="…"` strings and no `{@html}`: the prototype builds strings, you build elements. `style:prop` is fine.
The sky gradient is a CSS background on the stage, not an SVG `<defs>` with a shared id.

## 6. Behaviour

- **State.** Sport (starts from `selectedSport.id`), tab, place per sport, effort, day. The chosen day stays when you change
  tab or sport; if the new sport is unknown that day, go to its first known day. Nothing is stored or put in the address.
- **Days.** Year ago = `today - 365`. Month ago = `today - 30`. Best = the highest fitness between `from` and `today - 30`,
  so it is never last week. The slider runs from `from` to yesterday. First opened on Year ago, else on the first known day.
- **Tabs.** Real tabs: arrow keys move, `aria-selected`, one Tab stop. "Climbs" for a ride, "Races" for a run. A sport
  without places has no such tab.
- **Race.** Both start together; after 1.4 s the faster is at the flag and the slower stops where they would be then.
  The road is solid up to the slower one and dotted after. It plays when you pick a tab, a place, a sport or a quick
  button; while dragging the picture follows at once. Equal times: both at the flag, no gap.
- **Drawing.** The poster depends only on place and size: build it once per (place, size) and never while dragging. A drag
  changes only the road's two paths, the dots, two transforms and the gap, at most once per frame.
- **Sliders.** Day and effort are `role="slider"` with arrows, Page Up/Down, Home and End, and a value text: "14 March 2026";
  "245 W, Hard. Today 1 h 40, a year ago 38 min". `touch-action: pan-y` for the day, `none` for the effort.
- **Spoken.** The pictures are `aria-hidden`. The score is a definition list; the winner is text ("Today is 18:08 faster"),
  not only colour. Numbers is a real table with a caption.
- **Reduced motion.** No race: straight to the end.

## 7. Being honest about estimates

Fitness, hours, FTP, weight and bests are measured or entered. Climb times, race times and "how long" are estimates.

- One word under the place's name: "21 km, 1569 m up, estimate"; for races and 40 km flat only "Estimate". On How long the
  score's labels stay as they are and "Estimate" stands once, small, at the foot of the bands.
- `docs/coach-evidence.md`, under "Estimates and signals", gets one row per constant of `compare.ts`; add the file to
  `METHOD_FILES` in `tests/agentic/coach-evidence.test.ts`.

| Constant                         | Value       | Label                                                                                                                                                                                            |
| -------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ENDURANCE_FADE` for a run       | 0.06 / 1.06 | published: Riegel, "Athletic records and human endurance", American Scientist 69(3), 1981. Stated for about 3.5 to 230 minutes; past that it is extrapolated. Read the paper before you cite it. |
| `ENDURANCE_FADE` for a ride      | the same    | product choice: no source found for power after the first hour                                                                                                                                   |
| `THRESHOLD_SECONDS`              | 3600        | rule of thumb                                                                                                                                                                                    |
| `BEST_WINDOW_DAYS`               | 90          | product choice, as in the FTP estimate                                                                                                                                                           |
| Road model                       | shared      | published: Martin et al. 1998, through `road-model.ts`                                                                                                                                           |
| Bike 9 kg, `cdA`, `crr`          | section 4.3 | product choice                                                                                                                                                                                   |
| The other limits in `compare.ts` |             | product choice                                                                                                                                                                                   |

Nothing here feeds the coach, a plan or a target.

## 8. Allowed differences from the prototype

1. Real numbers, and the calculations of `compare.ts` instead of the sample formulas.
2. The rows for a run: best 1, 5 and 20 minutes instead of 5 km and 10 km. The race tab estimates those distances, and two
   different times for "10 km" on one page would confuse.
3. The title is hidden, as on every page.
4. The word "estimate" (section 7) and the links of section 4.5.
5. "Best" looks back at least 30 days, and the slider ends yesterday.
6. The app's zone colours, and merged poster colours nobody can tell apart.

## 9. Phases

One commit per phase; only the impacted tests per step.

1. **Calculations.** Copy `compare.ts` and its test. `readCompare`, `sideOn` and the places, test first: no history; run only;
   threshold later than the day; weight missing then but known now; an activity without duration; simulated and undated ones
   left out; a day at the year's edge; a sport added through the registry. Evidence rows.
2. **Page, menu, Numbers.** Menu item, tokens, frame, day picker, Numbers. After this phase the page is useful by itself.
3. **How long.**
4. **Climbs and races.** `road.ts` first (no `NaN`, 601 points, equal times, one side missing), then the posters one by one
   beside their pictures, then the movement.
5. **Finish.** Browser tests, DESIGN.md section "Compare: you against you" (modelled on "The bottle", wins over the seven rules
   for this page only) and its table row, CONTEXT.md and REFERENCE.md, full checks.

New `e2e/compare.spec.ts`, at 390 x 844, 360 x 640 and 1392 x 850: open it from the menu (phone: Athlete, then the switch); choose each
tab by mouse and by keys; the day stays when changing tab; a disabled Year ago; drag the day; a ride without weight shows `--` and
the link; an empty app; reduced motion; no sideways overflow; 44 px targets.

## 10. Done when

- [ ] Compare stands beside Athlete in the sidebar, and in the switch above Athlete below 1100 px, and the old placeholder is gone.
- [ ] Every picture of `shots.mjs` was compared by eye with the app at the same page size. Only section 8 explains differences.
- [ ] Each row of 4.5 has a test.
- [ ] Looked at in every colour scheme, light and dark, with AA contrast for all text.
- [ ] With 6x CPU slowdown and 2,000 activities: no task over 50 ms while dragging, on all three tabs. The prototype needs
      9 to 30 ms per step while redrawing the whole poster.
- [ ] `npm run check` passes, and so do the compare, app-shell and analysis browser tests.
- [ ] The estimates were held against real efforts of the owner: at least one long climb and one race. Write down
      by how much they miss. This decides whether the constants of 4.3 are good enough.
- [ ] The hand-over lists open questions and what was not tested.

Then ask the owner before merging into `main`, before pushing, and before deleting the prototype or this folder.

## 11. Traps

- `efforts` hold **speed** for runs, the app stores **pace**. Convert once, in the query.
- An easy training period lowers the 90-day bests, not the threshold. The curve handles that; do not "fix" it in the UI.
- An FTP that was only entered recently leaves older days with bests alone, so they look weaker. The estimated FTP history on
  Athlete fills this; do not fill it here.
- Mur de Huy takes minutes, so it rests on the 5-minute best. Without short efforts it is `--`, and that is right.
- `clientWidth` is 0 before layout: measure with a `ResizeObserver`, as `BottleHero.svelte` does.
- `main` moves while you work, and other sessions edit menu, base.css and DESIGN.md. Merge `main` into your branch before the
  final checks.

## Later, not now

"What if" (a few watts more, a few kilos less), your own named climbs as places, and going back more than a year.

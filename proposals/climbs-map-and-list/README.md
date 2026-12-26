# Build "Map and list": the climbs page

Status: **first version built** on 2026-12-25. What is open and what was chosen differently is in
[the handover](../one-app/handover-phase-4.md).
Contexts: `analysis` (almost everything), `persistence` (only phase 7). Branch: `analysis/climbs-map-and-list`.

The owner picked prototype 2, "Map and list", from ten. `/climbs` becomes a full-screen map with place buttons on
top and a list that shows the climbs in view. Your own climbs and the 2,178 catalog climbs, now on two pages,
stand on it together.

**Source of truth, in this order**

1. The prototype at commit `a721b30`: `docs/prototypes/climbs/2-map-and-list.html`, with `core.js`, `base.css` and
   `data.js` beside it. Open the HTML file in a browser. Options: `?state=full|few|new`.
2. This plan, for real data, missing data and the app's own frame.
3. `docs/DESIGN.md` and `AGENTS.md`. AGENTS.md constraints always win.

A difference from the prototype is allowed only if section 7 lists it. Put anything else you cannot do in your
hand-over as a question.

| File here                   | What it is                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `areas.ts`, `areas.test.ts` | Which riding area a climb is in. Use as they are, in `analysis/domain/terrain/`. Tests pass. |
| `density.mjs`               | Draws and times the whole catalog with the rules of 5.3. Proof, not code to copy.            |
| `whole-catalog.webp`        | What it draws on a phone: Europe, the Alps, the Ardennes, Limburg.                           |
| `shots.mjs`                 | Photographs the prototype: 29 pictures on 3 screens. `node …/shots.mjs <folder>`.            |
| `prototype.webp`            | Five of those pictures: the look to match.                                                   |

## 1. It is done when

1. `/climbs` opens on the area you ride most; without rides it opens on Everywhere.
2. The list shows the climbs of the chosen place, or those in the uncovered part of the map.
3. A climb you rode that is also in the catalog appears once, with your times.
4. A tap on a dot, a road or a row opens the climb. The phone's Back button closes it.
5. Search finds any climb by name, alias, side, area or category, without accents.
6. An unnamed climb can be named from its sheet, and the new name shows on the map and in the list.
7. The page works offline after one visit, without location permission, and with OpenStreetMap off.
8. No main-thread task over 50 ms while panning, zooming or changing place, in a production build with the CPU
   slowed down 6 times.
9. It works with the keyboard alone, with reduced motion, at 360 px wide and in all nine color schemes.
10. No height, gain or time is shown that nobody measured or published.

## 2. Before you start

1. Make your own worktree and branch from `main`. Never edit the main checkout; other sessions use it.
2. `npm run route -- "climbs map and list"`, then read `src/lib/contexts/analysis/CONTEXT.md`.
3. Run `shots.mjs` and keep the pictures open while you build.

Read these first:

| File                                                           | Why                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `analysis/ui/activity/RouteMap.svelte`, `ui/map/tiles.ts`      | A canvas map with optional OSM tiles. Reuse `tileCover`, `tileStore`, `browserTile`.  |
| `analysis/ui/activity/MapSheet.svelte`                         | A sheet over a map: the drag (`grab`, `drag`, `drop`), heights and 900 px break.      |
| `docs/DESIGN.md`, "Map and sheet"                              | How a page with its own look is described.                                            |
| `analysis/application/queries/climbs.ts`                       | Groups of ascents, `resolveGroupName`, `namedFor`, `representative`.                  |
| `analysis/application/queries/named-climbs.ts`                 | Catalog climbs with your attempts, `rideDates`, and why late joins have no best time. |
| `analysis/infrastructure/gateways/named-climb-catalog.http.ts` | How static climb data is fetched and checked.                                         |
| `scripts/build-climb-catalog.mjs`                              | Builds `static/climbs/`, which is not in git.                                         |
| `src/lib/ui/css-color.ts`                                      | Reading color tokens for a canvas, and redrawing on a scheme change.                  |

## 3. Facts about today

Measured on 2026-12-24.

- The catalog has **2,178 climbs**, 116,682 road points and 1,663 different names, in nine packs of 1.6 MB gzip.
  Reading it whole is too heavy for this page. Thinned to 20 m, the roads with names and numbers are **290 KB** gzip.
- The catalog has **no heights at all**. 890 climbs have no published gain either, so no average grade.
- The catalog has a country per climb but no area. `areas.ts` places all but 41.
- `ClimbSummaryDto` has no catalog ID, no last ride and no heights. `NamedClimbSummaryDto` has no road.
- `StoredClimb.polyline` holds positions only. The heights are in the saved track.
- The service worker serves `/climbs/*.json.gz` cache-first from `tmw-named-climbs-v1`, under fixed file names.
  A changed file under an old name would **never reach** someone who already has it.
- Drawing every climb the way the prototype does takes about 345 ms for one Europe view on a slowed-down phone
  screen (ground 179, climbs 166). With the rules of 5.3:

| Slowed down 6 times | Phone: ground | Phone: climbs | Desktop: ground | Desktop: climbs |
| ------------------- | ------------- | ------------- | --------------- | --------------- |
| Europe              | 26 ms         | 13 ms         | 40 ms           | 23 ms           |
| Alps                | 32 ms         | 14 ms         | **74 ms**       | 35 ms           |
| Ardennes            | 28 ms         | 12 ms         | 48 ms           | 16 ms           |
| Limburg             | 20 ms         | 20 ms         | 33 ms           | 26 ms           |

Names, towns and area labels are not in these numbers. The desktop Alps ground needs the split in 5.3.

## 4. Decisions

Settled. If one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                                              | Why                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| D1  | One row per climb. A detected climb whose name comes from the catalog joins that catalog climb.                       | Two entries for one hill is the main fault of today's two pages.                                |
| D2  | A joined climb takes its name, length and gain from the catalog; count, times and last ride from your named attempts. | The attempts cover the published road from foot to top, so the times are comparable.            |
| D3  | A detected climb without a name is called "Unnamed climb" here. No text label on the map.                             | "Climb 1" exists once per ride, so the list would show it many times.                           |
| D4  | Own canvas, no Leaflet.                                                                                               | The prototype's look, and the activity page already has the parts.                              |
| D5  | The page reads a new small file, not the nine packs.                                                                  | About 455 KB with heights instead of 1.6 MB, and one parse.                                     |
| D6  | The new files carry a hash in their names. The old packs stay as they are.                                            | Updates arrive despite the cache-first rule.                                                    |
| D7  | Catalog heights come from EU-DEM, sampled once by a script and committed. The app never asks a height service.        | Same source as the prototype. For 30 long climbs it met the published gain within 1%.           |
| D8  | No sampled heights for a climb under 1 km without a published gain (220 climbs).                                      | The grid has 25 m cells. On a short hollow road the result would be a guess.                    |
| D9  | Without heights, the row and sheet show the road from above instead of a hill.                                        | Something true to look at. An invented hill is forbidden.                                       |
| D10 | "Today, about" is left out. The sheet shows "Your best" and "Last time".                                              | The formula was never checked against real rides. `proposals/compare-page` brings a tested one. |
| D11 | The drawer with distance, category and named filters goes. Search and six sort orders replace it.                     | The prototype has no drawer. Search understands "cat 2" and "hc".                               |
| D12 | `/named-climbs` redirects to `/climbs`. Both detail pages stay, linked from the sheet as "All numbers".               | They hold power, heart rate and steepest stretches, which the sheet does not.                   |
| D13 | "Want to ride" is the last phase.                                                                                     | It is the only part that needs a database change.                                               |

## 5. How it works

### 5.1 Files the build makes

`build-climb-catalog.mjs` also writes these two, and adds `"map"` and `"ground"` (file names) to `manifest.json`:

- `static/climbs/map-<hash8>.json.gz`: one array per climb, in the order of `MapClimb` below. Roads are thinned to 20 m
  (`thin` in `density.mjs`), then stored as whole numbers of 0.00001 degree, each point as the step from the one before.
- `static/climbs/ground-<hash8>.json.gz`: outlines, rivers and towns. Port the cutting from `data.build.mjs`, from
  Natural Earth (public domain). The prototype's box is too small: its edges show, and the Canary Islands have no
  land. Use longitude -25 to 45 and latitude 25 to 72, without rivers outside the old box. Commit the cut result as
  `src/lib/contexts/analysis/data/ground.json`, at most 200 KB gzip, so the build needs no download. Take the towns
  from the prototype and add a few for each area in `areas.ts` that has none.

```ts
/** src/lib/formats/climb-map.ts: encode for the build, decode for the ACL. */
export type MapClimb = Readonly<{
	id: string;
	name: string;
	/** "from Bédoin", or null. */
	side: string | null;
	aliases: readonly string[];
	lengthM: number;
	gainM: number | null;
	/** True when the gain is ours from EU-DEM, not published. */
	gainSampled: boolean;
	maxGrade: number | null;
	category: 'HC' | '1' | '2' | '3' | '4' | null;
	/** 61 heights in whole decimetres at equal distances, foot to top; null when unknown. */
	heights: readonly number[] | null;
	/** Foot to top. */
	road: readonly LatLng[];
}>;
```

The decoder returns a `Result`, refuses a wrong shape, and skips no row silently. A missing or broken file is an error.
The size limit for `map-*` is 500 KB gzip, including heights: 290 KB without them, and about 165 KB for the heights,
estimated from 50 real climbs stored as steps from the one before.

Run the decoding and the join of 5.2 in a worker, `atlas.worker.ts`: reading about 1 MB of JSON and preparing 65,000 points
takes over 50 ms on a slow phone. Boundary rule: workers import only domain, the shared kernel and formats.

### 5.2 The page's data

```ts
/** domain/terrain/atlas.ts: pure join, no storage. */
export type AtlasClimb = Readonly<{
	/** Catalog ID, or `group:<groupId>` for a climb only you have. */
	id: ID;
	/** Null for an unnamed climb. */
	name: string | null;
	side: string | null;
	area: Area | null;
	category: ClimbCategory;
	lengthM: number;
	gainM: number | null;
	gainSampled: boolean;
	avgGrade: number | null;
	maxGrade: number | null;
	heights: readonly number[] | null;
	road: readonly LatLng[];
	rides: number;
	bestMs: number | null;
	lastMs: number | null;
	/** Representative ascent, for naming and for /climbs/[id]; null if never detected. */
	climbId: ID | null;
	/** Lower case, no accents: name, side, aliases, area, category. */
	words: string;
}>;

/** application/queries/climb-atlas.ts */
export type ClimbAtlas = Readonly<{
	climbs: readonly AtlasClimb[];
	/** Areas you rode, by number of rides, then the others by number of climbs. */
	areas: readonly (Area & { climbs: number; rides: number })[];
	/** Set when the catalog could not be read; your own climbs still show. */
	catalogError: string | null;
}>;
getClimbAtlas(): Promise<Result<ClimbAtlas>>;
getClimbTimes(id: ID): Promise<Result<readonly ClimbTime[]>>; // newest first, when a sheet opens
export type ClimbTime = Readonly<{ activityId: ID | null; dateMs: number | null; ms: number | null; late: boolean }>;
```

Rules of the join:

1. Give every catalog climb its attempts by `namedClimbId`. Build one `Map`; today's query compares every climb with
   every attempt.
2. Group detected climbs with `groupClimbs` and name each group with `resolveGroupName`. Let it also return the
   `namedClimbId` of the pass it used. Move these helpers to the domain instead of copying them.
3. A group named by a catalog climb disappears into that climb (D1), and lends it `climbId`. If that climb has no
   heights of its own, or has sampled heights, use the group's measured heights.
4. Every other group is a climb of its own: numbers from `representative`, count and best as in `summarizeGroup`.
   `road` is its polyline.
5. An athlete-named climb is a group with a name, not a catalog climb. Do not list it twice.
6. Best time leaves out late joins (`joinedM > 0`). They still count as a ride.
7. Category: the published one, else from length and average grade with the function in `stats.ts`. Below Cat 4 or
   without gain there is none.
8. Average grade is `gain / length`, null without gain. Never 0 for unknown.

**Heights of your own climbs.** Add `heights?: readonly number[]` to `StoredClimb`: 61 values, same unit, linear between
fixes, absent if a fix at either end has no altitude or 200 m in a row has none. `AnalyzeTrackTerrain` fills it for new
rides. For older rows add the use case `FillClimbHeights`: after the page has shown, read one track at a time while the
browser is idle, never during a ride, and save through `replaceForTrack` with the same rows. No migration and no new
analysis run: that would touch the groups the athlete's names hang on. Mark a climb without usable altitudes with an
empty list, so it is not tried again.

### 5.3 Drawing the map

Two canvases: **ground** (sea, land, borders, rivers or OSM tiles) and **climbs** (roads, dots, names). Coordinates are
Web Mercator in units of one world, as in the prototype. `z` is the width of the world in CSS pixels.

- **While moving**, do not redraw. Move both canvases with a CSS transform and redraw 120 ms after the last movement,
  at least every 400 ms in a long pan. Draw 25% extra on each side so a pan shows no empty edge. That is 2.25 times the
  area that was measured, so measure again and shrink the margin if a task goes over 50 ms. A flight to a place (450 ms)
  scales the old picture and draws the new one at the end.
- **Ground**: below `z` 12,000 every third outline point and no rivers. Above it, skip shapes whose box is outside the
  view, and draw land and rivers in two tasks. Keep the `Path2D` objects; build them once.
- **Climbs**, in this order of importance: chosen, ridden, then by gain.
  - A climb gets a **full dot** of 7 px at its top (10 px if chosen) if no dot stands in the surrounding cells of a
    20 px grid. Ridden and chosen climbs always get one. All others are **specks** of 2.5 px.
  - Below `z` 12,000 every climb you haven't ridden is a speck.
  - A climb with a full dot also gets its road if that is longer than 14 px on screen. Skip steps under 3 px. Draw all
    roads of one color as one path: halo 8 px, color 4 px. The chosen road is separate: 11 and 6 px.
  - Draw each kind of dot once to a small canvas and stamp it.
- **Names** as in the prototype: above `z` 26,000 the climbs, most ridden first, else the areas; never on top of each
  other. If a name would leave the screen on the right, put it left of its dot (the prototype cuts it off). Only
  climbs with a full dot get one. Area names only for areas you rode, and the five with the most climbs. Keep text widths
  in a `Map`.
- **Tiles**: with OpenStreetMap on (Settings), tiles replace the ground and towns. Use `tileStore`. The credit
  "© OpenStreetMap contributors" shows at the bottom of the map. If tiles fail, the drawn ground returns with
  "Tiles unavailable". Request tiles only for a view at rest, never for the frames of a flight.

A tap opens the nearest climb within 24 px, by its dot or its road; specks count too. If more than two climbs are within
24 px and `z` is below 26,000, zoom in on that spot by 4 instead. The prototype went to the whole area, which with 324
climbs in the Ardennes helps nobody.

## 6. The screen

All sizes are in the prototype's CSS; keep them. This section adds what the prototype doesn't settle.

### 6.1 Frame

Full bleed, like `/activity/[id]`: add `/climbs` to `bleed` in `src/routes/+layout.svelte`. The page never scrolls; the
list does. The break is at 900 px of **page** width, not window width, because the app's sidebar takes room.

| Part          | Below 900 px                                                                 | From 900 px                                      |
| ------------- | ---------------------------------------------------------------------------- | ------------------------------------------------ |
| Place buttons | One row that scrolls sideways                                                | Wraps, right of the panel                        |
| Zoom          | Top right, under the places                                                  | Bottom right                                     |
| Panel         | Bottom, 46% high; 88% tall; 84 px low. Radius 24 px on top                   | Left, 23 rem, 1 rem from the edges, radius 24 px |
| Panel size    | Button in its header, or drag the header more than 30 px. Follows the finger | No button                                        |

### 6.2 Places

`Search` (round), `Everywhere`, then at most eight areas in the order of `ClimbAtlas.areas`, then `More places`. That opens
a sheet with all areas, each with its number of climbs. An area chosen there joins the row, first after Everywhere.
Moving or zooming the map releases the pressed button.
The page opens on the first area if you rode there; if all your climbs lie outside every area, on those climbs with no
button pressed; without rides on Everywhere.

### 6.3 Panel

| Situation                      | Title            | Line under it                                       |
| ------------------------------ | ---------------- | --------------------------------------------------- |
| A place is chosen              | Its name         | "5 of 6 ridden"                                     |
| Map moved                      | "12 climbs here" | "3 of 12 ridden"                                    |
| Map moved, one climb           | "1 climb here"   | "Ridden", or "Not ridden yet"                       |
| Nothing in view                | "No climbs here" | "Zoom out or pick a place"                          |
| Loading                        | "Climbs"         | "Loading…"                                          |
| Catalog can't be read          | As above         | "Connect once to load all climbs", with "Try again" |
| Storage can't be read          | "Climbs"         | The error, with "Try again"                         |
| Rides are still being analyzed | As above         | "Analyzing 14 rides"                                |

The map shows every climb, ridden or not, and the title and the line count those. The list holds only the climbs you
rode (decided 2026-12-25); the others open from the map or from search.

Rows: hill 64 × 40, name, "1.6 km, 4.1%, from Bédoin", best time on the right. Unknown average: only the length. Ridden
without a time: `--`. Above the rows stands the same order menu as in 6.5; it starts at Most ridden and is left out
with fewer than two climbs. Unknown values come last. Show 40 rows and add 40 when the end comes near. Refresh the list only when the map is at rest. The title is `aria-live="polite"`.

Pointing at a row on desktop, or focusing it, marks that climb on the map without moving it.

### 6.4 One climb

A `<dialog>`: from below on a phone, in the middle from 900 px. Open it with SvelteKit's `pushState`, so Back closes it.
The address stays `/climbs`. Name and close button stay in view while it scrolls. In this order:

1. Side and area.
2. The hill with a slider: grade, distance and height at that point. Arrow keys move it. Without heights: the road from
   above, no slider.
3. Length, Up, Average, Steepest. A sampled gain reads "about 180 m". Steepest is the published value, or your measured
   steepest 100 m; else `--`.
4. Unnamed or athlete-named: the name form, using `nameClimb` and `removeClimbName`. Show their errors under the field.
5. "Your best" and "Last time", if ridden.
6. "Your times", newest first, best one marked. A row opens that activity; without a matching activity it is plain text.
   A late join says "Joined late" and has no bar.
7. "All numbers": to `/climbs/[climbId]`, or `/named-climbs/[id]` if the climb was never detected.

Never ridden: 5 and 6 are absent.

### 6.5 Search and the whole list

As the prototype's "All climbs": search field, `Yours` / `To ride` / `All`, six sort orders. Search looks everywhere; while
there is text, `All` is the pressed tab (the prototype leaves "Yours" pressed, which is wrong). Every word must occur in
`words`. "cat 2" and "hc" find categories. Nothing found: `No climb called "abc"`. 40 rows at a time. The search text
never goes into the address.

### 6.6 Colors and type

Instrument Sans, self-hosted (`@fontsource-variable/instrument-sans`, OFL-1.1), added as Albert Sans was in `9760cf5`:
package, credits, its own line in `globPatterns`.

Tokens in `base.css`, with the dark set for the dark schemes in `schemes.css`. Same light set in every light scheme.

| Token `--color-climbs-…` | Light     | Dark      | For                                         |
| ------------------------ | --------- | --------- | ------------------------------------------- |
| `surface`                | `#ffffff` | `#14242b` | Panel, buttons, sheets                      |
| `ink`                    | `#14303a` | `#edf4f5` | Text; pressed button (with surface as text) |
| `muted`                  | `#50666f` | `#a3b6bd` | Second line                                 |
| `soft`                   | `#eaf1f2` | `#21363f` | Round button, bars, best-time box           |
| `ridden`                 | `#c22f4e` | `#ff7d95` | Ridden climbs and best times                |
| `open`                   | `#5d7480` | `#9db2bb` | Climbs not ridden                           |
| `sea`                    | `#c5dfe6` | `#0f1d24` | Ground                                      |
| `land`                   | `#f4f6ee` | `#22353a` | Ground                                      |
| `border`                 | `#b9c6bd` | `#3d5257` | Country borders                             |
| `river`                  | `#b4d5de` | `#2f5563` | Rivers                                      |
| `town`                   | `#5b6d66` | `#a9bab4` | Town names                                  |

Text on its background is at least 5.0 : 1 in both sets; `open` on land, not text, is about 4.5 : 1. Nobody has seen the dark set
on a screen yet: check it, and adjust it if needed. Hills use six new tokens `--color-climbs-grade-1` to `-6` with the
prototype's `GRADES`, the same in every scheme. The app's own `--color-grade-*` stay for the detail pages. Ridden and not
ridden also differ in form, filled and open, not only in color.

## 7. Allowed differences from the prototype

1. Specks and the 20 px rule (5.3): 2,178 climbs instead of 50.
2. 34 areas instead of eight; eight buttons plus "More places".
3. No "Today, about"; "Last time" instead (D10). "Want to ride" only from phase 7.
4. A road from above where heights are missing (D9), and "about" before a sampled gain.
5. "Unnamed climb" instead of "Climb 14" (D3).
6. "All numbers" at the end of a climb, "More places", and the texts of 6.3.
7. The panel follows the finger while dragged.
8. The corrections named above: names at the right edge, the pressed tab while searching, a crowded tap.
9. Dark colors.

## 8. Phases

Each phase leaves the app working and ends with one commit. Per step run only `npx vitest related <files> --run` and the
browser tests of what you touched.

### Phase 1: data files

**1.1 Areas (S).** Copy `areas.ts` and its test to `analysis/domain/terrain/`. The test reads the catalog source files in
the repository, not `static/`.

**1.2 The map file (M).** `src/lib/formats/climb-map.ts` with test, `scripts/build-climb-catalog.mjs`, the manifest type in
`climb-catalog.ts` and `namedCatalog.ts`. Heights are null for now.

- Encoding and decoding again gives the same climbs; points move less than 1 m.
- 2,178 climbs, under 300 KB gzip without heights. Building twice gives the same names.
- 'Rosier-north' style names split into name and side: a trailing `-north`, `-zuid-west` and so on becomes "north side",
  "south-west side" (Dutch words translated), only when the climb has no side yet. The source files keep their names.
- An old manifest without `map` gives an error, not an exception.

**1.3 The ground (M).** `scripts/build-climb-ground.mjs` (run by hand), `data/ground.json`, credits. No climb of the
catalog, including the Canary Islands, lies in open sea at the Europe view.

**1.4 Heights (M).** `scripts/sample-climb-heights.mjs` (run by hand), committed result `data/climb-heights.json`.

- Port `heights` and the smoothing from `data.build.mjs`. A point every 25 m, between 2 and 100 per climb, several short
  climbs in one request. That is 1,958 climbs in about **1,834 requests**. The public service allows 100 points per
  request, one request per second and 1,000 a day, so this takes **two days**. Cache every answer and make the script
  resumable. Send only catalog roads, never a ridden track.
- With a published gain: scale to it, but store null if the sampled gain is more than 10% off. Without one: store the
  heights and mark the gain as sampled. Under 1 km without published gain: skip (D8).
- Print how many were stored, skipped and refused, and put those numbers in the commit message. Add Copernicus EU-DEM
  to `data/climbs/NOTICE`.
- The page works without this file, so do not wait for it: start the script, and continue with phase 2.

### Phase 2: one list of climbs

**2.1 The join (M).** `domain/terrain/atlas.ts` with test. Cover all eight rules of 5.2, among them: ridden and in the
catalog gives one climb; a short catalog climb with attempts but no detected climb counts as ridden; two catalog climbs
inside one detected climb; a late join; an athlete name; a climb outside every area; no gain.
Existing tests of `climbs.ts` pass unchanged after the helpers move.

**2.2 Heights of your climbs (M).** `rows.ts`, `AnalyzeTrackTerrain.ts`, `FillClimbHeights.ts` and tests. Check whether the
backup validates climb rows, and that an older backup still restores. Test: a row keeps its ID, group and name; a second
run reads no track; nothing runs while a ride is active.

**2.3 The queries (M).** `atlas.worker.ts` and its adapter with an in-memory fake, `climb-atlas.ts` with test, `module.ts`,
`composition.ts`. Without catalog your own climbs still come, with `catalogError`. A failing store is an error, not an
empty list. Dates come from `TrackStartReader`, not from whole tracks.

Verified when: `CTX=analysis npm run test:unit:ctx` and `npm run test:agentic` pass.

### Phase 3: the map

**3.1 Look and frame (S).** Tokens, dark set, font, bleed. Extend `color-schemes.test.ts` with the pairs of 6.6.
`vite.config.ts` has a code owner; say so in the PR.

**3.2 Pure drawing rules (M).** `ui/climbs/map/view.ts` (projection, `fit`, zoom around a point, flight), `marks.ts` (dots and
specks, which roads, hits, name places) and `ground.ts`, with tests in Node. No canvas in these files.

- At the Europe view only ridden climbs get a full dot. Ridden climbs never become specks.
- `hit` finds a speck, a road and a dot, nearest first.

**3.3 The canvas (M).** `ui/climbs/map/ClimbsCanvas.svelte`: both layers, tiles, pan, pinch, wheel, keys (arrows 60 px, plus,
minus), scheme change, resize, reduced motion (no flight). Compare with `whole-catalog.webp`.

### Phase 4: the page

**4.1 Map, places and list (M).** `ui/climbs/map/ClimbsMapPage.svelte`, `PlaceBar.svelte`, `ClimbPanel.svelte`,
`ClimbRow.svelte`, `Hill.svelte`, `RoadShape.svelte`, `src/routes/climbs/+page.svelte`, `e2e/climbs.spec.ts`.
The list is the accessible form of the map; every climb in view can be reached by Tab.

**4.2 One climb (M).** `ClimbSheet.svelte`, `HillSlider.svelte`. Test: Back closes the sheet and leaves the map where it was;
focus returns to the row; naming updates map and list; Escape works.

**4.3 Search (S).** `AllClimbs.svelte`. Test: "ventoux" gives both sides; "sa calobra" finds `coll-dels-reis:from-sa-calobra`;
"bedoin" finds "Bédoin".

**4.4 States (S).** Every row of the table in 6.3, no rides, few rides, tiles off, tiles failing, offline.

Verified when: `npx playwright test e2e/climbs.spec.ts` passes, and you have compared screenshots with those of
`shots.mjs` on all three screens, in one light and one dark scheme.

### Phase 5: one page instead of two

- Redirect `/named-climbs` to `/climbs`, as `src/routes/progress/+page.ts` does. Keep `/named-climbs/[id]`; its links
  back go to `/climbs`.
- Delete `ClimbsPage.svelte`, `ClimbsMap.svelte`, `ClimbsTable.svelte`, `map-nodes.ts`, `climb-filters.ts` and their tests.
  First check with `grep` that nothing else uses them. Then remove queries and exports without users.
- Keep `palette.ts`, the detail pages, the CSV export in Settings and Leaflet (the climb detail map uses it).

### Phase 6: write it down

- `docs/DESIGN.md`: a section "Map and list: the climbs page", like "Map and sheet", with where it differs from the seven
  rules. Update the table row for `/climbs`.
- `CONTEXT.md` and `REFERENCE.md` of analysis: the `/climbs` bullets, `getClimbAtlas`, the new files, `heights`.
- Attribution in the "All climbs" sheet: "Climb data © OpenStreetMap contributors (ODbL); CycleTrip, CC BY 4.0. Heights:
  Copernicus EU-DEM."
- Raise the analysis line floor in `tests/coverage.json` if coverage rose. Never lower it.

### Phase 7: Want to ride

The page is complete without this. It needs a coordinated PR (AGENTS.md rule 4).

- Store `analysis.wishes`, rows `{ id: <catalog climb ID>, savedAt }`. Next free `analysis-NNN.ts`, `additive = true`. The
  highest database version is 31; `proposals/library-time-and-legs` also claims 32, so take the next free one.
- Add it to backup, restore and erase, as step 7.1 of that plan describes.
- A toggle with `aria-pressed` in the sheet of a catalog climb you haven't ridden: "Want to ride", then "On your list".
  Wishes come first under `To ride`. A failed write says so and does not look saved.

### Before handing over

1. `npm run check:prepush`.
2. In the production build, with the CPU slowed down 6 times, at 390 × 844 and 1360 × 850: open the page, pan for five
   seconds, zoom from Limburg to Europe and back, visit three places. Report the longest task of each. Over 50 ms is a
   defect for everything after opening.
3. Try it on a real phone if there is one, and say so if there wasn't.

## 9. Existing tests that change

| Test                                           | Change                                                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `e2e/climbs.spec.ts`, overview and detail      | Rewrite the overview for the new page. Keep the detail half; reach it through "All numbers".                                                            |
| same, "stay under the 200 KB gzip slice check" | Keep it for code. Count `/climbs/*.json.gz` separately, limit 750 KB.                                                                                   |
| `e2e/named-climbs.spec.ts`, unridden states    | Search "Muur" on `/climbs`, then open the detail page.                                                                                                  |
| same, "names a local climb"                    | Name it in the sheet. One row for two rides if they form one group. The test's two rides now give two rows; find out why before you change that number. |
| `e2e/analysis.spec.ts`, two climb tests        | Read count and best time from the row and sheet. The CSV half stays.                                                                                    |
| `e2e-pwa/shell.spec.ts`, cached addresses      | Allow `climbs/(map\|ground)-[0-9a-f]{8}\.json\.gz`.                                                                                                     |
| same, "named-climb packs stay available"       | Open `/climbs` online, then offline.                                                                                                                    |

The seeded ride of these tests lies at latitude 0, longitude 0: outside every area and far from the catalog. The page
then has no area to open on (6.2).

## 10. Traps

- `base.css` styles every `button`, `h1`, `h2`, `p` and `input`. Reset them inside the page.
- No literal colors in `.svelte` or `.ts` files; `color-tokens.test.ts` fails on them. A canvas reads tokens with
  `cssColors`, and stamped dots must be made again after a scheme change.
- UI imports application only, so `areas` and the formats reach the page through the DTO. `boundaries.test.ts` checks it.
- `static/climbs/` is generated: `npm run climbs:index` after each change to a format or the data.
- Keep the climbs data out of precaching, except the manifest: the first visit to the page caches it. Remove older
  `map-*` and `ground-*` files from the cache when a new one is stored, but do it in the page:
  `src/service-worker.ts` has a code owner.
- Do not bump `NAMED_CLIMB_CATALOG_VERSION`: it would match every ride again, and the matching does not change.
- Do not log or send ridden tracks. Tests use public roads only.
- `touch-action: none` belongs on the map and the panel header, not on the list.
- Ports 5173 and 4173 may be taken by another session. Use another port; never stop someone else's server.

## 11. Not in this plan

- "Today, about" (D10). Best times mix rides and runs, as they do today.
- Planning a ride to a climb, sharing, other people's times.
- Adding climbs or correcting names in the catalog. Four climbs near Nijmegen share nearly the same start and top; leave them.

## 12. Progress

| Phase                | Status         | Commit |
| -------------------- | -------------- | ------ |
| 1 Data files         | 984 heights    |        |
| 2 One list of climbs | built, not 2.2 |        |
| 3 The map            | built          |        |
| 4 The page           | built          |        |
| 5 One page, not two  | built          |        |
| 6 Write it down      | done           |        |
| 7 Want to ride       | built          |        |

Update this table and the Status line at the top with every phase.

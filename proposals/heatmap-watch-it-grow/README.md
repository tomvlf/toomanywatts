# Build "Watch it grow": the heatmap page

Status: **built**, all five phases, on 2026-12-25. Section 11 says what was built differently and what was measured.
Contexts: `analysis` (almost everything), `persistence` (one new store), `app-shell` (the tile switch, reused).
Branch for the build: `analysis/heatmap-watch-it-grow`.

`/heatmap` becomes a full-screen map of your roads with a timeline under it. Press play, or slide, and the map grows
month by month; new roads light up. Under the lines lies OpenStreetMap when the athlete turned it on, and otherwise a
plain drawn land that looks like a map and claims nothing.

![Phone: OpenStreetMap, tiles off, tiles failed, zoomed in](phone.webp)
![Desktop: OpenStreetMap above, tiles off below](desktop.webp)

**Source of truth, in this order**

1. The prototype: `docs/prototypes/heatmap/3-watch-it-grow.html`, with `ground.js` for the backgrounds.
   `?map=osm`, `?map=off` and `?map=failed` show the three grounds, `?state=few` and `?state=new` a new rider.
   For `?map=osm` serve the folder over http: OpenStreetMap refuses requests without a Referer.
2. This plan, for what the prototype cannot answer. Section 7 lists where the app differs on purpose.
3. `docs/DESIGN.md` and `AGENTS.md`. AGENTS.md always wins.

## 1. It is done when

1. At 6 times slower CPU the lines are visible within **0.65 s** for three years of rides and **0.75 s** for nine.
   Today that is 0.89 s and 0.95 s (section 3).
2. Opening never waits for tiles, for the street detail, or for a refresh that is running.
3. With OpenStreetMap on, darkened tiles fill the map, and "© OpenStreetMap contributors" is visible and links to the
   copyright page.
4. With it off, nothing is requested. When tiles fail or the device is offline, the drawn land shows in their place and
   the page says "Tiles unavailable".
5. The page opens on the area where the athlete rides most, not on everything ever ridden.
6. Sliding to any month shows the map of that month within 100 ms at 6 times slower CPU.
7. No main-thread task that this page causes is longer than 50 ms. Compare with the app's start on an empty `/heatmap`.
8. Everything works by keyboard and with reduced motion, and nothing scrolls sideways at 360 px.

## 2. Before you start

- `npm run route -- "heatmap watch it grow"`, then `src/lib/contexts/analysis/CONTEXT.md` and "The look" in `docs/DESIGN.md`.
- Own worktree: `../tmw-heatmap-grow`, on that branch; it holds this plan and the prototype.
- Phase 1 adds a migration under `persistence/migrations`. AGENTS.md asks for a coordinated PR.
- Check whether `proposals/climbs-map-and-list` is being built. It also needs a canvas map with pan and zoom: share
  `ui/map/viewport.ts` (section 5.3) instead of writing it twice.
- Do not push, and do not merge to `main`, unless the owner asks.

## 3. Facts about today

Measured on 2026-12-24 with an invented rider on real roads, 390 x 844 at density 2, headless Chromium. "6x" is a CPU
slowed down six times on the main thread; workers are not slowed down. This is not a real phone.

|                                       | 3 years, 356 activities | 9 years, 1,068 activities |
| ------------------------------------- | ----------------------- | ------------------------- |
| Fixes                                 | 1.5 million             | 4.5 million               |
| Index the page reads today            | 8.3 MB                  | 19.2 MB, and capped       |
| Today, lines visible, 6x              | 887 ms                  | 948 ms                    |
| Empty `/heatmap`, 6x (the app itself) | 459 ms                  | 459 ms                    |
| **Overview for this page**            | **0.33 MB**             | **0.96 MB**               |
| Read it, 6x                           | 7 ms                    | 11 ms                     |
| Draw the last month, 6x               | 85 ms                   | 109 ms                    |
| One month further, median / worst, 6x | 10 / 20 ms              | 8 / 21 ms                 |
| Jump from nothing to the end, 6x      | 30 ms                   | 54 ms                     |
| Darken one tile, 6x                   | 4 ms                    | 4 ms                      |
| Draw 32 tiles, 6x                     | 28 ms                   | 28 ms                     |

The new total of about 0.55 to 0.6 s is a sum, not yet measured in the app.

- **New road can be found from raw GPS.** `spike/new-road.mjs` compares each ride with a grid of 24 m cells.
  With 3 to 8 m of GPS error it finds 4 to 7% fewer kilometres than the known answer, partly because two parallel roads
  count as one. Months without new road stay at 0.1 km or less. It took 0.45 s for 1.5 million fixes on a desktop.
- `HeatmapMap.svelte` fits every line ever drawn, so one holiday turns home into a dot.
- `getHeatmapLines` in `composition.ts` waits for `heatmapRefresh.settled()`: right after a ride the page shows nothing
  until the whole index is rebuilt.
- A run in the line index has no activity and no date. `TrackStartReader` gives the start of each track without decoding.
- The activity page already draws tiles on a canvas: `tileCover`, `tileUrl`, `tileStore`, `browserTile` in
  `ui/activity/sheet-tiles.ts`. The setting, disclosure, CSP entry and offline cache of viewed tiles exist too.
- OpenStreetMap's tiles are light. The page is dark, and its palest line would vanish on them.

## 4. Decisions

Settled. If one turns out to be impossible, stop and report it with evidence.

| #   | Decision                                                                                              | Why                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| D1  | OpenStreetMap when the athlete turned it on in Settings. It stays off by default.                     | AGENTS.md rule 3: tile requests are opt-in, because the host sees the area and the IP address.           |
| D2  | No Map button on this page. The switch stays in Settings only.                                        | The owner's answer, section 10.                                                                          |
| D3  | Without tiles: flat land patches in four close tones. No lines, no water, no names.                   | It must look like a map without inventing a road or a river (AGENTS.md rule 4, DESIGN.md "The picture"). |
| D4  | The land lies under the tiles at all times. A tile that is missing or failed simply shows it.         | One rule for off, loading, offline and failed. Good tiles stay when one fails.                           |
| D5  | Each tile is darkened once, when it arrives, and kept that way.                                       | 4 ms per tile in its own task. Darkening the whole view would repeat on every pan.                       |
| D6  | The page opens from a small overview, and reads street detail only when zoomed in past zoom 12.       | This is where the speed comes from.                                                                      |
| D7  | The overview and the detail are made in the background after a ride or import, as the index is now.   | The page only reads.                                                                                     |
| D8  | The page shows the stored overview at once, also during a refresh, and updates on `HeatmapRefreshed`. | Opening right after a ride must be fast too.                                                             |
| D9  | Own canvases, no Leaflet, on this page.                                                               | Full control over the first frame, as on the activity page and in the climbs plan.                       |
| D10 | It opens on the last month, complete, and nothing plays by itself.                                    | DESIGN.md "Movement". The picture is there at once.                                                      |
| D11 | A month is the athlete's local month (`localDay`).                                                    | The same day as on Activities.                                                                           |
| D12 | A track without a start time is drawn only in the last month and counts in no bar.                    | It has no place on a timeline. Inventing one is not allowed.                                             |
| D13 | No marker for home.                                                                                   | The app does not know where home is, and a screenshot should not point at it.                            |
| D14 | The picture has the same colors in every scheme; sheets follow the scheme.                            | DESIGN.md "Color".                                                                                       |
| D15 | System font, not the prototype's Sora.                                                                | The owner asked the same for Home.                                                                       |

## 5. How it works

### 5.1 The data

One new store, `analysis.heatmapMaps` (key `id`), in `localOnlyStores`, never in a backup, cleared by erase and by
Settings, Recalculate. Migration `analysis-015.ts`, `additive = true`, the next free version (32 today). Two kinds of row:

```ts
/** domain/terrain/heatmap-overview.ts. id: `overview:v1:<sport>:<inputHash>` */
export type HeatmapOverview = Readonly<{
	sport: SportId;
	/** Year * 12 + month (0..11) of the first bar; null without any dated track. */
	firstMonth: number | null;
	months: number;
	/** x,y pairs of every run, in 2^-30 of the world square. 1 px tolerance at zoom 12. */
	coords: Int32Array;
	/** First point of each run. Runs are in month order, undated ones last. */
	starts: Uint32Array;
	/** 1 where the run was new road when it was ridden. */
	fresh: Uint8Array;
	/** For each month, the number of runs up to and including it. */
	ends: Uint32Array;
	/** Kilometres of new road per month. */
	gainKm: Float32Array;
	/** Kilometres that only undated tracks cover, and how many tracks that are. */
	undated: Readonly<{ km: number; tracks: number }>;
	/** Where the athlete rides most, and everything. World square. */
	home: Box;
	all: Box;
	capped: boolean;
}>;

/** id: `detail:v1:<sport>:<inputHash>:<band>:<x>:<y>`, one row per zoom-10 tile and band. Phase 4. */
export type HeatmapDetail = Pick<HeatmapOverview, 'coords' | 'starts' | 'fresh' | 'ends'>;
```

- Phase 4 built the detail rows differently: see "Phase 4, as built" in section 11.
- The hash covers track ID, fix count and start time, so a corrected date rebuilds.
- `replace(sport, rows)` writes the new rows and deletes that sport's old ones in one transaction. A page that then finds
  its detail gone reads the overview again.
- **New road** (`domain/terrain/new-road.ts`, port of `spike/new-road.mjs`): tracks in date order; the grid is zoom 20,
  a bit per cell, kept as 512 bytes per zoom-14 tile. A fix is new when no earlier activity came within one cell. Stretches
  under 60 m take the label of the stretch before. Out and back in one ride counts once. A cell is 24 m at 51 degrees
  north and 38 m at the equator; say so in REFERENCE.md.
- A line is cut where new changes to known, then simplified with `simplifyIndices`.
- **Home**: put the start of every activity in zoom-9 tiles, take the block of three by three with the most, and fit the
  fixes of those activities between the 2nd and 98th percentile. A tie goes to the most recent.
- The existing build worker does all of this in the same pass over the tracks and transfers the buffers. `lines-add` gets
  the month of each track. Expect about 2.5 times today's build time until phase 4 removes the old index.
- `RefreshHeatmaps`, and the check at startup that now asks `heatmapLines.hasAny()`, must look at the new store. Otherwise
  an athlete who updates the app never gets an overview.

### 5.2 Reading

`getHeatmapOverview(sport): Promise<Result<HeatmapOverview | null>>` returns the newest stored row at once. Only when
there is none does it wait for the running refresh, or build. `null` means no tracks.

### 5.3 Drawing

Three layers: **ground** (land, tiles) on the main thread, **lines** from a worker, and the words and controls in HTML.

- **View**: `ui/map/viewport.ts`, pure: centre, scale, fit, pan, zoom at a point, clamp. One finger pans, two pinch, the wheel
  zooms, arrow keys pan, `+` and `-` zoom.
- **While moving**, shift both canvases with a CSS transform. Redraw 120 ms after the last movement, and at least every
  400 ms in a long pan. Only a view at rest requests tiles.
- **Lines**: `heatmap-grow.worker.ts` keeps the overview, a count per pixel, and the last month in which a pixel was new.
  One month further adds only that month's runs. One month back, or a new view, starts from zero. It answers with an
  `ImageBitmap` that the page puts up through a `bitmaprenderer` context, so the main thread copies nothing. Requests carry a
  number, and the page drops answers that are no longer wanted.
- Widths and colors as in the prototype: 1 to 3 px by how often a road was ridden, new road wider and in teal.
- **Land**: `ui/heatmap/land.ts` holds about 120 polygons for one seamless square, made once by a script from the cells in
  the prototype's `ground.js` and committed. Do not compute it per pixel on the phone. The square sticks to the map and doubles
  or halves with the zoom, so a patch is always about 30 to 90 px.
- **Tiles**: `tileCover` and `tileStore` as they are, moved to `ui/map/`. The loader wraps `browserTile`:

```ts
/** A tile in night colors: made once when it arrives, then only drawn. */
const night =
	(load: LoadTile, tones: NightTones): LoadTile =>
	async (url, signal) =>
		darken(await load(url, signal), tones);
```

`darken` draws the tile on a 256 px canvas and fills it five times: `difference` white, `saturation` gray, `color-dodge`,
`multiply`, `screen`. The three tones are in section 6.3. It needs readable tiles, and `browserTile` already asks with CORS.

### 5.4 The order on opening

1. Frame, controls and land. Nothing shifts later.
2. Overview from IndexedDB, lines of the last month, title and bars. **This is the moment that is measured.**
3. Tiles of the view at rest, if on. They appear one by one under the lines.
4. Street detail, only when zoomed in.

## 6. The screen

### 6.1 Frame

- Full bleed: `setBleed(true)` in the route and off on leaving. Layout and sizes from the prototype's `<style>`.
- Top left the sport ("All sports"). Top right: plus, minus. After moving the map also a round "Back" button to the
  opening view.
- Words: the month as the title, "1,100 km of roads", "7 km new" or "Nothing new". The `h1` is "Heatmap", visually
  hidden; the month is an `h2`.
- Bottom strip on solid dark, so lines never run through the bars. The credit stands just above it on the right.
- `HeatmapRefreshed` replaces the data and keeps the view. Someone on the last month stays on the last month.

### 6.2 Controls

| Control   | What it does                                                                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Play      | From the first month, or from the chosen one if it is not the last. 260 ms per month, shorter with more than 38 months so it never takes over 10 s, at least 80 ms. Turns into Pause. |
| Timeline  | An `<input type="range">` over the bars. Speaks "March 2025, 812 km of roads, 40 km new". At least this whole year, so a new rider does not get one giant bar.                        |
| Sport     | Sheet: all sports, then each sport with tracks. Below it "Where I ride most" and "Everywhere", which move the map. "No date: 3 activities" if there are any.                          |
| The words | Open a sheet with a table: month, new km, total km. This is the table that DESIGN.md rule 6 asks for.                                                                                 |

A tab in the background stops playing. With more than 60 months, a bar is a quarter year; the slider keeps its months.

### 6.3 Colors

New tokens `--heatmap-…` in `base.css`, once, not in `schemes.css`. Every pair goes into `color-schemes.test.ts`.

| Token                         | Value                                   | For                                                      |
| ----------------------------- | --------------------------------------- | -------------------------------------------------------- |
| `land-1` to `land-4`          | `#241636` `#2a1b3f` `#302047` `#35264c` | Drawn land                                               |
| `heat-1` to `heat-4`          | `#c8709c` `#dc7a70` `#ffb45e` `#fff0c4` | Ridden once to ridden often. At least 4.1:1 on land      |
| `new`                         | `#7df0dc`                               | New road, "7 km new", the chosen bar                     |
| `ink`, `year`                 | `#fff4e0`, `#d3c7df`                    | Words, year numbers                                      |
| `strip`                       | `#1b0f2a`                               | Bottom strip, credit                                     |
| `tool`                        | `#3b2852`                               | Buttons on the map                                       |
| `play`, `later`               | `#ffcf7a`, `#7a6396`                    | Play and past months; months still to come (3.5:1)       |
| `night-ground`, `night-names` | `#20122f`, `#c3aede`                    | A white tile pixel, a black one. See section 11, phase 3 |

On a darkened town the palest line reaches only **2.8:1**. Make `night-2` a little darker until it is 3:1 and the names on the
tiles still read. Look at a city, a forest and a coast, not only at Flanders.

### 6.4 When something is missing

| Situation                     | On the page                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------- |
| No tracks                     | The land, "Every ride lights up a road", button "Import rides" to `/settings#import`              |
| First build after an update   | The land, "Preparing your map…" as a `role="status"`                                              |
| The overview cannot be read   | The land and one `role="alert"` with cause and next step. Never "no rides"                        |
| Tiles off                     | The land. No credit, no message                                                                   |
| Tiles fail, or offline        | Tiles that were viewed before, land elsewhere, the credit with "Tiles unavailable"                |
| Overview complete, but capped | "Too many points, the oldest rides may be missing" in the sport sheet, worded after the real rule |
| Worker cannot start           | `role="alert"`; the words and the bars still work                                                 |

## 7. Allowed differences from the prototype

1. No search and no "tap a place". The app has no place names, and with tiles on the map shows them itself.
2. No names on the drawn land.
3. The year filter is gone: the timeline does that.
4. No home marker (D13), system font (D15), the app's own navigation.
5. New: the Back button, the table.

## 8. Phases

One commit per phase. Per step only the impacted tests (`npx vitest related … --run` and the specs named here).

### Phase 1: the overview

`new-road.ts`, `heatmap-overview.ts`, home area, worker, store, migration, refresh, reading without waiting.
Tests: every rule of 5.1 with small hand-made tracks: same road twice, 10 m beside it, a crossing, out and back, two sports,
no date, 31 December at 23:30 local time, a gap in the GPS. Then the prototype rider of `spike/truth.mjs` as a fixture-free
test with a margin of 10%. Memory fakes for the new port. `db.test.ts` checks the store list.
Done when an existing profile gets its overview after an update, without the athlete doing anything.

### Phase 2: the page on drawn land

Viewport, worker drawing, land, timeline, play, sheets, all of 6.4 except tiles. The maximum zoom is 14 until phase 4:
the overview is up to 24 m off, which shows closer in.
Done when points 1, 2, 5, 6, 7 and 8 of section 1 hold. Measure as in section 3 and write the numbers in section 11.

### Phase 3: OpenStreetMap

Move `sheet-tiles.ts` to `ui/map/` (the activity page keeps working), add `night` and the credit.
E2e with a mocked tile host, as in `e2e/app-shell.spec.ts`: off requests nothing; on requests only tile addresses, and only
after the lines are drawn; failing tiles show the text and keep the lines; turning it off in Settings stops requests; playing
requests nothing.
Done when points 3 and 4 hold, and `e2e/activity-detail.spec.ts` still passes.

### Phase 4: street detail

Detail rows for zoom 13 to 14 and 15 and up, in pieces of one zoom-10 tile. Read only the pieces in view, one at a time, and
show the overview until they are there. Maximum zoom 18. Keep the point budget per band, spend it on the newest rides first,
and say it when it runs out.
Then stop building the old index and clear `analysis.heatmapLines`: up to 19 MB for all sports, plus the same again
spread over the separate sports. The empty store stays until a later migration removes it.
Done when no read takes over 50 ms at 6x with nine years of rides.

### Phase 5: clean up and write it down

Delete `HeatmapMap.svelte`, `route-lines-layer.ts`, the old tile worker and what only they use, and the tokens
`--color-route-heat-*` if nothing else needs them. Leaflet stays for the other maps. Update `CONTEXT.md` and `REFERENCE.md` of
`analysis`, the context table and "The look" in `docs/DESIGN.md`, and raise the coverage floors where they rose.
Photograph 390 x 844, 360 x 640 and 1392 x 850 with tiles on, off and failed, with full, little and no data.
Then `npm run check`, and before a push `npm run check:prepush`.

**Existing tests that must be rewritten, not removed**

- `e2e/analysis.spec.ts`: "the heatmap draws two scripted tracks as lines…" and the `/heatmap` lines in the Athlete test. They
  look for `.map`, a `Sport` select, "No tracks yet." and "Fewer activities".
- `e2e-pwa/shell.spec.ts`: "the heatmap keeps serving its cached route lines offline".
- `heatmap-lines*.test.ts`, `heatmap-tiles*.test.ts`, `route-lines-layer.test.ts`, `RefreshHeatmaps.test.ts`, `GetHeatmapLines.test.ts`.

## 9. Traps

- The tracks in these e2e tests are seeded as old rows without a start time: they are undated (D12). Keep one test like
  that, and seed `startedAt` in the others.
- An empty first visit stores an empty row. A later row for the same sport must replace it, or the page keeps finding the
  empty one.
- With tiles on, the page now asks for tiles of the athlete's home area as soon as it opens; today it starts zoomed out. The
  existing disclosure covers it ("it sees the map area"). Do not make tiles the default.
- Never fetch tiles ahead for playing or for an area nearby: the tile policy forbids bulk downloads. At most 1,000 viewed tiles stay on the
  device.
- `color-dodge` and `saturation` cost little per tile, but not per frame. Darken in the loader, nowhere else.
- No literal colors in `.svelte` or `.ts` files. Canvas and worker get them through `cssColors`.
- UI may not import `domain`; pass types and helpers through `application/dto.ts`. Workers import only domain, the shared
  kernel and formats.
- A `$state` proxy cannot go to a worker: use `$state.raw` for the overview.
- Ports 5173 and 4173 may belong to another session. Use another port; never stop someone else's server.

## 10. Answered by the owner

On 2026-12-24:

1. **A Map button on the page**: no. OpenStreetMap is turned on in Settings only (D2).
2. **No place names without OpenStreetMap**: fine. The climbs plan makes a file with coast, rivers and towns
   (`ground-*.json.gz`, Europe only). Once that exists, this page could draw it on the land.

## 11. Progress

| Phase           | Status | Commit      | Measured  |
| --------------- | ------ | ----------- | --------- |
| 1 The overview  | done   | this branch | see below |
| 2 The page      | done   | this branch | see below |
| 3 OpenStreetMap | done   | this branch | see below |
| 4 Street detail | done   | this branch | see below |
| 5 Clean up      | done   | this branch | see below |

**Phase 1, as built.** Different from section 5.1, on purpose:

- The overview is its own build in the same worker file, not one pass with the line index: an app update must make
  overviews for a history whose index is current, and the index goes away in phase 4.
- Each leg is walked in pieces of at most one cell. The spike looked only at the fixes, so a device that writes one every
  100 m would have left holes. A gap of 1 km without a fix ends the line.
- `fresh` and `ends` as planned; `builtAt` and `id` are on the stored row. An empty history gives an overview with
  `all: null` instead of `null`.
- A start before 1990 (a reset clock) or more than a day ahead counts as undated. The hash holds the month, not the start.
- The point budget is 1,000,000 and drops the newest lines when it runs out. Nine years use 114,000.

Measured with the prototype's rider on a desktop, without slowing down: 0.33 MB and 0.6 to 0.9 s for three years, 0.95 MB
and about 3.3 s for nine, 4.6 to 7.1% under the known kilometres, 8.3% with a fix every 70 m. In a real browser a profile
of the previous version with 356 activities had its three overviews 6.5 s after the first start, on any page, with no
main-thread task over 50 ms from this work.

**Phase 2, as built.** Different from sections 5.3 and 6, on purpose:

- The map ends above the timeline instead of running under it, so no line is drawn that nobody sees.
- While the map moves, the next picture is asked for as soon as the worker is free, at least 60 ms apart, instead of on a
  fixed clock: a slow phone draws fewer pictures but does not lag.
- The land is made at runtime by cutting 256 cells, which takes about a millisecond, so there is no committed polygon list
  and no script. It is drawn once per map size, one square larger than the map, and then only moved by CSS. Redrawing it on
  every frame cost up to 70 ms per frame at 6x.
- The page starts the drawing worker before it reads the overview, and keeps that one worker for every sport.
- The hand works on the bars themselves; the range input under them has the keyboard and the spoken value.
- The month is the visible title. "Nothing new" keeps the colour of the words; only new road is teal.
- Restoring a backup or snapshot now drops the old heatmaps and refreshes. On the way a bug surfaced that made it impossible
  to restore any backup with a GPS ride: the check of `analysis.jobs` did not know the `named` jobs. Fixed, with a test
  that covers every kind.

Measured in turns with the old page and an empty one, 390 x 844 at density 2, headless Chromium on a desktop, main thread 6
times slower, seven visits each, median. Not a real phone.

|                                            | 3 years      | 9 years    |
| ------------------------------------------ | ------------ | ---------- |
| Lines visible                              | **569 ms**   | **662 ms** |
| The old page, its first tile               | 646 ms       | 850 ms     |
| Empty `/heatmap`                           | 451 ms       | 492 ms     |
| Another month chosen until it shows, worst | 71 ms        | 81 ms      |
| Tasks over 50 ms beyond those of app start | none         | none       |
| First build after an update, not slowed    | not measured | 2.0 s      |

Playing three years takes 9.4 s. With other work running on the machine every number rises, the old page's too.

**Phase 3, as built.** Different from section 5.3 and 6.3, on purpose:

- The five canvas fills came down to one straight line over a tile's brightness, so `ui/map/night.ts` looks each pixel up in
  256 steps between two tokens. The line now bends: everything lighter than a motorway stays in the first quarter, and
  names and borders get the rest. The palest ride is at least 3:1 on land, towns, woods, sea and motorways, checked in
  `color-schemes.test.ts`; the prototype had 2.5:1 on woods and 1.9:1 on motorways.
- Tiles lie on their own canvas of whole tiles at their own size (`ui/map/tile-ground.ts`). A new tile is copied in without
  scaling, and moving or zooming only moves the canvas by CSS.
- `sheet-tiles.ts` is now `ui/map/tiles.ts`, shared with the activity page. It kept every tile it ever loaded in memory;
  now it keeps those in view and the last 64.
- The first tiles wait until the roads are on screen, later ones until the map stood still for 150 ms. Without rides nothing
  is asked for. Failed tiles are asked for again when the connection is back.

Tiles on and off in turns, same setup as above, tiles answered from disk, so without the time of a real network:

|                                        | 3 years          | 9 years                                                 |
| -------------------------------------- | ---------------- | ------------------------------------------------------- |
| Lines visible, tiles off / on          | 602 / **607 ms** | 691 / **699 ms**                                        |
| One tile darkened, median / worst      | 3.7 / 7.4 ms     | 4.0 / 9.1 ms                                            |
| Tasks over 50 ms after the lines       | none             | none                                                    |
| Tasks over 50 ms, dragging and zooming | none             | none (one of 52 ms in an earlier run on a busy machine) |

**Phase 4, as built.** Zooming goes to 18 instead of 14, and from zoom 12.5 the roads are drawn from street detail.
Different from section 5.1, on purpose:

- **One accuracy instead of two bands**: 1 px at zoom 16, about 1.5 m. GPS knows no better, and one set is smaller than
  two. Pieces are zoom-11 tiles, about 12 km wide, with 16-bit coordinates inside the piece.
- `HeatmapDetail` is `{ piece, coords, starts, fresh, ends }`, `ends` per month as in the overview. The overview lists
  which pieces exist, so the page never asks for one that does not. The version went to 2, so an update rebuilds.
- An overview and its pieces are saved in one transaction, and a piece is found by its overview's id. When a refresh
  replaced the overview meanwhile, the read gives null and the coarser lines stay until the page rereads.
- The page reads the pieces in view plus a margin, one at a time, nearest to the middle first, each once. Until a piece
  is there, and when it cannot be read, that part shows the overview's line. A failed read says "Streets show less exactly".
- The budget is 4,000,000 points for each sport. After that, later rides are stored with the overview's coarser line, so a
  road is never missing. Nine years take 0.76 million. The plan wanted the newest rides first, but new road is decided from
  the oldest on, and the budget is five times what nine years need.
- A road is drawn 6 m wide and never under 1.4 px, so close in it looks like a street instead of a bundle of threads.
- The line index is no longer built, and its store is emptied at the first start.
- At startup a refresh is asked for until one has finished completely (`heatmapsPrepared`). "Is anything stored" was not
  enough: opening the page right after an update made only the all-sports map, and the separate sports stayed away.

Measured with the setup above, 6 times slower CPU, unless it says desktop:

|                                                   | 3 years      | 9 years                                         |
| ------------------------------------------------- | ------------ | ----------------------------------------------- |
| Lines visible on opening, tiles off / on          | 567 / 591 ms | 634 / 659 ms                                    |
| Reading one piece, of which on the main thread    | not measured | 8 to 10 ms, 3 to 6 ms                           |
| One picture at street level, worst                | not measured | 41 ms, in the worker                            |
| One month further / back, zoomed in, desktop size | not measured | 22 / 64 ms at most                              |
| Tasks over 50 ms: zooming, dragging, months       | none         | none                                            |
| All maps ready after an update, desktop           | 1.6 s        | 4.2 s                                           |
| Stored, all sports and the separate ones          | 3.0 MB       | 8.8 MB (the old index: 19 MB and as much again) |

Not tried on a real phone.

**Phase 5, as built.** The old line index, its tile worker, `HeatmapMap.svelte`, the heat cells before that and the tokens
`--color-route-heat-*` are gone.

- What the new page and the activity map still need moved: the projection and the simplifier to
  `domain/terrain/mercator.ts`, which sports have a heatmap to `domain/terrain/heatmap.ts`. The build worker is now
  `heatmap-overview.codec.worker.ts`.
- The stores `analysis.heatmap` and `analysis.heatmapLines` still exist, empty. Removing a store takes a migration, and
  `analysis.heatmap` is part of the backup format. Until then `oldHeatmaps` empties both at the start and on recalculating.
- **Recalculating the heatmap in Settings now rebuilds every sport at once, in the background.** It used to wait for the
  next visit, which made only the map it opened with, so the other sports were missing from the list until a restart.

![Phone: three years with OpenStreetMap and without, a few rides with tiles failed, no rides](built-phone.webp)

![Desktop: three years with OpenStreetMap](built-desktop.webp)

Photographed at 390 x 844, 360 x 640 and 1392 x 850 with tiles on, off and failed, with three years, three months and no
rides: nothing scrolls sideways. The rider and the rides are invented. Not tried on a real phone.

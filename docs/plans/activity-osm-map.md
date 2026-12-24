# Plan: real map on the activity page when OpenStreetMap is on

Working note for the agent that implements this. Do not commit this file.

## Goal

`/activity/[id]` draws the route on contour land made from the ride's own altitudes. When the user has
turned on "OpenStreetMap tiles" in Settings, the same page must draw the route on the real
OpenStreetMap map. With the setting off (the default) nothing changes and nothing is requested.

This is also a regression fix. Before commit `9760cf5` the page showed a Leaflet map that respected the
setting; the "Map and sheet" redesign dropped it. `/tracks/[id]`, `/climbs`, `/climbs/[id]`, `/heatmap`
and `/player` still respect it.

## Done when

1. Setting on: tiles fill the map area under the route, on laptop and phone, for every sport.
2. The route lies exactly on the tiles (unit test: under 0.01 px against the slippy-map formula).
3. Setting off, or unreadable: today's picture, zero requests to `tile.openstreetmap.org`.
4. "© OpenStreetMap contributors" is visible and links to the copyright page whenever tiles are on.
5. Tiles that cannot load: the contour land shows in their place and the page says "Tiles unavailable".
6. A map viewed online shows again offline, from the existing tile cache.
7. Sliding along the chart or route does not redraw the map and requests nothing.
8. Everything else on the page looks and works as it does now.

## Before you start

- Read `AGENTS.md`, `src/lib/contexts/analysis/CONTEXT.md`, the "Map and sheet" section of
  `docs/DESIGN.md`, and the Basemap paragraph of `src/lib/contexts/app-shell/CONTEXT.md`.
  `npm run route` names outdoor and app-shell for this task, but the code to change is in analysis.
- Work in your own worktree, never in the main checkout:
  `git worktree add ../tmw-activity-osm-map -b analysis/activity-osm-map main`, then `npm install`.
  Check that `main` contains `da9c392`.
- Do not push, and do not merge to `main` unless the user asks.

## How it works today

| Piece                                      | Where                                                                                            |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| The setting                                | `basemapTiles()` in `src/lib/contexts/app-shell/module.ts`: a `TileLayerDto` or null             |
| Tile address, credit, referrer, CORS mode  | `OPENSTREETMAP` in `app-shell/domain/basemap.ts`                                                 |
| How a page passes tiles to an analysis map | `src/routes/climbs/+page.svelte` and `analysis/ui/climbs/ClimbsMap.svelte`                       |
| Tile cache, at most 1,000, for offline use | `src/service-worker.ts`; matches the tile address, so new callers need no change                 |
| CSP                                        | `scripts/finalize.mjs` already allows the tile host; no change                                   |
| Route in plane coordinates                 | `routePlane()` in `analysis/application/queries/route-spans.ts`                                  |
| Plane to screen                            | `Placement` (`scale`, `left`, `top`), `placeClear()`, `toScreen()` in `ui/activity/sheet-map.ts` |
| Map component                              | `ui/activity/RouteMap.svelte`: ground canvas, route canvas, cursor dot                           |
| Data flow                                  | `load-activity.ts` → `ActivityView.svelte` → `MapSheet.svelte` → `RouteMap.svelte`               |

Paths without a prefix are under `src/lib/contexts/` or `src/routes/activity/[id]/`.

## Decisions

1. **The view stays fixed: no pan or zoom.** One finger or the pointer already reads the route on this
   map (`touch-action: none`), and the page must keep the prototype's design. "Open GPS track" at the
   end of the sheet leads to a map that pans and zooms. The user has not confirmed this choice. If they
   want pan and zoom, it is a separate change: a view offset applied to `Placement`, on wheel and two fingers.
2. **Draw the tiles on the ground canvas; do not use Leaflet here.** The placement needs a fractional
   zoom, where Leaflet shows hairline seams between tiles, and it would add a second coordinate system to
   keep in step with the route. On the canvas, route and tiles share one `Placement`.
3. **`routePlane` becomes Web Mercator, also without tiles.** Today it is a flat projection. Fitted to
   the same box, the two differ by 0.3 px for a 60 km loop but 4.5 to 7 px for a 300 km north-south
   ride. One projection keeps land, route and tiles together.
4. **The contour land is the fallback.** It shows when tiles are off or when any tile of the view failed.
   While tiles load, the ground is the plain tint, so the land does not flash first.
5. **A thin wash over the tiles** keeps the route the strongest thing on the map: a little white in light
   schemes, dark in dark schemes. It is one color token, no CSS filter.

## Steps

### 1. Share one projection

File `analysis/application/queries/route-spans.ts`. Reuse `mercator(lat, lng)` from
`domain/terrain/heatmap-lines.ts` (returns x and y from 0 to 1 and limits the latitude).

```ts
/** Where the drawing plane lies on the Web Mercator world square: its centre, and plane units per world. */
export type PlaneFrame = Readonly<{ x: number; y: number; scale: number }>;

/** Null without at least two different positions: there is no route to draw. */
export function planeFrame(positions: TrackOnTimeline['positions']): PlaneFrame | null;

export function routePlane(
	positions: TrackOnTimeline['positions'],
	frame = planeFrame(positions)
): RoutePlane | null;
```

- `planeFrame`: bounds of the known positions in world units; `x`, `y` their middle;
  `scale = LAND_SPAN / longer side`.
- `routePlane`: `[(worldX - frame.x) * frame.scale, (worldY - frame.y) * frame.scale]`, null for a gap.
  World y already grows to the south, so do not negate it.
- `load-activity.ts`: add `frame: PlaneFrame | null` to `ActivityPicture` and to the `nothing` object,
  compute it once and pass it to `routePlane`.

The existing `routePlane` tests must pass unchanged.

### 2. Tile maths and loading

New file `analysis/ui/activity/sheet-tiles.ts`, with no Svelte in it.

```ts
/** One tile; `x` may lie outside the world, and its address wraps around. */
export type MapTile = Readonly<{ z: number; x: number; y: number }>;

export function tileBox(frame: PlaneFrame, { scale, left, top }: Placement, { z, x, y }: MapTile) {
	const world = frame.scale * scale; // the whole world in pixels
	const size = world / 2 ** z;
	return { left: left - frame.x * world + x * size, top: top - frame.y * world + y * size, size };
}

/** The tiles that cover the view, at the zoom whose tiles are drawn closest to their own size. */
export function tileCover(
	frame: PlaneFrame,
	placement: Placement,
	view: Readonly<{ width: number; height: number }>,
	maxZoom: number
): MapTile[];

export function tileUrl(template: string, tile: MapTile): string;
```

- Zoom: `round(log2(world / 256))`, limited to 0..`maxZoom`. Columns and rows follow from the origin
  `left - frame.x * world`, `top - frame.y * world` and the tile size; rows stay within the world.
- Checked sizes: 60 km ride 20 tiles on a 1200×900 stage and 8 on a phone; 300 km ride 35; 4K screen 135.
  Do not request double-density tiles: that is four times the requests, with labels half the size.

```ts
export type LoadTile = (url: string, signal: AbortSignal) => Promise<CanvasImageSource>;

/** The tiles of the current view. `changed` runs whenever there is something new to draw. */
export function tileStore(template: string, load: LoadTile, changed: () => void): {
	show(cover: readonly MapTile[]): void;
	/** Loaded tiles, those of the previous view first. */
	readonly drawable: readonly { tile: MapTile; image: CanvasImageSource }[];
	/** A tile of the current view could not be loaded. */
	readonly failed: boolean;
	close(): void;
};

export const browserTile = (layer: TileLayerDto): LoadTile;
```

- `show` starts only missing tiles, aborts pending ones that left the view, tries failed ones again,
  and is harmless when called twice with the same view.
- Keep the previous view's tiles until every tile of the new view has loaded or failed, then drop them.
  This avoids a blank map when the phone sheet changes height.
- An aborted load is not a failure. After `close()`, nothing calls `changed`.
- `browserTile`: `new Image()`, set `crossOrigin` and `referrerPolicy` from the layer **before** `src`,
  then `await image.decode()` so decoding stays off the main thread. On abort set `src = ''`.
- Import `TileLayerDto` as a type from `$lib/contexts/app-shell/application/dto`, as `ClimbsMap` does.

### 3. Draw them

In `sheet-map.ts`:

- Add `wash: '--color-sheet-tile-wash'` to `MAP_COLORS`.
- Add `drawTiles(ctx, boxes, density, wash)`, where `boxes` pairs each image with its `tileBox`. Round
  each tile's left, top, right and bottom edge to a whole device pixel
  (`Math.round(v * density) / density`) and draw between the rounded edges, so neighbours share an edge
  and no seam shows. Fill each tile with the wash right after drawing it.

Tokens, in **both** places. `cssColors` replaces a missing token with opaque text color, which would hide
the map completely:

- `src/routes/base.css`, sheet block: `--color-sheet-tile-wash: rgb(255 255 255 / 0.2);`
- `src/routes/schemes.css`, dark sheet block: `--color-sheet-tile-wash: rgb(10 16 22 / 0.45);`

These are starting values that nobody has looked at yet. Judge them on pictures (see Verify).

### 4. Wire up `RouteMap.svelte`

New props: `frame: PlaneFrame` and `tiles: TileLayerDto | null`.

- Create the store when `tiles` is set; close it on destroy.
- One effect calls `show(tileCover(...))`: immediately the first time, then 150 ms after the last change
  of `placement`, `width` or `height`. Drawing always uses the current placement, so tiles and route
  move together while a window is being resized.
- `changed` may fire for many tiles in a row: collect it into at most one redraw per animation frame.
- The ground effect: `drawLand(ctx, size, tiles && !failed ? null : land, ...)`, then `drawTiles` when
  tiles are on. `drawLand` with null already paints the plain tint.
- Leave the route canvas, cursor dot, pointer handling and `touch-action` as they are.
- Put `data-tiles={drawn}` on `.map`, the number of loaded tiles in view. Canvas content cannot be
  queried, so the browser tests need it (`ClimbsMap` has `data-markers` for the same reason).

The credit must be a **sibling** of `.map`, not a child: `.map` is `role="img"`, which hides its content
from screen readers.

```svelte
{#if tiles}
	<p class="credit" style:bottom={`${pad.b - 22}px`}>
		<a href={tiles.attributionUrl} target="_blank" rel="external noopener noreferrer">
			{tiles.attribution}
		</a><span role="status">{failed ? ' · Tiles unavailable' : ''}</span>
	</p>
{/if}
```

- `pad.b - 22` puts it 2 px above the phone sheet and 14 px above the laptop chart card (that card's top
  is 194 px from the bottom, `pad.b` is 230). Right edge: 20 px on laptop, 8 px on phone.
- Background `--color-sheet-surface`, text `--color-sheet-ink`, 13 px, at least 24 px tall, rounded.
- Add no other text to the page. The user wants screens without explanations.

Then `MapSheet.svelte` takes `frame` and `tiles` and passes them on, and `ActivityView.svelte` calls
`basemapTiles()` once (import from `$lib/contexts/app-shell/module`, as `/climbs` does) and passes
`picture?.frame ?? null`. Render `RouteMap` only when series, plane and frame exist.

### 5. Update the docs

- `docs/DESIGN.md`, "Map and sheet", the bullet that starts "The land around the route": say that the land
  is the default ground and needs no request; that with OpenStreetMap on, tiles take its place at the
  same fixed view, with the credit above the sheet or chart card; and that the land returns, with
  "Tiles unavailable", where tiles cannot load.
- `src/lib/contexts/analysis/REFERENCE.md`, the activity page bullet: it says "a flat plane" and "no tiles".
- The comments above `routePlane` and at the top of `RouteMap.svelte`.

## Tests

Unit (Vitest, Node, next to the code):

- `route-spans.test.ts`: `planeFrame` is null without two different positions; frame and plane agree.
- `sheet-tiles.test.ts`:
  - Alignment, the most important one: for points of a 300 km north-south route, compute tile and fraction
    with the OpenStreetMap formula, `y = (1 - ln(tan φ + 1 / cos φ) / π) / 2 · 2^z`, written out in the
    test. `tileBox` plus the fraction must equal `toScreen(placement, planePoint)` within 0.01 px.
  - The cover reaches all four edges, keeps the zoom limits, and wraps across 180° in the address.
  - The store with a fake `LoadTile`: no double requests, abort on leaving the view, previous tiles kept
    until the new view settles, failure reported and cleared, silent after `close()`.
  - `browserTile` with a stubbed `Image`: CORS and referrer are set before `src`.
- `sheet-map.test.ts`: `drawTiles` with the `recorder()` double: neighbours share the rounded edge.

Browser (`e2e/activity-detail.spec.ts`):

- Reuse the seed of "a free ride draws its timeline and lists splits": it has samples **and** a track. The
  small GPX in `app-shell.spec.ts` will not do: without sensor samples this page draws no map.
- Never contact the real tile server: intercept `https://tile.openstreetmap.org/**` as
  `e2e/app-shell.spec.ts` does, including its `access-control-allow-origin` header.
- Setting off: no request, no credit. Setting on (Settings, "OpenStreetMap tiles"): `data-tiles` above 0,
  every address matches `/z/x/y.png`, credit link present. Sliding with the arrow keys adds no request.
  Tile host down: "Tiles unavailable" shows and the route still reads. Also at 390×844.

Offline (`e2e-pwa/tiles.spec.ts`):

- The existing test waits until the cache holds at least as many tiles as the track page shows. The GPX it
  imports has no samples, so the activity page it passes through requests no tiles and the count stays
  right. Do not swap that GPX for a ride with samples: the activity page's own tiles would then satisfy
  the count too early. In a new case, wait for exact tile addresses in the cache instead of a count.
- Add a case: view an activity with a map online, go offline, reload, and expect `data-tiles` above 0
  and no "Tiles unavailable".

## Verify

1. `npx vitest related <changed files> --run`, `npm run lint`, `npm run test:agentic`, `npm run build`.
2. The browser specs `activity-detail`, `app-shell`, `outdoor` and `settings`, then the PWA specs on the fresh
   build. Ports 5174 and 4173 may belong to another session: use your own port with a scratch Playwright
   config, and `TMW_ORIGIN` for the PWA run. Run the full browser suite only if the user asks.
3. Coverage: the analysis floor is 95% of lines in `tests/coverage.json`. Never lower it.
4. Pictures at 1440×900 and 390×844, light and dark, tiles on and off, for a ride and a run. Compare "off"
   with today's page. With "on", check that the route colors, climb names and credit stay readable, and
   set the wash. This is the one check that needs real tiles: use an invented route, load each
   view once, and do not script repeated downloads (OpenStreetMap's tile policy).
5. Speed at 6× CPU slowdown, same ride with tiles off and on. Today opening the page has main-thread tasks
   of about 96 to 170 ms. Tiles must not add a task over 50 ms. If they do, draw fewer tiles per frame.
6. Report what you could not check, such as a real phone.

Commit once, as `analysis: ...`, and leave this file out of the commit.

## Out of scope

- Pan and zoom (decision 1), other tile providers, tiles for the workout skyline, which has no route.
- Rides with a GPS track but no sensor samples, such as a plain GPX import. The page shows "No samples" and
  no map for them, tiles or not, and did so before the redesign. Mention it to the user; do not fix it here.
- `MapPane`, `ClimbsMap` and the heatmap.

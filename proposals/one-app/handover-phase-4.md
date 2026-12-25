# Handover: phase 4, the older pages

Written 2026-12-25 for the agent that takes this over. Phases 0 to 3 of [README.md](README.md) are done. Of
phase 4, everything but Chat is done.

## State

| Part                          | State                                                           |
| ----------------------------- | --------------------------------------------------------------- |
| Activities, "Blocks and rail" | Done, on the shared frame                                       |
| Climbs, "Map and list"        | Done at `/climbs`, except the last hill shapes                  |
| Workout, editor, privacy      | Done on `workouts/workout-page`                                 |
| Chat                          | Waits for the owner to pick one of the five AI coach prototypes |

The plan for Climbs is [climbs-map-and-list](../climbs-map-and-list/README.md); its section 12 has the progress.
The look is prototype 2, `docs/prototypes/climbs/2-map-and-list.html`.

## How Climbs is built

- `scripts/build-climb-catalog.mjs` writes `static/climbs/map-*.json.gz` (every catalog climb, 334 KiB) and
  `ground-*.json.gz` (land, rivers, towns, 120 KiB). `manifest.json` names them. Rerun `npm run climbs:index` after a
  change to the data or the format.
- `infrastructure/gateways/climb-atlas.http.ts` reads them; `workers/climb-atlas.codec.worker.ts` unpacks and prepares.
- `domain/terrain/atlas.ts` joins the catalog with the athlete's rides: a hill the catalog knows is one climb.
- `application/queries/climb-atlas.ts` has what the page asks for, as `climbAtlas` in the app: `read`, `ground`,
  `times`, `heights`.
- `ui/climbs/map/` is the page. `marks.ts`, `hill.ts` and `all-climbs.ts` are pure and tested. `ClimbsCanvas.svelte`
  redraws every frame when that takes under 7 ms, and otherwise moves the last picture and redraws at rest.
- Sheets are steps in the history (`page.state.climbsSheet`, `page.state.climb`), so Back closes one at a time.

Chosen differently from the plan:

- Figtree, the app's surfaces, its one `Sheet` and its `--color-grade-*` instead of the prototype's own. Only the map
  has colors of its own (`--color-climbs-*`).
- Heights measured on the athlete's own ride are read when a climb's sheet opens. They are not stored in each climb row,
  so there is no `FillClimbHeights` (plan step 2.2), and rows without catalog heights draw the road from above.

## Open, in this order

Done since the first version of this page: the browser tests, the speed, one page instead of two, the documentation,
and the second look at the page (dark, 320 px, a phone on its side, offline, no rides).

1. **The rest of the heights.** 984 climbs have a hill shape, 73 were refused as too far off, 220 are too short, and
   1,130 are not asked yet. Run `node scripts/sample-climb-heights.mjs ~/.cache/tmw-climb-heights 950`, then
   `npm run climbs:index`, and commit `data/climb-heights.json`. The service allows 1,000 requests a day and one a
   second; 2026-12-25 is used up. It resumes from the cache folder. It sends catalog roads only; never send a ridden
   track.
2. The privacy text says the browser talks to Intervals.icu "only when you ask". With a saved key it also syncs by
   itself (`startIntervalsSync`, every 15 minutes), as AGENTS.md rule 3 allows. The owner decides the wording.
3. Optional and last: "Want to ride" (plan phase 7). It needs a database change and so a coordinated PR.

## What was checked

| Check                                                              | Result                                                                  |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Everything pushed as `7ee324f5`                                    | All browser tests, `check:prepush` and the checks on GitHub pass        |
| One page instead of two: unit tests, `test:agentic`, build, PWA    | Pass                                                                    |
| One page instead of two: browser tests of climbs, history and menu | 43 passed; 2 failed on the first page load and passed 4 of 4 when rerun |
| Speed, production build, processor slowed 6 times                  | Moving the map: no task over 50 ms. Opening: up to 113 ms               |

All pages were photographed side by side with those three done, 390 px light and 1392 px dark: only Chat still has the
older look.

Not tried anywhere: a real phone, Safari, Firefox, the owner's own data. Not looked at: OpenStreetMap tiles on.

## Watch out

- Before a push: phase 1 changed `vite.config.ts`, a CODEOWNERS path that needs the owner's approval. It is on `main`
  and on GitHub already, so check whether that approval was given.
- Main got the Activities page from `analysis/activities-blocks-and-rail` while this branch had it too. The version here
  was kept: it is the same page, with Back restoring the search and its place, one scroll fix and more tests.
- Work happens in `../tmw-climbs-finish` (branch `analysis/climbs-one-page`). Other sessions use the other worktrees.
- `analysis/data/ground.json` comes from three Natural Earth files (`ne_50m_admin_0_countries`,
  `ne_10m_rivers_europe`, `ne_10m_rivers_lake_centerlines`, as GeoJSON). They are not in the repository;
  `scripts/build-climb-ground.mjs` says how to use them.

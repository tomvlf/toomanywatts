# Handover: phase 4, the older pages

Written 2026-12-25 for the agent that takes this over. Phases 0 to 3 of [README.md](README.md) are done. Of
phase 4, Activities is done and Climbs works but is not finished. The owner stopped the testing to hand over.

## State

| Part                          | State                                                           |
| ----------------------------- | --------------------------------------------------------------- |
| Activities, "Blocks and rail" | Done, on the shared frame                                       |
| Climbs, "Map and list"        | First working version at `/climbs`; the list below is open      |
| Workout, editor, privacy      | Not started: still the older look                               |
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

1. **Run the browser tests** (see below) and `npm run build` with `npm run test:e2e:pwa`.
2. **Measure speed** in the production build with the processor slowed 6 times, as "Before handing over" in the plan says.
   Nothing was measured. Suspects: receiving 2,407 climbs from the worker, and the first draw.
3. **One page instead of two** (plan phase 5). `/named-climbs` still shows its own list. Redirect it to `/climbs`, keep
   `/named-climbs/[id]`, and point its Back to `/climbs`. Then delete what nothing uses any more: `ClimbsPage.svelte`,
   `ClimbsMap.svelte`, `ClimbsTable.svelte`, `map-nodes.ts`, `climb-filters.ts`, their tests, and `getClimbOverview` with
   its tests. `nav.ts`, `page-titles.ts`, `e2e/named-climbs.spec.ts`, `e2e-pwa/shell.spec.ts` and the page table in
   `e2e/history-reads.spec.ts` name `/named-climbs`.
4. **The rest of the heights.** 576 climbs have a hill shape, 65 were refused as too far off, 220 are too short, and
   1,546 are not asked yet. Run `node scripts/sample-climb-heights.mjs ~/.cache/tmw-climb-heights 950`, then
   `npm run climbs:index`, and commit `data/climb-heights.json`. It takes about 1,470 requests, so two days: the service
   allows 1,000 a day and one a second, and 642 were used on 2026-12-25. It resumes from the cache folder. It sends
   catalog roads only; never send a ridden track.
5. **Write it down** (plan phase 6): a "Map and list" section and table row in `docs/DESIGN.md`, and `CONTEXT.md` and
   `REFERENCE.md` of analysis.
6. **Look at it again**: the page was photographed at 390 and 1360 px in light, and its first view in dark. Not looked
   at: the sheets in dark, 320 px, a phone on its side, OpenStreetMap tiles on, the offline message, no rides at all.
   After those photos the sheet, the search sheet and the land outside Europe were changed.
7. Workout, editor and privacy on the frame. Then photograph all pages side by side in a light and a dark scheme.
8. Optional and last: "Want to ride" (plan phase 7). It needs a database change and so a coordinated PR.

## What was checked

| Check                                                             | Result                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| Unit tests, `test:agentic`, ESLint, svelte-check                  | Pass: 3,396 and 88 tests. One space in a row changed since |
| Browser tests: activities, navigation, analysis, both climb specs | 30 passed; 7 failed on words of the old Climbs page        |
| The same after moving those 7 to the new page                     | Stopped halfway, see below                                 |
| Build, offline (PWA) tests, `history-reads`, `check:prepush`      | Not run with Climbs                                        |

The stopped run held `climbs`, `named-climbs`, `analysis`, `app-shell` and `import`, 38 tests. 24 had started, among them
all of `climbs`, `named-climbs` and `import`, and up to three of those were still running. One had failed:
`analysis.spec.ts:229`, on a height I had expected wrongly (396 m; the hill starts at 0 m, so 293 m is right). That line
is corrected but not run again.

Not tried anywhere: a real phone, Safari, Firefox, the owner's own data.

## Watch out

- Before a push: phase 1 changed `vite.config.ts`, a CODEOWNERS path that needs the owner's approval. It is on `main`
  and on GitHub already, so check whether that approval was given.
- Main got the Activities page from `analysis/activities-blocks-and-rail` while this branch had it too. The version here
  was kept: it is the same page, with Back restoring the search and its place, one scroll fix and more tests.
- Work happens in `../tmw-ux-check` (branch `analysis/climbs-map-and-list`). Other sessions use the other worktrees.
- `analysis/data/ground.json` comes from three Natural Earth files (`ne_50m_admin_0_countries`,
  `ne_10m_rivers_europe`, `ne_10m_rivers_lake_centerlines`, as GeoJSON). They are not in the repository;
  `scripts/build-climb-ground.mjs` says how to use them.

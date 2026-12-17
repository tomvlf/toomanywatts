# Named climbs: match ridden climbs to known climbs (Mont Ventoux, Berendries, Muur)

Ticket: none yet. Context: `analysis` (`npm run route` → `src/lib/contexts/analysis/CONTEXT.md`).
Status: **approved 2026-12-15 (yes to Q1–Q5; v1's unnamed catalogue stays out of v2). Executing.** Researched 2026-12-15 and
updated the same day with what v1 (`tomvlf/too-many-watts`) did.

## 1. How climbs are stored today

- **Detection.** `detectClimbs` (`domain/terrain/climbs.ts`) runs in the terrain worker on each saved
  track. It resamples onto a 10 m grid, smooths over 60 m and keeps rises of at least 30 m over 300 m
  at 3% or more. Each climb carries length, rise, average grade, the steepest 100 m, 500 m and 1 km,
  FIETS and a category.
- **Rows.** `StoredClimb` (`domain/terrain/rows.ts`) lives in IDB store `analysis.climbs`, indexed by
  `trackId`. The ID is `${trackId}:${startIdx}-${endIdx}`. A row holds a polyline capped at 256
  points, `elapsedMs`, and a `groupId`. `AnalyzeTrackTerrain.replaceForTrack` replaces a track's rows
  on every rerun.
- **Grouping ("same hill").** `climbGroups.ts` puts two climbs in one group when each covers at least
  80% of the other within 30 m. The test is direction-free; detected climbs always go uphill, so
  direction is implied. The terrain worker holds every stored climb (`KnownClimb`, synced by key).
- **Names.** There are none. `climbName()` in `application/queries/climbs.ts` makes up "Climb N" from
  the climb's position in its track ("renaming is intentionally not stored yet"). Search runs on
  that made-up name.
- **Stated invariant that this plan changes.** CONTEXT.md says climbs are "not matches against a
  named catalog", and the projections "do not query a climb catalog, elevation service or remote
  provider". That stays true at runtime, because the catalog will be a same-origin static asset. The
  CONTEXT text must still be rewritten.
- **Segments** (`analysis.segments`) are whole uninterrupted spans, usually a whole ride, matched
  direction-free at 90% within 30 m. They cannot serve as named climbs.
- **Precedent for bundled data.** The workout library: curated sources live in
  `contexts/workouts/data`, `scripts/build-workout-index.mjs` builds them
  (`predev`/`prebuild`) into gitignored `static/workouts/*.json.gz` plus a manifest, `vite.config.ts`
  precaches them, and `workout-library.http.ts` reads them with `DecompressionStream`. AGENTS.md
  already foresees "fetch large climbs JSON on demand".

## 1b. What v1 did (tomvlf/too-many-watts @ `9bf6f11`, AGPL-3.0)

- **Asset.** v1 vendored `src/analysis/european-climbs-data.json`: 2,759 climbs and 3,992 sides,
  about 430 KB gzip. Tracks were subsampled to 300 m and delta-encoded at 1e-4°.
  `european-climbs-data.md` documents where they came from.
- **Source 1: the [CycleTrip European Road Cycling Climbs Dataset](https://github.com/cycletrip/european-climbs-dataset)**
  (CC BY 4.0, pinned `02251d7`, v1.0.0). This accounts for 783 of the 2,759 climbs.
- **Source 2: an unnamed "third-party European climb catalogue"**, taken as per-climb stats plus
  GPX route exports. This accounts for **1,976 of the 2,759 climbs**: all 63 Belgian climbs
  (Berendries, Koppenberg, Oude Kwaremont, Paterberg, Kapelmuur, Bosberg, Kemmelberg, Mur de Huy),
  1,301 French climbs and 612 Italian, Swiss and Spanish climbs. Neither the md file nor the repo
  docs name the site or its licence. The asset's own `license`/`attribution` fields still say
  "CycleTrip, CC BY 4.0" for every row, so **v1 misattributes these 1,976 climbs**. Until that
  catalogue and its licence are identified, **v2 cannot use them**.
- **Matcher** (`european-climbs.js`). It uses approach A below: a detected climb takes the name of
  a side when its finish lies within 250 m of the summit (or its start within 250 m of the start)
  and it runs inside a 200 m corridor (0.4–0.75 coverage, length ratio at most 1.35). The corridor
  is that wide only because the tracks were thinned to 300 m. **Lesson:** keep checkpoints dense
  enough for a radius of about 50 m. v2 rules forbid importing v1 code, so only the ideas carry
  over.
- **Calibration pattern worth repeating (new code).** `strava-named-climbs.integration.test.js` is
  an opt-in test that reads the athlete's own Strava export from `TMW_STRAVA_ARCHIVE` (never
  committed) and expects Mont Ventoux from Malaucène and Col de la Chaine from Beaumes-de-Venise.

## 2. How to match a track to a known climb

Glossary: the request's "known climb" becomes **Named climb**. `KnownClimb` already means "a stored
climb the terrain worker holds for grouping", so reusing that word would collide.

A named climb has a **direction** (foot → top) and sometimes several **variants**. Mont Ventoux has
three: from Bédoin, from Malaucène and from Sault. Riding one variant down must never count.

| Approach | How | For | Against |
| --- | --- | --- | --- |
| A. Label detected climbs | A detected climb whose path overlaps a catalog path gets its name | Reuses `createClimbIndex`; small | Misses hellingen under the 30 m / 300 m floor. Times depend on detection trimming, so they differ between rides. Variant and direction are fuzzy |
| B. Summit naming | The top of a detected climb within 60–100 m of a named pass or peak (the intervals-summits rule) | Broad coverage from 40k OSM passes | No variants; heavy data; a top is not a climb |
| **C. Ordered checkpoints (recommended)** | Each catalog climb is an ordered list of checkpoints from foot to top. The ride must pass each within radius *r*, in order, inside one uninterrupted span. The ridden distance foot→top must be within [0.8, 1.25] × the published length | Direction-aware, works without altitude, counts hill repeats, gives the same timing on every ride, independent of detection. A catalog entry needs only about 3–8 points | Needs curated checkpoints; *r* needs calibrating |

How C works in detail:

1. Prefilter on the bounding box: the catalog entry's box widened by *r* against the track's box.
2. Foot candidates are closest approaches (local distance minima) to checkpoint 0 within *r*.
3. From each candidate, walk forward and require every later checkpoint in order. A null (GPS gap)
   or more than 1.25 × `lengthM` of travel ends the attempt. Dense paths, used for athlete-named
   climbs, may miss at most 10% of checkpoints, as in `MATCH_DEFAULTS`.
4. The exit is the closest approach to the top checkpoint. Continue searching after the exit, so
   repeats give one attempt each. A descent meets the checkpoints in reverse order and never matches.
5. The attempt records `startIdx`, `endIdx`, distance, `elapsedMs` (null without time) and gain
   (null without altitude, shown as `--`).

Detected climbs **borrow the name at query time**. When a detected climb's index span overlaps a
named attempt by at least 50% of the attempt, `GetClimbs`/`GetClimb` show the catalog name. No link
is stored, so a terrain rerun (`replaceForTrack`) can never lose a name.

## 3. Data sources and whether we may copy them

| Source | What it holds (checked 2026-12-15) | Licence | Verdict |
| --- | --- | --- | --- |
| [CycleTrip dataset](https://github.com/cycletrip/european-climbs-dataset) `02251d7` (v1.0.0; Zenodo DOI per release) | 783 climbs and 1,291 sides: IT 490, FR 439, ES 264, PL 82, AD 10, DE 2 (counted by side). Per side: name, side ("from Bédoin"), length, gain, average and maximum grade, summit and start coordinates, Wikidata ID, and a LineString traced along OSM roads (median 56 points). **No Belgium.** Mont Ventoux has Bédoin and Malaucène, not Sault. Quality probe: polyline length 98% of the published length, first point a median 9 m from the start, last point a median 0.4 m from the summit | CC BY 4.0. The README adds "road geometry © OpenStreetMap contributors (ODbL)" | **Usable: the main seed outside Belgium.** Credit "Climb data: CycleTrip (cycletrip.pro), CC BY 4.0" and OSM. Size at 200 m checkpoints and 1e-5°: about 270 KB gzip in total (FR 91, IT 113, ES 49, PL 12 KB) |
| v1's unnamed third-party catalogue | 1,976 climbs, including every Belgian one | Unknown | **Do not use** until its source and licence are known (see 1b) |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | 40,339 `mountain_pass=yes`, 81,432 `natural=saddle` (taginfo). Hellingen appear as named streets (Berendries, Koppenberg with `incline=22%`, `surface=sett`) and as `natural=peak` nodes (Berendries, Paterberg, Koppenberg). Climb route relations exist only for the Muur (r12586322, linked to Wikidata Q110540) and the Muur van Hoei. No climb tagging: `climb=*` has 33 uses, `route=climb` none | ODbL-1.0 | **Usable.** An extracted database must stay ODbL (share-alike on the data file only) and the app must credit "© OpenStreetMap contributors". Code stays Apache-2.0. The [Substantial guideline](https://osmfoundation.org/wiki/Community_Guidelines/Substantial_-_Guideline) excuses fewer than 100 features only for a one-off extract, so a growing catalog is a derivative database |
| [Wikidata](https://www.wikidata.org/wiki/Q110540) | Multilingual names, QIDs, one coordinate, elevation. About 24k mountain passes with coordinates; 25 items typed "hillclimbing" and 130 "steep road"; only about 10 have a length. No foot or top points | CC0 | **Copy freely** for names, aliases and QIDs. **Too coarse for matching**: a probe of 101 Alpine passes found Wikidata a median 24 m from OSM, but only 72% within 60 m, and Croix-de-Fer 1.5 km off |
| Wikipedia climb lists | Length and grade tables | CC BY-SA 4.0 | Do not copy the tables; take the facts through Wikidata |
| IGN BD TOPO (France) | Roads, "col" names | Licence Ouverte 2.0 (CC-BY-like) | Usable with attribution, France only. Combining it with OSM in one file is unclear, so keep packs single-source |
| Wegenregister (Flanders) | Road geometry, no climb names | Modellicentie Gratis Hergebruik (attribution) | Usable with attribution; at most a geometry aid |
| Climbfinder (87,573 climbs), climbbybike, cyclingcols, PJAMM, komoot highlights, VeloViewer, Summitbag (200k features) | Curated climbs and passes | Proprietary, plus the EU database right | **Do not copy.** Use them as UX inspiration only |
| Strava segments, including the 59 of the Flandrien Challenge | Segments | Strava API policy, as quoted on its developer forum: cache at most 7 days, no persistent index of derived data or locations | **Not usable** |

Recommendation: **CycleTrip as the seed for FR, IT, ES, PL and AD.** Fill the Belgian gap, plus
Ventoux from Sault, with **our own entries traced on OSM** (ODbL). Names and QIDs come from CC0
Wikidata. Every pack and entry records its source. The packs carry both notices: CC BY 4.0
(CycleTrip) and ODbL (OSM geometry). Published length and grade are labelled "published" and never
mixed with measured values.

## 4. Similar features elsewhere

- **Strava segments**: defined start and end, matched with a buffer around the
  [GPS points nearest start and end](https://support.strava.com/hc/en-us/articles/216918187-Segment-Matching-Issues).
  Strava holds US patents titled "Defining and matching segments" (US9116922, US9208175). I have not
  read their claims, and the existing segment matcher already works in that space. Raise it with the
  owner; this is not legal advice.
- **Climbfinder**: a climb catalog. Connecting Garmin, Wahoo, Hammerhead or ride files
  "automatically ticks off every climb you've completed", and Insights keeps personal records per
  climb. This is the closest product to this plan.
- **Garmin ClimbPro**: detection only (at least 500 m and 3%, score = grade × length), no names.
  Users have
  [asked for names](https://forums.garmin.com/sports-fitness/cycling/f/edge-830/166913/climbpro-possible-feature-enhancement---identify-climbs-by-name).
- **Flandrien Challenge**: 59 hellingen and cobbled sectors as Strava segments within 72 h. This
  suggests a later "collections" feature.
- **intervals-summits, Summitbag, Peakproject**: summit and pass "bagging" from activities
  (approach B).
- **geo-activity-playground**: segment matching with entry, exit and direction, including multiple
  passes.

## 5. Source code: reuse and licences

| Repo (commit) | Licence | Use |
| --- | --- | --- |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1) `9bf6f11` | AGPL-3.0 | **Ideas only** (v2 rule: no imports from v1, no new copyleft): the CycleTrip decoding, summit/start anchors, and the opt-in calibration test on an export. Its data asset must not be copied either (see 1b) |
| [futureweb/intervals-summits](https://github.com/futureweb/intervals-summits) `1df321e` | MIT | **May port.** `match.py`: grid-indexed proximity, pass radius 60 m, peak radius 100 m plus an altitude-below rule, calibrated at 38 of 40 summits. `osm.py`: Overpass cache in 0.2° cells, which only fits an authoring script |
| [martin-ueding/geo-activity-playground](https://github.com/martin-ueding/geo-activity-playground) `eaeb4bf` | MIT (LICENSE.md) | **May port.** `docs/segment-matching.md`: a 100 m corridor mask splits passes, entry and exit are the points nearest the segment's ends, and swapped means reversed |
| [kschweiger/track_analyzer](https://github.com/kschweiger/track_analyzer) `18a4fd0` | MIT | Reference (binned segment matching); not read in depth |
| [arthurhammer/brocken](https://github.com/arthurhammer/brocken) | MIT | Reference (summit counting) |
| [evanjt/tracematch](https://github.com/evanjt/tracematch) | Apache-2.0 | Already listed as a reference in THIRD-PARTY.md |
| [r-follador/CubeTrek](https://github.com/r-follador/CubeTrek) | GPL-2.0 | **Do not use** (policy forbids new copyleft) |
| [thomas-lebeau/100-cims](https://github.com/thomas-lebeau/100-cims) | GPL-3.0 | **Do not use** |
| erik/unexplored, festinalente/segmentMatcher | No licence | **Do not use** |

Most of the code already exists in this repo: `indexPath` and `pointToPolylineMetres` (`geo.ts`),
`resampleByDistance`, the climb-sync worker pattern, the workout `.json.gz` pipeline, and
`ClimbAttemptsTable`/`ClimbAttemptChart`. The matcher in step 1.1 is new code. Each idea ported
from the MIT repos gets a THIRD-PARTY.md row.

## Phases

### Phase 1: Matcher (highest risk first)
Verified when: synthetic fixtures pass and step 2.3 shows no misses and no false positives on real rides.
Files to touch: `src/lib/contexts/analysis/domain/terrain/namedClimbs.ts`, `namedClimbs.test.ts`

#### Step 1.1: Named-climb model and ordered-checkpoint matcher (Size: M)
- Acceptance criteria:
  - A foot→top pass matches, with elapsed time and gain. A descent, a parallel road at 80 m or
    more, a partial ride, a detour over 1.25 × the length, and a GPS gap in the middle never match.
  - Three hill repeats give three attempts. Results are identical to a brute-force scan.
  - Missing altitude gives `riseM: null` and still matches. Elapsed time is computed by the caller
    from the fixes' own clock (as for climbs), so the matcher stays geometric.
- Verification command: `npx vitest run src/lib/contexts/analysis/domain/terrain/namedClimbs`
- Files likely touched: `domain/terrain/namedClimbs.ts`, `domain/terrain/geo.ts` (reuse only)
- Test seams: the pure domain function, on synthetic coordinates only (no OSM-derived fixtures)
- Blocked by: none

### Phase 2: Catalog data
Verified when: `npm run build` emits `static/climbs/manifest.json` and packs within budget, and the licence test passes.
Files to touch: `src/lib/formats/climb-catalog.ts`, `scripts/build-climb-catalog.mjs`, `src/lib/contexts/analysis/data/climbs/*`, `package.json`, `.gitignore`, `THIRD-PARTY.md`, `tests/agentic/license.test.ts`

#### Step 2.1: Catalog schema and build script (Size: M)
- Acceptance criteria:
  - Entry schema: `id`, `name`, `aliases[]`, optional `variant`, `country`, ordered `checkpoints`
    (at least 2), `lengthM`, optional `published{gainM, avgGrade, maxGrade, surface}`, optional
    `wikidata`, `source`, `licence`. An invalid entry or a duplicate ID fails the build.
  - The output is byte-deterministic: gzip with `mtime: 0`, and a manifest with version, hash, and
    per-pack bbox and count. The gzip size is printed.
  - Wired into `predev`/`prebuild` next to the workout index; `/static/climbs` is gitignored.
- Verification command: `npx vitest run src/lib/formats/climb-catalog && node scripts/build-climb-catalog.mjs`
- Files likely touched: as listed for the phase
- Test seams: schema unit tests; the build script run on a fixture folder
- Blocked by: Q1

#### Step 2.2a: CycleTrip import (Size: S)
- Acceptance criteria:
  - `scripts/import-cycletrip.mjs` reads the pinned `climbs.csv` and `sides.geojson` (`02251d7`) and
    writes per-country source packs. Checkpoints are resampled every 200 m (the value is fixed in
    2.3), and slug, side, published stats and QID are kept.
  - `SOURCE.json` pins the revision and the Zenodo DOI. `NOTICE` holds both attributions
    (CycleTrip CC BY 4.0 and OSM ODbL).
  - THIRD-PARTY.md gains a "Data sources" section. The licence test requires every pack to declare
    licences from an allowlist (CC-BY-4.0, ODbL-1.0, CC0-1.0).
- Verification command: `node scripts/import-cycletrip.mjs && npm run test:agentic`
- Files likely touched: `scripts/import-cycletrip.mjs`, `src/lib/contexts/analysis/data/climbs/{fr,it,es,pl,ad,de}.json`, `SOURCE.json`, `NOTICE`, `THIRD-PARTY.md`, `tests/agentic/license.test.ts`
- Test seams: the licence test; the build script on the imported packs
- Blocked by: 2.1, Q1

#### Step 2.2b: Belgian hellingen and Ventoux from Sault, traced on OSM (Size: M)
- Acceptance criteria:
  - The Q2 list (about 20–40 hellingen plus Ventoux from Sault). Each entry: foot and top picked by
    the maintainer, checkpoints traced along OSM ways (the Muur along relation r12586322), length
    measured on that trace, source `osm` with the extract date, and the Wikidata QID where one
    exists.
  - None of v1's third-party values (stats or GPX) are used.
- Verification command: `node scripts/build-climb-catalog.mjs`
- Files likely touched: `src/lib/contexts/analysis/data/climbs/be.json`, `fr.json` (Sault side)
- Test seams: the build script; the calibration in 2.3
- Blocked by: 2.1, Q1, Q2

#### Step 2.3: Calibration on real rides (Size: S)
- Acceptance criteria:
  - An opt-in integration test (new code, modelled on v1's) reads the athlete's own Strava export
    from `TMW_STRAVA_ARCHIVE`. It is skipped without the variable, and the export is never
    committed. Expected attempts are found 100% (at least Muur, Berendries, Ventoux from
    Malaucène), with 0 false positives over the whole history.
  - Radius *r*, the checkpoint spacing, the length tolerance and the dense-path miss share are
    fixed in the decision log with the measured evidence.
- Verification command: `TMW_STRAVA_ARCHIVE=<path> npx vitest run src/lib/contexts/analysis/domain/terrain/namedClimbs.archive`
- Files likely touched: `namedClimbs.archive.test.ts` and the constants in `namedClimbs.ts`
- Test seams: the domain function on a real export
- Blocked by: 1.1, 2.2a, 2.2b, the athlete's export path

### Phase 3: Background matching and storage
Verified when: the analysis and persistence unit suites pass, and a rerun is idempotent.
Files to touch: `persistence/migrations/analysis-010.ts`, `persistence/infrastructure/db.ts`, `persistence/domain/model.ts`, `persistence/infrastructure/repositories/terrain.idb.ts`, `analysis/domain/ports.ts`, `analysis/domain/jobs.ts`, `analysis/infrastructure/*`, `analysis/application/use-cases/terrain/MatchNamedClimbs.ts`

#### Step 3.1: Attempt store and repository (Size: M, coordinated persistence PR)
- Acceptance criteria:
  - `analysis-010` adds `analysis.namedAttempts` with `trackId` and `namedClimbId` indexes. Both a
    fresh database and an upgrade from v21 work, and applied migrations are untouched.
  - The store is registered for backup and erase, and backup round-trips it.
  - `NamedClimbAttemptRepository` port with an in-memory fake; `replaceForTrack` writes in one
    batch.
- Verification command: `CTX=persistence npm run test:unit:ctx && CTX=analysis npm run test:unit:ctx`
- Test seams: migration test, repository tests, backup test
- Blocked by: 1.1

#### Step 3.2: Catalog port and same-origin gateway (Size: S)
- Acceptance criteria:
  - `NamedClimbCatalogPort` (manifest plus packs) with an in-memory fake. The HTTP adapter reads
    `.json.gz` the same way as `workout-library.http.ts`. It loads a country pack only when a
    saved track's bounding box intersects that pack's bounding box in the manifest, as Q3 decides
    ("fetch large climbs JSON on demand", AGENTS.md).
  - Offline or unavailable returns a `Result` error with an honest message; never an empty
    catalog posing as success.
- Verification command: `CTX=analysis npm run test:unit:ctx`
- Test seams: gateway test with a fake fetch
- Blocked by: 2.1

#### Step 3.3: Worker matching and the MatchNamedClimbs use case (Size: M)
- Acceptance criteria:
  - The terrain worker takes a `named-sync` message (chunks of 50, as `climb-sync` does) and a
    `match-named` request. The use case replaces one track's attempts.
  - A rerun produces identical rows. A track without altitude still matches. No main-thread task
    exceeds 50 ms (chunked posts).
- Verification command: `CTX=analysis npm run test:unit:ctx`
- Test seams: `terrain-in-worker.test.ts`, the use-case test with fakes
- Blocked by: 1.1, 3.1, 3.2

#### Step 3.4: Queue integration (Size: M)
- Acceptance criteria:
  - New `AnalysisKind` `'named'`: one job per saved track. It runs after the terrain jobs, holds
    during rides and imports, and retries 3 times.
  - When the catalog version changes, only named jobs rerun; performance and terrain jobs never do.
- Verification command: `CTX=analysis npm run test:unit:ctx`
- Test seams: `RunAnalysisQueue` tests
- Blocked by: 3.3

### Phase 4: Read side and UI
Verified when: the projection tests and the mocked e2e flow pass and the DESIGN.md self-check is done.
Files to touch: `analysis/application/queries/climbs.ts`, new `queries/named-climbs.ts`, `application/dto.ts`, `queries/export-climbs-csv.ts`, `analysis/ui/climbs/*`, `src/routes/climbs/**`, `e2e/named-climbs.spec.ts`, CONTEXT.md, `docs/ubiquitous-language.md`, SCAFFOLD.md

#### Step 4.1: Projections (Size: M)
- Acceptance criteria:
  - `GetClimbs`/`GetClimb` name a detected climb by query-time overlap (at least 50% of the
    attempt). Search also covers names and aliases. The CSV gains a name column.
  - `GetNamedClimbs` (name, variant, times ridden, best time, last ridden) and `GetNamedClimb`
    (published versus measured, attempts as `ClimbAttemptDto`). Nulls stay null.
- Verification command: `npx vitest run src/lib/contexts/analysis/application/queries`
- Test seams: `terrain-queries.test.ts` with in-memory repositories
- Blocked by: 3.1

#### Step 4.2: UI (Size: M)
- Acceptance criteria:
  - The climbs table and map show names, with a "Named" filter in the customize drawer. A
    named-climb detail page reuses the attempts table and chart. "Not ridden yet" and "Catalog
    unavailable offline" are distinct states.
  - "Climb data © OpenStreetMap contributors (ODbL)" is visible wherever catalog names appear.
  - The DESIGN.md seven-rule self-check is done, plus keyboard and AA checks.
- Verification command: `npm run test:e2e -- named-climbs`
- Test seams: mocked browser flow
- Blocked by: 4.1

#### Step 4.3: Documentation and coverage (Size: S)
- Acceptance criteria:
  - CONTEXT.md gets the named-climb rules and a rewritten "not a catalog" sentence. Glossary entries
    for **Named climb** and **Named climb attempt**. A SCAFFOLD.md line.
  - Per-context coverage floors raised where coverage rose.
- Verification command: `npm run check`
- Blocked by: 4.2

### Phase 5: Offline delivery (platform PR, human approval)

#### Step 5.1: Offline packs (Size: S)
- Acceptance criteria:
  - `vite.config.ts` precaches only `client/climbs/manifest.json` (CODEOWNERS).
    `src/service-worker.ts` caches each fetched pack under its hashed name (CODEOWNERS).
  - The PWA e2e test shows a fetched pack still working offline, and a never-fetched pack reports
    "catalog unavailable offline".
- Verification command: `npm run build && npm run test:e2e:pwa`
- Blocked by: 3.2, Q3

### Phase 6: Athlete-named climbs (only if Q4 = yes)

#### Step 6.1: "Name this climb" (Size: M)
- Acceptance criteria:
  - A climb group can be given a name. That stores a local named climb in a new backed-up store
    (`analysis-011`), with a dense path from foot to top.
  - The same named job matches it across all tracks; the dense path may miss at most 10% of
    checkpoints.
- Verification command: `CTX=analysis npm run test:unit:ctx && npm run test:e2e -- named-climbs`
- Blocked by: 3.4, 4.2

## Decision log

| Decision | Chosen option | Why |
| --- | --- | --- |
| Term | **Named climb**, not "known climb" | `KnownClimb` already exists, with another meaning |
| Matching | Ordered checkpoints foot→top, independent of detection | Direction, variants, short hellingen, the same timing on every ride, works without altitude |
| Naming detected climbs | Query-time overlap of at least 50%, nothing stored | Terrain reruns replace climb rows; a stored link would get lost |
| Rerun on catalog change | Separate `'named'` job kind, versioned by the catalog | A catalog release must not rerun terrain or performance on phones |
| Runtime network | Same-origin static catalog only | Constraint 3; Overpass and Wikidata only in authoring scripts |
| Strava segments | Not used | API policy forbids persistent derived data |
| Code reuse | MIT ideas only (intervals-summits, geo-activity-playground) and v1 ideas (AGPL, no code); no GPL or unlicensed code | Licence policy plus `license.test.ts` |
| Checkpoint density | Resample to about 200 m (calibrated in 2.3), not v1's 300 m | v1's 300 m forced a 200 m corridor; 200 m keeps *r* near 50 m and the whole set near 270 KB gzip |
| v1's third-party climbs | Excluded | Unknown source and licence; v1 labels them CycleTrip CC BY by mistake |
| Data licence | CycleTrip CC BY 4.0 plus our own OSM traces, both notices shown (Q1 yes) | Usable, attributable, keeps code Apache-2.0 |
| Delivery | Country packs fetched automatically from our own origin when a saved track enters the pack's area (Q3 yes) | About 270 KB gzip in total is too much for every install on a GSM phone |
| Match constants (2.3) | *r* = 50 m, length 0.8–1.25 × published, at most 10% of intermediate checkpoints missed — unchanged | Calibrated 2026-12-17 on the athlete's Strava export (546 activities, 2,177 catalog sides). *r* = 40, 50 and 60 m give the same 17 ascents; 30 m loses 2 (Koppenberg and Hopelerweg tops 50–55 m off); 75–100 m adds one partial Muur that joins 80 m above the foot (ratio 0.77). Every found ascent: ratio 0.92–1.04, coverage 1, at most 23 m off the checkpoint line (Ventoux 92 m, chords of 200 m legs) |
| Checkpoint spacing (2.3) | Keep CycleTrip at 200 m and OSM traces at about 30 m | Ventoux from Malaucène (200 m) and every 30 m Belgian road matched with full coverage; no miss was caused by spacing. The dense-path miss share was never needed (all coverage 1); 6.1 keeps 10% |
| GPS gaps (2.3) | Bridged when the rider reappears within *r* (50 m); a wider jump still ends the attempt | The owner's choice (2026-12-17). Real misses: Grafheuvel (20 s gap mid-climb) and the Kapelmuur (66 s gap, back 13 m further, just before the top) |
| Late join (2.3) | A ride may start at a checkpoint within the first 10% of the climb, at most 1 km; stored as `joinedM`, counted as ridden, never as best time | The owner's choice (2026-12-17). An independent coverage check found Col de la Chaîne and Col de Suzette from Beaumes-de-Venise ridden 93-95% but joined about 600 m above the catalog foot. Full ascents are matched first, exactly as before; a late join only fills a pass no full ascent covers. Joins at 18-27% (Madeleine from Bédoin, Oude Kwaremont, Galgenberg) stay partials |
| Berendries (2.3) | Added as `osm:berendries` (946 m, OSM ways in SOURCE.json) | Required by 2.3 but missing from 2.2b. The export has 3 ascents and 1 descent; the descent does not match |
| Catalog gaps (2.3) | A second opt-in archive test lists hills the app's own climb detection and grouping find on at least `TMW_UNNAMED_MIN_RIDES` rides (default 3) that no catalog pass names, with the nearest catalog climb | Berendries was found only because the plan named it. On the owner's export (2026-12-17): 702 hills, 12 ridden 3+ times and 57 ridden 2+ times without a catalog name, nearly all small Flemish Ardennes hills; the one ending on a catalog climb (Bonnerue, 2 m) was ridden only two-thirds up, so the matcher is right. Adding hills stays a catalog decision, made per hill |
| Athlete-named path (6.1) | The ascent the athlete names it from, resampled every 25 m; length = that ascent's ridden length | Auditable ("the ride you named it from"), available at once without comparing ascents; the 0.8–1.25 length bounds and 10% miss share absorb other rides' different trims. Renaming keeps the path |
| Athlete names in matching (6.1) | Merged into the catalog port as `source: 'athlete'`, `licence: null`; requeue only named jobs | One job and one store of attempts for both; a catalog release and a name change rerun nothing else |
| Name precedence (6.1) | Catalog pass > athlete group name > athlete pass > "Climb N"; no naming form when a catalog name applies | The athlete names hills no catalog knows; a catalog name is never overridden silently |

## Not yet specified

- Phase 2: the seed list and its validation (Q2); the GPX files for step 2.3 come from the athlete.
- Phase 4: whether the named-climb detail is its own route (`/climbs/named/[id]`) or a mode of
  `/climbs/[id]`. Assumed: its own route.
- Later, outside this plan: catalog authoring tooling (OSM-assisted), collections ("Flemish Ardennes
  12/40", "Ventoux 2/3 sides"), summit naming from OSM passes and peaks, AI chat DTOs.

## Always / Never

- Always: match on the device after saving; same-origin catalog; `--` for nulls; visible
  attribution; colocated tests; `Result`, not exceptions; SPDX headers on new scripts.
- Never: runtime requests to Overpass, Wikidata, Climbfinder or Strava; copying proprietary climb
  data; GPL or unlicensed code; matching during a ride; changing stored tracks; editing applied
  migrations.

## Progress

| Phase | Status |
| --- | --- |
| 1 Matcher | 1.1 done; 2.3 calibration done 2026-12-17 (24 of 24 ascents, confirmed by an independent coverage check; 0 false positives) |
| 2 Catalog data | not started (unblocked) |
| 3 Background matching | not started |
| 4 Read side and UI | not started |
| 5 Offline delivery | not started (unblocked) |
| 6 Athlete-named climbs | 6.1 done 2026-12-17 |

## Decisions needed (first gate)

1. **Q1 – Data licence.** Ship catalog packs as separate data files inside the Apache-2.0 repo:
   CycleTrip (CC BY 4.0) plus our own OSM traces (ODbL), with "Climb data: CycleTrip, CC BY 4.0 ·
   Road geometry © OpenStreetMap contributors (ODbL)" shown where names appear? *Recommended: yes.*
2. **Q2 – Seed scope.** All of CycleTrip (1,291 sides in FR, IT, ES, PL and AD), plus the Flemish
   Ardennes hellingen and Ventoux from Sault traced by me on OSM? You validate with your Strava
   export (Muur, Berendries and others). *Recommended: yes, about 20–40 hellingen.*
3. **Q3 – Pack trigger.** Fetch a country pack automatically, from our own origin, the first time a
   saved track enters its area? *Recommended: yes.* This tells our static server, which keeps no
   logs, which countries you ride in. The alternative is enabling packs by hand in Settings, which
   reveals nothing but adds a step.
4. **Q4 – Athlete-named climbs.** Include Phase 6 ("Name this climb", for local hills not in any
   catalog)? *Recommended: yes, as the last phase.*
5. **Q5 – v1's unnamed catalogue.** Do you know which site v1's 1,976 extra climbs, including all
   the Belgian ones, came from? *Recommended: if it is a proprietary site (likely, given per-climb
   pages with GPX exports), keep it out of v2. Separately, correct v1's asset, which publicly
   labels those climbs "CycleTrip, CC BY 4.0".*

Assumptions (correct me now or I proceed):
1. Matching runs only on saved tracks, never live in the cockpit.
2. Descents never count; each hill repeat is its own attempt.
3. Published stats and measured stats are shown side by side, labelled, never mixed.
4. The local name is the display name; aliases (Mur de Grammont, Kapelmuur) are searchable. No i18n
   of names.
5. Success means: 100% recall with 0 false positives on your Strava export; matching a 6 h ride
   stays under 50 ms in the worker at 6× CPU throttling; no country pack exceeds about 120 KB gzip
   (Italy is the largest at 113 KB).

Out of scope: summit and pass naming from OSM peaks, Strava segment import, live climb guidance,
collections and challenges, AI chat exposure, crowd-sourced catalog uploads.

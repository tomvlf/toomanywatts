# Third-party sources

Too Many Watts v2 is licensed under [Apache-2.0](LICENSE). Policy: external code may only
come from permissively licensed sources (MIT, BSD-2/3-Clause, Apache-2.0, ISC, MPL-2.0),
and every external source must be recorded here with its SPDX license id, repository and
commit.

## Formats dependencies

These are npm dependencies, not vendored source. Wrappers and synthetic fixtures are authored
in this repository. No Garmin SDK, zwoparse, zwiftout or other reference-only source was copied.

| Source                                                          | Pinned release / commit                                              | What is used                                                                                    | License                                                                                                      |
| --------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [jimmykane/fit-parser](https://github.com/jimmykane/fit-parser) | `fit-file-parser@6.2.12`, `ff3c5767a02d6983b7b9b317561bcd7cf27d5eae` | Strict, CRC-checked FIT parsing; profile-independent encoder for the normalized activity subset | [MIT](https://github.com/jimmykane/fit-parser/blob/ff3c5767a02d6983b7b9b317561bcd7cf27d5eae/LICENSE)         |
| [placemark/togeojson](https://github.com/placemark/togeojson)   | `@tmcw/togeojson@7.1.4`, `c59c674a10f125bf1ce632dfd20813a1998253dd`  | `gpxGen` feature-by-feature GPX conversion                                                      | [BSD-2-Clause](https://github.com/placemark/togeojson/blob/c59c674a10f125bf1ce632dfd20813a1998253dd/LICENSE) |
| [xmldom/xmldom](https://github.com/xmldom/xmldom)               | `@xmldom/xmldom@0.9.12`, `0af8cf829d8a92bbac612903422c6947f5458f06`  | Local XML DOM in codec workers and Node tests; parsing stops on XML warnings/errors             | [MIT](https://github.com/xmldom/xmldom/blob/0af8cf829d8a92bbac612903422c6947f5458f06/LICENSE)                |
| [101arrowz/fflate](https://github.com/101arrowz/fflate)         | Existing `fflate@0.8.4`, `f64ca79db88dbb021bd9f16191dbe212ed66515d`  | Incremental raw DEFLATE decoding and ZIP construction                                           | [MIT](https://github.com/101arrowz/fflate/blob/f64ca79db88dbb021bd9f16191dbe212ed66515d/LICENSE)             |

## Fonts

A font is data the app ships unchanged, not code it links to. Fonts may use the SIL Open Font
License (OFL-1.1), which allows bundling with any software as long as the license travels along; it
does in `static/licenses.txt`. Fonts are self-hosted, never loaded from a font service.

| Source                                                          | Pinned release / commit              | What is used                                                                | License                                                                |
| --------------------------------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [erikdkennedy/figtree](https://github.com/erikdkennedy/figtree) | `@fontsource-variable/figtree@5.3.1` | Latin and Latin Extended variable WOFF2 files, unchanged, for the whole app | [OFL-1.1](https://github.com/erikdkennedy/figtree/blob/master/OFL.txt) |

## Workout library and schema

| Source                                                                                          | Pinned release / commit                                     | What is used                                                                                                                                                                                                                       | License                                                                                                              |
| ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| [conmi-8/domestique](https://github.com/conmi-8/domestique)                                     | `554dd52734e5ba1b66634d9c4e65b9a3b42cc033`, `src/workouts/` | 303 curated `.zwo` files copied unchanged into `src/lib/contexts/workouts/data/library/` (list and commit in `SOURCE.json`, upstream notice in `NOTICE`). The calibrated index is generated from them; originals are never edited. | [Apache-2.0](https://github.com/conmi-8/domestique/blob/554dd52734e5ba1b66634d9c4e65b9a3b42cc033/LICENSE)            |
| [SweatStack structured-workout-format](https://github.com/SweatStack/structured-workout-format) | Spec `0.4.0`, `8aa40ae9e0def4ea00484efadec6cf5a6ecf097b`    | Document shape (sections, steps, constant/ramp volume and intensity) re-expressed as the zod schema in `src/lib/formats/swf.ts`                                                                                                    | [MIT](https://github.com/SweatStack/structured-workout-format/blob/8aa40ae9e0def4ea00484efadec6cf5a6ecf097b/LICENSE) |

Reference only, nothing copied: nene/zwiftout (NP/IF/TSS simulation approach; math re-derived from
the shared `load-math` functions), mhanney/zwoparse (ZWO edge cases), steffenr/zwo-trainer
(ramp/CP test detection idea). These repositories have no license or a non-permissive one.
The 10 running workouts in `workouts/data/running/` are authored in this repository.

## Ported sources

Code ported (rewritten in TypeScript, not imported) into Too Many Watts. Upstream
licenses apply to the ported logic.

The GPL/AGPL entries below are **known clean-room debt**: they predate the Apache-2.0
decision and are scheduled for removal and clean-room reimplementation. Until then they
must not be extended, and no new non-permissive source may be added (enforced by
`tests/agentic/license.test.ts`). The v1 repository (too-many-watts) stays
AGPL-3.0-only; v2 must not import from it. No code from dvmarinoff/Auuki has been
copied.

| Source                                                                          | License (SPDX) | Commit                                     | Path                                                                                                                                                 | What was taken                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Used in                                                                                                                                          |
| ------------------------------------------------------------------------------- | -------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1)          | AGPL-3.0-only  | `9bf6f11137225389d60159fcc7fff9e82bbe52e3` | `src/ble/reconnector.js`                                                                                                                             | Reconnect policy: immediate first attempt, delays 1/2/5/10/30 s with the last repeating, close semantics                                                                                                                                                                                                                                                                                                                                                                                          | `src/lib/contexts/devices/domain/services/reconnector.ts`                                                                                        |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1)          | AGPL-3.0-only  | `9bf6f11137225389d60159fcc7fff9e82bbe52e3` | `src/ble/ftms/*.js`, `test/ble/ftms.test.js`, `test/ble/indoor-bike-data.test.js`                                                                    | FTMS Indoor Bike Data field order, control point opcodes and scaling, power range layout; recorded byte traces                                                                                                                                                                                                                                                                                                                                                                                    | `src/lib/contexts/devices/infrastructure/acl/ftms.ts`, `__fixtures__/ftms.json`                                                                  |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1)          | AGPL-3.0-only  | `9bf6f11137225389d60159fcc7fff9e82bbe52e3` | `src/ble/hrs/`, `src/ble/cscs/`, `src/ble/cps/`, matching tests                                                                                      | HR/CSC/CPS field layouts, revolution-delta cadence, recorded byte traces                                                                                                                                                                                                                                                                                                                                                                                                                          | `src/lib/contexts/devices/infrastructure/acl/gatt-sensors.ts`, `__fixtures__/gatt-sensors.json`                                                  |
| [cagnulein/qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift)           | GPL-3.0-only   | `d4a43ffccdb2069373fa2875ed6dd6339615ee8f` | `src/devices/tacxneo2/tacxneo2.cpp`                                                                                                                  | FE-C tunnel UUIDs, page 49 (ERG) and page 51 (grade) frame layouts                                                                                                                                                                                                                                                                                                                                                                                                                                | `src/lib/contexts/devices/infrastructure/acl/fec.ts`, `gateways/ble/fec.ts`                                                                      |
| [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) (v1)          | AGPL-3.0-only  | `9bf6f11137225389d60159fcc7fff9e82bbe52e3` | `src/ble/fec/`, `test/ant/fec.test.js`                                                                                                               | ANT message framing, page 48 resistance scaling, page 16 byte trace                                                                                                                                                                                                                                                                                                                                                                                                                               | `__fixtures__/fec.json`                                                                                                                          |
| [pingec/downsample-lttb](https://github.com/pingec/downsample-lttb)             | MIT            | `e6473596fbd969f3afb0f457cc4790b0a9b42790` | npm package `downsample-lttb@0.0.1`                                                                                                                  | Largest-Triangle-Three-Buckets display downsampling (Steinarsson's algorithm)                                                                                                                                                                                                                                                                                                                                                                                                                     | `src/lib/contexts/outdoor/application/queries/display-path.ts`, `src/lib/contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain.ts` |
| [YusufEminoglu/trackclean_sdk](https://github.com/YusufEminoglu/trackclean_sdk) | MIT            | `7219e6fb5302e5bcada5f04c664be2f5500fb386` | `tests/test_track_clean.py` (`test_remove_outliers_spike_and_burst`, `test_remove_outliers_teleport_and_bad_first_point`), `src/trackclean/modes.py` | Kinematic gate on implied speed with a sigma-noise allowance; spike bursts dropped; persistent displacement treated as a teleport that re-anchors instead of bridging; ported as streaming scenarios                                                                                                                                                                                                                                                                                              | `src/lib/contexts/outdoor/domain/tracking.ts`, `tracking.test.ts`                                                                                |
| [aihtn2708/gpx-climb-analyzer](https://github.com/aihtn2708/gpx-climb-analyzer) | MIT            | `3cf17b07dc951a965f43fc44049f7e04c638fa8e` | `src/core/profile.js`, `src/core/segments.js`, `src/core/stats.js`                                                                                   | Climb detection pipeline: even 10 m resampling, centered moving-average smoothing, hysteresis turning points, small-dip merging, lead-in/run-out trimming; per-climb length, rise and average grade, steepest 100 m/500 m/1 km windows with positions, FIETS index and Strava-style categories. Its missing-elevation backfill, OSM/OpenTopoMap tiles and Open-Meteo elevation API were deliberately not ported: this app only uses the track's own smoothed altitude and a blank offline basemap | `src/lib/contexts/analysis/domain/terrain/climbs.ts`, `stats.ts`                                                                                 |

Reference only for terrain, nothing copied: evanjt/tracematch (recurring-trace matching
ideas; the point-to-polyline and Hausdorff matching in `matchSegments.ts` is original code),
MatthieuJoulot/open_cycling and leematos/ride-gpx (climb UX patterns), PascalFewi/komqom
(segment history presentation); stevehollx/climb-analyzer (no license) and GoldenCheetah
(GPL) were not consulted.

Reference only for the heatmap, nothing copied: the route heatmap draws each ride as a
line into a per-pixel pass count in a worker and colours it on a logarithmic scale, written
for this project. Douglas-Peucker simplification and Web Mercator tiles are textbook
methods. Strava's public heatmap was looked at for the look only.

The coaching context records its own provenance in
[src/lib/contexts/coaching/THIRD-PARTY.md](src/lib/contexts/coaching/THIRD-PARTY.md).

## Data sources

| Source                                                                                                 | Pinned release / commit                            | What is used                                                                                                    | License                                                                                          |
| ------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| [CycleTrip European Road Cycling Climbs Dataset](https://github.com/cycletrip/european-climbs-dataset) | `02251d7`, v1.0.0                                  | Licensed climb names, variants, published stats and 200 m foot-to-top geometry; imported into per-country packs | [CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/)                                        |
| [OpenStreetMap](https://www.openstreetmap.org/copyright)                                               | Belgian and Sault maintainer exports               | Curated Belgian foot-to-top geometry and Sault additions; no proprietary climb catalogue is used                | [ODbL-1.0](https://opendatacommons.org/licenses/odbl/)                                           |
| [Digitaal Hoogtemodel Vlaanderen II](https://www.vlaanderen.be/digitaal-vlaanderen)                    | DTM 1 m, read 2026-12-25                           | Foot and top heights of the Flemish named climbs, from which their gain and average grade follow                | [Modellicentie gratis hergebruik Vlaanderen v1.0](https://www.vlaanderen.be/digitaal-vlaanderen) |
| [Natural Earth](https://www.naturalearthdata.com/)                                                     | 50m countries and 10m rivers, read 2026-12-25      | Land, borders and rivers under the climbs map                                                                   | Public domain                                                                                    |
| [Copernicus EU-DEM](https://www.opentopodata.org/datasets/eudem/)                                      | v1.1, 25 m, read 2026-12-25 through Open Topo Data | Heights along the public roads of the named climbs, for their hill shapes and missing gains                     | Free, full and open access with attribution to Copernicus                                        |

## Dependency licenses

All direct dependencies, checked against the npm registry (2026-12-12). Every one is
permissive; nothing copyleft is bundled or built into the shipped app.

| Package                           | Kind    | License (SPDX) |
| --------------------------------- | ------- | -------------- |
| @tmcw/togeojson                   | runtime | BSD-2-Clause   |
| @xmldom/xmldom                    | runtime | MIT            |
| fit-file-parser                   | runtime | MIT            |
| browser-fs-access                 | runtime | Apache-2.0     |
| fflate                            | runtime | MIT            |
| idb                               | runtime | ISC            |
| leaflet                           | runtime | BSD-2-Clause   |
| downsample-lttb                   | runtime | MIT            |
| zod                               | runtime | MIT            |
| @eslint/js                        | dev     | MIT            |
| @playwright/test                  | dev     | Apache-2.0     |
| @sveltejs/adapter-static          | dev     | MIT            |
| @sveltejs/kit                     | dev     | MIT            |
| @sveltejs/vite-plugin-svelte      | dev     | MIT            |
| @types/leaflet                    | dev     | MIT            |
| @types/node                       | dev     | MIT            |
| @vite-pwa/sveltekit               | dev     | MIT            |
| @vitejs/plugin-basic-ssl          | dev     | MIT            |
| @vitest/coverage-v8               | dev     | MIT            |
| eslint                            | dev     | MIT            |
| eslint-config-prettier            | dev     | MIT            |
| eslint-import-resolver-typescript | dev     | ISC            |
| eslint-plugin-import-x            | dev     | MIT            |
| eslint-plugin-svelte              | dev     | MIT            |
| fake-indexeddb                    | dev     | Apache-2.0     |
| globals                           | dev     | MIT            |
| jsdom                             | dev     | MIT            |
| prettier                          | dev     | MIT            |
| prettier-plugin-svelte            | dev     | MIT            |
| svelte                            | dev     | MIT            |
| svelte-check                      | dev     | MIT            |
| typescript                        | dev     | Apache-2.0     |
| typescript-eslint                 | dev     | MIT            |
| vite                              | dev     | MIT            |
| vitest                            | dev     | MIT            |
| workbox-precaching                | dev     | MIT            |
| workbox-routing                   | dev     | MIT            |
| workbox-strategies                | dev     | MIT            |

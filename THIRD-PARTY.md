# Third-party sources

Too Many Watts v2 is licensed under [Apache-2.0](LICENSE). Policy: external code may only
come from permissively licensed sources (MIT, BSD-2/3-Clause, Apache-2.0, ISC, MPL-2.0),
and every external source must be recorded here with its SPDX license id, repository and
commit. One source does not meet this policy and is still open: see [Device codecs](#device-codecs).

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

No code from dvmarinoff/Auuki has been copied. No new non-permissive source may be
added, and the one that is still open must stay named here (enforced by
`tests/agentic/license.test.ts`).

| Source                                                                          | License (SPDX) | Commit                                     | Path                                                                                                                                                 | What was taken                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | Used in                                                                                                                                          |
| ------------------------------------------------------------------------------- | -------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| [pingec/downsample-lttb](https://github.com/pingec/downsample-lttb)             | MIT            | `e6473596fbd969f3afb0f457cc4790b0a9b42790` | npm package `downsample-lttb@0.0.1`                                                                                                                  | Largest-Triangle-Three-Buckets display downsampling (Steinarsson's algorithm)                                                                                                                                                                                                                                                                                                                                                                                                                     | `src/lib/contexts/outdoor/application/queries/display-path.ts`, `src/lib/contexts/analysis/application/use-cases/terrain/AnalyzeTrackTerrain.ts` |
| [YusufEminoglu/trackclean_sdk](https://github.com/YusufEminoglu/trackclean_sdk) | MIT            | `7219e6fb5302e5bcada5f04c664be2f5500fb386` | `tests/test_track_clean.py` (`test_remove_outliers_spike_and_burst`, `test_remove_outliers_teleport_and_bad_first_point`), `src/trackclean/modes.py` | Kinematic gate on implied speed with a sigma-noise allowance; spike bursts dropped; persistent displacement treated as a teleport that re-anchors instead of bridging; ported as streaming scenarios                                                                                                                                                                                                                                                                                              | `src/lib/contexts/outdoor/domain/tracking.ts`, `tracking.test.ts`                                                                                |
| [aihtn2708/gpx-climb-analyzer](https://github.com/aihtn2708/gpx-climb-analyzer) | MIT            | `3cf17b07dc951a965f43fc44049f7e04c638fa8e` | `src/core/profile.js`, `src/core/segments.js`, `src/core/stats.js`                                                                                   | Climb detection pipeline: even 10 m resampling, centered moving-average smoothing, hysteresis turning points, small-dip merging, lead-in/run-out trimming; per-climb length, rise and average grade, steepest 100 m/500 m/1 km windows with positions, FIETS index and Strava-style categories. Its missing-elevation backfill, OSM/OpenTopoMap tiles and Open-Meteo elevation API were deliberately not ported: this app only uses the track's own smoothed altitude and a blank offline basemap | `src/lib/contexts/analysis/domain/terrain/climbs.ts`, `stats.ts`                                                                                 |

Reference only for terrain, nothing copied: evanjt/tracematch (recurring-trace matching
ideas; the point-to-polyline and Hausdorff matching in `matchSegments.ts` is original code),
MatthieuJoulot/open_cycling and leematos/ride-gpx (climb UX patterns), PascalFewi/komqom
(segment history presentation); stevehollx/climb-analyzer (no license) and GoldenCheetah
(GPL) were not consulted.

## Device codecs

The Bluetooth device codecs in `src/lib/contexts/devices/infrastructure/acl/` (`ftms.ts`,
`gatt-sensors.ts`, `fec.ts`) and the reconnect policy (`domain/services/reconnector.ts`) speak public
standards. This is where the code came from:

| Files | First version | Since then |
| --- | --- | --- |
| `ftms.ts`, `gatt-sensors.ts`, `reconnector.ts` and the fixtures `ftms.json`, `gatt-sensors.json` | Field layouts, op codes, scaling, retry delays and byte traces from [tomvlf/too-many-watts](https://github.com/tomvlf/too-many-watts) at `9bf6f11137225389d60159fcc7fff9e82bbe52e3`, the earlier app of the same author, published there under AGPL-3.0-only and here under Apache-2.0 | The code was rewritten on 2026-12-29 with the specifications below beside it; the byte traces are the same |
| `fec.ts`, `gateways/ble/fec.ts` and the fixture `fec.json` | Tunnel UUIDs and the layouts of page 49 (target power) and page 51 (slope) from `src/devices/tacxneo2/tacxneo2.cpp` in [cagnulein/qdomyos-zwift](https://github.com/cagnulein/qdomyos-zwift) at `d4a43ffccdb2069373fa2875ed6dd6339615ee8f`, **GPL-3.0-only**; message framing, page 48 and the page 16 trace from too-many-watts, as above | The code of `fec.ts` is still that first version of 2026-12-12; only its comments changed |

**Open:** `fec.ts` is not a clean-room implementation, and this document wrongly said so from 2026-12-29
to 2027-01-01. What was taken are mostly protocol facts: identifiers, numbers and byte positions. Before
the app goes to an app store, either the qdomyos-zwift project gives permission, or FE-C is left out.

These public specifications define what the codecs implement:

| Specification | Publisher | What it defines |
| --- | --- | --- |
| Fitness Machine Service 1.0 (FTMS) | Bluetooth SIG | `ftms.ts`: Indoor Bike Data 0x2AD2, Treadmill Data 0x2ACD, Feature 0x2ACC, Control Point 0x2AD9, Supported Power/Speed/Incline Range 0x2AD8/0x2AD4/0x2AD5, Machine Status 0x2ADA |
| Heart Rate Service 1.0 | Bluetooth SIG | `gatt-sensors.ts`: Heart Rate Measurement 0x2A37 |
| Cycling Speed and Cadence Service 1.0 | Bluetooth SIG | `gatt-sensors.ts`: CSC Measurement 0x2A5B |
| Cycling Power Service 1.0 | Bluetooth SIG | `gatt-sensors.ts`: Cycling Power Measurement 0x2A63 |
| Running Speed and Cadence Service 1.0 | Bluetooth SIG | `gatt-sensors.ts`: RSC Measurement 0x2A53 |
| ANT+ FE-C Device Profile | ANT+ Alliance | `fec.ts`: data pages 16/25/48/49/51, tunnel UUIDs `6e40fec1…` |
| ANT Message Protocol and Usage | ANT+ Alliance | `fec.ts`: sync byte 0xA4, broadcast/acknowledged framing, XOR checksum |

The following permissively-licensed projects were consulted as **architectural reference
only** during the rewrite of 2026-12-29; no code was copied from them:

| Project | License | What was referenced |
| --- | --- | --- |
| [blairj09/lactic](https://github.com/blairj09/lactic) | MIT | Table-driven approach to flag-ordered field parsing |
| [evanjt/veloq](https://github.com/evanjt/veloq) | Apache-2.0 | Pure-function parser structure for GATT profiles |
| [konradmichalik/kadenz](https://github.com/konradmichalik/kadenz) | MIT | Field-definition-table pattern for FTMS Indoor Bike Data |
| [incyclist/devices](https://github.com/incyclist/devices) | MIT | Confirmation of TACx FE-C tunnel UUIDs and ANT page numbers |
| [zacharyedwardbull/pycycling](https://github.com/zacharyedwardbull/pycycling) | MIT | FTMS control point op code enumeration |
| [dudanov/python-pyftms](https://github.com/dudanov/python-pyftms) | Apache-2.0 | FTMS model structure reference |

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

<!-- CI status check -->

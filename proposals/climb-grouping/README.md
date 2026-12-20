# Climb grouping: why the same climb appears multiple times

Investigation of the report: the Berendries climb shows up as three separate entries in
the app (0.8 km / 63 m / 7.5%, 0.8 km / 59 m / 7.4%, 0.7 km / 60 m / 8.1%), each detail
page showing "Times climbed: 3" and "Best time: 3:00 min".

Artifacts in this folder:

- `grouping-probe.test.ts` — probe against the real domain code (synthetic geometry,
  not the athlete's data).
- `vitest.probe.config.ts` — minimal Vitest config to run the probe.
- `probe-output.txt` — captured run: 5 tests, all passing.

Run from the repo root:

```sh
npx vitest run --config proposals/climb-grouping/vitest.probe.config.ts
```

## How climb identification works

1. **Detection, per ride** — `detectClimbs` (`src/lib/contexts/analysis/domain/terrain/climbs.ts`)
   resamples the track to a 10 m grid, smooths over 60 m, finds zig-zag turning points
   with 10 m hysteresis, merges legs across small dips and trims flat tails
   (`CLIMB_DEFAULTS`: min 30 m gain, 300 m length, 3% grade). Each ride therefore yields
   its own climb with its own start/end; trims differ by tens of metres between rides.
2. **Grouping, across rides** — `createClimbIndex` (`.../terrain/climbGroups.ts`) decides
   two detected climbs are the same climb when **each covers at least 80% of the other
   within 30 m** (`CLIMB_MATCH`). The terrain worker keeps the index between jobs and
   re-syncs it from storage after a restart (`terrain-in-worker.ts`), so grouping
   survives reloads. Grouped rows share a `groupId`.
3. **List projection** — `listClimbs` (`.../application/queries/climbs.ts`) builds the
   overview table, map markers and stats strip.

## Finding 1 (the reported symptom): the overview lists ascents, not climbs

Grouping **works** for the reported climbs. All three Berendries detail pages show
"Times climbed: 3" with the same best time; `getClimb` computes that from the rows
sharing a `groupId`, so the three rows are in **one group**. The app knows they are the
same climb.

The overview then ignores that: `listClimbs` maps **every stored row** to a list entry
(`climbRows.map((climb) => summarizeClimb(...))`), and `ClimbSummaryDto` does not even
expose `groupId`. Each entry shows its own ascent's distance/gain/grade next to the
group's times climbed and best time — exactly the three screenshots. The existing test
`terrain-queries.test.ts` ("filters, sorts and summarizes...") encodes this: rows `a`
and `a2` of one group both appear in the list.

Probe 1 reproduces it: three rows, one group, `getClimbs` returns three entries, each
with `timesClimbed: 3`.

Same per-row behavior in:

- the overview stats strip ("Climbs" counts rows, "Total gain" sums every ascent),
- the overview map (one marker per row, stacked on the same road),
- the CSV export (`export-climbs-csv.ts`: "Export every stored climb"),
- the detail page, which shows the individual ascent's stats, so the "same" climb
  looks different on each duplicate entry (the attempts table below it does list all
  ascents of the group).

The named-climbs page (`/named-climbs`) does not have this problem: it lists one entry
per catalog climb.

## Finding 2 (algorithm robustness): the 80% mutual coverage splits on long lead-ins

The grouping rule itself has a sharp edge. Because coverage is mutual, a detected
ascent that carries extra length — typically a flat lead-in on the approach road that
`trimLeg` did not remove — fails to group once the extra exceeds roughly **25% of the
longer path**:

- Probe 2: trims within ~60 m of each other group together (the common case).
- Probe 3: a 160 m lead-in on an 800 m climb (960 m total, 20% extra) still groups;
  a 300 m lead-in (1100 m total, 37% extra) splits into its own group, even though the
  climb itself is fully covered. Coverage of the longer path by the shorter one drops
  to ~73%, below the 80% floor.
- Probe 4: the mutual test is also what keeps a 300 m climb inside a 2000 m climb
  apart (15% coverage one way). Any loosening must preserve this.

This is not what split the reported Berendries entries (they are already one group),
but it will produce genuine duplicate *groups* on rides where detection keeps a long
approach — short climbs are the most exposed, since a fixed metres of lead-in is a
larger share of a short climb.

## Options

### A. Collapse the overview by group (recommended, fixes the report)

Read-time change in `listClimbs` and friends; no migration, no matching changes.

- Expose `groupId` on `ClimbSummaryDto`; emit **one entry per group**, represented by
  one member row (candidates: the earliest ascent, the median-length ascent, or the
  ascent whose path best matches the catalog name), carrying the group's
  `timesClimbed`/`bestTimeMs` and the representative's distance/gain/grade.
- Stats strip counts groups; map plots one marker per group; CSV export gains a
  per-group mode (or keeps per-ascent rows by design, labelled as ascents).
- Detail page: keep the per-ascent stats but label them as one ascent, and/or add the
  group aggregates; the attempts table already lists every ascent of the group.
- Update the projections tests that currently assert one row per ascent.

### B. Make grouping containment-aware (fixes future duplicate groups)

Match when the shorter path is ≥80% covered by the longer one **and** the longer
path's uncovered extra is small in share (e.g. ≤25%) or flat in grade, instead of
requiring 80% in both directions. Trade-off, proven by probe 4: a purely
one-directional rule merges a short climb into any longer climb that contains it.
Needs calibration on real rides, the way `NAMED_CLIMB_MATCH` was calibrated
(`namedClimbs.archive.test.ts`). Existing rows keep their old `groupId`s until
re-analysis (`RecalculateAnalysis`).

### C. Stabilize detection trims

Reduce ride-to-ride trim variance in `trimLeg` (e.g. grade-crossing anchors with
hysteresis). Narrows the problem but cannot eliminate lead-in differences; detection
thresholds are themselves calibrated, so this is the riskiest lever.

## Recommendation

Do **A** now: it removes the reported duplicates without touching calibrated matching,
and it is a pure read-path change. Then collect real rides where one climb produced
two groups and calibrate **B** against them; skip **C** unless B's calibration shows
trim variance is the dominant cause.

---

## Implementation record (branch `analysis/climb-group-dedup`)

**A — implemented** (commit `7236702`): `listClimbs` collapses stored rows into one
entry per group. The representative ascent (median length, ties by ID) supplies
distance/gain/grade/category/path; times climbed and best time come from the whole
group; the name resolves from any member's catalog pass, then the athlete's name, then
the representative's made-up name. `ClimbSummaryDto` exposes `groupId`;
`ClimbOverviewDto` gains `totalGainM` (every listed ascent's gain, preserving the
strip's total-metres-climbed meaning) and `total` now counts distinct groups. The
detail page notes when its stats belong to one of several stored ascents. The CSV
export deliberately stays per ascent. Verified by updated projection tests, new
group-collapse tests, an e2e regression (two rides up one hill → one overview row, one
map marker, times climbed 2) and the full `check:prepush`.

**B — implemented in its share-based form** (this branch's second commit): the matching
rule is now two-clause — the shorter path must lie ≥80% covered inside the longer one,
and the longer path must either also reach 80% (the mutual rule, unchanged) or reach
**75% while the two paths share an end within 30 m** (`CLIMB_MATCH.minLongOverlap`).
The shared-end condition gates only the sub-80% band, so today's matches are untouched
and a strict interior overlap (no shared end) still never matches — the containment
invariant probe 4 measures is preserved. New matches are exactly the reported failure
mode: a lead-in or run-out one ride's detection kept, up to about a quarter of the
longer path. Probe 3 now shows a 250 m lead-in merging through the band where it
previously split, and a 400 m lead-in still splitting below the floor. Domain tests
cover the band, the endpoint gate, the floor and an A/B check that the band (not the
mutual rule) does the merging. The 75% floor is a starting default, not a calibration
on real rides; it widens the accepted partial-ascent band from 80% to 75% coverage
with a shared end. Existing rows keep their old `groupId`s until a terrain
re-analysis (Settings > Recalculate); bridging merges propagate meanwhile.

**B's grade-aware half — not implemented, needs a decision**: distinguishing a flat
lead-in from a partial ascent beyond the 25% band needs elevation-derived data (net
rise) inside the terrain worker, which collides with the tested invariant in
`terrain-in-worker.test.ts` that "only geometry and group cross, never times or stats".
Extending the worker sync with a derived net rise would change that invariant and its
test; it should happen only with explicit sign-off and calibration on real rides
(`namedClimbs.archive.test.ts` pattern). Probe 3's 400 m case measures where the
share-only rule stops.

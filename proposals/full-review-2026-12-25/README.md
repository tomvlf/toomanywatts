# Full app review and plan

Status: phase 1 merged to local main 2026-12-25; phase 2 merged to local main the same day (4d2a2e33); phase 3 merged to local main the same day (79aa1dfe); phase 4 merged to local main the same day (2d5d879c); phase 5 merged to local main the same day (2a246848), with the user's choices below. The guard is built (`e2e/history-reads.spec.ts`); its open points are in [handover-history-read-check.md](handover-history-read-check.md). Phase 3 differs from the plan below: summaries are kept per month, not per year; daily load is not stored, because it is cheap to work out from the summaries; samples stay as objects, because typed arrays would save at most 9 ms per activity page and need every stored activity rewritten. The one-climb timings below were taken on an error page (the test data missed fields); measured again on real-shaped data: 1,623 ms from the menu before phase 2, 265 ms after. Reviewed at `57a050a8`. Earlier reviews are in
`plans/archive`; their fixed findings are not repeated. This plan takes over options C, D and E of
`proposals/train-page-load-delay`.

## Verdict

The structure is sound: contexts are separated, tests and lint pass, and `npm audit` finds nothing.
There are two real problems:

1. **Some training numbers are wrong**, mostly for imported files. They feed the coach.
2. **Pages read the whole history again and again.** One 3,000-activity read takes 226 ms on a
   slowed-down processor, and Coach does it six times.

## A. Wrong or weakly supported numbers

"Proven" means a small test ran the app's own code. "Read" means seen in the code only.

| #   | Finding                                                                                                                                                                                                                   | Evidence                                                                                                                                                      | Where                                                                                                            |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A1  | Load, zones and power curves count samples as seconds, but imports keep the file's own spacing. A file with one point every 2 s gets half the load.                                                                       | Proven: 1 h at HR 150, LTHR 165 gives 82.6 at 1 s, 41.3 at 2 s, 20.7 at 4 s. At 2 s and slower, power load disappears.                                        | `shared-kernel/load-math.ts:52`, `analysis/domain/performance/compute.ts`, `outdoor/domain/services/imported.ts` |
| A2  | Fitness (CTL) drops activities scored by a sport's less common method, without counting them as left out. Each activity has only one method, so there is no double counting to avoid.                                     | Proven: alternating power and HR rides give CTL 20.7 instead of 40.3, with `leftOut: 0`.                                                                      | `analysis/application/queries/progress.ts`                                                                       |
| A3  | "Personal" fitness constants are derived from history length and load variation. Published methods fit them to repeated performance tests. Old values shift as history grows, and Coach uses 42/7 while Athlete does not. | Proven: 42/7 at 56 days, 35/5 from 365 days.                                                                                                                  | `progress.ts:50`                                                                                                 |
| A4  | The strain limit of 1000 was meant for half of a normal strain value, but the code already computes a normal weekly one. Ordinary 750 TSS weeks trigger the cut.                                                          | Proven: 600/week gives 851, 750/week gives 1290.                                                                                                              | `coaching/domain/services/guardrail-evaluators.ts:18`                                                            |
| A5  | Moving time on imports includes stops that sit inside a segment.                                                                                                                                                          | Proven: a 20-minute stop gives 140 instead of 120 minutes, and 24.7 instead of 28.8 km/h.                                                                     | `outdoor/domain/services/rollup.ts`                                                                              |
| A6  | Climbed metres on imports add up every small rise, noise included.                                                                                                                                                        | Proven on synthetic noise of ±0.5 m: 1,192 m on a flat 57.5 km. Real noise is smoother, so the real error is smaller and unmeasured.                          | `rollup.ts:27`                                                                                                   |
| A7  | Imported runs never get running load (rTSS), because grade is always null even when the track has altitude.                                                                                                               | Read                                                                                                                                                          | `imported.ts:62`                                                                                                 |
| A8  | Heart-rate load overrates easy rides.                                                                                                                                                                                     | Model: at intensity 0.6 it gives 56 per hour where power gives 36; at 0.8, 76 against 64.                                                                     | `load-math.ts`                                                                                                   |
| A9  | One missing heart-rate second removes decoupling. 30 auto-pauses in an hour remove power load (24 do not).                                                                                                                | Proven                                                                                                                                                        | `compute.ts:71`                                                                                                  |
| A10 | Goal plans grow in a straight line, with no ramp limit, no longest-session limit and no recovery weeks. The season planner has these.                                                                                     | Proven: gran fondo from 150 min/week goes 150, 183, 215 ... 508 in 12 weeks; the longest ride goes 75 to 89 (+19%) in week 2, against the app's own 10% rule. | `coaching/domain/services/goal-trajectory.ts:94`                                                                 |
| A11 | The week around New Year counts as two active weeks.                                                                                                                                                                      | Proven: rides on 30 Dec and 2 Jan give 2.                                                                                                                     | `goal-history.ts:153`                                                                                            |
| A12 | Goal history splits minutes by load method, so rides without power are left out of proven volume.                                                                                                                         | Read; known limit                                                                                                                                             | `goal-history.ts`                                                                                                |
| A13 | Evidence labels say "published" for 20% of weekly _minutes_ being hard. The 80/20 finding counts sessions; by time it is nearer 90/10.                                                                                    | Research                                                                                                                                                      | `docs/coach-evidence.md`                                                                                         |

Checked and reasonable: Coggan and Friel zones, Minetti running cost, road physics, critical speed,
taper, the 10% longest-session rule and the HRV baseline. FTP as 95% of 20 minutes is common but
imprecise: one study found a mean bias near 1% with wide individual limits, another found 91% fitted
better. Keep it, and label it as an estimate.

### Sources

Mostly read as abstracts and search excerpts, not full papers.

- Strain: [Foster 1998](https://scilit.com/publications/e31bb6480eb258196e899f1d8de4d3d2)
- Fitness constants: [impulse-response limits](https://pmc.ncbi.nlm.nih.gov/articles/PMC6090397), [2025 preprint](https://arxiv.org/html/2505.20859v1)
- Heart-rate load: [TrainingPeaks](https://help.trainingpeaks.com/hc/en-us/articles/204071944), [formula discussion](https://www.trainerroad.com/forum/t/formula-to-calculate-hrtss/22982)
- FTP: [bias against MLSS](https://pubmed.ncbi.nlm.nih.gov/30676826/), [review data](https://pmc.ncbi.nlm.nih.gov/articles/PMC7862708)
- Critical speed: [CS against MLSS](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC8505327/)
- Taper: [2023 meta-analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/), [Bosquet 2007](https://pubmed.ncbi.nlm.nih.gov/17762369/)
- 80/20: [measuring intensity distribution](https://www.fasttalklabs.com/technique/how-to-measure-intensity-distribution/), [quantification study](https://pmc.ncbi.nlm.nih.gov/articles/PMC4621419/)
- Longest session: [Frandsen 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110)
- Climbed metres: [Strava thresholds](https://support.strava.com/en-us/articles/15402093-elevation-on-strava-faqs)
- App shell: [web.dev](https://web.dev/articles/handling-navigation-requests), [Workbox](https://developer.chrome.com/docs/workbox/app-shell-model)

## B. Speed

Production build, 3,000 made-up activities and 6,000 climbs, processor slowed 6 times, phone-sized
screen, desktop disk. A real phone has not been measured. Times in ms.

| Page         | Opened from the menu | Longest freeze | First opened (cold) | Main cause                                     |
| ------------ | -------------------- | -------------- | ------------------- | ---------------------------------------------- |
| Coach        | 2576                 | 216            | 3154                | history read 6 times                           |
| Player       | 1497                 | 453            | 286 (placeholder)   | all climbs read twice                          |
| Home         | 1380                 | 260            | 1819                | history read 4 times                           |
| Activity     | 1308                 | 389            | 1234                | whole history and all climbs for one activity  |
| Climbs       | 1016                 | 526            | 1572                | all climbs and all job rows                    |
| Calendar     | 881                  | 227            | 1884                | history read 3 times                           |
| Named climbs | 711                  | 60             | 2045                | startup work                                   |
| Activities   | 620                  | 270            | 972                 | 2,779 elements on screen                       |
| Athlete      | 460                  | 147            | 1050                | history read twice                             |
| Settings     | 372                  | 116            | 691                 | all 9,024 job rows                             |
| Time machine | 358                  | 127            | 658                 |                                                |
| Heatmap      | 197                  | 0              | 498                 | fine                                           |
| Library      | 130                  | 51             | 833                 | fine                                           |
| One climb    | not measured         | 817 (cold)     | 2372                | all climbs and the whole history for one climb |

Cold numbers include a heatmap rebuild caused by the test data, so they are somewhat too high. The
made-up climbs lack some fields and the single-climb page rendered almost nothing: trust its reads,
not its drawing.

- **Weak signal is slower than no signal.** The service worker asks the network first, with no time
  limit, although the page is cached. A 4 s server delay means 4.2 s of blank screen; fully offline
  takes 0.2 s. (`src/service-worker.ts:25`)
- **Every start reads all job rows and keys**, even when nothing changed. (`RunAnalysisQueue.ts`)
- **The container sends files uncompressed**: 4.12 MB on first install. (`nginx.conf`, `Caddyfile`)
- **Storage format matters.** Reading 3,000 activities: 226 ms as today, 24 ms without curves in one
  row, 2 ms as plain columns. One 90-minute ride: 13 ms as objects, 1.2 ms as typed arrays.

## C. Code

| #   | Finding                                                                                                                                                                                           | Where                          |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| C1  | After you save an input or review the plan, Coach can show the old plan: the overview is cached for 5 s and no write clears it. Failed results are cached too. Read, not reproduced in a browser. | `composition.ts:1130`, `:1367` |
| C2  | A failed save of a workout bookmark is swallowed and reported as saved (breaks constraint 4).                                                                                                     | `composition.ts:1041`          |
| C3  | Backup export builds one giant string. Large histories probably exceed the browser limit of about 512 MB. Not reproduced.                                                                         | `backup.codec.worker.ts`       |
| C4  | `composition.ts` is 1,595 lines and loads all 10 contexts at the first call.                                                                                                                      | `composition.ts`               |
| C5  | Some Coach signals show `--` after a read error without saying so.                                                                                                                                | `routes/coach/signals.ts`      |
| C6  | Repeated logic (fitness decay loop, best-window search, validation helpers), unused exports such as `computeAcwr`, and two accessibility warnings in `RoadScene.svelte`.                          | several                        |

## Plan

Each phase is its own branch and can ship alone.

### Phase 1: correct numbers

1. Put samples on a 1-second grid before scoring. Fill short gaps up to a fixed limit; longer gaps
   stay missing, never zero. One shared function for imports and live rides. (A1, A9)
2. Count every scored activity once in fitness, and report the rest as left out. (A2)
3. Use 42/7 everywhere and remove the "personal" constants. (A3)
4. Moving time from speed and gaps; climbed metres with a threshold; grade from smoothed track
   altitude so imported runs get rTSS. (A5, A6, A7)
5. Fix the ISO week and the strain scale. (A11, A4)
6. Clear the overview cache on every plan write and never cache failures; report failed bookmark
   saves. (C1, C2)
7. Raise the analysis version **once**, so history is recomputed a single time in the background.

Done when the examples in table A are tests with the right values, and `coach-evidence.md` and
`coach-explained.html` match. Past load and fitness values will change.

### Phase 2: fast wins without a data change

1. Serve pages from the cached app first. Updates still wait for the existing prompt and never apply
   during a ride; license pages keep working.
2. Keep one in-memory copy of the activity list, shared by all pages and cleared on every write.
3. Read one climb by its key instead of all climbs.
4. Skip the job check at start when nothing changed.
5. Compress files at build time and serve them from the container.
6. Load the app core while the first page draws.

Done when no page reads the history more than once and a 4 s server delay no longer delays the page.

### Phase 3: pay at import

1. Store small activity rows without curves, one row per year. Pages read these; curves load only on
   the activity and curve views.
2. Store daily load, climb group summaries and neighbours when an activity is imported, edited or
   deleted.
3. Store samples as typed arrays.

This needs new migrations, a platform PR, and backup, restore and erase tests. The stored summaries
must be rebuildable from the originals.

### Phase 4: drawing and structure

1. Draw only the visible part of the activities list.
2. Move remaining work over 50 ms to workers.
3. Split `composition.ts` and `$lib/activity` per context.
4. Stream the backup export in parts. (C3)
5. Remove confirmed dead code and duplicates. (C5, C6)

### Phase 5: coach rules

Apply the decisions below, each with its evidence row. (A4, A8, A10, A12, A13)

### Guard

Turn `e2e-perf` into a CI check that counts history reads per page, since counts are stable and
timings on CI are not. Proposed goals with 3,000 activities on the slowed processor: any page within
500 ms from the menu, no freeze over 100 ms. These are goals, not predictions; check them on a real
phone after phase 2.

## Decisions

| Question                                 | Recommendation                                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Heart-rate load for easy rides           | Heart-rate-reserve method (TRIMP scaled to one hour at threshold) when resting and maximum HR are known; otherwise today's formula |
| Strain limit                             | Show it as information and stop cutting training on it; Foster's thresholds were individual                                        |
| Goal plans                               | Cap growth, apply the 10% longest-session rule and add real recovery weeks; say so when the goal date is too close                 |
| Hard share of the week                   | Keep the rule, relabel it as the app's own choice                                                                                  |
| FTP that never falls after a typed value | Suggest a lower value and let the athlete accept it                                                                                |

Chosen by the user on 2026-12-25: heart-rate reserve, strain as information, a suggested lower FTP
(already on the Athlete page; the review missed it), and for goal plans **only a warning**, not the
recommended cap. The hard share is relabelled.

## Checks

Passed: build, 3,201 unit tests (3 skipped), 81 architecture tests, lint, type check (2 accessibility
warnings), `npm audit`. Not run: the full browser suite, the PWA and container checks, coverage
floors, a real phone. Unknown: how many real imported files have spacing above 1 s (A1).

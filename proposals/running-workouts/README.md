# More running workouts for the catalog

Status: **implemented**. Internet research was performed on 2026-12-23; the nine workout
files below were generated on 2026-12-23 and validated with `npm run workouts:index`
(4082 workouts, 0 skipped). No source code was changed.

Related context: `workouts` (`src/lib/contexts/workouts/data/running/`).

## 1. Current catalog coverage

The app currently has **10 running workouts**, all duration-based with speed as
% of threshold:

| Category | Workouts | Intensity used (% of threshold speed) |
| --- | --- | --- |
| `endurance` | Easy 45 min, Easy 60 min, Long 90 min, Long 120 min | 65–79 |
| `recovery` | Recovery 30 min | 70 |
| `tempo` | Tempo 3x10 min | 90 (recovery 70) |
| `test` | Threshold test 30 min | 100 |
| `threshold` | Threshold 2x15 min, 4x8 min | 97–99 (recovery 70) |
| `vo2max` | VO2max 6x3 min | 108 (rest 68) |

Missing compared to common coaching practice: fartlek, hill repeats, strides,
progression runs, cruise intervals, VO2max ladders, 30/30s, and marathon-pace
segments inside long runs.

## 2. What the internet research supports

| Source | Useful finding |
| --- | --- |
| [RunFitCoach — Running workouts explained](https://www.runfitcoach.com/blog/running-workouts) | The classic nine workout types: easy, long, strides, tempo, threshold intervals, VO2max intervals, fartlek, progression runs, hills. Threshold intervals are typically 3–5 min at just over tempo pace with ~90 s jog. |
| [RunCulture — VDOT running method](https://runculture.com/learn/running-methods/zones-and-quality-vdot/) | Jack Daniels' five zones (Easy, Marathon, Threshold, Interval, Repetition). Marathon pace sits clearly below threshold; interval pace clearly above. Supports mapping M-pace to ~85% and I-pace to ~105–110% of threshold speed. |
| [Running Front — Fartlek examples](https://www.runningfront.com/fartlek-training-examples/) and [Canadian Running Magazine — Moneghetti fartlek](https://runningmagazine.ca/sections/training/change-up-your-run-with-the-moneghetti-fartlek/) | The Mona fartlek (Steve Moneghetti): 2 x 90 s, 4 x 60 s, 4 x 30 s, 4 x 15 s hard with easy float recoveries, faster in each set. ~20 min of continuous play, doable anywhere. |
| [Runners World — Hill training workouts](https://www.runnersworld.com/uk/training/motivation/a775792/10-best-hill-training-workouts/) and [Outside — Hill repeat progression](https://run.outsideonline.com/training/workouts/hill-repeat-progression/) | Hill reps at 1500–3K effort (above threshold, below VO2max ceiling), 6–10 x 45–90 s uphill, walk/jog back down. Effort-based, not pace-based. |
| [SportsMonkie — Interval workouts](https://sportsmonkie.com/interval-running-workouts/) | Cruise intervals (steady marathon-pace reps), 30/30s (30 s fast / 30 s float), ladders (5/4/3/2/1 min with equal recoveries), and 200 m strides after easy runs. |

## 3. Proposed additions

All intensities are % of threshold speed, matching the existing scale
(recovery 70, easy 78, tempo 90, threshold ~98, VO2max ~108).

| # | Proposed workout | Category | Structure | Intensity |
| --- | --- | --- | --- | --- |
| 1 | Easy run with strides 45 min | `endurance` | 10 min warmup, 25 min easy, 6 x (20 s fast + 100 s jog), 5 min cooldown | easy 78; strides ~95 |
| 2 | Progression run 40 min | `endurance` | single step, speed ramps 70 → 90 over 40 min | ramp 70→90 |
| 3 | Long run with marathon-pace segments 90 min | `endurance` | long run with 2 x 10 min at M-pace inside | 79 base, 85 segments |
| 4 | Mona fartlek | `fartlek` (new) | 10 min warmup, then 2x90 s, 4x60 s, 4x30 s, 4x15 s hard / equal float, cooldown | hard 100→105 per set, float 70 |
| 5 | Hill repeats | `fartlek` (new) or `threshold` | 15 min warmup, 6 x (60 s hard uphill + 60 s walk/jog down), cooldown | ~103 (1500–3K effort) |
| 6 | Cruise intervals 3x8 min | `tempo` | 15 min warmup, 3 x (8 min + 2 min jog), cooldown | 85 (M-pace), recovery 70 |
| 7 | Continuous tempo 20 min | `tempo` | 15 min warmup, 20 min steady, cooldown | 90 |
| 8 | VO2max ladder 5-4-3-2-1 | `vo2max` | 15 min warmup, pyramid 5/4/3/2/1 min with equal jog recovery, cooldown | 108, recovery 68 |
| 9 | 30/30s | `vo2max` | 15 min warmup, 12 x (30 s fast + 30 s float), cooldown | 100–105, float 70 |

Notes and open decisions:

- **Hill repeats need terrain, which the format does not model.** The workout can
  prescribe the effort (duration + % threshold), but the app cannot tell the athlete
  "find a hill". Decide whether to include it as effort-only or skip it until the
  format supports terrain/elevation hints.
- **Strides are normally appended to an easy run**, so option 1 is a combined
  workout rather than a standalone strides session.
- The Mona fartlek gets faster in each set; this needs either four separate repeat
  blocks with rising intensity (expressible today) or a new "ramp per set" feature
  (not proposed here).
- Distances (400 m/800 m repeats, Yasso 800s) are not expressible in the current
  duration-based format and were deliberately left out.

## 4. Generated files

All nine were created under `src/lib/contexts/workouts/data/running/` and pass the
index build. Deviations from the table in section 3:

| File | Category used | Notes |
| --- | --- | --- |
| `endurance/run-easy-strides.json` | `endurance` | Strides at 94% so the workout calibrates as easy; 52 min total. |
| `endurance/run-progression-40min.json` | `endurance` | 40 min main ramp 70→90; 55 min total with warmup/cooldown. |
| `endurance/run-long-m-pace-90min.json` | `endurance` | 90 min total, matching the existing long runs. |
| `threshold/run-fartlek-mona.json` | `threshold` | No `fartlek` category exists in `INDEX_CATEGORIES`; hard sets rise 100→106% so emphasis calibrates as threshold. |
| `vo2max/run-hill-repeats-6x60s.json` | `vo2max` | Included effort-only as decided; description tells the athlete to find a hill. 6 x 60 s at 105%. |
| `tempo/run-cruise-3x8min.json` | `tempo` | Reps at 88% (upper marathon pace) so emphasis calibrates as tempo instead of endurance. |
| `tempo/run-tempo-20min.json` | `tempo` | Straight 20 min at 90%. |
| `vo2max/run-vo2-ladder.json` | `vo2max` | 5/4/3/2/1 min at 108% with equal 68% jog recoveries. |
| `vo2max/run-30-30s.json` | `vo2max` | 12 x 30 s at 105% with 30 s floats. |

All files use the catalog-wide 10 min warmup (65→78%) and 5 min cooldown (75→65%).
Calibration check: every workout's folder category matches its computed emphasis
and difficulty in `static/workouts/index.json.gz` (gitignored build output).

Not done: no branch or commit was created (the working tree had unrelated
uncommitted changes on `main`), and adding a dedicated `fartlek` category would
require extending `INDEX_CATEGORIES`/`LIBRARY_CATEGORIES` plus UI filters — left
as a possible follow-up.

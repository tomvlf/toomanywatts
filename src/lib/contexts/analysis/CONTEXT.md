# analysis

## Glossary, subdomains, aggregates and invariants

Recording: performance (power curve, Eddington, best efforts, FTP, CTL/ATL/TSB) and terrain (heatmap and climbs, only with a track). One repository; independent workers; no sibling internals.

Sport descriptors select metrics. Contiguous seconds drive duration and distance efforts.
Eddington counts whole minutes at or above the same number of W or km/h. Decoupling
compares paired intensity/HR ratios between halves (speed for Pa:HR). Climbs are rising spans detected on a resampled, smoothed
profile and are matched against a named catalog of licensed climb packs (detected climbs
can also be named by the athlete). A hill climbed before is recognized geometrically,
by point-to-path distance and covered overlap.

Local load estimates (not vendor-equivalent): 100 points/hour at threshold. Power uses
the fourth-power mean of 30-second rolling means relative to FTP. rTSS integrates squared
speed intensity with Minetti running cost relative to level (grade -45% to +45%); hrTSS
weighs the heart rate reserve (Banister's impulse, 100 for an hour at threshold HR) when resting
and maximum HR are known (`domain/heart-range.ts`), else squared HR relative to threshold HR. The
queue scores those activities again when the range clearly moved. Every rule counts seconds:
`everySecond` (shared kernel) first puts samples on whole seconds, so a file that stores a
reading every few seconds scores like one that stores each second. Require 80% usable
seconds; only measured seconds contribute to pace/HR load. Preserve method and reason.
Imported runs take their grade from the linked track's altitude (outdoor readTrackGrades).
PMC is per sport and method and runs to today: a day without an activity is rest (zero load),
so fitness and fatigue decay through breaks. An unscored activity is left out and
counted, and the 42/7-day estimate (the same constants for everyone) carries on. An
all-sports PMC (readCombinedProgress) adds every scored activity once, whatever its sport and
method, and names the sports and methods it added; it is a rougher estimate. Swimming sTSS uses
cubic speed relative to CSS per active pool length, excluding rest. CSS comes from the best
200/400 m efforts in 90 days, with slower 800/1,500 m evidence when present. A typed swim uses
distance and time with the CSS in effect on its date; without CSS its RPE is preserved but load
stays null. A swim is typed in the sheet `ui/TypedSwimSheet.svelte`, opened from Home, Activities and the
pool page. Speeds above the sport's `topSpeed` are refused. A row is scored by watts against rowing's own FTP
(powerTSS), never the one of the bike; its speed is written as a split per 500 m (`paceShownOver`) and its
cadence as strokes. Swimming and rowing are `level`: climbing stays null. Neither has zone tables
(`zoneTables`), because no source gives them. The activity page lists the stretches between the
rests of a pool swim (`swimRepeats`), in metres and per 100 m. Typed recordings are excluded from background analysis and every upload path. The Athlete page
(Your body) reads its newest point (readCombinedForm) for the day's words, Coach reads the same,
and Home its days (`formStatus` in `ui/athlete/bottle.ts`), because fatigue carries across sports.

## Feature reference

Terrain detection, the background analysis queue, climb
detection and grouping, named climbs and catalog packs, athlete-named climbs, the
activities pages and the activity detail streams, the heatmaps, the Athlete page (Your body), the
Time machine (Sunny side), threshold history and
the FTP/pace/HR estimators, athlete inputs (wellness, recording coverage, session RPE,
morning readings) and the aerobic signals are specified in
[REFERENCE.md](./REFERENCE.md). Read the section for the feature you are changing; do
not read the whole file.

- Events: WellnessCheckedIn RecordingCoverageDeclared SessionEffortRated TypedSwimRecorded ActivityDeleted
  ThresholdsChanged WeightsChanged FtpEstimated AnalysisProgress AnalysisQueueDrained
- Use cases (including planned): ComputePerformance AnalyzeTrackTerrain GetClimbs GetClimb
  WishForClimb GetClimbAttempts GetClimbAtlas GetClimbTimes GetClimbHeights GetClimbGround GetNamedClimb
  RecordWellnessCheckIn DeclareRecordingCoverage AddTypedSwim
  RateSessionEffort BuildHeatmapOverview GetHeatmapOverview RefreshHeatmaps FindActivitiesOnRoad RecordThresholdEntry RecordPastWeights EditThreshold RecordEstimatedPace
  RecordEstimatedHr
  EstimateFtpHistory RaiseFtpFromRecording AnalyzeRecording RunAnalysisQueue
  RecalculateAnalysis ReadActivityCalendar ReadActivityDetail OpenActivityStreams DeleteActivity
  ReadDoubles
- Ports: RecordingRepository WellnessRepository RecordingCoverageRepository SessionEffortWriter TypedSwimWriter ClimbRepository ClimbWishRepository HeatmapOverviewRepository ThresholdHistoryRepository AnalysisJobRepository RecordingAnalysisWriter RecordingSamplesReader ActivityStreamsPort RoadSearchPort

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=analysis npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

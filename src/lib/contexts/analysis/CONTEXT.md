# analysis

## Glossary, subdomains, aggregates and invariants

Recording: performance (power curve, Eddington, best efforts, FTP, CTL/ATL/TSB) and terrain (heatmap, climbs, segments only with track). One repository; independent workers; no sibling internals.

Sport descriptors select metrics. Contiguous seconds drive duration and distance efforts.
Eddington counts whole minutes at or above the same number of W or km/h. Decoupling
compares paired intensity/HR ratios between halves (speed for Pa:HR). Terrain segments
are uninterrupted GPS spans and climbs are rising spans, not matches against a catalog.

Local load estimates (not vendor-equivalent): 100 points/hour at threshold. Power uses
the fourth-power mean of 30-second rolling means relative to FTP. rTSS integrates squared
speed intensity with Minetti running cost relative to level (grade -45% to +45%); hrTSS
uses squared HR relative to explicitly supplied threshold HR. Require 80% usable windows
or samples; only measured seconds contribute to pace/HR load. Preserve method and reason.
PMC is per sport and method, starting a new 42/7-day estimate after unknown days.

- Public coaching queries expose recording ID, duration and TSS for review, plus
  timestamp, plan-session association, load zones, session-RPE and wellness
  evidence for adaptation. Missing measurements remain null. Recording coverage
  is complete only from the athlete's declared start date (`analysis.coverage`,
  one row, withdrawable); windows starting earlier stay incomplete. Wellness is
  entered only in this app, so a successful read of `analysis.wellness` is
  complete. No absence is interpreted as zero.
- Plan generation reads a per-sport, per-load-method training-history snapshot:
  dated at the newest recording, weekly-averaged minutes and TSS over the four
  weeks ending there, the longest session, the newest entered FTP and an
  explicit sufficiency assessment (positive recent volume plus a usable
  calibration for that method). Simulations and undated recordings never
  contribute; missing measurements stay null and snapshot freshness stays the
  consumer's decision.
- Athlete inputs: one Hooper check-in per UTC date (sleep, fatigue, stress,
  soreness, each 1 best to 7 worst or null; at least one answer), a recording
  coverage statement (UTC date, not in the future), and session RPE on a real
  saved recording (CR-10 integer 0-10 or null; simulations rejected). Saving any
  input rechecks the latest plan through Coaching's adaptation command.
- For newly recorded cycling activities with entered FTP, the worker stores
  measured-power zone minutes: Z1-Z2 at or below 75% FTP, Z4+ above 90% and
  Z5+ above 105%. Seconds without power are not counted; the field is absent
  without FTP or power.
- For newly recorded cycling activities with entered FTP, the performance
  worker stores a compact lower bound of observed seconds above 105% FTP and
  their timestamp bounds. Missing power and gaps do not add time. Coaching
  receives the summary, not raw samples; simulations are excluded.
- The activity FTP preview reads only the saved 8- and 20-minute best mean
  power summaries from the worker. A missing duration stays null; no samples
  are rescanned. Non-cycling activities and simulations are excluded.
- Events: FitnessUpdated WellnessCheckedIn RecordingCoverageDeclared SessionEffortRated
- Use cases (including planned): ComputePerformance AnalyzeTerrain RecordWellnessCheckIn
  DeclareRecordingCoverage RateSessionEffort
- Ports: RecordingRepository WellnessRepository RecordingCoverageRepository SessionEffortWriter

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=analysis npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

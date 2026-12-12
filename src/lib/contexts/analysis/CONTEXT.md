# analysis

## Glossary, subdomains, aggregates and invariants

Recording: performance (power curve, Eddington, best efforts, FTP, CTL/ATL/TSB) and terrain (heatmap, climbs, segments only with track). One repository; independent workers; no sibling internals.

- Public coaching queries expose recording ID, duration and TSS for review, plus
  timestamp, plan-session association, load zones, session-RPE and wellness
  evidence for adaptation. Missing measurements remain null. Adaptation queries
  mark recording coverage incomplete until import completeness is tracked, and
  wellness coverage remains incomplete because no local wellness source exists;
  neither absence is interpreted as zero.
- Events: FitnessUpdated
- Use cases (including planned): ComputePerformance AnalyzeTerrain
- Ports: RecordingRepository

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=analysis npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

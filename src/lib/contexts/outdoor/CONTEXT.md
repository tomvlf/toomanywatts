# outdoor

## Glossary, subdomains, aggregates and invariants

Track: batch smoothed elevation samples at ~1 Hz; show auto-pause after sustained near-zero speed. Route: GPX via ACL; track worker.

The GPX ACL now exposes the shared `Result<RouteDraft>` parser: one track/route, separate
segments, nullable name/sport/altitude/time. Unsupported or corrupt input is an error, never an
empty path. Application import/storage remains a separate use case; do not flatten segment
gaps or run the bounded XML/feature conversion on a ride's main thread.

Track and Route carry a sport ID (legacy omission means ride). Start one tracking worker per
session. The stream supplies timestamped fixes; five seconds below the descriptor's m/s limit
pauses tracking. GPS gaps over three seconds reset the dwell and elevation baseline. Grade is
rise/run over measured 10-30 m spans; missing altitude is never assumed flat.

- Events: TrackStarted TrackSegmentBuffered TrackSaved RouteImported
- Use cases (including planned): StartOutdoorTracking RecordTrackPoint SaveTrack ImportGpxRoute PlanRoute
- Ports: TrackRepository RouteRepository LocationGateway

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=outdoor npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

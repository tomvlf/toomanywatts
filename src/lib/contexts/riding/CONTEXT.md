# riding

## Glossary, subdomains, aggregates and invariants

RideSession: indoor ERG or outdoor GPS via LocationGateway with live map. Timer worker and recovery checkpoints. SessionSaved may reference a track ID.

`StartSession` uses sport capabilities rather than IDs. Sensor speed (km/h) takes priority
over GPS (m/s) for 1.5 seconds, never adding both distances. One timer tick records at most
one second; delayed ticks leave gaps. Paused fixes suppress recording. `SaveSession` normalizes
legacy sport omissions to ride and keeps event payloads unchanged.

- `SaveSession` stores an immutable ride session before publishing
  `SessionSaved`. The event references the recording ID and may include both
  `planId` and `plannedSessionId` when explicitly started from a planned
  session; unplanned rides omit both. Identical retries are safe and republish
  the event so local subscribers can recover from an interrupted notification.
- Events: RideStarted RideModeSelected IntervalCompleted SessionSaved
- Use cases (including planned): StartRide SaveSession
- Ports: ClockPort

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 280 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=riding npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

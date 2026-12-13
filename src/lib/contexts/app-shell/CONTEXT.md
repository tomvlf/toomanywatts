# app-shell

## Glossary, subdomains, aggregates and invariants

Shell: supported Chromium browsers over HTTPS only. Reject iOS, Safari and Firefox trainer paths. Mobile tabs below 700px; prompt for updates outside rides only. Lazy Leaflet and uPlot.

The cockpit starts with ride and requests GPS only on explicit outdoor start. Connected devices
and simulated readings are separate sources. Simulations are marked in history. Use the registry
for units, control choices and metric visibility. Progress keeps load methods separate. The last
selection lives in memory, not in a query string or service worker cache. Settings hosts the
Strava import flow: a chosen archive or activity file runs through Outdoor's import use case in
the codec worker, with a two-step progress bar (reading files, then saving activities: count,
measured activities per second and a rounded time left, redrawn at most every 250 ms),
honest per-entry reasons and a link to the imported
activity history; nothing leaves the device.

- Events: PlatformChecked
- Use cases (including planned): CheckPlatform RegisterPwa
- Ports: ClockPort

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 280 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=app-shell npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

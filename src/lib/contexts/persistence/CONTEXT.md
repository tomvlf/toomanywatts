# persistence

## Glossary, subdomains, aggregates and invariants

Snapshot: compressed SHA-256; versioned JSON v3 includes tracks and chat but never keys. Browser persistence and quota in Settings. Migrations in filename order.

- Events: SnapshotCreated
- Use cases (including planned): Backup Restore Erase
- Ports: DatabasePort

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=persistence npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

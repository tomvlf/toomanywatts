# workouts

## Glossary, subdomains, aggregates and invariants

Workout: immutable, stable ID; append missing records only. The editor generates a local UUID.
`SaveWorkout(repository, bus, registry?)` validates the entire workout before writing and
publishes `WorkoutAdded` only after verifying the stored row.

- Each step has positive `minutes` and one `target`: `{ kind: 'power', watts }`,
  `{ kind: 'pace', min, max }` in seconds/km (fastest first), or `{ kind: 'hr', min, max }`
  in bpm. The sport's unit enables power or pace; its HR sensor enables heart rate.
- Keep original `Ride`/`Run` labels and `{ minutes, percent }` rows unchanged.
  Resolve descriptors for display only. Never infer watts, speed or pace from percentages.
- The ZWO ACL accepts explicit `bike` files only. `SteadyState` and `IntervalsT` keep their
  relative FTP targets. Reject unsupported blocks instead of approximating them.
- Events: WorkoutAdded
- Use cases: ListWorkouts GetWorkout SaveWorkout
- Ports: WorkoutReader WorkoutRepository

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=workouts npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

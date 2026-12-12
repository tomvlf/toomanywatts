# devices

## Glossary, subdomains, aggregates and invariants

Sensors and smart trainers behind one `DeviceGateway` port (`domain/ports.ts`). A `SensorSample` carries power, cadence, speed and heart rate; anything not measured is `null` and shows `--`. A `ControlTarget` (ERG W 0–2000, resistance % 0–100, slope % −40–40) is validated in the domain and rejected, never clamped. The `ConnectionBoard` aggregate holds one live connection per protocol; the `reconnector` domain service retries a dropped link immediately, then after 1, 2, 5, 10 and 30 s (repeating), driven by an injected `DeviceClock`, and re-applies the last accepted target. Also implements outdoor `LocationGateway`. Explicit permission first: Web Bluetooth/Serial open the browser picker from a user gesture and never auto-connect a new device.

- Events: DeviceConnected, DeviceDisconnected (`user` | `lost`), SensorSample (raw rate; riding throttles), ControlRejected
- Use cases: ScanDevices, ConnectDevice, DisconnectDevice, SetTrainerMode, ForgetDevice; query GetConnectionStatus (live rows + saved devices)
- Ports: DeviceGateway, GatewayLookup, DeviceRegistry (idb `devices.saved`, saves batched per tick), DeviceClock, ClockPort
- Fakes: `SimulatedTrainerGateway`, `manualClock` and `memoryRegistry` are exported from `domain/ports.ts`, so other contexts' tests can use them. The simulator lives in the domain because it is pure and clock-driven.

## Gateways

| Gateway                                         | Protocol    | Control                | Telemetry                 |
| ----------------------------------------------- | ----------- | ---------------------- | ------------------------- |
| SimulatedTrainerGateway (`domain/simulator.ts`) | `simulator` | ERG, resistance, slope | power, cadence, speed, HR |

Wiring: `module.ts#devices()` builds the use cases; `$lib/composition#devices()` loads it lazily. UI: `ui/DevicePicker.svelte` (Settings) and `ui/ConnectionBadge.svelte`.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks or 200 KB gzip initial JS. Lazy modules/data, workers for compute, streamed imports, capped canvas uPlot, GPS ~1 Hz (high accuracy only navigating), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

Domain code never touches `navigator.bluetooth`/`navigator.serial`; browser APIs live in `infrastructure/gateways/`. Gateways do not own connection state or reconnect policy. No wake lock, no polling: only the device's own notifications.

## Test

`CTX=devices npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`, `npx playwright test e2e/devices.spec.ts` (simulator only, no hardware).

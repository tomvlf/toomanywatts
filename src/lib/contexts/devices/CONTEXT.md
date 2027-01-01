# devices

## Glossary, subdomains, aggregates and invariants

Sensors and smart trainers behind one `DeviceGateway` port (`domain/ports.ts`). A `SensorSample` carries power, cadence (rpm or steps/minute), speed (km/h) and heart rate; anything not measured is `null` and shows `--`. `capabilitiesFor(sport)` intersects hardware capabilities with the sport descriptor. A `ControlTarget` (ERG W 0–2000, resistance % 0–100, slope % −40–40, speed km/h 0–40, incline % −40–40) is validated in the domain and rejected, never clamped. The `ConnectionBoard` aggregate holds one live connection per protocol; the `reconnector` domain service retries a dropped link immediately, then on a doubling backoff of 1.5, 3, 6, 12, 24 and 30 s (the last repeating), driven by an injected `DeviceClock`. Only cycling targets are restored. Also implements outdoor `LocationGateway`. Explicit permission first: Web Bluetooth/Serial open the browser picker from a user gesture and never auto-connect a new device.

- Events: DeviceConnected, DeviceDisconnected (`user` | `lost`), SensorSample (raw rate; riding throttles), ControlRejected
- Use cases: ScanDevices, ConnectDevice, DisconnectDevice, SetTrainerMode, ForgetDevice; query GetConnectionStatus (live rows + saved devices)
- Ports: DeviceGateway, GatewayLookup, DeviceRegistry (idb `devices.saved`, saves batched per tick), DeviceClock, ClockPort
- Fakes: `SimulatedTrainerGateway`, `manualClock` and `memoryRegistry` are exported from `domain/memory.ts`, so other contexts' tests can use them. The simulator lives in the domain because it is pure and clock-driven.

## Gateways

| Gateway                                             | Protocol                           | Control                                  | Telemetry                                        |
| --------------------------------------------------- | ---------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| SimulatedTrainerGateway (`domain/simulator.ts`)     | `simulator`                        | descriptor indoor controls               | cadence, speed, HR; bike power                   |
| FtmsGateway (`infrastructure/gateways/ble/ftms.ts`) | `ftms` (0x1826)                    | as advertised in Fitness Machine Feature | Indoor Bike Data 0x2AD2, Treadmill Data 0x2ACD or Rower Data 0x2AD1 |
| HeartRateGateway (`gateways/ble/gatt-sensors.ts`)   | `hrs` (0x180D)                     | none                                     | HR                                               |
| CadenceSpeedGateway                                 | `cscs` (0x1816)                    | none                                     | cadence, speed (wheel 2.105 m)                   |
| CyclingPowerGateway                                 | `cps` (0x1818)                     | none                                     | power, cadence, speed                            |
| FootpodGateway                                      | `rscs` (0x1814)                    | none                                     | RSC 0x2A53 speed and cadence                     |
| ObcGateway (`gateways/ble/obc.ts`)                  | `obc` (`d273f680…`)                | none (buttons, haptics)                  | button presses (`ControllerButton`)              |
| Planned: ANT+ FE-C over Web Serial                  | `ant-fec`                          | —                                        | —                                                |

`ConnectAnyDevice` opens one picker filtered on every Bluetooth gateway's services (`gateways/ble/detector.ts`), connects, probes which supported services the device really exposes, and lets the pure `detectProtocol` choose one protocol (FTMS, CPS, CSCS, HRS, RSCS in that order, so a trainer that also exposes power is connected once). The picked device is handed to that gateway with the link open; a device without a supported service is disconnected and reported. `ReconnectSavedDevices` runs when a ride or run starts with real sensors: it reopens the newest remembered device per protocol (one protocol per device, never the simulator) without a picker, because gateways only open devices the browser still permits; links already live are left alone, a failure is reported to the cockpit, and a new device always needs the picker. Web Bluetooth gateways share `ble-gateway.ts` (picker, GATT connect with a 20 s timeout, drop detection, previously permitted devices via `getDevices()`) and `command-channel.ts` (one command at a time; a reply that does not come within 30 s fails the command and blocks every later one until the device reconnects). Byte codecs are pure modules in `infrastructure/acl/`. FTMS asks for control, then sends Start/Resume without waiting for it: a refused or unanswered Start becomes a notice on the connection row (`onNotice`, `ConnectionStatus.notice`) while telemetry continues. Control is lost on Fitness Machine Status Reset (0x01) or Control Permission Lost (0xFF), or on a Control Not Permitted (0x05) reply; the row says so, and the next command first sends Request Control again (one request shared by waiting commands). ERG outside the Supported Power Range becomes the nearest allowed watts, with a notice; a bike without a control point connects as a sensor only. Resistance is sent as a whole percent byte like most trainers, although the spec says 0.1 resolution. The Wahoo WCPS protocol was retired: a device saved under it is listed with a step to reconnect it as FTMS. CSC/CPS cadence and speed come from counter deltas with wraparound: the first event is only a baseline (null, unlike a zero baseline); no new revolution for 3 s is a measured stop (0).

FTMS Start/Resume is **bike only**. Treadmills never receive automatic start, speed or incline commands, including after reconnect. Explicit `setSpeedTarget(kmh)` and `setIncline(percent)` require the corresponding feature and a readable supported range (0x2AD4/0x2AD5); reject off-step targets. A treadmill without usable controls can still stream speed and optional HR. Neither the footpod nor the treadmill produces cycling power.

A rowing machine (`docs/clean-room/rower-data.md`) only reports: watts, strokes per minute, its own pace and heart rate. The app never asks it for control and never writes to it. One moment may come in several notifications (`openRower` joins them). A machine that also has Indoor Bike Data stays a bike. Not tried on a real machine.

`devices({ ..., sport?, registry? })` configures the simulator. `SimulatedTrainerGateway({ clock, sport, registry, script })` accepts a `RideScript` or `RunScript`; a pace descriptor defaults to 12 km/h with cadence and HR and null power. For `row` the script's watts give the speed (`shared-kernel/rowing.ts`), and no command is accepted. Omitting sport preserves the bike ramp. The road model behind simulated speed (`ROAD_DEFAULTS`, `resistivePower`, `speedFromPower`) lives in `shared-kernel/road-model.ts`, shared with riding's virtual shifting; `domain/simulator.ts` re-exports it.

OpenBikeControl (MIT, `github.com/OpenBikeControl/openbikecontrol-protocol`) is BLE only here: the controller advertises service `d273f680-d548-419d-b9d1-fa0472345229` and the app is the central; the mDNS/TCP transport cannot run in a browser. `acl/obc.ts` decodes Button State notifications (`0x01`, then ID and state pairs: 0 released, 1 pressed, 2-255 analog) and refuses odd or wrong-type bodies; it encodes App Info (`0x04`) and haptic requests (`0x03`). The gateway (DeviceKind `controller`) writes App Info with the button IDs TMW handles (a refusal is a notice; every button then still arrives), subscribes to Button State and publishes only the press edge (`domain/services/press-edges.ts`: released → pressed, or a new Gear Set gear, 1-based: `0x02` is gear 1, `0x01` no change) as `ControllerButton { id, protocol, button, value }`. Malformed messages, releases and repeats are dropped. `haptic(pattern)` writes the haptic characteristic when the controller has one; `ControllerHaptic` refuses when no controller is connected. A reconnect restores only the button subscription, never a command. The detector ranks `obc` last, so a trainer that also offered it connects as a trainer. Only controllers that advertise the OBC service over BLE appear: whether a bridge app such as BikeControl does this for Zwift Click/Play, Di2 or AXS was not confirmed (December 2026); the Zwift-proprietary protocol is not implemented.

The outdoor GPS gateways have a native counterpart for the Android shell:
`infrastructure/gateways/location-native.ts` implements the outdoor `LocationGateway` port
over the `RideRecorder` plugin contract (`recorder-plugin.ts`, injected by the shell into
`Capacitor.Plugins`, never imported into the web bundle). The Java foreground service in
`android/` owns GPS while the screen is off and buffers fixes for `drain()`; both gateways
share the pure ride clock `shared-kernel/fix-clock.ts`, so throttling and clock-shift
behavior is identical on web and native. The service asks for both fine and coarse location
(Android 12 and later ignore a request for fine alone), gets a position before it reports
"recording", and says so when location is switched off during a ride. The app side fetches
fixes one `drain()` at a time and counts sessions, so a start that finishes after a stop is
stopped again. Composition selects the gateway per platform
(`composition/outdoor.ts`).

The Bluetooth gateways likewise have a native transport for the Android shell:
`infrastructure/gateways/ble/ble-native.ts` implements the very same Web Bluetooth
interfaces (`web-bluetooth.ts`) over the `BleTransport` plugin contract
(`ble-transport.ts`, injected like the recorder plugin). The Java plugin in `android/`
moves raw GATT bytes only — scan/pick, connect, discover, read, write and notifications —
so every profile above, the detector, the command channel and the ACL codecs run
unchanged on Android; notifications re-enter as `characteristicvaluechanged` events and
link loss as `gattserverdisconnected`. Android allows one GATT operation at a time, so the
transport queues them (`Turns`), and a missing service or characteristic is a `NotFoundError`
like on the web. Every plugin method takes one object, as Capacitor requires;
`tests/agentic/android-plugins.test.ts` compares the TypeScript contracts with the Java
methods. Reconnections without a picker use bonded devices
plus ones picked this session; anything else gets the honest pick-again error. Composition
selects the resolver per platform (`composition/ble.ts`), and the web path stays the
existing `browserBluetooth` default.

## Fixtures and hardware
Codec tests replay recorded byte traces from `infrastructure/__fixtures__/*.json` and assert decode and encode byte-exactly. Each file names its source. `__fixtures__/fake-bluetooth.ts` is a scripted GATT peripheral for gateway tests. CI never touches hardware.

Manual run with a real trainer: wake the trainer, close other apps holding it (Zwift, the vendor app), then run `TMW_HARDWARE=1 npx playwright test e2e/devices.spec.ts` in a desktop session. Pick the trainer in the Chromium chooser within 60 s. The test sets ERG 150 W and waits for live power. To check by hand instead, run `npm run dev`, open Settings › Devices over HTTPS, connect, apply ERG, then switch the trainer off to watch the badge go to Reconnecting and back.

Wiring: `module.ts#devices()` builds the use cases; `$lib/composition#devices()` loads it lazily. UI: `ui/DevicePicker.svelte` (Settings) and `ui/ConnectionBadge.svelte`.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI reads only; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. The app shell remains usable without a Bluetooth or GPS API; report unavailable device and location capabilities at the action that needs them. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

Domain code never touches `navigator.bluetooth`/`navigator.serial`; browser APIs live in `infrastructure/gateways/`. Gateways do not own connection state or reconnect policy. No wake lock, no polling: only the device's own notifications.

## Test

`CTX=devices npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`, `npx playwright test e2e/devices.spec.ts` (simulator and mocked footpod, no hardware).

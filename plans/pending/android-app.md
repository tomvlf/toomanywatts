# Android app: hybrid shell, maximum code sharing

Requested 2026-12-28. Status: **decisions confirmed 2026-12-28; plan only, no implementation
started.** Browser remains the primary target; the Android app is an additional target.
Constraint 1 amended the same day to allow a thin native shell.

## Confirmed decisions (owner, 2026-12-28)

- Hybrid approach with maximum code sharing: Capacitor shell around the existing static
  build, plus thin native parts. No port, no rewrite.
- GPS-first; BLE later (phase 3 stays optional).
- Distribution on three channels: Play Store, direct APK, and alternative stores such as
  F-Droid.
- No backup-file migration. Users switching PWA↔app reimport data themselves: activities
  via FIT import or Intervals.icu sync; plans, settings and wellness history are recreated
  (they do not travel via FIT). The app must say so in-app.

## Consequence of F-Droid: framework location, not play-services

F-Droid builds from source, reproducibly, without proprietary dependencies. Google's
`FusedLocationProviderClient` (play-services-location) is proprietary, so the phase 2
recorder uses the Android framework `LocationManager` (`android.location`) instead. One
codebase then serves Play, direct APK and F-Droid. Trade-off: slightly less battery-
efficient fused fixes than play-services, acceptable at ~1 Hz recording. Capacitor core is
Apache-2.0 (compatible); every plugin added later is audited for proprietary
dependencies, and no Google-only services (e.g. Firebase) may enter the tree.

## What the code says today (measured 2026-12-28 on `main` @ `1ea1dd53`)

- ~122k LOC in `src`, ten contexts: domain ~24.8k, application ~18.9k, infrastructure
  ~11.5k, ui + routes ~20.5k, shared-kernel ~1.2k.
- Hexagonal architecture: domain depends only on the shared kernel, returns `Result`,
  and every port has an in-memory fake. Browser APIs sit behind ports, so native
  implementations slot in at composition time without touching domain or UI.
- Ports to implement natively:
  - `LocationGateway` (`src/lib/contexts/outdoor/domain/ports.ts`) — `start(onFix,
    {highAccuracy})` / `stop()` / `locate()`.
  - `ScreenWakeGateway` (`src/lib/contexts/riding/domain/ports.ts`) — `hold(report)` /
    `release()`.
  - `DeviceGateway` (`src/lib/contexts/devices/domain/ports.ts`) — phase 3 only.
- Web implementations to mirror: `devices/infrastructure/gateways/location.ts`
  (watchPosition, 900 ms `MIN_SPACING`, `rideTime` clock-shift),
  `riding/infrastructure/gateways/screen-wake.ts` (reacquire on `visibilitychange`),
  `devices/infrastructure/gateways/ble/*` (transport in `web-bluetooth.ts`; protocol
  parsing in `fec.ts`/`ftms.ts`/`obc.ts` stays TypeScript).
- No `navigator.serial` usage exists — serial is skipped.
- `CheckpointRide` checkpoints ~1/min and on `visibilitychange`; a Web Lock
  (`tmw:ride:<id>`) guards live rides; the start screen offers recovery.
- The service worker never activates a waiting update during a ride
  (`src/service-worker.ts`); moot natively, kept for the PWA build.
- Persistence is a single `tmw` IndexedDB database with migrations; IndexedDB works in
  the WebView unchanged.

## Phases

### Phase 1 — Capacitor shell, zero behavior change (1–2 weeks)

- Add Capacitor with `webDir` pointing at the existing static build output; the app boots
  identically.
- Disable the service worker in the native shell (assets are bundled); keep it for the
  PWA build.
- Handle the Android back button, safe-area insets, status bar theme, splash and icons
  (existing PNGs).
- Keep the CSP `connect-src` allowlist; verify every remote origin (intervals.icu, LLM
  APIs, OSM tiles) under Capacitor's scheme.
- Audit every plugin for F-Droid compatibility now, not in phase 4.
- Verify on the target device matrix (low-power GSM phones), on real devices, not only
  emulators.
- Deliverable: an APK identical to the PWA; screen-on tracking works.

### Phase 2 — Native ride recorder (3–5 weeks) — the core value

- Kotlin foreground service on the framework `LocationManager` (see F-Droid consequence),
  ~1 Hz, `PARTIAL_WAKE_LOCK`, foreground notification (Android requirement); survives
  screen off.
- Capacitor plugin bridge: `startRecording`/`stopRecording` plus a sample stream to JS.
  The sample contract mirrors `location.ts`: `{at, lat, lng, accuracy, elevation,
  speedMps}`.
- A new TypeScript gateway implements the existing `LocationGateway` port, backed by the
  plugin and selected in composition via `Capacitor.isNativePlatform()`. The web keeps
  `location.ts`; domain, `StartSession`, `CheckpointRide` and UI are untouched.
- Extract the pure 900 ms spacing and clock-shift (`rideTime`) logic into a shared module
  used by both gateways — no duplication.
- Buffering: the native service keeps its own ring buffer while the WebView is paused
  (screen off), batch-flushes on bridge resume, and the app reconciles by timestamp, so
  WebView death mid-ride loses nothing. `CheckpointRide`'s on-hide checkpoint still
  fires on lock.
- A native `ScreenWakeGateway` keeps the opt-in semantics (`tmw.cockpit.wake`) and
  refusal reporting; a refusal never stops the ride.
- Permissions: `FINE_LOCATION`, `FOREGROUND_SERVICE(_LOCATION)`, `POST_NOTIFICATIONS`,
  background location (Play declaration), battery-optimization exemption prompt.
- Tests: screen-off rides, process death + recovery, OEM battery managers
  (Samsung/Xiaomi/Huawei).

### Phase 3 — Native BLE sensors (2–4 weeks, optional, "later" per owner)

- Web Bluetooth is absent in the WebView. A native Kotlin BLE transport
  (scan/connect/GATT notify) sits behind a new `DeviceGateway` implementation.
- Maximum sharing: the native layer passes raw GATT bytes only; protocol parsing
  (FTMS/FEC/OBC in `fec.ts`/`ftms.ts`/`obc.ts`, `command-channel.ts`) stays TypeScript
  untouched. Trainer control (ERG/resistance/slope) rides the same bridge.
- F-Droid check: the BLE stack also avoids proprietary dependencies (Android framework
  Bluetooth APIs are fine).

### Phase 4 — Release on three channels (1–2 weeks)

- Direct APK: signed release builds published on the project site and Git releases.
- Play Store: listing, privacy policy, background-location declaration, internal testing
  track, staged rollout.
- F-Droid: reproducible build setup, `fdroiddata` metadata, dependency audit clean,
  merge request to F-Droid.
- In-app note for switchers: activities reimport via FIT/Intervals sync; plans and
  settings are recreated (no backup-file migration, per owner decision).
- Update policy: store/releases only, never mid-ride (mirrors the existing SW rule).
- Signing: separate keys per channel; key storage documented.

## Effort

Phase 1: 1–2 weeks. Phase 2: 3–5 weeks. Phase 3: 2–4 weeks (later). Phase 4: 1–2 weeks.
Total ~7–13 weeks, one developer. New code ~2–4k LOC Kotlin plus ~1k LOC TypeScript
adapters; ~120k LOC unchanged.

## Risks

- WebView quirks vs Chrome — test in phase 1 on real devices, not only emulators.
- OEM battery management killing the service — exemption prompt plus device tests.
- Play background-location policy review.
- F-Droid dependency audit failures surfacing late — mitigated by framework-only
  location from day 1 and the phase 1 plugin audit.
- Users switching PWA↔app must reimport/recreate — accepted by the owner.
- Two build pipelines (PWA + APK) and three release channels to keep green.

## Decision log

- 2026-12-28 — Owner confirmed: hybrid with maximum code sharing; browser stays the main
  target; GPS-first, BLE later; Play Store + direct APK + F-Droid; no backup-file
  migration (users reimport). Constraint 1 amended to "browser-first" with a thin native
  shell allowed. Plan checked in; implementation not started.
- 2026-12-28 — Implementation addendum added (below): file-level tasks, bridge contract,
  acceptance criteria, CI/build story, repo-rule integration.
- 2026-12-28 — Phase 1 implemented on `vibe/android-app-plan`: platform detection
  (`isNative()` via the injected Capacitor global, no runtime import), Capacitor skeleton
  (`@capacitor/cli` + `@capacitor/android` as devDependencies, `capacitor.config.ts`,
  generated `android/` project synced with the static build), service-worker guard in the
  layout, launcher icons swapped for the app icon, meta-CSP verified against the HTTPS
  Android scheme, and an Android CI workflow. Deferred to device/CI verification: the
  APK build itself (no JDK/Android SDK in the implementing environment), hardware back
  button, safe-area and status-bar tuning, splash artwork, and on-device CSP/CORS checks
  (intervals.icu and the LLM API must accept the `https://localhost` WebView origin).
- 2026-12-28 — Phase 1 opened as PR #39 through the GitHub connector (the environment has
  no git push credentials and the connector pushes text only, so the commit was
  restructured: XML launch screen, build-time generated icons and wrapper jar; branch
  `vibe/android-app-shell`). Phase 2 implemented on `vibe/android-recorder`: the pure ride
  clock moved to `shared-kernel/fix-clock.ts` (one implementation for both GPS gateways),
  the native `LocationGateway` and `ScreenWakeGateway` adapters with fakes and colocated
  tests, and platform selection in `composition/outdoor.ts` and the player page. The
  native side is written in **Java**, not Kotlin: the generated Android project has no
  Kotlin Gradle plugin and the build cannot be changed blind. Deferred: compiling the
  Java sources (no JDK/Android SDK locally — the Android CI workflow compiles them on the
  phase 2 PR), the manual screen-off test protocol, BLE (phase 3).
- 2026-12-28 — Phases 1–2 merged to `main` as PRs #39 and #40; CI, Android APK build
  and the post-merge `main` runs all green. Phase 3 started on `vibe/android-ble`:
  phases 1–2 had also required Node 24 (`.npmrc` `engine-strict` + Capacitor CLI 9),
  build-time generated launcher icons, and an actionlint/shellcheck quoting fix in
  `android.yml`. The native BLE side implements the existing Web Bluetooth interfaces
  (`BleApi`) over a raw-byte `BleTransport` plugin instead of a new `DeviceGateway`,
  so every protocol gateway, the detector and the codecs are shared unchanged.
- 2026-12-28 — Phase 3 merged to `main` as PR #41 (CI + Android green). The in-app
  note for PWA↔app switchers (owner decision: no backup-file migration; activities via
  FIT/Intervals.icu, plans/settings/wellness recreated) is in Settings › Backups with an
  e2e test. Phase 4 release still waits for the owner's store accounts and signing keys;
  the manual screen-off and BLE hardware protocols also remain with the owner's devices.
- 2026-12-28 — Switcher note merged as PR #43. Phase 4 documents drafted on
  `vibe/android-release-docs`: release runbook with per-channel signing and the dependency
  audit (`docs/android-release.md`), privacy policy and Play listing drafts, F-Droid
  metadata draft. The audit removed the unused Google services Gradle plugin (no Firebase
  anywhere in the tree) and corrected the Capacitor license to MIT. Execution still waits
  for the owner's keys/accounts; the reproducible F-Droid build remains an open agent task.

---

# Implementation addendum (2026-12-28)

Status: **ready for implementation.** Written so a less capable agent can execute without
re-deriving decisions. Verified against `main` @ `1ea1dd53`.

## How to read this addendum

- **Binding** — owner decisions from the decision log above and the repo's `AGENTS.md`.
  Do not change these; stop and ask if one blocks you.
- **Proposed** — technical defaults (file paths, names, script names). You may adjust
  them, but write a one-line reason in the commit message so the deviation is visible.
- When a task says "run the repo process", it means: `npm run route -- "<task>"`, read
  the produced context's `CONTEXT.md`, and follow `AGENTS.md` rules 2–7 for every step
  (one use case + colocated tests, in-memory fake per port, `Result` not exceptions,
  `npm run test:impacted` per step, commit once per phase with the Mistral Vibe trailer).

## Repo rules that bite this work specifically (binding)

1. **Coverage floors** (`tests/coverage.json`): per-context line floors — app-shell 98,
   riding 99, devices 98, coaching 96, workouts 100. Every new TypeScript file under
   `src/lib/contexts/**` counts toward its glob. New gateway/adapter files therefore
   need near-complete colocated unit tests built on in-memory fakes, or CI coverage
   fails. Never lower a floor.
2. **E2E impact** (`e2e/impact.json`): `package.json`, `package-lock.json`,
   `vite.config.ts`, `kit.config.js`, `src/app.html`, `src/service-worker.ts` and
   `src/routes/+` are in `everyPage` — touching any of them makes
   `npm run test:impacted` run the **full** e2e suite. Phase 1 touches
   `package.json` (Capacitor deps): budget for the full suite. New non-page code needs
   a row in the `code` map.
3. **Ports need fakes**: every new or extended port gets an in-memory fake next to the
   existing ones (see `riding/domain/memory.ts`, `devices/infrastructure/__fixtures__/`).
4. **Context docs**: behavior changes must be reflected in the owning context's
   `CONTEXT.md` (e.g. `riding/CONTEXT.md` documents the wake-lock behavior today).
5. **No pushing without being asked**; `npm run land` opens the PR when the owner says so.

## Wiring map (verified — the exact selection points)

| Concern | Web implementation today | Selection point to extend |
| --- | --- | --- |
| GPS | `src/lib/contexts/devices/infrastructure/gateways/location.ts` (`locationGateway`) | `src/lib/composition/outdoor.ts` imports it and passes `gateway: locationGateway` into `outdoor({...})` — select web vs native here |
| Wake lock | `src/lib/contexts/riding/infrastructure/gateways/screen-wake.ts` | `src/lib/contexts/riding/module.ts:44` (`export const screenWake = () => browserScreenWake()`) |
| SW registration | `src/lib/contexts/app-shell/infrastructure/pwa/register.ts`, called from `src/routes/+layout.svelte:68` | guard the call site with the platform check; PWA path must stay byte-identical |
| CSP | `scripts/finalize.mjs:60` writes both an nginx header (`build/.csp.conf`) and a `<meta http-equiv>` CSP into the HTML | the **meta** CSP is what applies inside the WebView; verify `connect-src` ('self' + tiles + intervals + mistral) under Capacitor's scheme |
| Static build | `kit.config.js`: adapter-static, pages/assets → `build/`, fallback `200.html`, `serviceWorker.register: false` | `webDir` for Capacitor points at `build/` |
| BLE (phase 3) | `src/lib/contexts/devices/infrastructure/gateways/ble/` | `GatewayLookup` (`devices/domain/ports.ts`) and `devices/infrastructure/module.ts` — verify on implementation |
| CI | `.github/workflows/ci.yml` (lint, agentic, unit+coverage, build, e2e shards, e2e:pwa, container) | add a separate Android workflow; do not slow the existing one |

## Phase 1 — Capacitor shell (tasks in order)

### 1.1 Platform detection module (proposed)
- **Create** `src/lib/contexts/app-shell/infrastructure/platform.ts` (proposed path):
  exposes `isNative(): boolean` (Capacitor platform check) and `platform(): 'web' |
  'android'`.
- **Create** its in-memory fake for tests (same directory or `__fixtures__`).
- **Tests**: colocated `platform.test.ts` covering both values via the fake.
- **Acceptance**: `npm run test:impacted` green; coverage floor for app-shell unchanged.

### 1.2 Capacitor project skeleton (proposed)
- **Create** `capacitor.config.ts` with `webDir: 'build'`; app id (proposed)
  `app.toomanywatts.tmw`, name `Too Many Watts`.
- **Modify** `package.json`: add Capacitor core/cli/android deps and scripts (proposed
  names) `android:sync` (`npm run build && npx cap sync android`) and `android:build`
  (`cd android && ./gradlew assembleDebug`).
- **Create** the `android/` project via `npx cap add android`; commit the Gradle wrapper.
- **Acceptance**: `npm run android:sync && npm run android:build` produces a debug APK;
  `npm run test:impacted` green (expect the **full** e2e suite — `package.json` changed).

### 1.3 Disable the service worker natively
- **Modify** `src/routes/+layout.svelte:68`: skip `registerServiceWorker` when
  `isNative()`; keep the web path unchanged.
- **Tests**: extend the layout/adjacent tests if they exist; otherwise cover the guard
  in the platform module tests.
- **Acceptance**: PWA e2e (`npm run test:e2e:pwa`, fresh build) still passes unchanged;
  natively, no SW registers (verify via device inspection).

### 1.4 Shell polish
- Android back button maps to app navigation (no exit mid-ride; a ride cockpit open
  must warn, mirroring the SW update-refusal wording style).
- Safe-area insets, status bar theme (`#f4f7fa` per `vite.config.ts` manifest),
  splash/icons from the existing `static/icons/` PNGs.
- **Acceptance**: manual checklist on ≥2 real devices (one low-power GSM-class phone):
  boot, navigate all main routes, start and finish a screen-on outdoor ride, save.

### 1.5 CSP and origins under the Capacitor scheme
- Verify every remote origin (intervals.icu, LLM API, OSM tiles) against the meta CSP
  from `scripts/finalize.mjs` inside the WebView; adjust `finalize.mjs` only if a
  origin is genuinely blocked, with tests for the change.
- **Acceptance**: Intervals.icu connect, an LLM request and tile loading each work (or
  fail with the app's honest offline messaging) on a device; no silent breakage.

### 1.6 CI for the shell (proposed)
- **Create** `.github/workflows/android.yml`: on changes to `android/`,
  `capacitor.config.ts` or `package.json`, run `npm ci`, `npm run build`,
  `npm run android:sync`, `./gradlew assembleDebug` (ubuntu-latest + JDK 17).
- **Acceptance**: workflow green on the phase 1 branch; existing `ci.yml` untouched.

**Phase 1 definition of done**: debug APK installs and behaves identically to the PWA
with the screen on; `npm run check` green; both workflows green; `riding/CONTEXT.md`
and `app-shell/CONTEXT.md` updated if behavior changed.

## Phase 2 — Native ride recorder (tasks in order)

### 2.1 Bridge contract (binding spec — both sides implement against this)

Plugin name (proposed): `RideRecorder`. All methods async; no blocking calls.

```
start(options: { highAccuracy: boolean })
  -> { ok: true }
   | { ok: false, error: { reason: 'refused' | 'unavailable' | 'timeout', message: string } }
stop() -> { ok: true } | { ok: false, error: { message: string } }
status() -> { recording: boolean, since: number | null }   // reattach after process death
requestPermissions() -> { granted: boolean }
drain(afterTimestamp: number) -> { fixes: Fix[] }           // ring-buffer flush
addListener('fix', (batch: { fixes: Fix[] }) => void)       // live delivery

Fix = { at: number, lat: number, lng: number,
        accuracy: number, elevation: number | null, speedMps: number | null }
```

- `Fix` mirrors the value shape `location.ts` delivers today; `at` is epoch
  milliseconds on the device clock.
- Error `reason` maps 1:1 onto `LocationFailureReason` (`refused`/`unavailable`/
  `timeout`, see `location.ts` `reasons`) so the domain's failure handling is reused.
- **Buffer protocol**: while the WebView is paused (screen off), the service appends to
  its ring buffer and delivers nothing. On bridge resume, JS calls `drain(lastAt)`;
  the service returns everything after `lastAt`; JS dedupes through the shared spacing
  logic (task 2.3). The service also delivers live batches via the `fix` listener while
  the WebView is visible.
- **Lifecycle**: after process death the service may restart; on app resume JS calls
  `status()` and reattaches if `recording`. `CheckpointRide` recovery remains the
  final safety net.
- **Screen wake** (same plugin or a second `ScreenWake` plugin, proposed): `hold()` /
  `release()` matching `ScreenWakeGateway`'s semantics — opt-in only
  (`tmw.cockpit.wake`), refusal reported through the existing `report` callback,
  never stops the ride.

### 2.2 Kotlin foreground service (proposed paths)
- **Create** `android/app/src/main/java/<app id path>/RideRecorderService.kt`:
  framework `LocationManager` (NOT FusedLocationProvider — F-Droid), ~1 Hz request,
  `PARTIAL_WAKE_LOCK` while recording, foreground notification (channel + wording
  proposed: "Too Many Watts is recording your ride"), ring buffer, `drain` support.
- **Create** `RideRecorderPlugin.kt` implementing the 2.1 contract over the service.
- **Modify** `android/app/src/main/AndroidManifest.xml`: `FINE_LOCATION`,
  `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS`,
  background location (Play declaration prepared in phase 4), service declaration.
- **Acceptance**: manual protocol 2.5 passes on ≥2 devices.

### 2.3 Extract the shared spacing/clock logic (refactor, web behavior unchanged)
- **Move** `MIN_SPACING_MS` and the `rideTime` clock-shift logic out of
  `devices/infrastructure/gateways/location.ts` into a pure module (proposed:
  `src/lib/contexts/outdoor/domain/fix-clock.ts` — domain stays pure per `AGENTS.md`).
- **Modify** `location.ts` to use it; behavior must be byte-identical.
- **Tests**: colocated tests for the extracted module (copy the relevant cases from
  `location.test.ts`); `location.test.ts` still passes unmodified in intent.
- **Acceptance**: `CTX=devices npm run test:unit:ctx` and
  `npx vitest run contexts/outdoor` green; no behavior change on web.

### 2.4 Native TypeScript gateways + fakes + tests
- **Create** `src/lib/contexts/devices/infrastructure/gateways/location-native.ts`
  (proposed): implements `LocationGateway` over the `RideRecorder` plugin, using the
  shared fix-clock module; maps plugin errors to `LocationFailureReason`.
- **Create** its in-memory fake (plugin-level fake delivering scripted fixes/errors).
- **Create** colocated `location-native.test.ts`: startup failure mapping, fix delivery,
  spacing/dedupe via drain, stop semantics ("no callback may run after stop returns"
  — port contract), highAccuracy flag forwarding.
- **Modify** `src/lib/composition/outdoor.ts`: select native vs web gateway via
  `isNative()` (the wiring map above).
- **Modify** `src/lib/contexts/riding/module.ts:44`: native `ScreenWakeGateway`
  (plugin-backed) vs `browserScreenWake()`; create the native implementation + fake +
  colocated tests (hold, reacquire-on-return semantics become plugin-driven natively,
  refusal reporting, idempotent release).
- **Acceptance**: coverage floors for devices/riding unchanged (new files near-fully
  covered); `npm run test:impacted` green; new rows in `e2e/impact.json` `code` map for
  the new gateway directories if e2e specs should cover them.

### 2.5 Manual test protocol (binding — run and record results in the PR)
1. Debug APK on ≥2 devices (include one Samsung/Xiaomi/Huawei if available).
2. Start an outdoor ride, lock the screen 5 minutes, unlock: track must be continuous
   (no gap), elapsed time correct.
3. Force-stop the app mid-ride, reopen: recovery offer appears; saved ride matches the
   last checkpoint.
4. Battery saver ON, start a ride with "Keep screen on" enabled: refusal is reported,
   the ride still records.
5. Deny location permission: honest error, no fabricated fixes, indoor/simulator
   fallbacks still usable (constraint 7).
6. Record results (device models, Android versions, pass/fail per step) in the PR
   description.

**Phase 2 definition of done**: screen-off rides record continuously on the test
devices; all automated checks green; `riding/CONTEXT.md` and `outdoor/CONTEXT.md`
updated; manual protocol results recorded.

## Phase 3 — Native BLE (started 2026-12-28)

- Binding: native passes **raw GATT bytes only**; FTMS/FEC/OBC parsing
  (`fec.ts`/`ftms.ts`/`obc.ts`, `command-channel.ts`) stays TypeScript untouched.
- Design (stronger sharing than the original proposal): every gateway depends on the
  Web Bluetooth interfaces in `gateways/ble/web-bluetooth.ts` through one dependency,
  `BleDeps.bluetooth`. The native side implements **that same interface** over a
  `BleTransport` plugin, so the FTMS/FE-C/HRS/CSCS/CPS/RSCS/OBC gateways, the detector,
  the command channel and all codecs run **unchanged** on Android. No new
  `DeviceGateway` and no `GatewayLookup` change: `devices()` just receives a different
  `bluetooth` resolver, selected in `src/lib/composition.ts` like phases 1–2.
  Framework Bluetooth APIs only (F-Droid); in-memory fake + colocated tests per repo
  rules.

### 3.1 Bridge contract (binding spec — both sides implement against this)

Plugin name: `BleTransport`. All methods async; bytes are `number[]` (unsigned, raw
GATT payload — no parsing natively).

```
isSupported() -> { supported: boolean }              // adapter present
requestPermissions() -> { granted: boolean }         // BLUETOOTH_SCAN/CONNECT (+location ≤ Android 11)
pickDevice({ filters, optionalServices })            // native scan + picker dialog
  -> { ok: true, value: { id, name } }
   | { ok: false, error: { reason: 'cancelled'|'refused'|'unavailable', message } }
listDevices() -> { devices: { id, name }[] }         // bonded + picked this session; no picker
connect(id) / disconnect(id)
discover(id) -> { ok, value: { services: [{ uuid, characteristics: string[] }] } }  // full GATT table
read(id, service, characteristic) -> { ok, value: { bytes } }
write(id, service, characteristic, bytes, withResponse)
startNotifications(id, service, characteristic) / stopNotifications(...)
events: 'notification' { id, service, characteristic, bytes }, 'disconnect' { id }
```

- UUIDs on the wire are full lowercase 128-bit; the adapter expands 16-bit aliases
  with the existing `uuid()` helper and caches the GATT table per connection, so
  `getPrimaryService`/`getCharacteristic` stay pure lookups like on the web.
- Notifications re-enter the web interfaces as `characteristicvaluechanged` events
  with a fresh `DataView`, so the shared `notify()` helper works unmodified.
- Reconnect without a picker uses `listDevices()` (bonded + picked this session); a
  device not listed gets the honest "pick it again" error, never a silent reconnect.

### 3.2 TypeScript native adapter (implement first, testable without hardware)
- **Create** `gateways/ble/ble-transport.ts`: the plugin contract above plus
  `bleTransportPlugin(global)` reading `Capacitor.Plugins.BleTransport` (same
  injection pattern as `recorder-plugin.ts`; no Capacitor import).
- **Create** `gateways/ble/ble-native.ts`: `nativeBluetooth(plugin)` returning a
  `BleApi` whose devices/servers/services/characteristics are `EventTarget`
  implementations over the plugin. In-memory fake plugin + colocated tests: pick,
  connect, discover, read, write, notify, disconnect mapping, alias expansion, GATT
  cache behavior, cancellation and unsupported-adapter errors.
- **Modify** `devices/module.ts`: accept `bluetooth?: () => BleApi | undefined` and
  pass it into `bluetoothDevices(...)`; the web default stays unchanged.
- **Create** `src/lib/composition/ble.ts` and **modify** `src/lib/composition.ts`:
  select native vs `browserBluetooth` via `isNative()` and hand it to `devices()`.

### 3.3 Java transport (framework Bluetooth only — F-Droid)
- **Create** `android/app/src/main/java/app/toomanywatts/tmw/BleTransportPlugin.java`:
  `BluetoothManager`/`BluetoothLeScanner` scan with service/name filters, an
  `AlertDialog` picker (thin native UI), framework GATT connect/discover/read/write/
  notify, bonded-device listing, runtime permissions. No play-services, no Kotlin
  (the generated project has no Kotlin plugin — Java like phase 2).
- **Modify** `AndroidManifest.xml`: `BLUETOOTH`, `BLUETOOTH_ADMIN` (maxSdk 30),
  `BLUETOOTH_SCAN`, `BLUETOOTH_CONNECT`.
- **Acceptance**: the Android CI workflow compiles it; on-device tests are deferred
  to the owner (CI never touches hardware, per the context rules).

### 3.4 Docs and checks
- Update `devices/CONTEXT.md` (native transport paragraph, mirroring the phase 2 GPS
  paragraph) and this file's decision log.
- `CTX=devices npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`,
  coverage floors unchanged (new TS files near-fully covered), `npm run test:impacted`.
- Manual hardware protocol (real trainer + heart-rate strap) is deferred to the
  owner; record results in the PR when run.

## Phase 4 — Release (documents drafted 2026-12-28; execution waits for the owner)

- Direct APK: signed release builds on the project site and Git releases.
- Play Store: listing, privacy policy, background-location declaration, internal track.
- F-Droid: reproducible build docs, `fdroiddata` metadata, dependency audit (no
  proprietary deps anywhere — re-audit every plugin added since phase 1).
- In-app switcher note: **done** (PR #43, Settings › Backups); activities reimport via
  FIT/Intervals sync; plans and settings are recreated (owner decision: no backup-file
  migration).
- Signing keys per channel, storage documented; updates never mid-ride.

Drafts prepared in `docs/android-release.md` (runbook + dependency audit),
`docs/play-store-listing.md` (the privacy policy is the page `/privacy`) and
`docs/fdroid/app.toomanywatts.tmw.yml`. The audit removed the unused Google services
Gradle plugin; Capacitor is MIT (not Apache-2.0 as once assumed). Still blocked on the
owner: signing keys, store accounts, policy hosting/contact email, and the manual device
protocols (§2.5, §3.4). Prepared and verified on `vibe/android-release-workflow`: the signed
release workflow (`.github/workflows/release-android.yml`, env-based Gradle signing verified
with a throwaway keystore and `apksigner`). The F-Droid build is solved and verified on
`vibe/fdroid-offline-build`: web assets, launcher icons and the Capacitor config are
committed under `android/app/src/main/assets/` and `res/mipmap-*`, the Capacitor Android
library is vendored under `android/vendor/capacitor-android`, and a clean clone without
node_modules builds with `gradle --offline assembleRelease` — no npm registry needed. The
only remaining step is the owner pushing that branch (it contains binaries).


## Open questions for the implementing agent to answer in the PR

1. Exact Capacitor major version and plugin list (each plugin needs an F-Droid
   provenance note).
2. Whether `ScreenWake` is a separate plugin or part of `RideRecorder` (either is
   acceptable; pick one and record why).
3. Final Kotlin package path and app id (must be consistent everywhere, including
   Play listing and F-Droid metadata).

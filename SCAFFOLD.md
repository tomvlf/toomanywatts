# Too Many Watts v2 scaffold

## Working

- Nine bounded contexts with registration, event-map extensions, agent routes and contracts. `workouts` is the vertical slice: append missing defaults in one IndexedDB transaction, list and look up stable IDs, view duration and threshold blocks, report missing data or storage errors. `tmw` has seven ordered migrations, eight aggregate stores and a migration ledger. Only workouts have a complete storage adapter.
- Responsive SPA with a prerendered privacy page, platform warning, install/update UI and offline shell. The build externalizes Kit's inline bootstraps, adds integrity hashes and generates nginx CSP. The 200,000-byte gzip check conservatively counts **all** shipped JS. Chromium checks 1,024,000 bytes of uncompressed offline app cache, same-origin traffic, installation eligibility, a simulated prompt, offline reload and update deferral. The 50 ms test measures the idle cockpit, not a sensor-loaded ride.
- Typed test fakes, architecture scans, per-context Vitest line floors, Playwright, static nginx image, Compose variants and CI/release definitions. Empty contexts start at zero coverage. Local verification does not publish a release or enforce remote branch policy.

## Compatibility choices

- `npx sv create` with TypeScript, Vitest, Playwright, static adapter, ESLint and Prettier. Kit 3 rejects a root `svelte.config.js`; `kit.config.js` is passed through Vite instead. `$lib` is explicitly mapped for the requested event declarations.
- `@vite-pwa/sveltekit` 2 exports `withPwa` and rejects TypeScript input for `injectManifest`. `buildSW` compiles `src/service-worker.ts` and injects `self.__WB_MANIFEST` into `service-worker.js`. Kit's separate worker registration is disabled. Preview uses Vite's static mode against the finalized build rather than Kit's intermediate server output.
- CI runs the small full unit suite even for single-context PRs so cross-context coverage floors remain meaningful. The three context browser shards use HTTPS dev; PWA tests use production assets.

## Deliberately not implemented

Trainer protocols, recording, timer and analytics workers, live Leaflet/uPlot rendering, planning and adaptation, codecs/imports, editing, quota, snapshots and destructive controls remain contracts or shells. The GPS check reads a single permission-gated position and stores nothing. There is no training upload, provider endpoint, usable API-key field, model call or chat persistence. Chat streams only in tests; its production gateway fails closed. Knowledge notes and attachment contracts are not yet connected to a provider. All sensor and advice paths need real-device testing before use.

## Next three tasks

1. Add a streamed ZWO import through the workout ACL with malformed-input tests and stable IDs.
2. Implement the riding timer worker, session checkpoints and ride lifecycle update lock; profile under sustained load on a low-powered phone.
3. Add permission-gated outdoor tracking with batched writes, auto-pause and lazy map rendering.

## Summary

- Align the documented Cloudflare Workers Builds runtime with the app's Node `>=24` engine requirement.
- Add an agentic regression test that rejects recorded Cloudflare Node majors below the package minimum.
- Fix the PWA slow-server harness to select HTTPS as well as HTTP, so the suite can verify a live HTTPS origin.
- Record the root cause, local reproduction, operational production restoration, and verification evidence in `proposals/cloudflare-node-24/`.

## Production restoration

With owner approval, Cloudflare production was changed to `NODE_VERSION=24` and a fresh build of `d734c9984f233d953e84185a09ffd94c4d030e5c` was started. Build `90634ba8-eab2-4a1d-9e58-8a3f1f403a05` succeeded on Node `24.24.0`; deployment `5e3389cc-3406-404a-abd0-0c6c3032366e` / version `9292c141-f370-40bf-ab10-f67b589a00e0` is active with 100% traffic. This restored the already-merged full redesign.

## Verification

- `npm run test:impacted -- --no-e2e`: types, lint, architecture and 118/118 agentic tests passed.
- `npm run check:prepush` explicitly on Node `24.24.0`: 3,876 unit tests, 118 agentic tests, 23/23 local PWA tests, production build and container build passed. Trivy was not installed; the optional image scan was skipped.
- `TMW_ORIGIN=https://toomanywatts.eu npm run test:e2e:pwa`: 23/23 passed.
- Local HTTP slow-server regression: 1/1 passed.
- `npm run build && npm run test:cloudflare && npx cf deploy ./build --dry-run`: passed; dry-run made no traffic changes.
- Both production origins return HTTP 200 with the expected security headers.

The default Node `26.7.0` full-unit attempt also exposed one unrelated existing OAuth test assumption: Node 26 provides `globalThis.sessionStorage`, while Node 24 does not. The failed log and a small runtime probe are preserved in the investigation record; the required Node 24 gate is green, and no unrelated source was changed.

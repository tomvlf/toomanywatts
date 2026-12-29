# Cloudflare Workers Builds: move to Node 24

Status: **production restored on Node 24; permanent fix and final Node 24 prepush verified; branch ready to land**.
Investigated 2026-12-28 on `main` at `d734c9984f233d953e84185a09ffd94c4d030e5c`.

## Symptom

Cloudflare Workers Builds stopped deploying `main`. The full “Your rider” redesign is merged, but its
Cloudflare build failed before compilation. Production initially remained on the last successful build,
`7660d4cd6a7be770a8325f4fa55397bc363a8fca`, deployed on 2026-12-27 at 22:10 UTC. The fresh Node 24
build recorded below has since restored production, including the redesign.

## Cause

Commit `1ff918277394b21632199edc4f5bd3413a55b3b1` (`ci: node 24 for @capacitor/cli
(engine-strict)`) added `"node": ">=24"` to `package.json` and moved GitHub Actions to Node 24.
The Cloudflare Workers Builds setting and `docs/deployment.md` still specified Node 22.

Cloudflare therefore stops during `npm clean-install`, before the build command runs:

```text
Detected the following tools from environment: nodejs@22.24.0, npm@10.9.2
npm error code EBADENGINE
npm error notsup Required: {"node":">=24"}
npm error notsup Actual:   {"npm":"10.9.9","node":"v22.24.0"}
Failed: error occurred while installing tools or dependencies
```

Lowering the app's engine requirement would be the wrong fix: Capacitor and the existing CI
workflows require Node 24. Cloudflare must move to Node 24 too.

## Evidence

Log files are whitespace-normalized for repository hygiene; test outcomes and diagnostic text are unchanged.

- [Cloudflare failed-build excerpts](./cloudflare-build-failure.log): the latest `main` failure,
  the full redesign merge failure, and the last successful build.
- [Node 22 local reproduction](./node-22-npm-ci.log): `npm ci` with Node `22.24.0` and npm
  `10.9.9`, matching Cloudflare, fails with the same `EBADENGINE` error.
- [Node 24 control](./node-24-npm-ci.log): `npm ci` with Node `24.24.0` succeeds, installing 373
  packages and reporting zero vulnerabilities.
- [Old-setting regression run](./agentic-old-node.log): the new guard fails on Node 22 with
  `expected 22 to be greater than or equal to 24`; the other 117 tests pass.
- [Final impacted checks](./final-impacted.log): types, lint, architecture and all 118 agentic
  tests pass on the fix.
- [Build and dry-run](./build-cloudflare.log): the production build, all three Cloudflare
  deployment tests, and `cf deploy ./build --dry-run` pass. The dry-run makes no traffic changes.
- [Initial prepush gate](./prepush.log): passed before the later HTTPS test-harness edit: 3,876
  unit tests, 118 agentic tests, 23 local PWA tests, the build and the container build. Trivy was
  not installed, so the optional image scan was skipped.
- [First final prepush attempt](./final-prepush-node-26.log): the default Node `26.7.0` runtime
  failed one unrelated OAuth test that assumes Node has no `sessionStorage` global. The
  [storage-global probe](./node-storage-globals.log) confirms Node 26 exposes it while Node 24 does
  not. No file involved in that test is changed by this branch.
- [Final Node 24 prepush gate](./final-prepush-node-24.log): passes explicitly on Node `24.24.0`
  and npm `11.21.3`: 3,876 unit tests, 118 agentic tests, 23 local PWA tests, the production build
  and the container build. Trivy was not installed, so the optional image scan was skipped.
- [Production restoration](./production-build.log): Cloudflare API read-back, the fresh build and
  deployment IDs, runtime/log excerpts, active traffic and live-origin header checks.
- [Initial live PWA run](./production-pwa.log): 22 tests passed; the slow-server test exposed an
  HTTPS harness bug (`Protocol "https:" not supported. Expected "http:"`), not an app defect.
- [Targeted HTTPS rerun](./production-pwa-slow.log) and
  [final live PWA run](./production-pwa-final.log): the targeted test passes after the harness fix,
  then all 23 live tests pass against `https://toomanywatts.eu`.
- [Local HTTP slow-server rerun](./local-http-pwa-slow.log): the unchanged HTTP branch of the
  harness also passes.

## Fix

1. With owner approval, change the Workers Builds production environment variable from
   `NODE_VERSION=22` to `NODE_VERSION=24`, then start a **fresh** production build of the then-current
   `main` (`d734c9984f233d953e84185a09ffd94c4d030e5c`). A fresh build avoids reusing the stopped
   build's saved Node 22 metadata. This operational step is complete; see the production evidence.
2. Update the Cloudflare settings table in `docs/deployment.md` to record `NODE_VERSION=24`.
3. Add `tests/agentic/deployment-node.test.ts`, which runs in ordinary CI and rejects a recorded
   Cloudflare Node major below the minimum in `package.json`. It covers both the deployment
   document and the backup GitHub deploy workflow. The dashboard value itself remains an
   operational setting and must be verified through the Cloudflare API after changing it.
4. Fix `e2e-pwa/shell.spec.ts` so its slow-server proxy selects Node's HTTPS transport for an HTTPS
   target and retains the HTTP transport for local runs.

## Verification

- [x] Exact Node 22 failure reproduced locally.
- [x] Node 24 dependency installation succeeds locally.
- [x] Regression test fails on the old document and passes on the fix.
- [x] Final impacted checks pass: types, lint, architecture and 118/118 agentic tests.
- [x] Production build, Cloudflare deployment tests, and `cf deploy --dry-run` pass.
- [x] Initial `check:prepush` passes before the HTTPS harness edit; optional Trivy scan skipped.
- [x] Final `check:prepush` passes explicitly on Node `24.24.0`; optional Trivy scan skipped.
- [x] Cloudflare API confirms `NODE_VERSION=24`, automatic `main` builds and disabled previews.
- [x] Fresh Cloudflare build `90634ba8-eab2-4a1d-9e58-8a3f1f403a05` succeeds on Node `24.24.0`.
- [x] Deployment `5e3389cc-3406-404a-abd0-0c6c3032366e`, version
  `9292c141-f370-40bf-ab10-f67b589a00e0`, receives 100% of production traffic.
- [x] Both production origins return HTTP 200 with the expected security headers.
- [x] Final deployed PWA run passes 23/23; the local HTTP slow-server regression passes 1/1.

# Static deployment

## Run

```sh
# Published image (requires a release)
docker compose up -d
# Or, from this checkout instead
docker compose -f compose.server.yaml up -d --build
curl -fsS http://localhost:8080/healthz
TMW_ORIGIN=http://localhost:8080 npm run test:e2e:pwa
```

Stop with `docker compose down` using the same file selection. For public HTTPS point DNS at the host, allow 80/443, and run `DOMAIN=training.example.org docker compose -f compose.yaml -f compose.https.yaml up -d`. The override removes direct port 8080 exposure. Only Caddy persists certificate state, never application data. The nginx process runs as 101:101 with no capabilities and a read-only root. All personal data stays in browser storage belonging to the chosen origin; changing origin does not migrate data.

For a different static host, deploy the contents of `build/`, serve `/privacy` from `privacy.html` and `/welcome` from `welcome.html`, and fall back to `200.html` for client routes. Apply the CSP generated in `.csp.conf` as a response header, not a public file. Mirror nginx's other headers, method restrictions and immutable-asset policy.

## Cloudflare Workers

The Cloudflare deployment serves the static SPA as assets, plus an optional Worker entry
(`worker/index.ts`, phase 3) that answers only the same-origin Intervals.icu OAuth routes
`GET /api/intervals-oauth/config` and `POST /api/intervals-oauth/exchange`; every other request
passes through to the assets via the `ASSETS` binding. There is no database; the only bindings are
`ASSETS` (static assets) and `INTERVALS_CLIENT_ID` (secret), both declared in `cloudflare.config.ts`
— `npm run build:cf` fails the build when either declaration is missing, because a missing `ASSETS`
binding makes every client route throw (error 1101) while real asset files still serve. Request
logging stays disabled. Without a value for `INTERVALS_CLIENT_ID` the routes answer 404, the app
hides the OAuth button and keeps the API-key BYOK flow; static-only hosts, including
self-hosters, stay on BYOK. OAuth sign-in also needs a registered exact redirect URI (D2) on the
Intervals.icu app; without it or without the route, BYOK remains fully supported. The routes are
stateless and forward the authorization code
server-to-server with a browser-like user agent; upstream error bodies are never forwarded. The exchange answers
only requests from the site itself, with a return address on the site itself.
A file under `/_app/` that does not exist answers 404 and is never kept, so a browser that asks for
a file during an update is not stuck with a wrong answer.
The client id is a public value (PKCE public client) declared as a secret binding so it stays out
of the repo; set its value outside the config (dashboard or the settings API) on the deployed
version — a fresh deploy carries the declaration but not the value, so re-set it after deploying.
The build generates `_headers` from the
same CSP as nginx and excludes `.csp.conf` from Cloudflare assets (via `build/.assetsignore`).
Cloudflare serves `/privacy` from `privacy.html`, `/welcome` from `welcome.html` and unmatched paths
from `index.html` (the same shell as `200.html`).

The Cloudflare deploy uploads a Build Output Specification (`.cloudflare/output`), not the raw
`build/` directory, because the worker entrypoint needs server-side code alongside the assets.
`npm run build:cf` (`scripts/build-cf.mjs` + `vite.cf.config.ts`) produces and validates that output:
a standalone vite build whose `publicDir` is `build/` and whose `@cloudflare/vite-plugin` reads
`cloudflare.config.ts`. It runs as its own vite invocation because the plugin takes over the Vite
environments and cannot share a build with SvelteKit. Run `npm run build` first.

Cloudflare Workers Builds connects the existing `toomanywatts` Worker to `tomvlf/toomanywatts`. Pushes to `main` automatically build and deploy the static site without waiting for GitHub CI. Preview builds are disabled. Configure the connection in **Workers & Pages** > **toomanywatts** > **Settings** > **Builds**:

| Setting           | Value                                      |
| ----------------- | ------------------------------------------ |
| Production branch | `main`                                     |
| Root directory    | `/`                                        |
| Build variable    | `NODE_VERSION=24`                          |
| Build command     | `npm run build && npm run test:cloudflare && npm run build:cf` |
| Deploy command    | `npx cf deploy --prebuilt --force`           |
| Preview builds    | Disabled                                   |

`--force` is required once the worker has been patched through the script API (settings or
rollback deployments): `cf deploy` then refuses to override the API-made changes without it.

Cloudflare manages the build token; no Cloudflare credentials are needed in GitHub Actions. Keep the **Deploy to Cloudflare** GitHub workflow disabled to avoid duplicate deployments. Do not set `TMW_BASE`: this deployment uses the origin root. Keep Worker logs, traces, Logpush and other optional request logging disabled, and review account-level Cloudflare logging separately. Cloudflare itself receives requests for static assets; app data remains in browser storage.

Serve the Worker through custom domains with Network Error Logging disabled in each Cloudflare zone. Keep `workersDev` and `previewUrls` disabled: the `workers.dev` zone can add network-error reporting headers outside the app's control. The generated `NEL: {"max_age":0}` header clears any earlier policy when a browser next visits the custom domain. The zone setting applies to every hostname in that zone; check it and the response headers after deployment.

Before deploying, validate the built assets locally with `npm run build && npm run test:cloudflare && npm run build:cf && npx cf deploy --prebuilt --dry-run`. After deployment, check the deployed HTTPS origin (a private window must land on `/welcome`), `/privacy`, **a client route such as `/library` — it must return 200, not an error: a missing `ASSETS` binding fails there while `/` still works** — and the response security headers; then run `TMW_ORIGIN=https://YOUR-ORIGIN npm run test:e2e:pwa`. A new origin has separate browser storage and does not migrate existing data. Cloudflare Static Assets does not reproduce nginx's `/healthz`, `/api/` 404 or explicit method restrictions; configure equivalent edge rules if those are needed.

## Pin and verify

```sh
docker buildx imagetools inspect ghcr.io/tomvlf/toomanywatts:v2.0.0
# Replace the example tag and digest with the actual signed release.
export TMW_IMAGE=ghcr.io/tomvlf/toomanywatts@sha256:REPLACE_ME
docker buildx imagetools inspect "$TMW_IMAGE"
cosign verify \
  --certificate-identity https://github.com/tomvlf/toomanywatts/.github/workflows/publish-image.yml@refs/tags/v2.0.0 \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  "$TMW_IMAGE"
docker compose up -d
```

Stop on verification failure. Review Dependabot's weekly action, npm and container digest updates. For manual base refreshes inspect `node:24`, `nginx:alpine` and `caddy:alpine` with buildx, then review the updated index digests in a platform PR.

## Repository administration

CODEOWNERS alone does not enable GitHub branch protection. Cloudflare deploys `main` pushes independently of GitHub CI, so a failed or pending CI run does not prevent deployment. Therefore work reaches main through `npm run land`, which merges a pull request only after its CI is green. Protect release tags and restrict manual publication to trusted maintainers.

CI gates on lint, architecture and actionlint. It runs coverage floors, build, sharded Playwright, downloaded-dist offline tests and Docker/Trivy checks for PRs and main. No fork PR receives publication credentials.

After green CI, tag `vX.Y.Z` and push the tag. Publication builds a provenance- and SBOM-bearing OCI archive, scans it before pushing, publishes the tag, signs by digest via OIDC, updates `latest`, records the digest and attaches `dist.tar.gz` from that image to a GitHub release. Manual dispatch on main publishes a SHA tag and `latest` without creating a release. GHCR uses the job token; only the release job has contents write access. No stored signing keys or application credentials.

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

For a different static host, deploy the contents of `build/`, serve `/privacy` from `privacy.html` and fall back to `200.html` for client routes. Apply the CSP generated in `.csp.conf` as a response header, not a public file. Mirror nginx's other headers, method restrictions and immutable-asset policy.

## Cloudflare Workers

The Cloudflare deployment serves the existing static SPA as assets only: it has no Worker script, database or bindings. The build generates `_headers` from the same CSP as nginx and excludes `.csp.conf` from Cloudflare assets. Cloudflare serves `/privacy` from `privacy.html` and unmatched paths from `index.html` (the same shell as `200.html`).

The GitHub Actions workflow in `.github/workflows/deploy-cloudflare.yml` deploys the `main` branch after its `CI` workflow succeeds. To deploy manually, run **Deploy to Cloudflare** from the Actions tab with `main` selected. The workflow builds and validates the static assets before uploading them to the existing `toomanywatts` Worker; it does not deploy previews.

Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as GitHub repository Actions secrets. Scope the API token to the Cloudflare account and permissions needed to deploy this Worker. Keep Cloudflare Git Builds disconnected to prevent duplicate deployments. Do not set `TMW_BASE`: this deployment uses the origin root. Keep Worker logs, traces, Logpush and other optional request logging disabled, and review account-level Cloudflare logging separately. Cloudflare itself receives requests for static assets; app data remains in browser storage.

Serve the Worker through custom domains with Network Error Logging disabled in each Cloudflare zone. Keep `workersDev` and `previewUrls` disabled: the `workers.dev` zone can add network-error reporting headers outside the app's control. The generated `NEL: {"max_age":0}` header clears any earlier policy when a browser next visits the custom domain. The zone setting applies to every hostname in that zone; check it and the response headers after deployment.

Protect `main` with the `green` PR check and required reviews described below. A push to `main` deploys only after the GitHub CI run succeeds. Manual dispatch is limited to `main` and runs the build and Cloudflare validation before deploying.

Before deploying, validate the built assets locally with `npm run build && npm run test:cloudflare && npx cf deploy ./build --dry-run`. After deployment, check the deployed HTTPS origin, `/privacy`, a client route and the response security headers; then run `TMW_ORIGIN=https://YOUR-ORIGIN npm run test:e2e:pwa`. A new origin has separate browser storage and does not migrate existing data. Cloudflare Static Assets does not reproduce nginx's `/healthz`, `/api/` 404 or explicit method restrictions; configure equivalent edge rules if those are needed.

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

Stop on verification failure. Review Dependabot's weekly action, npm and container digest updates. For manual base refreshes inspect `node:22`, `nginx:alpine` and `caddy:alpine` with buildx, then review the updated index digests in a platform PR.

## Repository administration

On `main`, require PRs, one approving review, code-owner approval, the `green` aggregate CI status and no force pushes. Add a second authorized human owner before owner-authored platform PRs. CODEOWNERS alone does not enable GitHub branch protection. Protect release tags and restrict manual publication to trusted maintainers.

CI gates on lint, architecture and actionlint. It runs coverage floors, build, context-sharded Playwright, downloaded-dist offline tests and Docker/Trivy checks for PRs and main. No fork PR receives publication credentials.

After green CI, tag `vX.Y.Z` and push the tag. Publication builds a provenance- and SBOM-bearing OCI archive, scans it before pushing, publishes the tag, signs by digest via OIDC, updates `latest`, records the digest and attaches `dist.tar.gz` from that image to a GitHub release. Manual dispatch on main publishes a SHA tag and `latest` without creating a release. GHCR uses the job token; only the release job has contents write access. No stored signing keys or application credentials.

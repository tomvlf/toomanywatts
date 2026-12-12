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

## Pin and verify

```sh
docker buildx imagetools inspect ghcr.io/tomvlf/too-many-watts:v2.0.0
# Replace the example tag and digest with the actual signed release.
export TMW_IMAGE=ghcr.io/tomvlf/too-many-watts@sha256:REPLACE_ME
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

CI gates on lint, architecture and actionlint. It runs coverage floors, build and JS budget, context-sharded Playwright, downloaded-dist offline tests and Docker/Trivy checks for PRs and main. No fork PR receives publication credentials.

After green CI, tag `vX.Y.Z` and push the tag. Publication builds a provenance- and SBOM-bearing OCI archive, scans it before pushing, publishes the tag, signs by digest via OIDC, updates `latest`, records the digest and attaches `dist.tar.gz` from that image to a GitHub release. Manual dispatch on main publishes a SHA tag and `latest` without creating a release. GHCR uses the job token; only the release job has contents write access. No stored signing keys or application credentials.

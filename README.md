# Too Many Watts

Local-first cycling and running PWA, built with SvelteKit 3 and TypeScript. Browse built-in sessions at `/library` and open an interval breakdown. No account, backend or remote training service is required.

Use Node 22.17+ (latest 22.x recommended) and npm:

```sh
npm ci
npx playwright install chromium --only-shell
npm run dev
```

Use the displayed HTTPS URL. The development certificate is self-signed. Test installation and offline use with `npm run build && npm run preview` on localhost.

```sh
npm run test:impacted   # only what your changes can break
npm run check
npm run test:e2e
npm run test:e2e:pwa
npm run check:container
```

After the first image release, `docker compose up -d` serves the published image on http://localhost:8080. Before publication, use `docker compose -f compose.server.yaml up -d --build`. Non-local devices need HTTPS.

Inspect the published digest with `docker buildx imagetools inspect ghcr.io/tomvlf/toomanywatts:latest`. Pin the full `image@sha256:...` in `TMW_IMAGE`, inspect with `docker buildx imagetools inspect "$TMW_IMAGE"` and run `cosign verify` with the expected workflow identity **before** deployment. See [deployment](docs/deployment.md) for commands.

[The code in plain words](docs/code-guide.md) · [Scaffold status](SCAFFOLD.md) · [Architecture](docs/architecture.md) · [Agent guide](AGENTS.md) · [Apache-2.0](LICENSE) · [Third-party sources](THIRD-PARTY.md)

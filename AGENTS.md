# Too Many Watts v2

## Blocking constraints

1. Browser-first SPA. An Android app shell (Capacitor WebView plus thin native services) is an allowed additional target — see `plans/pending/android-app.md`. The browser build remains the primary target and every constraint here keeps applying to it; native code stays thin (transport and platform services only, no training logic) and the same local-first rules bind it. No server code, remote database or telemetry, with **one optional exception**: a same-origin, stateless OAuth code-exchange route (`POST /api/intervals-oauth/exchange`, `worker/index.ts`) that forwards an authorization code + PKCE verifier to the provider's token endpoint and returns the response. It holds no secrets (public client), no storage, no logs and no user data. Deployments without the route (static-only hosts) keep the bring-your-own-key flow; the app detects its absence and hides the OAuth button. The image serves static files only: no app logic, user data processing, request logs, database or app-state volumes. Do not put training data in URLs or caches.
2. Design for low-power GSM phones. No ride main-thread task over **50 ms**. The Coach road has the same limit for every sport, including swimming; measure the production build with six-times CPU slowdown, not only a prototype. Compute in workers. Live charts use dependency-free Canvas 2D with a capped point window, never DOM/SVG per sample. Lazy-load routes, Leaflet and workers; fetch large climbs JSON on demand. Stream FIT and Strava ZIP, batch IndexedDB writes, throttle rendering. GPS ~1 Hz, high accuracy only when navigating or recording outside, no wake lock without opt-in. SW precaches the full offline app (code and static assets only, no user data). Never activate a waiting update during a ride.
3. Training, GPS and chat stay local. Typed swims and pool progress never leave the device; a typed swim is never uploaded. Only Intervals.icu sync (a saved Intervals.icu key is consent to sync both ways in the background), chosen Strava uploads, explicit LLM requests, opt-in OpenStreetMap tile requests and, in the Android app, an opt-in copy through Android's own backup (one backup file without keys, off by default; Google gets it only encrypted) can leave; viewed tiles may be cached on device until opt-out or erase. Show a disclosure before sending one attached workout/plan/activity plus selected conversation, never history by default. BYOK in browser storage only, excluded from backups, each key sent only to its approved origin (the LLM API, or `https://intervals.icu` for the Intervals.icu key); every remote origin is listed in the CSP `connect-src`. No Intervals.icu request during a ride. No AI request during a ride: the LLM gateway refuses before any network I/O while a ride session is active, and no ride screen offers an AI entry point. Stream responses, sanitize markdown, report unavailable offline. CSP hashes, no inline scripts or eval. Require explicit permission before BLE, Serial or Geolocation.
4. Missing sensor/GPS values are null and display `--`, never fabricated or zero-filled. Report failures; never simulate success.
5. Require typed confirmation for local erase and backup restore.
6. Visible focus, keyboard controls, >=16 px mobile targets, reduced motion and AA contrast.
7. HTTPS (localhost in dev) is required for secure browser features. The app shell remains usable when Bluetooth or Geolocation is unavailable; report feature-specific unsupported states and keep indoor/simulator/manual fallbacks usable.
8. Coach is deterministic, auditable, grounded in training science, not medical advice. AI is an extra advisor that may inspect local data and, through explicitly bound command ports, create, change or override plans, targets and workouts. Every AI write appends a versioned revision with an atomic audit entry recording source, model, tool call and any overridden guardrail rule; in-place overwrites remain forbidden for every writer. AI output is never medical advice.

## Context map

```mermaid
flowchart LR
  app-shell --> workouts
  app-shell --> riding
  riding --> devices
  devices --> outdoor
  riding --> analysis
  riding --> coaching
  analysis --> coaching
  workouts --> persistence
  app-shell --> integrations
  integrations -. uploads .-> riding
  integrations --> outdoor
  integrations --> analysis
  ai-chat -. read only .-> workouts
  ai-chat -. read only .-> analysis
  ai-chat -. audited writes .-> coaching
```

## One task, one branch, one context

1. `npm run route -- "<task>"`, then read that context's CONTEXT.md.
2. Add ONE use case and colocated tests. UI calls application only; application and infrastructure depend on domain; domain depends only on the shared kernel. Return Result, not exceptions. Inject ClockPort and a real in-memory EventBus when needed; every port needs an in-memory fake. Vitest runs Node with fake IndexedDB; opt into jsdom per file only.
3. Cross contexts only through domain/ports, application/dto and application/queries; reference foreign data by ID only. Chat may use queries/DTOs plus the explicitly bound AI command ports a context publishes for AI writes (each write audited per constraint 8); LLM traffic only from its gateway. Workers use domain and shared kernel only, plus formats for codecs. Formats are pure, shared, accessed via ACL. Subdomains share models, ports, events and one repository; never siblings' internals.
4. Extend EventMap in domain/events.ts. Register locally via module.ts, discovered by composition. Change only your `.github/agents/routes/<ctx>.json`. Append `<ctx>-NNN.ts` migrations under persistence/migrations in a coordinated PR; never edit applied migrations. Single `tmw` database. Do not edit shared registries. CODEOWNERS paths need a platform PR and human approval.
5. `CTX=workouts npm run test:unit:ctx` or `npx vitest run contexts/analysis/domain/terrain`, `npm run test:agentic`, `npm run lint`. Add a mocked browser flow under e2e only for UI. Raise the per-context line floors in tests/coverage.json when coverage improves; never lower them.
6. `npm run check` runs lint, unit, architectural and static build checks. `npm run test:e2e` uses HTTPS dev. `npm run test:e2e:pwa` requires a fresh build. `npm run check:container` requires Docker. `npm run check:prepush` runs the same with the CI coverage floors, then the PWA and container checks; per-commit verification is rule 7's impacted tests; stop on failure.
7. Per step, run only impacted tests: `npm run test:impacted` (types, lint, architecture, related unit tests and matching e2e specs against origin/main; `-- --list` shows the choice, `-- --no-e2e` skips the browser). Page code finds its specs by itself; new other code gets a row in `e2e/impact.json`. Run the full `npm run test:e2e` only on request. Commit once per phase, not per step.
8. Work in your own worktree; the main checkout stays clean on main. Heavy scripts share one lock over all worktrees, so use the npm scripts, not bare `npx vitest` or `npx playwright`; "Waiting for the tests lock" is normal: give the command a long timeout or run it in the background, never stop another agent's run.
9. Only when the user asks to push: `npm run land` (optional `-- --title="..." --body-file=...`). It merges the newest main, runs the impacted tests, opens a pull request, waits for CI, which runs everything, and merges only when it is green, one agent at a time. Run it in the background; it takes about 6 minutes, longer in a queue. Never push to main directly: Cloudflare deploys main without waiting for CI. Before a risky change (dependencies, build, service worker) run `npm run check:prepush` first.

## Required reading

- UI changes, including any new page, link or sheet: [docs/DESIGN.md](docs/DESIGN.md) (the look, getting around, seven design rules and the PR self-check).

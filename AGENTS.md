# Too Many Watts v2

## Blocking constraints

1. Browser-only SPA. No server code, remote database or telemetry. The image serves static files only: no app logic, user data processing, request logs, database or app-state volumes. Do not put training data in URLs or caches.
2. Design for low-power GSM phones. No ride main-thread task over **50 ms**. Compute in workers. Live charts are uPlot canvas with a capped point window, never DOM/SVG per sample. First-load budget **200 KB gzip** (200,000 bytes); lazy routes, uPlot, Leaflet and workers; fetch large climbs JSON on demand. Stream FIT and Strava ZIP, batch IndexedDB writes, throttle rendering. GPS ~1 Hz, high accuracy only when navigating, no wake lock without opt-in. SW shell only, **512,000 bytes** maximum. Never activate a waiting update during a ride.
3. Training, GPS and chat stay local. Only chosen Intervals.icu/Strava uploads and explicit LLM requests can leave. Show a disclosure before sending one attached workout/plan/activity plus selected conversation, never history by default. BYOK in browser storage only, excluded from backups, only sent to the approved LLM API origin. Cap at 16,384 bytes, stream responses, sanitize markdown, report unavailable offline. CSP hashes, no inline scripts or eval. Require explicit permission before BLE, Serial or Geolocation.
4. Missing sensor/GPS values are null and display `--`, never fabricated or zero-filled. Report failures; never simulate success.
5. Require typed confirmation for local erase and backup restore.
6. Visible focus, keyboard controls, >=16 px mobile targets, reduced motion and AA contrast.
7. HTTPS (localhost in dev), Chrome/Edge/Opera/Brave/Samsung. Reject iOS web; Firefox/Safari have no trainer path. Show a clear unsupported message.
8. Coach is deterministic, auditable, grounded in training science, not medical advice. AI is an extra read-only advisor; never create, change or override plans, targets or workouts.
9. Every code change must meet the documentation requirements below before it is ready for review.

## Mandatory code documentation

- Document every new or modified function, method and helper at its definition. Use JSDoc in TypeScript and JavaScript, including Svelte scripts. Explain its goal, which application flow uses it, and how its result or side effects affect the next step.
- Explain what callers and maintainers need to know: relevant inputs and outputs, units, assumptions, invariants, failure cases, and resource ownership or cleanup. For inline callbacks, place the explanation next to the enclosing operation.
- Comment important variables, constants, state transitions and logic blocks where they are defined or used. Explain what they represent, why the approach or limit was chosen, and what would break if it changed. Explain intent rather than paraphrasing syntax.
- Update affected comments in the same change, including when fixing bugs or refactoring. Before requesting review, check the diff for missing, stale or misleading explanations. Passing tests alone does not satisfy this requirement.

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
  ai-chat -. read only .-> workouts
  ai-chat -. read only .-> coaching
  ai-chat -. read only .-> analysis
```

## One task, one branch, one context

1. `npm run route -- "<task>"`, then read that context's CONTEXT.md.
2. Add ONE use case and colocated tests. UI calls application only; application and infrastructure depend on domain; domain depends only on the shared kernel. Return Result, not exceptions. Inject ClockPort and a real in-memory EventBus when needed; every port needs an in-memory fake. Vitest runs Node with fake IndexedDB; opt into jsdom per file only.
3. Cross contexts only through domain/ports, application/dto and application/queries; reference foreign data by ID only. Chat may use only queries/DTOs; LLM traffic only from its gateway. Workers use domain and shared kernel only, plus formats for codecs. Formats are pure, shared, accessed via ACL. Subdomains share models, ports, events and one repository; never siblings' internals.
4. Extend EventMap in domain/events.ts. Register locally via module.ts, discovered by composition. Change only your `.github/agents/routes/<ctx>.json`. Append `<ctx>-NNN.ts` migrations under persistence/migrations in a coordinated PR; never edit applied migrations. Single `tmw` database. Do not edit shared registries. CODEOWNERS paths need a platform PR and human approval.
5. `CTX=workouts npm run test:unit:ctx` or `npx vitest run contexts/analysis/domain/terrain`, `npm run test:agentic`, `npm run lint`. Add a mocked browser flow under e2e only for UI. Raise the per-context line floors in tests/coverage.json when coverage improves; never lower them.
6. `npm run check` runs lint, unit, architectural and static build/budget checks. `npm run test:e2e` uses HTTPS dev. `npm run test:e2e:pwa` requires a fresh build. `npm run check:container` requires Docker. Run `npm run check:prepush` immediately before staging or committing; stop on failure.

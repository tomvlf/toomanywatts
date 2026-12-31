# Implementation plan — Intervals.icu OAuth connect

## Status tracker (updated by whoever works on this)

| Phase                           | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0 — probes + decisions          | **Done 2026-12-28**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Probes 1–2 committed; D5 decided (option C); D1–D4 still open (owner)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| 1 — domain + use cases          | **Done 2026-12-28** (commit `feat(integrations): …phase 1`)                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Credential union, Begin/CompleteOAuthConnect, async DisconnectIntervals with best-effort revoke, backward-compatible localStorage parsing, Basic/Bearer gateway. 160 ctx tests, full unit suite, agentic, lint, build all green. Not yet wired into `module.ts` (phase 2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2 — infrastructure + UI         | **Done 2026-12-28** (commit `feat(integrations): …phase 2`)                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Async PKCE port + production `browserOAuthPkce` (RFC 7636 vector tested), `OAuthConfigSource` port, `oauth-route.http.ts` (config + exchange vs same-origin routes, 404 → hidden), `oauth-pending.local.ts` (sessionStorage), use cases read config via the source, wired through `module.ts` + `composition/integrations.ts`, settings button + callback route (query stripped before any await), page title registered, e2e OAuth flow + absence tests in `e2e/integrations.spec.ts` (9/9 green), SW proven safe by new `tests/agentic/service-worker-oauth.test.ts` (no CODEOWNERS edit needed). Real-provider testing still needs D1.                                                                                                                                                                |
| 2b — rate-limit-aware sync      | **Done 2026-12-29** (D6 hybrid): the gateway counts every OAuth request per local day (default 80) and refuses without network I/O once spent, honoring `X-RateLimit-Remaining`/`Retry-After`; an exhausted budget defers SyncIntervals until next local midnight with an honest Settings alert. API keys are not budgeted. Instrumentation: one idle run = 14 requests (module.test.ts). Phases 3 and 5 still need D4.                                                                                              |
| 2c — initial import budget exemption | **Done 2026-12-31** (D7, revised same day): a catch-up import may surpass the daily budget until a run has explicitly reached today (`ImportState.initial = false`; absent counts as still catching up, so imports already running when D7 shipped resume at full speed without reconnecting and are cleared by their first run that reaches today). The activity-list, FIT-file and connect-probe requests are exempt from spending or being refused by the local budget; every other request stays budgeted, and the server's own 429/`Retry-After` limits still apply and are reported. Wired through `SyncBudgetContext.initialImport` in `composition/integrations.ts`; unit tests (domain rule, gateway exemption, import flag lifecycle incl. legacy states, store round-trip) + e2e (exhausted-budget connect; legacy state resumes without reconnecting) in `e2e/integrations.spec.ts`. |
| 2d — resilient automatic import | **Done 2026-12-31** (D8): the gateway retries transient network failures (offline flag, unreachable) with a 3/10/30 s backoff before the same honest error; timeouts and HTTP answers are not retried. The startup and back-online triggers force a sync while the import is still catching up (D7 predicate; catch-up requests are budget-exempt), the shell starts the triggers on every page (`+layout.svelte`), and the Settings panel polls the import range and sync status every 5 s, marks a finished import up to date and explains the import runs while the app is open (en/fr/nl). Unit tests (retry waits, exhaustion, no-retry paths, budget interaction) + e2e (auto-resume on app open during a catch-up; a dropped file request retried through) in `e2e/integrations.spec.ts`. |
| 2e — sync efficiency (safe wins) | **Done 2026-12-31** (D9): daily budget default raised 80 → 1,000 (OAuth app approved); history import walks 90-day windows (was 31) with `limit=200` on the list and halves a window (min 7 days) when a 50+ row reply looks truncated; past weights import in one range request (was ten yearly); planned workouts and the FTP read are reused while their stored copy is younger than 6 h (Refresh/Update buttons still force; weight still read every run); stale plan events delete in one bulk request (`PUT /athlete/{id}/events/bulk-delete`, numeric ids) instead of up to 20 individual deletes; a 429 with `Retry-After` is waited out as asked (max 2 retries, each wait capped at 60 s) before the honest error. First run after connect now costs 6 requests (was 15), steady state 2–3 (was 5). |
| 2f — bulk FIT download | **Done 2026-12-31** (D10): when several files are pending in a window, one `POST /athlete/{id}/download-fit-files` (ids comma-separated) carries a ZIP of up to 50 generated FIT files, unpacked in a new codec worker (`fit-zip.codec.worker.ts`, required by the boundaries rule that full-buffer ZIP codecs run only in workers) and matched to activities by the id in each entry name (`matchFitFileNames` tries the documented `<id>_<name>.fit` shape plus defensive variants). The import never depends on it: a single pending file, a failed request/archive, or an activity the archive leaves out (Strava-sourced, per the spec) is fetched one at a time as before, and a bulk failure holds for the rest of the run. Progress still saves after every activity. Endpoint undocumented (OpenAPI spec only) — **live verification with the owner's account still pending**; e2e covers bulk success, partial archive and failure fallback with a fixture ZIP. |
| 3 — exchange route (Worker)     | **Code + tests done 2026-12-29** (D4 approved; D1 = public + Require PKCE, owner-confirmed): `worker/index.ts` answers GET config / POST exchange with assets fallback, sanitized upstream errors, no-store everywhere; deployment tests 10/10 green, SPA build green, secret scan clean. Self-hosters stay on BYOK (documented). **Activation pending**: cf 1.2.0 needs a config-driven pipeline (Build Output Specification) + `INTERVALS_CLIENT_ID` env var; real-provider testing also needs D1/D2 registration. |
| 4 — security verification       | **Done 2026-12-28** (commit `test(security): …phase 4`)                                                                                                                                                                                                                                                                                                                                                                                                                                                              | New `tests/agentic/no-credential-access.test.ts` (AI surfaces stay credential-free: imports, tool registries, attachment kinds, prompt inputs), `tests/agentic/no-secrets.test.ts` (repo guard: sensitive filenames, literal secret assignments, `.dev.vars` now gitignored), `tests/agentic/backup-excludes-credentials.test.ts` (only integrations touches `tmw.intervals.*`; backup path never touches web storage; codec net covers the credential field names), `src/lib/contexts/integrations/credential-in-errors.test.ts` (sentinel credentials driven through every gateway/use-case failure path incl. upstream bodies that echo the token — no error, URL, body or DTO carries it), e2e `ai-chat.spec.ts` (AI provider payload never contains the token). `csp.test.ts` unmodified and green. |
| 5 — docs + constraint amendment | **Done 2026-12-29**: CONTEXT.md, deployment.md self-hosting note and README status updated; AGENTS.md constraint #1 amended with the owner-approved §7 wording (owner approved the diff 2026-12-29).                                                                                                                                                                                                                                                                                                                 |

Plan for the implementing agent. Read [README.md](./README.md) first; it contains the
research, the threat model and the owner decisions D1–D5 (D5 decided: option C).
**Do not start before D1–D4 are answered.** **D5 is DECIDED (2026-12-28): option C** — the same-origin exchange
route on the existing Cloudflare Worker (README §2b, §8). Phases 2–3 below implement C.

**⚠ Timing:** Intervals.icu's API terms require multi-user third-party apps to use OAuth
**from 2026-12-31** (README §2a). Treat this task as time-sensitive; ask the owner to
verify whether the current BYOK flow remains compliant under the exact terms wording.

## Standing rules (from AGENTS.md — they win over this plan on any conflict)

- Work in your own worktree; the main checkout stays clean on `main`. One branch for the
  whole task; **commit once per phase**, not per step.
- Start with `npm run route -- "oauth connect intervals.icu without pasted keys"` and read
  the selected context's `CONTEXT.md`.
- One use case + colocated tests per step. UI calls application only; application and
  infrastructure depend on domain; domain depends only on the shared kernel. Return
  `Result`, never throw. Every new port needs an in-memory fake next to it.
- Cross contexts only through domain/ports, `application/dto` and `application/queries`.
- Extend `EventMap` in `domain/events.ts` and register locally via `module.ts` if you add
  events. Prefer reusing `IntervalsConnected` / `IntervalsDisconnected`.
- **No IndexedDB migration is needed or allowed** — the credential stays in localStorage.
  Never edit applied migrations.
- Per phase run: `CTX=integrations npm run test:unit:ctx`, `npm run test:agentic`,
  `npm run lint`, then `npm run test:impacted`. Never lower coverage floors in
  `tests/coverage.json` (owner file — ask before touching).
- **CODEOWNERS files need owner approval before you edit them**: `AGENTS.md`,
  `scripts/finalize.mjs`, `scripts/container.sh`, `Caddyfile`, `nginx.conf`,
  `Dockerfile`, `compose*.yaml`, `src/service-worker.ts`, `src/app.html`,
  `tests/coverage.json`, `.github/**`, `vite.config.ts`, `kit.config.js`,
  `svelte.config.js`, `eslint.config.js`, `playwright*.config.ts`. Treat
  `cloudflare.config.ts` and `tests/deployment/**` as owner-review too. If a phase needs
  one, stop, prepare the diff, and ask.

## Absolute rules for this task (violation = stop and report, do not work around)

1. **Never log, print, or commit a real credential** (API key or OAuth token) in any
   message, error string, log line, URL, or test fixture. Fixtures use obviously fake
   values such as `test-token-never-real`.
2. **Never store a credential in IndexedDB** or any backup-reachable store. Only the
   existing localStorage key `tmw.intervals.connection`.
3. **Never add an AI tool, attachment kind, or prompt field** that can read connection
   data. The ai-chat context must not gain any new capability in this task.
4. **Never weaken the CSP or add origins to `connect-src`.** The same-origin design
   requires zero CSP changes; `tests/agentic/csp.test.ts` must keep passing
   **unmodified**. If it fails, the design was violated — stop.
5. **Never commit ANY OAuth value — not client secrets, not tokens, not even the
   client_id.** The owner requires that no credentials, keys or sensitive data ever
   appear in the public repo. All OAuth configuration reaches Cloudflare and the browser
   exclusively through Worker environment variables (README §10 runbook): the Worker
   serves the public `client_id` to the browser from its own env via a same-origin
   config endpoint — no `static/intervals-oauth.json`, no committed config file. A
   `client_secret` (only if D1 chose a confidential client) goes exclusively into Worker
   env via `wrangler secret` / the Cloudflare dashboard, never into any repo file.
6. Phase-0 probes use **fake codes only**. Record response _shapes_, never values.

---

## Phase 0 — Owner actions + probes (artifacts in `proposals/intervals-oauth-connect/probes/`)

**Owner (human) steps:**

1. D1: register the app at `https://intervals.icu/oauth/apply`; wait for approval;
   record the `client_id` from `/settings/apps`. Enable "Require PKCE".
2. D2: register the exact redirect URIs: `<official-origin>/settings/intervals/callback`
   and the HTTPS localhost dev equivalent.
3. D3: confirm the exact scope strings from the app management page or the authorize
   flow.
4. D4: approve the constraint #1 amendment wording (README §7).
5. D5: **DECIDED 2026-12-28 — option C** (same-origin exchange route). No action.
6. **Verify against https://www.intervals.icu/api-terms/ whether the current BYOK flow
   (each user pastes their own key) remains compliant after 2026-12-31**, and record the
   answer in README §2a — this determines how urgent the migration is.
7. **Credential delivery runbook (README §10)** — after D1, deliver the OAuth
   configuration to Cloudflare WITHOUT writing it into the repo: set `INTERVALS_CLIENT_ID`
   (and `INTERVALS_CLIENT_SECRET` only if D1 chose a confidential client) as Worker
   environment variables via the Cloudflare dashboard or `wrangler secret put` — never in
   `cloudflare.config.ts`, never in any committed file. For local dev use a `.dev.vars`
   file and make sure it is gitignored (phase 3 adds the `.gitignore` entry and a test).

**Agent probes** (Node scripts, committed under `proposals/intervals-oauth-connect/probes/`,
output committed as `.txt` next to them):

1. `probe-token-endpoint.mjs` — **DONE 2026-12-28** (output: `probes/token-endpoint-cors.txt`).
   Result: no CORS headers on OPTIONS preflight, but an undocumented
   `access-control-allow-origin` echo on form-urlencoded POSTs — this reopened option A
   at the time (README §2b); D5 was subsequently **decided as option C** (2026-12-28).
   Also learned: `client_id` is
   numeric, and upstream error bodies leak Java internals (sanitize, never forward
   verbatim — see phase 3).
2. `probe-authorize-endpoint.mjs` — **DONE 2026-12-28** (output:
   `probes/authorize-endpoint.txt`). Result: fake client_id yields a generic JS-rendered
   HTML page (status 200, no server redirect); real rejection/consent behavior only
   confirmable with a registered app (step 3).
3. `probe-token-shape.md` — **answered from the authoritative doc (README §2c)**: the token
   response is `{ token_type: "Bearer", access_token, scope, athlete: { id, name } }`.
   No manual probe needed unless the live response differs; if the owner completes a real
   flow (step below), record only field names, never values.

**Exit criteria:** D1–D4 answered in writing (D5 decided: option C); probes + outputs
committed (probes 1–2 done 2026-12-28); README §8 updated with the answers.

**Commit:** `docs(proposals): intervals OAuth phase 0 probes and decisions`.

---

## Phase 1 — Domain: credential union + OAuth connect use cases (`integrations`)

**Files to change (all under `src/lib/contexts/integrations/`):**

1. `domain/model.ts`
   - Add `export type StoredCredential = Readonly<{ kind: 'apiKey'; key: string }> | Readonly<{ kind: 'oauth'; accessToken: string }>`.
   - Change `StoredConnection` to carry `credential: StoredCredential` instead of `key`.
     Keep `athleteId`, `athleteName`, `connectedAt`, `keyHint` (last 4 of the secret part,
     for display only).
   - Add OAuth constants next to `INTERVALS_ORIGIN` / `INTERVALS_API`: authorize URL,
     token path, callback path (`/settings/intervals/callback`), the scope string (from
     D3), and the same-origin exchange path `/api/intervals-oauth/exchange`.
2. `domain/ports.ts`
   - `IntervalsGateway.athlete(...)` takes the credential (or connection) instead of a
     raw key string; add `revoke(connection): Promise<Result<void>>`.
   - Add port `OAuthExchange` with one method
     `exchange(input: { code: string; verifier: string; redirectUri: string }): Promise<Result<OAuthTokenResponse>>`
     plus an in-memory fake. `OAuthTokenResponse` mirrors the probed shape (phase 0).
   - Add port `PendingOAuthStore` (`read`/`write`/`clear` of
     `{ state, verifier, redirectUri, createdAt }`) plus an in-memory fake.
   - Update the existing `scriptedIntervalsGateway` fake and all other in-memory fakes to
     the new credential shape.
3. `application/use-cases/ConnectIntervals.ts`
   - Keep the existing API-key path (`ConnectIntervals`) behaviour identical.
   - Add `BeginOAuthConnect(deps)`: refuses while `RideInProgress()`; generates `state`
     and the PKCE pair with `crypto.getRandomValues` — **verifier: 43–128 chars from
     `A–Z a–z 0–9 - . _ ~`; challenge: SHA-256 of the verifier, base64url-encoded
     without padding, sent as `code_challenge_method=S256`** (forum-verified spec,
     README §2a); stores them via `PendingOAuthStore`; returns the full authorize URL
     for the UI to navigate to. The `redirect_uri` must be **byte-identical** between
     the authorize request and the later token exchange (trailing slashes, case, base
     path — a top cause of exchange failures per the forum): derive it once from
     `location.origin` + the fixed callback path and reuse the stored value.
   - Add `CompleteOAuthConnect(deps)`: reads the pending entry; **refuses on state
     mismatch**; exchanges the code via `OAuthExchange`; verifies the token by calling
     `gateway.athlete` with it; only then writes the connection via `ConnectionStore` and
     emits `IntervalsConnected`; clears the pending entry on every exit path. Any failure
     stores nothing and returns an honest `Result` error.
   - Extend `DisconnectIntervals`: always clears locally; when
     `credential.kind === 'oauth'`, attempts `gateway.revoke` best-effort and reports a
     revoke failure without blocking the local clear.
   - `withoutKey` keeps working (it must now strip `credential` too — check every caller).
4. `infrastructure/repositories/connection.local.ts`
   - Parse/serialize the credential union; a malformed entry still reads as
     "not connected".
   - **Keep `CONNECTION_KEY = 'tmw.intervals.connection'` exactly.** Add a unit test
     asserting the constant's value — an accidental rename would silently "lose" every
     user's connection (R2).

**Tests (colocated, `*.test.ts` next to each file):** state mismatch refused and nothing
stored; exchange failure → nothing stored; token verification failure → nothing stored;
pending entry cleared on all paths; disconnect with revoke failure still clears locally
and reports; `BeginOAuthConnect` refuses during a ride; no error string anywhere contains
the credential (feed a fake token through every failure path and assert its absence);
`CONNECTION_KEY` value test; existing connection tests updated to the union.

**Commands:** `CTX=integrations npm run test:unit:ctx`, `npm run test:agentic`,
`npm run lint`, `npm run test:impacted`.

**Acceptance:** all failure paths tested; no credential in any error; coverage floors
unchanged or raised; `csp.test.ts` untouched and green.

**Commit:** `feat(integrations): OAuth connect domain flow and credential union (phase 1)`.

---

## Phase 2 — Infrastructure + UI

1. `infrastructure/gateways/intervals.http.ts`
   - Build the `Authorization` header from the credential kind: `Basic base64(API_KEY:key)`
     for `apiKey`, `Bearer <token>` for `oauth`. Keep every existing hardening flag
     (`credentials: 'omit'`, `redirect: 'error'`, `cache: 'no-store'`,
     `referrerPolicy: 'no-referrer'`, timeout) and the "key never in a message" rule.
   - Implement `revoke()` as `DELETE /api/v1/disconnect-app` with the Bearer token.
2. New `infrastructure/gateways/oauth-exchange.http.ts`
   - For the same-origin route (option C / hybrid fallback): `POST <same-origin>/api/intervals-oauth/exchange`
     with JSON `{ code, code_verifier, redirect_uri }` and the same fetch hardening.
   - For a direct browser exchange (option A / hybrid first leg): `POST https://intervals.icu/api/oauth/token`
     with **`Content-Type: application/x-www-form-urlencoded`** — the phase-0 probe
     (README §2b) showed preflight-less simple requests get the CORS echo while JSON
     POSTs would be blocked. Detect a browser CORS block (fetch TypeError) distinctly so
     the hybrid can fall back to the route.
   - A 404 or network error on the route maps to a distinct "OAuth unavailable on this
     deployment" result so the UI can hide the button (option C optionality).
3. New `infrastructure/repositories/oauth-pending.local.ts`
   - `PendingOAuthStore` backed by **sessionStorage** (key `tmw.intervals.oauth-pending`)
     so the verifier dies with the tab; corrupt entry reads as absent.
4. Runtime config — **served by the Worker, never committed** (owner requirement:
   no OAuth values in the repo, not even the public client_id). The Worker answers
   `GET /api/intervals-oauth/config` with `{ "clientId": "<from env>" }` (numeric digits
   only — the phase-0 probe showed intervals.icu expects an int client_id) and
   `cache-control: no-store`. The app fetches it same-origin at settings load; a 404,
   network error or invalid JSON → OAuth button hidden, BYOK shown. Self-hosters set
   their own Worker env (their own app's id, see D2) — nothing to edit in the repo.
5. UI (`integrations/ui/IntervalsSettings.svelte` + a new callback route following the
   `src/routes/` conventions — check how existing routes are structured first):
   - "Connect with Intervals.icu" button, visible only when the runtime config exists
     **and** the exchange route answers (probe it once at settings load; cache the answer
     for the session).
   - Callback route: on load, immediately `history.replaceState` to strip `?code&state`
     from the URL, then call `CompleteOAuthConnect`; show progress and honest errors;
     link back to Settings.
   - When sync status is `refused`, Settings shows "Reconnect with Intervals.icu".
   - UI copy follows the repo's ux-writing conventions; no new data leaves the device
     beyond the user-initiated OAuth flow itself.
6. `infrastructure/module.ts` (and the context `module.ts`): register the new gateway,
   stores and use cases per the existing composition pattern.
7. Service worker awareness: the callback route and `/api/intervals-oauth/*` must be
   **network-only, never cached**. `src/service-worker.ts` is CODEOWNERS — prepare the
   diff and ask the owner (phase 3 covers the test).

**Tests:** gateway header branching (Basic vs Bearer) with a scripted fetch; revoke
success/failure; exchange 404 → "unavailable"; pending store round-trip + corrupt entry;
callback-route logic at unit level (state strip happens before any await); settings
visibility logic (config absent / route absent / both present).

**e2e (mocked, repo rule: add mocked browser flows under `e2e/` only for UI):**
`e2e/integrations-oauth.spec.ts` with Playwright route interception mocking both
intervals.icu and the exchange route: full connect flow succeeds; **assert no request
carrying the token leaves the allowlisted origins** (app origin, intervals.icu); assert
the callback URL is stripped; assert the AI chat request payload (open chat, attach a
plan, ask) never contains the token string; assert BYOK still works when the exchange
route 404s.

**Commands:** as phase 1, plus the new e2e spec via `npm run test:impacted`.

**Acceptance:** mocked e2e green including the token-exfiltration assertions; BYOK
unchanged; `csp.test.ts` unmodified and green.

**Commit:** `feat(integrations): OAuth connect infrastructure, settings UI and callback route (phase 2)`.

---

## Phase 2b — Rate-limit-aware sync for OAuth connections (added 2026-12-28 from README §2c)

The authoritative API doc (thread 609) sets OAuth client apps a **per-app** daily budget
(default 100/user, min 5000/day total, max 50000; 15-min rolling = 1/8 of daily; 10 req/s per
IP; `X-RateLimit-*` headers; raisable via support@intervals.icu). The current background sync
(idle + online + every 15 min + on connect, several requests per run) was designed under
per-user API-key limits (5000/day **per key**), so under OAuth it can exhaust the app budget.
This phase makes sync respect the budget. **Design decisions need the owner** — instrument
first, then propose cadence/budget numbers.

1. **Instrument**: count the requests one sync run makes today (unit test with the scripted
   gateway + a comment in `SyncIntervals.ts`), and log `X-RateLimit-Remaining` when present
   (the gateway already surfaces 429/`Retry-After`; extend `intervals.http.ts` to read the
   headers without logging any credential).
2. **Design with the owner**: choose a sync cadence and a daily request budget that fit the
   OAuth limits (e.g. less frequent background sync, coalesced triggers, per-day budget with
   honest "limit reached, retrying tomorrow" status). Options to present: (a) keep cadence,
   ask support@intervals.icu for a higher app limit; (b) reduce cadence to fit the default;
   (c) hybrid. Record the choice in README §8 as D6.
3. **Implement** the chosen design in `SyncIntervals` + composition triggers, with tests:
   budget exhausted → sync defers with an honest status; `Retry-After` honored; no request
   storm after reconnect.
4. **Document** the chosen limits and the support-request option in
   `integrations/CONTEXT.md` and the Settings sync-status copy.

**Commit:** `feat(integrations): rate-limit-aware sync for OAuth connections (phase 2b)`.

---

## Phase 3 — The optional same-origin exchange route (platform; owner-reviewed files)

Implements decision D5 = option C (decided 2026-12-28). This route is the robustness
leg: it uses only intervals.icu's documented server-to-server token endpoint and does
not depend on the undocumented browser CORS echo found by the phase-0 probe (README §2b).

1. **Worker entry** (placement decided with the owner; it must **not** be bundled into
   the SPA build): a minimal fetch handler that answers **only**
   `POST /api/intervals-oauth/exchange` and `GET /api/intervals-oauth/config`, and passes
   every other request through to the static assets (`env.ASSETS.fetch(request)`).
   Target ~60 lines. Checklist:
   - no `console.log` of request/response bodies (logging is already disabled in
     `cloudflare.config.ts` — keep it that way);
   - no storage bindings (no KV, D1, Cache API) — stateless;
   - `GET /api/intervals-oauth/config` returns `{ "clientId": "<INTERVALS_CLIENT_ID env>" }`
     with `cache-control: no-store` — this is how the browser receives the (public)
     client_id **without it ever being committed to the repo** (owner requirement,
     README §10); if the env var is unset, answer 404 so the app hides the OAuth button;
   - `content-type` must be `application/json` on the exchange; body size capped (e.g. 4 KB);
   - forward server-to-server to `https://intervals.icu/api/oauth/token` with the
     `client_id` from env; **no secret** (public client). If D1 chose confidential: read
     `INTERVALS_CLIENT_SECRET` from env (set via `wrangler secret put` / dashboard —
     README §10 runbook), never from the repo;
   - **send a browser-like `User-Agent` on the upstream request** — intervals.icu sits
     behind Cloudflare, which challenges/blocks "suspicious" client libraries (README §2c,
     thread 609 Cloudflare note);
   - return the upstream status with a **sanitized** body: map upstream errors to generic
     messages (`invalid_grant` → "The code was refused; start the connection again.",
     rate limit → the existing wait message, etc.). **Never forward upstream error bodies
     verbatim** — the phase-0 probe showed they leak Java/Spring internals
     (`NumberFormatException`, class names). Success bodies (the token JSON) pass through;
     `cache-control: no-store` on everything;
   - errors never echo request bodies; upstream timeout via `AbortSignal`;
   - per-IP rate limit if the platform allows it on the free tier (document what was
     chosen; codes are single-use and 2-minute-lived, so abuse value is minimal).
2. `cloudflare.config.ts`: add the Worker `main` entry — **owner review required**;
   prepare the diff and ask.
3. `tests/deployment/cloudflare.test.mjs`: extend to assert the exchange route exists,
   the config endpoint exists and returns 404 when the env var is unset, methods other
   than POST/GET are refused, and the assets fallback still serves the SPA.
4. Service worker: confirm (with the owner's approved diff from phase 2) that the
   callback route and `/api/intervals-oauth/*` are never precached or runtime-cached;
   add an agentic test asserting the SW source does not cache these paths.
5. Self-hosters: document in `docs/` the optional one-line reverse-proxy route
   (Caddyfile/nginx.conf — **owner-approved files**) pointing at a self-deployed free
   Worker running the same handler, or state clearly that static-only hosts stay on
   BYOK. Do not edit those files without owner approval.
6. Absence detection: unit + e2e proof that a deployment without the route hides the
   OAuth button and keeps BYOK fully working.
7. **Repo hygiene (owner requirement: no sensitive data in the public repo):**
   - add `.dev.vars` (wrangler's local-secrets file) to `.gitignore` — the repo currently
     ignores `.env*` but not `.dev.vars`;
   - verify no committed file contains OAuth values: `git grep -i "client_secret\|INTERVALS_CLIENT" -- . ':(exclude)proposals'` must only match code that _reads_ env vars, never literal values;
   - the Worker source itself must contain no literal client_id/secret — env reads only.

**Acceptance:** deployment test green; route review checklist fully ticked; absence
behavior proven; no secret anywhere in the repo (`grep` for high-entropy strings in the
diff before committing).

**Commit:** `feat(deployment): optional same-origin OAuth exchange route (phase 3)`.

---

## Phase 4 — Security verification (prove R1, R2, R3)

1. New `tests/agentic/no-credential-access.test.ts` (or extend
   `no-ai-mutation.test.ts`): assert that (a) no `ai-chat` file imports any
   `integrations` domain/infrastructure module; (b) `INSPECT_TOOL_SCHEMAS` and
   `WRITE_TOOL_SCHEMAS` contain no tool that reads connection or credential data;
   (c) `AttachmentRef` kinds are still exactly `workout | plan | activity`;
   (d) the system-prompt builder inputs contain no connection data.
2. `tests/agentic/csp.test.ts` must pass **unmodified** — this is the proof that the
   design added no new network origin. If it fails: stop, design violation.
3. Backup exclusion: extend `tests/agentic/backup-audit-kinds.test.ts` or the
   persistence tests to assert no backup builder/DTO references
   `tmw.intervals.connection` or credential fields, and that restore never writes
   `tmw.intervals.*`.
4. Credential-in-error sweep: a unit test that pushes a fake token through every
   gateway/use-case failure path and asserts the token string appears in no error.
5. e2e assertions from phase 2 (token never to non-allowlisted origins; never in AI
   payloads) must be green.
6. **No-secrets-in-repo guard (owner requirement):** new agentic test
   `tests/agentic/no-secrets.test.ts` that fails if any committed file (a) is named
   `.dev.vars` or matches secret-file patterns, (b) contains a literal assignment of
   `client_secret` / `INTERVALS_CLIENT_SECRET` / OAuth token values (as opposed to code
   that reads env vars), or (c) contains high-entropy strings above an agreed threshold
   outside allowlisted fixtures. Keep false positives at zero — run it against the
   current repo before committing. Also ask the owner to enable **GitHub secret scanning
   with push protection** (free for public repos; `.github/` is CODEOWNERS) as a
   second, independent net.
7. Run the full `npm run check` and `npm run test:impacted`. Raise floors in
   `tests/coverage.json` only where coverage genuinely improved (owner file — ask).

**Acceptance:** every R1/R2/R3 row in README §6 has a passing automated proof or an
explicitly documented accepted residual risk.

**Commit:** `test(security): prove OAuth credential isolation and non-exfiltration (phase 4)`.

---

## Phase 5 — Docs and constraint amendment

1. Update `src/lib/contexts/integrations/CONTEXT.md`: the credential union, new use
   cases (`BeginOAuthConnect`, `CompleteOAuthConnect`), ports (`OAuthExchange`,
   `PendingOAuthStore`), `revoke`, the optional exchange route and its absence behavior,
   and the unchanged invariants (localStorage only, never in backups, erase clears,
   `withoutKey` strips).
2. **Owner** edits AGENTS.md constraint #1 with the README §7 wording (CODEOWNERS).
3. `docs/`: self-hosting note — OAuth needs a registered exact redirect URI (D2) plus
   the optional exchange route; without them, BYOK remains fully supported.
4. Update this proposal's README status line to reflect what was implemented and what
   was deferred.

**Commit:** `docs(integrations): document OAuth connect and the optional exchange route (phase 5)`.

---

## Definition of done (all must hold)

- [ ] D1–D4 answered (D5 decided: option C); phase-0 probes committed.
- [ ] OAuth connect works in the mocked e2e flow and manually against the owner's test
      account (manual step, owner).
- [x] BYOK path unchanged and still the default when the route or config is absent
      (e2e `without the OAuth route the button stays hidden and the API key still works`).
- [x] `csp.test.ts` unmodified and green; `no-ai-mutation` green; new isolation tests green
      (phase 4: `no-credential-access.test.ts`).
- [x] No credential in any error, log, URL (after strip), backup, or AI payload — proven
      by tests, not by reading code (phase 4: `credential-in-errors.test.ts`,
      `backup-excludes-credentials.test.ts`, `no-secrets.test.ts`, e2e AI-payload test).
- [ ] Disconnect revokes server-side (best effort) and always clears locally; erase
      clears; reconnect is one click; `CONNECTION_KEY` rename guarded by a test.
- [x] `npm run check` green; coverage floors not lowered; impacted tests green
      (phase 4 verified 2026-12-28: lint, 3745 unit, 114 agentic, coverage exit 0 with zero
      uncovered statements in integrations, build, impacted incl. ai-chat browser specs).
- [x] `CONTEXT.md` and AGENTS.md updated; owner approved every platform-file diff.

## Notes for the implementing agent

- Phases 1–2 are the bulk of the work; phase 3 is small but platform-sensitive; phases
  4–5 are proof and documentation. Do not start a phase before the previous phase's
  tests pass and its commit is made.
- If anything in this plan conflicts with AGENTS.md or a context `CONTEXT.md`, the repo
  rules win — stop and report the conflict instead of working around it.
- If you need to edit a CODEOWNERS file, stop, prepare the exact diff, and ask the owner.
- When in doubt about a credential-handling decision, choose the option where the
  credential exists in fewer places and is sent to fewer origins.

# Connect Strava with OAuth — upload chosen rides, optional, leak-proof

Status: **research proposal, empirically verified**. Internet research against
developers.strava.com and strava.com/legal/api_policy plus live endpoint probes performed on
2026-12-29 (see §2a and [probes/](./probes)). No production code was changed and no test
suite was run for this investigation. A companion IMPLEMENTATION.md follows once the owner
decisions in §10 are made.

Related contexts: `integrations` (primary), `ai-chat` (isolation requirements),
`persistence` (backups/erase), `app-shell` (CSP, routing, service worker). Route with
`npm run route -- "oauth connect strava upload activities"` before implementing.

Precedent: [../intervals-oauth-connect/README.md](../intervals-oauth-connect/README.md) —
the same architecture family, owner-decided option C on 2026-12-28. This proposal reuses
that pattern and its already-merged client infrastructure.

## 1. Goal and hard requirements

"Connect your Strava account" so the athlete can upload chosen recorded rides to Strava
(constraint #3 already names "chosen Strava uploads" as allowed egress) and, optionally in a
later phase, import Strava history. "Optional" means: deployments without the new routes
keep working unchanged and the app detects the absence and hides the Strava connect button.

Hard requirements (same R1–R3 as the Intervals proposal, adapted):

- **R1 — no credential can be leaked**: not in URLs, logs, referrers, caches, backups, error
  messages, the JS bundle, or AI requests. Unlike Intervals (public client + PKCE), Strava
  has **no secret-less flow**: a `client_secret` exists and must live only in Worker env.
- **R2 — no credential can be lost silently**: Strava access tokens expire after 6 h and
  **every token response rotates the refresh token, invalidating the previous one
  immediately** — durable storage, atomic persist, single-flight refresh, one-click
  reconnect, honest failure reporting.
- **R3 — no AI bot can retrieve anything that helps hack the Strava connection**: no LLM
  tool, attachment, prompt field, or prompt-injection path may reach credential material.
  Additionally, Strava's 2026 policy (§3.5) restricts agent-mediated access to Strava data —
  keep Strava data out of LLM requests unless the terms are checked (D8).

## 2. What Strava OAuth actually is (research findings, 2026-12-29)

| Finding | Consequence for this app | Source |
| --- | --- | --- |
| App registration at `https://www.strava.com/settings/api`; **an active Strava subscription is required to create an app** | Owner action + paid subscription before any implementation | [Getting Started](https://developers.strava.com/docs/getting-started/) |
| New apps start in **Single-Player Mode: athlete capacity 1** (only the developer's own account can authenticate). Self-serve upgrade in the API dashboard raises capacity to **10 athletes** plus higher limits; beyond 10 the app must be **submitted for Strava review** (discretionary, no SLA) | Multi-user scope is capped at 10 without review; plan v1 accordingly (D6) | [Getting Started](https://developers.strava.com/docs/getting-started/), [Rate Limits — Athlete Capacity](https://developers.strava.com/docs/rate-limits/), API Policy §3.6 |
| Flow is authorization-code only (`response_type=code`). **No PKCE, no public clients**: `POST https://www.strava.com/oauth/token` requires `client_id` + `client_secret` for both the code exchange and every refresh | A secret exists; it must never reach the browser bundle or the repo → same-origin route holds it (option B) | [Authentication](https://developers.strava.com/docs/authentication/) |
| Access tokens expire **6 h** after issue (`expires_in` 21600). Refresh via `grant_type=refresh_token` (also needs the secret). If the current access token is valid for **>1 h, the same access token is returned**; otherwise a new one. **Every successful token response returns a refresh token; once a new one is returned the old is invalidated immediately** | Refresh must be single-flight and the newest refresh token persisted atomically after every token response; proactively refresh when <1 h remains or on 401 | [Authentication — Refreshing Expired Access Tokens](https://developers.strava.com/docs/authentication/) |
| Redirect URI must be within the registered **Authorization Callback Domain** (a single domain field per app — confirm in phase 0 whether several can be registered); `localhost`/`127.0.0.1` are whitelisted for dev | Prod domain + localhost dev work with one app; **self-hosters cannot share the owner's app** (D7) | [Authentication](https://developers.strava.com/docs/authentication/), [Getting Started](https://developers.strava.com/docs/getting-started/) |
| Scopes: `read`, `read_all`, `profile:read_all`, `profile:write`, `activity:read`, `activity:read_all`, `activity:write`. **The user may opt out of individual scopes** — the app must check the granted `scope` in the callback and report honestly. `activity:read` is required for webhooks | Request the minimum: `activity:write` for upload-only v1; add `activity:read_all` only if history import is in scope (D3) | [Authentication](https://developers.strava.com/docs/authentication/) |
| Uploads: `POST /api/v3/uploads`, multipart, FIT/TCX/GPX/JSON; **asynchronous** — poll `GET /api/v3/uploads/{id}` (≥1 s interval, mean processing <2 s) until the activity ID appears. Upload endpoints are **excluded from the "non-upload" read rate limit** | Reuse the existing FIT codec worker + UploadLedger pattern; poll status honestly, never show success before Strava confirms | [Uploading to Strava](https://developers.strava.com/docs/uploads/), [Rate Limits](https://developers.strava.com/docs/rate-limits/) |
| `external_id` form parameter on uploads (API reference, `uploads#create`) — confirm exact behavior in phase 0 | Dedup like Intervals: `toomanywatts:<local activity id>` so a repeat upload updates instead of duplicating | [API Reference](https://developers.strava.com/docs/reference/) |
| Deauthorization: `POST https://www.strava.com/oauth/deauthorize` with the access token only (no secret) — invalidates all tokens for the athlete | Disconnect can revoke server-side best effort, browser-direct | [Authentication — Deauthorization](https://developers.strava.com/docs/authentication/) |
| Rate limits are **per application, shared across all users**: default overall 200/15 min + 2 000/day; "non-upload" (read) 100/15 min + 1 000/day. Self-serve upgrade: read 200/15 min + 2 000/day, overall 400/15 min + 4 000/day. 429 + `X-RateLimit-*` headers | Any background sync cadence must be rate-limit-aware (honor `X-RateLimit-*`, back off on 429). Upload-only v1 barely touches the read budget | [Rate Limits](https://developers.strava.com/docs/rate-limits/) |
| Webhooks exist but need server endpoints | Not used: constraint #1 forbids server endpoints for this; the app polls instead (same reasoning as the Intervals proposal) | [Getting Started](https://developers.strava.com/docs/getting-started/) |
| **Google Sign-in does not work inside mobile webviews**; native shells use `https://www.strava.com/oauth/mobile/authorize` | Capacitor Android users must authorize with Strava email/password in the WebView; note in UI copy when the Android shell ships | [Authentication](https://developers.strava.com/docs/authentication/) |
| API Policy (2026, effective 2026-06-01) §3.3 **Access Tiers**: Standard Tier = apps capped at 10 or 9 999 registered users, **subject to subscription requirements** (developer or specified end users need an active Strava subscription); Extended Access (10 000+) case-by-case. §3.5: Strava MCP is the "sole authorized first-party agent-mediated interface", not for third-party/commercial agent access outside personal use. §3.7: no circumvention of limits. §4: Brand Guidelines — no Strava marks in the app name/icon, attribution rules | Compliance constraints on multi-user use and on AI features; UI work needs Brand Guidelines review + [docs/DESIGN.md](../../docs/DESIGN.md) | [API Policy](https://www.strava.com/legal/api_policy) |

## 2a. Empirical probe results (run 2026-12-29, fake credentials only)

Script and full output: [probes/probe-strava-endpoints.mjs](./probes/probe-strava-endpoints.mjs)
→ [probes/strava-endpoints-cors.txt](./probes/strava-endpoints-cors.txt).

**Strava currently sends open CORS headers on every endpoint probed** — the old "Strava has
no CORS" lore (older Stack Overflow answers) is outdated:

| Probe observation | Meaning |
| --- | --- |
| `OPTIONS` preflight on `/oauth/token`: 200 with `access-control-allow-origin: *`, `allow-methods: POST`, `allow-headers: content-type` (and `authorization,content-type` when requested) | Preflights pass, including with the `authorization` header |
| `POST /oauth/token` (both `authorization_code` and `refresh_token` grants, fake values): 400 with `access-control-allow-origin: *`; error body shape `{message, errors:[{resource, field, code}]}` | A browser can read token-endpoint responses cross-origin today |
| `GET /api/v3/athlete` with `Origin` + fake `Authorization: Bearer`: 401 with `access-control-allow-origin: *`, `allow-methods: GET, POST, PUT, DELETE`; preflight allows `authorization` | **Browser-direct API calls with a Bearer token work today** |
| `OPTIONS /api/v3/uploads`: 200, `allow-origin: *`, `allow-headers: authorization` | Browser-direct uploads are possible |
| `POST /oauth/deauthorize`: 401 with `access-control-allow-origin: *` | Browser-direct deauthorization is possible |

**Caveats:**

- The open CORS behavior is **undocumented** and could be tightened at any time. Option B
  (below) depends on it only for *API calls and deauthorize*; the secret-bearing calls
  (exchange, refresh) go through the same-origin route regardless, so a CORS tightening
  degrades to option C (full proxy) without exposing the secret.
- `access-control-allow-origin: *` means the browser must not use credentials mode — fine,
  auth is the Bearer header, and the app's gateways already send `credentials: 'omit'`.
- Error bodies echo upstream field names — any route we build must sanitize errors, not
  forward upstream bodies verbatim (same lesson as the Intervals probe §2b).

## 3. Current repo security surfaces (verified in code, 2026-12-29)

- **Intervals OAuth client infrastructure is already merged in main** (commits `31ba0806`
  "feat(integrations): OAuth connect infrastructure, settings UI and callback route (phase 2)"
  and `ce453ec9` "test(security): prove OAuth credential isolation and non-exfiltration
  (phase 4)"): `integrations/domain/model.ts` holds `OAUTH_CONFIG_PATH`,
  `OAUTH_EXCHANGE_PATH`, `OAUTH_CALLBACK_PATH`, credential kind `'oauth'`, and ports
  `OAuthConfigSource`/`OAuthExchange`; the gateway
  `integrations/infrastructure/gateways/oauth-route.http.ts` talks to same-origin
  `/api/intervals-oauth/*` routes and treats 404 as "not configured" (UI hides the button).
  The Strava client can mirror this file almost exactly.
- **Agentic security tests already exist and must keep passing**: `tests/agentic/no-secrets.test.ts`,
  `no-credential-access.test.ts`, `service-worker-oauth.test.ts`,
  `backup-excludes-credentials.test.ts`, `csp.test.ts`.
- **Credential storage pattern**: Intervals key lives in localStorage
  (`tmw.intervals.connection`), never IndexedDB/backups/URLs/logs; erase clears localStorage
  after typed confirmation. Strava credentials follow the same invariants in
  `tmw.strava.connection`.
- **Transport hardening pattern** (`integrations/infrastructure/gateways/intervals.http.ts`):
  credential only in the `Authorization` header, `credentials: 'omit'`, `redirect: 'error'`,
  `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, timeout; failure messages never
  contain the credential.
- **CSP** (`scripts/finalize.mjs` ~line 58–65, enforced by `tests/agentic/csp.test.ts`):
  `connect-src` is exactly `'self'` + tile host + `https://intervals.icu` +
  `https://api.mistral.ai`. Browser-direct Strava calls need `https://www.strava.com` added
  in both places. Same-origin routes need **no** CSP change.
- **Service worker** already bypasses `/api/` paths (`src/service-worker.ts` line 27) and the
  OAuth agentic test guards the callback/exchange paths — extend, don't reinvent.
- **Deployment**: `cloudflare.config.ts` — the app deploys as a **Cloudflare Worker serving
  static assets** (SPA fallback, custom domain, `workersDev: false`, observability disabled).
  **No custom Worker fetch handler exists in the repo today** — the Worker serves assets
  only, so option B introduces the first (small) server-side entry. Self-hosters use the
  Dockerfile with Caddyfile/nginx.conf.
- **Ride guard**: the `RideInProgress` port blocks every Intervals request during a ride;
  Strava gateways must use the same guard. **AI isolation**
  (`tests/agentic/no-ai-mutation.test.ts`, `no-credential-access.test.ts`) already forbids
  ai-chat from touching connection data.
- **Constraint #1 still reads "No server code"** — the Intervals proposal's §7 amendment was
  approved in principle (owner decision D5, 2026-12-28) but never applied to AGENTS.md
  (AGENTS.md is CODEOWNERS `@tomvlf` — the owner edits it). See §7.

## 4. Options compared

| Option | Description | Constraint #1 | CSP change | Secret exists | Verdict |
| --- | --- | --- | --- | --- | --- |
| **A. Pure browser, secret in the bundle** | SPA POSTs code/refresh directly to Strava with an embedded `client_secret` (CORS is open, §2a) | No change | add `www.strava.com` | yes, **in every visitor's bundle** | **Rejected**: the secret is extractable by anyone, violates Strava's "keep this confidential" requirement, the repo's `no-secrets.test.ts` and the owner's no-credentials-in-repo rule |
| **B. Same-origin routes for exchange + refresh only (recommended)** | The existing Worker gains `GET /api/strava-oauth/config` (serves `client_id` from env), `POST /api/strava-oauth/exchange` and `POST /api/strava-oauth/refresh` (forward server-to-server with the secret from env). **All API calls, uploads and deauthorize go browser-direct to `www.strava.com`** (CORS open, §2a) — activity data never transits the Worker | Needs amendment (first server route; secret in env) | add `www.strava.com` for the direct calls; routes themselves need none | yes, **Worker env only** | **Best fit**: minimal server surface, tokens transit the Worker in memory only at connect/refresh, local-first preserved, free tier trivial (§9) |
| **C. Full same-origin proxy for all Strava calls** | Every Strava request forwards through the Worker | Needs amendment | none | yes, Worker env only | Fallback only, adopted if Strava tightens CORS (§2a caveat); more server involvement, worse for local-first |
| **D. BYOK-style paste** | User pastes their own `client_id`/`client_secret` or a refresh token | No change | add `www.strava.com` | yes, user's own | **Rejected for multi-user**: each user would need their own Strava app, which since 2026 requires their own paid subscription; poor UX. Possible personal-use fallback |
| **E. Full broker** | Worker owns the redirect URI, exchanges, stores/serves tokens server-side | Major revisit | yes | yes | **Rejected** (same as Intervals option D): server-side token storage is a new attack surface and breaks local-first |

**Recommendation: option B**, mirroring the owner-decided Intervals option C. The one
deliberate difference: Intervals could be secret-less (public client + PKCE); Strava cannot,
so the route holds `client_secret` in Worker env and the threat model (§6) and credential
runbook (§12) treat it accordingly.

## 5. Recommended flow (option B)

```text
Settings                              Strava                    same-origin routes
   |  1. "Connect with Strava"          |                         |
   |  (button shown only when the       |                         |
   |   config route answers)            |                         |
   |  2. generate random state          |                         |
   |     (crypto.getRandomValues),      |                         |
   |     keep in sessionStorage         |                         |
   |  3. top-level navigation to /oauth/authorize                 |
   |     ?client_id&redirect_uri=<origin>/settings/strava/callback|
   |     &response_type=code&scope=activity:write&state           |
   | -------------------------------> |  4. athlete logs in, consents (may untick scopes)
   |  5. redirect back ?code&state&scope                          |
   | <------------------------------ |                         |
   |  6. verify state; history.replaceState strips code+state at once
   |  7. check granted scope covers activity:write, else report   |
   |  8. POST /api/strava-oauth/exchange {code, redirect_uri} ----|-> 9. forward server-to-server
   |     (route adds client_id+client_secret from env)            |    to /oauth/token
   | 10. token JSON {access_token, refresh_token, expires_in, …}  |<--|
   |     (cache-control: no-store)                                |
   | 11. store {kind:'oauth', accessToken, refreshToken, expiresAt,|
   |      scope} in tmw.strava.connection (localStorage only)     |
   | 12. emit StravaConnected                                     |
```

- **No PKCE exists on Strava** — the code-interception mitigations are: random `state`
  verified before exchange, single-use short-lived codes, exact `redirect_uri` match between
  authorize and exchange, and immediate URL stripping (§6 T8).
- **Refresh** (single-flight, never concurrent): when `expiresAt` is <1 h away or a call
  answers 401, `POST /api/strava-oauth/refresh {refresh_token}` → the route forwards with the
  secret → **persist the returned refresh token atomically** (it may have rotated; the old
  one is dead immediately). A refresh when the access token is still >1 h valid returns the
  same access token — cheap to call, safe to retry honestly.
- **API calls** (upload, status poll, deauthorize) go browser-direct with
  `Authorization: Bearer <accessToken>` and the existing gateway hardening; a 401 feeds an
  honest "reconnect" state. **Disconnect** clears locally always; best-effort
  `POST /oauth/deauthorize` browser-direct, failure reported, local clear never blocked.
- **Upload**: athlete picks a recorded ride on its activity page → FIT from the codec worker
  → `POST /api/v3/uploads` (multipart, `data_type=fit`, `external_id=toomanywatts:<id>`,
  activity name/type) → poll `GET /api/v3/uploads/{id}` ≥1 s until the activity ID or an
  error; the UploadLedger notes the upload only after Strava confirms. Simulated rides and
  non-ride/run sports refused (same rules as the Intervals upload). Nothing runs during a
  ride (`RideInProgress`).

## 6. Threat model (maps to R1/R2/R3)

| # | Threat | Mitigation | Enforced / proven by |
| --- | --- | --- | --- |
| T1 | XSS steals tokens from localStorage | Existing CSP (hashed `script-src`, no inline/eval) + sanitized markdown; residual risk equals today's Intervals key — accepted and documented | `tests/agentic/csp.test.ts` keeps passing |
| T2 | Token leaks via URLs, referrer, cache, logs | Header-only transport; callback URL stripped with `history.replaceState` immediately; routes answer `no-store`; service worker never caches callback or `/api/*` paths; `referrerPolicy: 'no-referrer'` | phase tests; `service-worker-oauth.test.ts` extended |
| T3 | The exchange/refresh routes leak (logs, storage, error echo) | Routes hold the secret in env only, have **no storage bindings**, logging already disabled in `cloudflare.config.ts`; errors sanitized, upstream bodies never forwarded verbatim; body-size cap, content-type check, per-IP rate limit where the platform allows; codes are single-use and short-lived so abuse value is ~zero | phase 3 review checklist + `tests/deployment/cloudflare.test.mjs` |
| T4 | **AI bot reads the tokens** (R3) | Structural: `no-credential-access.test.ts` already forbids ai-chat importing integrations internals or fetching outside its gateways; **no new AI tool, attachment kind, or prompt field may touch connection data**; Strava data stays out of LLM requests (D8, policy §3.5) | phase 4: extend agentic tests; e2e asserting AI payloads never contain tokens |
| T5 | Prompt injection via imported Strava data (activity names) | All remote data is untrusted input through an ACL that drops malformed rows and keeps missing values null; tool handlers validate, never evaluate | existing pattern |
| T6 | Token sent to a wrong origin | CSP `connect-src` lists only `'self'`, tiles, Intervals, Mistral **and `https://www.strava.com`** — the browser physically cannot send the token anywhere else | `csp.test.ts` updated in the same PR |
| T7 | Backup/restore exfiltrates or loses tokens (R1/R2) | Credentials stay in localStorage; backups are IndexedDB-only; restore never writes `tmw.strava.*` | phase 4 test extending `backup-excludes-credentials.test.ts` |
| T8 | Auth code interception or replay (no PKCE available) | Random `state` verified before exchange; single-use short-lived codes; exact `redirect_uri` match; verifier-less flow documented as accepted residual risk | phase 1 unit tests (state mismatch refused) |
| T9 | Malicious site abuses the exchange/refresh routes | Same-origin deployment: routes exist only on the app's own origin; no CORS headers added by the routes; codes single-use; refresh requires a valid refresh token the attacker does not have | phase 3 checklist |
| T10 | Token lost (R2) | Storage key constant guarded by a test; localStorage survives app updates; browser-data wipe → one-click OAuth reconnect; 401 → honest reconnect state | phase 1/2 tests |
| T11 | **`client_secret` leakage** | Lives only in Worker env (`wrangler secret put`), never in the repo, bundle, or browser; served to no one; `.dev.vars` gitignored; `no-secrets.test.ts` + GitHub secret scanning as second net | §12 runbook; phase 3/4 tests |
| T12 | **Refresh-token race loses the credential** (rotation invalidates the old token immediately) | Single-flight refresh (a mutex in the gateway); persist the newest refresh token in the same write as the access token; on rotation mismatch, fall back to honest reconnect rather than silent failure | phase 2 unit tests with a fake gateway that rotates |
| T13 | Strava tightens CORS (undocumented behavior, §2a) | Only API calls/deauthorize depend on it; exchange/refresh already server-side; fall back to option C (full proxy) without any secret exposure | documented decision point, no code needed now |

Residual risks accepted and documented: trust in Cloudflare as the platform that already
terminates TLS for the app; trust in Strava itself; the no-PKCE residual of T8; undocumented
CORS of T13.

## 7. Constraint #1 amendment (owner decision, builds on the Intervals precedent)

The Intervals proposal §7 wording was approved in principle (D5, 2026-12-28) but never
applied; AGENTS.md constraint 1 still says "No server code". Proposed generalized wording
(AGENTS.md is CODEOWNERS `@tomvlf` — the owner edits it):

> Browser-first SPA. No server code, remote database or telemetry, with **one optional
> exception**: same-origin, stateless OAuth routes (`/api/intervals-oauth/*`,
> `/api/strava-oauth/*`) that forward authorization-code exchanges and token refreshes to
> the provider's token endpoint and return the response. They hold no storage, no logs and
> no user data; the Strava routes additionally hold the provider `client_secret` in Worker
> environment variables only (never in the repo or browser bundle). Deployments without the
> routes (static-only hosts) keep today's flows unchanged; the app detects their absence and
> hides the OAuth connect buttons.

Everything else in constraint #1 stays unchanged. All other blocking constraints (2–8) are
untouched: constraint #3 already permits chosen Strava uploads; the ride guard, AI
isolation, erase and backup rules extend to the Strava credential by pattern.

## 8. Platform and repo touches (phase plan preview)

- `cloudflare.config.ts` / new small Worker entry: a `fetch` handler that answers
  `/api/strava-oauth/config|exchange|refresh` and falls through to the assets binding for
  everything else (the Intervals routes, when implemented, live beside them).
- `scripts/finalize.mjs` + `tests/agentic/csp.test.ts`: add `https://www.strava.com` to
  `connect-src` (browser-direct API calls). Same-origin routes need no CSP change.
- `src/service-worker.ts`: already bypasses `/api/`; extend `service-worker-oauth.test.ts`
  to the Strava paths.
- `integrations` context: `ConnectStrava`, `DisconnectStrava`, `RefreshStravaToken`,
  `UploadActivityToStrava` use cases + colocated tests; ports `StravaGateway`,
  `StravaOAuthExchange`, credential store; events `StravaConnected`/`StravaDisconnected`/
  `StravaActivityUploaded` in `domain/events.ts`; register in `module.ts`; change only
  `.github/agents/routes/integrations.json`. Reuse the FIT encoder, UploadLedger,
  `RideInProgress` and the in-memory fakes pattern.
- Self-hosters (Caddyfile/nginx.conf): the Strava feature is absent unless they proxy the
  routes to their own Worker — and note they cannot share the owner's Strava app anyway
  (one callback domain per app, §2), so self-hosters need their own app + subscription (D7).
- UI (connect button, callback page, upload entry on the activity page, Settings row):
  [docs/DESIGN.md](../../docs/DESIGN.md) required reading; Strava Brand Guidelines apply to
  any Strava marks used (policy §4).

## 9. Cloudflare free tier fit

The app already runs as a Worker with static assets on a custom domain. Option B adds three
low-volume routes to that same Worker: a config read at page load, an exchange once per
connect, a refresh at most every ~5 h of active use per user. The free plan (100 000 dynamic
requests/day account-wide, 10 ms CPU per invocation, static-asset requests free and
unlimited) covers this with enormous headroom; a fetch-forward uses a fraction of the CPU
budget. No storage bindings, no queues, no logs (observability already disabled). **The
Cloudflare free tier is not the constraint — Strava's program rules (§2) and constraint #1
(§7) are.**

## 10. Open decisions for the owner

- **D1 — Strava subscription + app registration** at `https://www.strava.com/settings/api`
  (subscription required). Record the `client_id`/`client_secret` via the §12 runbook, never
  in the repo.
- **D2 — Authorization Callback Domain**: the production domain (localhost is whitelisted for
  dev). Confirm in phase 0 whether one app can register several domains; assume one.
- **D3 — v1 scope**: upload-only (`activity:write`) — recommended — vs also history import
  (`activity:read_all`, which eats the shared per-app read budget, §2).
- **D4 — approve the constraint #1 amendment** (§7) and the platform-file touches (§8).
- **D5 — confirm option B** (§4) as the working assumption, with option C as the documented
  fallback if Strava tightens CORS.
- **D6 — athlete capacity ambition**: stay ≤10 athletes (self-serve upgrade, no review) or
  plan for Strava review later; confirm who holds the required subscription (developer vs
  specified end users, policy §3.3).
- **D7 — self-hosters**: document that they need their own Strava app + subscription, or ship
  the feature as Cloudflare-deployment-only.
- **D8 — AI chat**: confirm Strava data stays out of LLM requests (policy §3.5 restricts
  agent-mediated access); if ever relaxed, re-check terms first.

## 11. What this proposal deliberately does NOT do

- No server-side token storage, no accounts, no telemetry, no cross-device sync.
- No webhooks (they need server endpoints; the app polls upload status instead).
- No changes to the AI tool surface, attachment kinds, or system prompt inputs.
- No IndexedDB migration (credentials stay in localStorage by design).
- No Strava history import in v1 unless D3 says otherwise.
- No implementation code yet — a companion IMPLEMENTATION.md follows after D1–D8.

## 12. Credential delivery runbook — nothing sensitive ever enters the repo

Owner requirement (carried over from the Intervals proposal §10, 2026-12-28): **no
credentials, keys or sensitive data may ever appear in the public GitHub repo** — not client
secrets, not tokens, not even the client_id.

| Value | Secret? | Where it lives | How it gets there |
| --- | --- | --- | --- |
| `client_id` | Public by OAuth design (appears in every authorize URL) — kept out of the repo anyway per owner rule | Worker env var `STRAVA_CLIENT_ID` | Owner sets it in the Cloudflare dashboard (Workers → Settings → Variables) or `wrangler secret put STRAVA_CLIENT_ID`, run locally. The config route serves it to the browser — never from a committed file. |
| `client_secret` | **Yes — the one real secret** (Strava has no public-client flow) | Worker env var `STRAVA_CLIENT_SECRET` only | `wrangler secret put STRAVA_CLIENT_SECRET` run locally by the owner (typed interactively, stored encrypted by Cloudflare). Never in `cloudflare.config.ts`, never in any committed file, never in build logs, never served to the browser. |
| User OAuth tokens (access + refresh) | Secret per user | Browser localStorage `tmw.strava.connection` only (never IndexedDB, never backups) | Created by the browser during the flow; transits the Worker in memory only at exchange/refresh (no logs, no storage); newest refresh token persisted atomically on every token response (T12). |
| Local dev values | Same as above | `.dev.vars` on the owner's machine | Gitignored (add the entry if missing) and guarded by `tests/agentic/no-secrets.test.ts`. |

**Repo guardrails (carried over, extended to Strava):**

1. Absolute rule for the implementing agent: never commit any OAuth value, including the
   public client_id.
2. `.dev.vars` in `.gitignore`.
3. `tests/agentic/no-secrets.test.ts` fails the build on secret-file names, literal secret
   assignments, or high-entropy strings outside allowlisted fixtures — extend its
   allowlist review to the Strava route code.
4. Owner action: enable GitHub secret scanning with push protection (free for public repos)
   as an independent second net (`.github/` is CODEOWNERS).
5. The Worker source reads env vars only — a `git grep` for literal values must match
   nothing.

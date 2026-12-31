# Connect Intervals.icu with OAuth — no pasted keys, optional, leak-proof

Status: **implemented, deployed and activated** (2026-12-31). Phases 0–5 are merged to `main`
(PR #42, #47, #87, #89, #90). The exchange route lives in `worker/index.ts`, deployed through the
config-driven pipeline (`npm run build:cf` + `cf deploy --prebuilt --force`, see
`docs/deployment.md`); `INTERVALS_CLIENT_ID=3051` is set on the production version, so
`GET /api/intervals-oauth/config` answers `{"clientId":"3051"}` and the app shows the OAuth
button. Owner steps done: D1 app registration (client id 3051, Require PKCE, public client),
D2 redirect URIs, and the AGENTS.md constraint #1 amendment (phase 5, owner-approved). Remaining
owner step: the manual test against the owner's test account (Settings → Intervals.icu → Connect).
The original
forum-verified research of 2026-12-28 remains in §2a/§2b; the owner approved the optional
minimal server endpoint (see §7).

Related contexts: `integrations` (primary), `ai-chat` (isolation requirements),
`persistence` (backups/erase), `app-shell` (CSP, routing). Route with
`npm run route -- "oauth connect intervals.icu without pasted keys"` before implementing.

Companion document: [IMPLEMENTATION.md](./IMPLEMENTATION.md) — the phased plan for the
implementing agent.

## 1. Goal and hard requirements

Multi-user **"Connect your Intervals.icu account"** without users pasting API keys.
"Optional" means: deployments without the new endpoint keep today's bring-your-own-key
(BYOK) flow completely unchanged, and the app detects the absence and hides the OAuth
button.

Hard requirements stated by the owner:

- **R1 — no credential can be leaked**: not in URLs, logs, referrers, caches, backups,
  error messages, or AI requests.
- **R2 — no credential can be lost silently**: durable storage, stable storage key,
  one-click reconnect, honest failure reporting.
- **R3 — no AI bot can retrieve anything that helps hack the Intervals.icu connection**:
  no LLM tool, attachment, prompt field, or prompt-injection path may reach credential
  material.

## 2. What Intervals.icu OAuth actually is (research findings)

| Finding                                                                                                                                                                                                             | Consequence for this app                                                                                                  | Source                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App registration: apply at `https://intervals.icu/oauth/apply`; the app stays "Pending" until approved; client_id, client_secret, redirect URIs, scopes and a "Require PKCE" option are managed at `/settings/apps` | Owner action required before any implementation; approval wait is external                                                | [OAuth support announcement](https://forum.intervals.icu/t/intervals-icu-oauth-support/2759)                                                                                                                               |
| Flow is authorization-code + **PKCE S256**. Authorize: `https://intervals.icu/oauth/authorize`; token: `POST https://intervals.icu/api/oauth/token`                                                                 | Standard flow; PKCE protects the code exchange                                                                            | same thread; [tendabike#903](https://github.com/hcrohland/tendabike/issues/903)                                                                                                                                            |
| **Public clients are supported**: with PKCE the `client_secret` may be omitted; a per-app "Require PKCE" option enforces it                                                                                         | **No secret needs to exist anywhere** — nothing to leak. Strongly preferred over a confidential client                    | [triiq#59](https://github.com/uid09552/triiq/pull/59), forum thread                                                                                                                                                        |
| **Access tokens never expire**: no `expires_in`, no refresh token; a token is valid until revoked or replaced                                                                                                       | No refresh flow to build; storage must be durable and reconnect must be easy                                              | [Intervals-MCP#7](https://github.com/jeremiebardon/Intervals-MCP/issues/7), [freelap-intervals#43](https://github.com/MaximumTrainer/freelap-intervals/issues/43)                                                          |
| Authorization codes are valid ~**2 minutes**, single-use                                                                                                                                                            | Callback handling must be immediate; replay is impossible                                                                 | forum thread                                                                                                                                                                                                               |
| Revocation: `DELETE https://intervals.icu/api/v1/disconnect-app` with the Bearer token                                                                                                                              | Disconnect can revoke server-side (best effort)                                                                           | forum thread                                                                                                                                                                                                               |
| Scopes include `ACTIVITY`, `WELLNESS`, `CALENDAR`, `LIBRARY`, `SETTINGS` (with `:READ` variants)                                                                                                                    | Request the minimum the app already uses: activity read/write, wellness read, calendar read, settings read                | forum thread; exact strings to confirm in phase 0                                                                                                                                                                          |
| **Redirect URIs must match exactly; no wildcards**; multiple URIs can be registered per app                                                                                                                         | Every origin that uses OAuth (official domain, dev localhost, each self-hoster) must be registered individually           | forum thread                                                                                                                                                                                                               |
| `/api/v1/*` endpoints send CORS headers (that is why today's browser-only API-key flow works); the OAuth token endpoint is **not** under `/api/v1` and, per the forum, deliberately sends **no CORS headers**       | A pure-browser token exchange fails on CORS → a tiny server-side forwarder is needed. **Confirmed on the forum, see §2a** | [forum CORS thread](https://forum.intervals.icu/t/solved-add-access-control-allow-origin-header/30152), [MaximumTrainer_Redux#398 "intervals-cors-proxy"](https://github.com/MaximumTrainer/MaximumTrainer_Redux/pull/398) |
| Scopes also include `CHATS`; every scope has `:READ` / `:WRITE` variants (e.g. `ACTIVITY:READ`)                                                                                                                     | Request only the variants the app needs; confirm exact strings in phase 0                                                 | forum thread                                                                                                                                                                                                               |

## 2a. Forum verification (checked against forum.intervals.icu, 2026-12-28)

**⚠ Critical new finding — API terms deadline.** The [Intervals.icu API terms](https://www.intervals.icu/api-terms/)
state that **from 2026-12-31 (three days after this writing), third-party applications
designed for multiple users must use OAuth or another approved user-authorisation
process** — collecting users' personal API keys is no longer compliant for multi-user
apps. Several third-party projects (e.g. Veloberg, intervals-icu-mcp) are migrating for
exactly this reason. This proposal's goal is therefore not just a UX improvement but a
**compliance requirement** for the multi-user scenario the owner wants. Whether the
current BYOK flow (each user pastes their _own_ key for personal use) remains compliant
under the exact terms wording is an **owner question to verify against
https://www.intervals.icu/api-terms/** — do not assume either way.

Every load-bearing claim of this plan was checked against the forum:

| Plan claim                                                                                                                                        | Forum verdict                                                                                                                                                                                                                                                                                                                                                                                                                                             | Consequence                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Token endpoint `POST /api/oauth/token` sends **no CORS headers**; only `/api/v1/*` is CORS-enabled                                                | **Contradicted by the empirical probe** (§2b): the forum says so, but the live endpoint returns `access-control-allow-origin` on the actual POST                                                                                                                                                                                                                                                                                                          | **Option A (pure browser) is reopened** — owner decision D5 revisited, see §2b |
| Public clients with PKCE may omit `client_secret`; "Require PKCE" can be enforced per app                                                         | **Confirmed** — without PKCE the secret is still required "for backward compatibility", so PKCE is the path to a secret-less design                                                                                                                                                                                                                                                                                                                       | D1 recommendation (public client + Require PKCE) stands                        |
| Access tokens never expire; no refresh tokens                                                                                                     | **Confirmed**                                                                                                                                                                                                                                                                                                                                                                                                                                             | Storage durability + one-click reconnect design stands                         |
| Authorization codes valid ~2 minutes, single-use                                                                                                  | **Confirmed**                                                                                                                                                                                                                                                                                                                                                                                                                                             | Immediate callback handling stands                                             |
| Redirect URIs: exact match, **no wildcards**, register each individually                                                                          | **Confirmed** ("Invalid redirect_uri" otherwise)                                                                                                                                                                                                                                                                                                                                                                                                          | D2 (per-origin registration, self-hosters need their own app) stands           |
| `redirect_uri` must match **exactly between the authorize request and the token exchange** (trailing slashes, case, base path)                    | **Confirmed** — a top cause of "could not exchange your authorization code" failures                                                                                                                                                                                                                                                                                                                                                                      | Added to IMPLEMENTATION.md phase 1 as an explicit requirement                  |
| PKCE verifier spec: 43–128 chars from `A–Z a–z 0–9 - . _ ~`; challenge = SHA-256 then base64url **without padding**, `code_challenge_method=S256` | **Confirmed**                                                                                                                                                                                                                                                                                                                                                                                                                                             | Added to IMPLEMENTATION.md phase 1 as an explicit requirement                  |
| Revocation: `DELETE /api/v1/disconnect-app` with Bearer token                                                                                     | **Confirmed**                                                                                                                                                                                                                                                                                                                                                                                                                                             | Disconnect design stands                                                       |
| Scopes: `ACTIVITY`, `WELLNESS`, `CALENDAR`, `LIBRARY`, `SETTINGS`, `CHATS`, each with `:READ`/`:WRITE`                                            | **Confirmed** (CHATS added to the list)                                                                                                                                                                                                                                                                                                                                                                                                                   | D3: request minimum variants only                                              |
| App registration at `/oauth/apply`, "Pending" until approved, managed at `/settings/apps`                                                         | **Confirmed** — client_id/secret visible while pending, but the flow does not work until approval                                                                                                                                                                                                                                                                                                                                                         | D1 owner action stands                                                         |
| Precedent: another project shipped exactly this architecture                                                                                      | **Veloberg PR #326** ("Worker side of connecting Intervals.icu with OAuth") runs the token exchange on a Cloudflare Worker. Note: they chose a **confidential client** (secret in Worker env) and **server-side cookie token storage** — this proposal deliberately differs (public client, browser-local storage, no server-side token store, see option D rejection). Their 401-revoked-token → reconnect-prompt handling matches this plan's R2 design | Architecture is proven in the wild; our variant is stricter on R1/R3           |

## 2b. Empirical probe results (run 2026-12-28, fake credentials only)

Scripts and full outputs: [probes/probe-token-endpoint.mjs](./probes/probe-token-endpoint.mjs)
→ [probes/token-endpoint-cors.txt](./probes/token-endpoint-cors.txt),
[probes/probe-authorize-endpoint.mjs](./probes/probe-authorize-endpoint.mjs)
→ [probes/authorize-endpoint.txt](./probes/authorize-endpoint.txt).

**The probe contradicts the forum on CORS — option A is back on the table:**

| Probe observation                                                                                                                                                                                                                              | Meaning                                                                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OPTIONS` preflight on `/api/oauth/token`: status 200 but **no** `access-control-allow-*` headers                                                                                                                                              | JSON exchanges (which trigger preflight) would be blocked in a browser                                                                                                                                                                                                                      |
| `POST` with `Content-Type: application/x-www-form-urlencoded` + `Origin: https://probe.invalid`: status 422, **but `access-control-allow-origin: https://probe.invalid`** (the origin is echoed back; without an Origin header it answers `*`) | Form-urlencoded POSTs are CORS "simple requests" — **no preflight occurs** — so a browser SPA can likely read the response and complete the token exchange **directly, cross-origin, with zero server code**. Option A appears technically viable today.                                    |
| Error body: `{"status": 422, "error": "Failed to convert value of type 'java.lang.String' to required type 'int' ... NumberFormatException: For input string: \"probe-fake-client-id\""}`                                                      | Two facts: **(1) `client_id` is numeric** (an int) — the runtime config must carry it as digits; **(2) upstream error bodies leak Java/Spring internals** — any exchange route we build must **sanitize errors, not forward upstream bodies verbatim** (IMPLEMENTATION.md phase 3 updated). |
| `GET /oauth/authorize` with a fake client_id: status 200, generic JS-rendered HTML page (`<title>Intervals.icu</title>`), no server-side redirect                                                                                              | Rejection/consent behavior is client-rendered; only confirmable with a registered app (phase 0 step 3)                                                                                                                                                                                      |

**Caveats the owner must weigh for D5:**

- The `access-control-allow-origin` echo on the token POST is **undocumented** — the forum
  states CORS is intentionally limited to `/api/v1/`. The observed behavior may be
  incidental and could be tightened at any time. Option A relies on it; option C does not.
- Option A is strictly better for R1 (the token transits only browser ↔ intervals.icu —
  no Worker ever sees it) and needs **no constraint #1 revisit at all**.
- Option C is robust against CORS tightening but adds the optional route and the
  constraint #1 amendment.
- A hybrid (app tries the direct exchange first, falls back to the same-origin route when
  deployed) is the most robust but the most code.

## 2c. Authoritative doc readings (full threads read 2026-12-28)

The three posts linked from the application form were read in full (Discourse JSON). Findings
that change or confirm the plan — including one real bug found and fixed:

| Finding (source: first post of thread 2759 unless noted)                                                                                                                                                                                                                                                                                                                                                                | Impact                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Scope format is comma-separated, one variant per scope, WRITE implies READ** — example `ACTIVITY:READ,WELLNESS:WRITE`                                                                                                                                                                                                                                                                                                 | **Bug found & fixed**: `OAUTH_SCOPES` used spaces; now `ACTIVITY:WRITE,WELLNESS:READ,CALENDAR:READ,SETTINGS:READ` with an exact-value test. D3 is answered from the doc.                                                                                                                                                                                                                                                 |
| Token response shape: `{ token_type: "Bearer", access_token, scope, athlete: { id, name } }`                                                                                                                                                                                                                                                                                                                            | Phase 0 step 3 answered from the doc; `oauth-route.http.ts` already accepts `access_token`. The athlete id/name arrive in the response (the extra `gateway.athlete` verification stays as belt-and-braces).                                                                                                                                                                                                              |
| Public clients + PKCE confirmed verbatim: "Public clients that use PKCE can omit client_secret"; "Require PKCE" rejects challenge-less authorizations                                                                                                                                                                                                                                                                   | D1 recommendation (public client + Require PKCE) is exactly the documented path.                                                                                                                                                                                                                                                                                                                                         |
| **localhost rule**: the automatic localhost redirect exception does **not** apply to public clients — register exact localhost URIs too — but **the port of a registered `http://localhost`/`127.0.0.1` redirect is ignored**                                                                                                                                                                                           | D2 refined: register `http://localhost/settings/intervals/callback` once and any dev port works. Our dev server is HTTPS — whether the port-ignore covers `https://localhost` too must be tested; register both variants to be safe.                                                                                                                                                                                     |
| **Rate limits (thread 609, first post)**: OAuth client apps default to **100 requests/user/day, used to calculate a per-APP total (min 5000/day, max 50000 at 500 users)**; 15-min rolling limit = 1/8 of daily (min 2500); extra 10 req/s per IP; `X-RateLimit-*` headers + 429/`Retry-After`; limits visible on the Manage App page and raisable via support@intervals.icu. API-key callers get 5000/day **per key**. | **Major design impact — new phase 2b**: the current background sync (idle + online + every 15 min + on connect, several requests per run) was designed under per-user API-key limits. Under OAuth the budget is per app, so the sync cadence needs a rate-limit-aware redesign (instrument first, then decide cadence/budget with the owner; honor `X-RateLimit-Remaining`/`Retry-After` — 429 handling already exists). |
| **Cloudflare note (thread 609)**: intervals.icu is behind Cloudflare, which "considers requests from some client libraries suspicious and maybe challenge or block them. The easy fix is to change the user agent to look like a browser."                                                                                                                                                                              | Phase 3 checklist addition: the Worker's server-to-server exchange must send a browser-like `User-Agent`, or Cloudflare may challenge/block it. Browser-originated API calls are unaffected (real browser UAs).                                                                                                                                                                                                          |
| Approval vs make-public clarified (thread 2759 p4): an approved app + its consent link lets **anyone** connect; "make public" only controls listing in the Intervals.icu app directory. A privacy policy is required for the public listing.                                                                                                                                                                            | Multi-user works immediately after approval — no waiting for a "public" step. The repo already has a `/privacy` page to point at for the listing.                                                                                                                                                                                                                                                                        |
| Multiple access tokens per app are now supported ("one for each time they authorise it"); the most recent scopes apply to all tokens                                                                                                                                                                                                                                                                                    | Multi-device use works; re-authorizing with different scopes changes scopes for all tokens — reconnect copy should mention this.                                                                                                                                                                                                                                                                                         |
| Revocation confirmed: `DELETE /api/v1/disconnect-app` with Bearer (also stops webhooks)                                                                                                                                                                                                                                                                                                                                 | Disconnect design confirmed.                                                                                                                                                                                                                                                                                                                                                                                             |
| Webhooks exist (self-serve on the Manage App page)                                                                                                                                                                                                                                                                                                                                                                      | Not used: they would need server endpoints, which constraint #1 forbids; the app polls instead.                                                                                                                                                                                                                                                                                                                          |
| Commercial use OK, no fees or user limits; generative-AI processing of the athlete's own data answered "Yes" (thread 2759 p4)                                                                                                                                                                                                                                                                                           | No terms blocker for the app's business model or the AI chat context.                                                                                                                                                                                                                                                                                                                                                    |
| Strava data is not available via the API; Garmin-sourced data may be blocked soon (thread 609 updates)                                                                                                                                                                                                                                                                                                                  | Import already skips what the API cannot deliver; failures are reported, never faked.                                                                                                                                                                                                                                                                                                                                    |
| Optional: an activity URL template + `external_id` lets Intervals.icu link back to the app from activity pages (cookbook thread 80090)                                                                                                                                                                                                                                                                                  | Nice-to-have for a later phase; the app already sends `external_id` (`toomanywatts:<id>`).                                                                                                                                                                                                                                                                                                                               |
| Application form in practice (Kuko example, thread 2759 p4): name, website, privacy policy URL, scopes, redirect URIs (dev + staging + prod), webhooks later                                                                                                                                                                                                                                                            | Use this as the checklist when filling in `/oauth/apply`.                                                                                                                                                                                                                                                                                                                                                                |

## 3. Current repo security surfaces (verified in code, 2026-12-28)

- **Credential storage**: localStorage key `tmw.intervals.connection`
  (`integrations/infrastructure/repositories/connection.local.ts`) — outside IndexedDB,
  so **never in backups**; a malformed entry reads as "not connected".
- **Erase**: `persistence/infrastructure/erase.ts` clears all of localStorage
  (`local.clear()`) after typed confirmation — the credential is erased with everything else.
- **Key exposure**: `withoutKey()` (`ConnectIntervals.ts`) strips the key from everything
  pages and queries see; only a last-4 `keyHint` is displayed.
- **Transport hardening** (`integrations/infrastructure/gateways/intervals.http.ts`):
  credential only in the `Authorization` header, never in a URL; `credentials: 'omit'`,
  `redirect: 'error'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`, 60 s timeout;
  only the `INTERVALS_API` origin is ever contacted; failure messages never contain the key.
- **CSP** (`scripts/finalize.mjs`, enforced by `tests/agentic/csp.test.ts`): `connect-src`
  is exactly `'self'` + tile host + `https://intervals.icu` + Mistral; `script-src` is
  hashes only, no `unsafe-inline`/`unsafe-eval`.
- **AI isolation** (`tests/agentic/no-ai-mutation.test.ts`): ai-chat may import only
  `application/dto` and `application/queries` of other contexts and may not `fetch` outside
  its own gateways. AI tools are bound handlers (`advisor-tools.ts`, `write-tools.ts`):
  `get_plan_calendar`, `list_workouts`, `list_goal_templates`, `get_activity_summary`,
  plus suggest-only `create_plan`/`revise_plan`. Attachments are limited to
  `workout | plan | activity` by ID (`ai-chat/domain/model.ts` `AttachmentRef`). The AI
  provider key lives in a separate localStorage store.
- **Ride guard**: the `RideInProgress` port blocks every Intervals.icu request during a
  ride; the LLM gateway refuses before any network I/O while riding.
- **Deployment**: `cloudflare.config.ts` — the app already deploys as a **Cloudflare
  Worker serving static assets** (SPA fallback, custom domain, `observability` logging
  disabled). Self-hosters use the Dockerfile with Caddyfile/nginx.conf.

## 4. Options compared

| Option                                                             | Description                                                                                                                                                                                                                                                       | Constraint #1                      | CSP change                                                                                                  | Secret exists         | Verdict                                                                                                                                                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Pure browser PKCE**                                           | Browser POSTs code + verifier directly to the intervals.icu token endpoint                                                                                                                                                                                        | No change needed                   | none                                                                                                        | none (public client)  | **Ruled out by the forum** (§2a): the token endpoint sends no CORS headers, so the browser exchange cannot work. The phase-0 probe re-verifies this.                                                                         |
| **B. Cross-origin Worker proxy**                                   | A separate Worker (free tier) on another origin forwards the exchange; the browser POSTs cross-origin                                                                                                                                                             | Needs revisit                      | `connect-src` must add the Worker origin (`scripts/finalize.mjs` is owner-owned; `csp.test.ts` must change) | none if public client | Works for static-only hosts, but the token transits a third-party origin, a CORS allowlist must be maintained, and every deployment needs its own CSP edit. Fallback only.                                                   |
| **C. Same-origin exchange route (recommended working assumption)** | The **existing** Cloudflare Worker that serves the static assets gains exactly one route: `POST /api/intervals-oauth/exchange` → forwards to the intervals.icu token endpoint server-to-server → returns the JSON. The browser only ever talks to its own origin. | Needs revisit (one optional route) | **NONE** — `connect-src 'self'` already covers it; `csp.test.ts` stays green unmodified                     | none if public client | Best fit: the repo already deploys as a Worker with assets; ~40 lines; stateless; no storage; logging already disabled. Self-hosters: optional proxy line in Caddyfile/nginx.conf to their own free Worker, or stay on BYOK. |
| **D. Full broker**                                                 | Worker owns the redirect URI, exchanges the code, stores/serves tokens server-side                                                                                                                                                                                | Major revisit                      | yes                                                                                                         | yes (if confidential) | **Rejected**: server-side token storage is a new attack surface, breaks local-first, tokens would transit URLs or postMessage.                                                                                               |

**Recommendation: owner decision D5 (revisited after the §2b probe).** The forum said the
token endpoint has no CORS; the live probe found an undocumented
`access-control-allow-origin` echo on form-urlencoded POSTs, which reopens option A
(pure browser, zero server). A is best for R1 and needs no constraint #1 revisit but
relies on undocumented behavior that could be tightened; C is robust but adds the optional
route; a hybrid (direct first, route as fallback) is most robust but most code. See §2b
for the full trade-off. B remains the fallback for static-only hosts; D stays rejected.
The architecture family is proven in the wild by Veloberg's Worker-side OAuth (§2a).

## 5. Recommended flow (option C)

```text
Settings                                   intervals.icu                same-origin route
   |  1. "Connect with Intervals.icu"          |                            |
   |  (button shown only when the exchange      |                            |
   |   route answers and runtime config exists) |                            |
   |  2. generate state + PKCE verifier         |                            |
   |     (crypto.getRandomValues), keep both    |                            |
   |     in sessionStorage (dies with the tab)  |                            |
   |  3. top-level navigation to /oauth/authorize                          |
   |     ?client_id&redirect_uri=<origin>/settings/intervals/callback       |
   |     &scope&state&code_challenge=S256                                   |
   | --------------------------------------> |  4. athlete logs in, consents |
   |  5. redirect back ?code&state             | <------------------------ |
   |  6. verify state; history.replaceState     |                            |
   |     strips code+state from the URL at once |                            |
   |  7. POST /api/intervals-oauth/exchange     |                            |
   |     {code, code_verifier, redirect_uri} ---|-------------------------> |
   |                                              |  8. forward server-to-server (no CORS) |
   |                                              |     to /api/oauth/token  |
   |  9. token JSON (cache-control: no-store)    | <------------------------ |
   | 10. verify token via gateway.athlete (Bearer)                          |
   | 11. store {kind:'oauth', accessToken} in    |                            |
   |     tmw.intervals.connection (same store,   |                            |
   |     same invariants as today's API key)     |                            |
   | 12. emit IntervalsConnected                 |                            |
```

Later sync/upload/import calls send `Authorization: Bearer <token>` (the gateway branches
on the credential kind). A 401/403 feeds the existing `KEY_REFUSED` flow and Settings
offers a one-click OAuth reconnect. Disconnect always clears locally; for OAuth
credentials it also attempts `DELETE /api/v1/disconnect-app` (best effort, failure
reported honestly, local clear never blocked).

## 6. Threat model (maps to R1/R2/R3)

| #   | Threat                                                                    | Mitigation                                                                                                                                                                                                                                                                     | Enforced / proven by                                                                                                                                         |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| T1  | XSS steals the token from localStorage                                    | Existing CSP (hashed `script-src`, no inline/eval) + sanitized markdown. Residual risk equals today's API key — accepted and documented                                                                                                                                        | `tests/agentic/csp.test.ts` (must keep passing)                                                                                                              |
| T2  | Token leaks via URLs, referrer, cache, logs                               | Header-only transport (existing gateway pattern extended to Bearer); callback URL stripped with `history.replaceState` immediately; exchange route answers `no-store`; service worker never caches the callback or exchange paths; `referrerPolicy: 'no-referrer'`             | phase 2/3 tests; SW agentic test                                                                                                                             |
| T3  | The exchange route itself leaks (logs, storage, error echo)               | Route holds **no secrets** (public client), has **no storage bindings**, logging already disabled in `cloudflare.config.ts`; errors never echo request bodies; code checklist in IMPLEMENTATION.md phase 3                                                                     | phase 3 review checklist + `tests/deployment/cloudflare.test.mjs`                                                                                            |
| T4  | **AI bot reads the token** (R3)                                           | Structural: `no-ai-mutation.test.ts` already forbids ai-chat importing integrations internals or fetching outside its gateway; attachments are `workout\|plan\|activity` only; **no new AI tool, attachment kind, or prompt field may touch connection data**                  | phase 4: new agentic test asserting the tool registries and attachment kinds stay credential-free; e2e asserting AI request payloads never contain the token |
| T5  | Prompt injection via imported Intervals.icu data (activity/workout names) | All remote data is untrusted input; tool handlers validate and never evaluate strings; no new tools                                                                                                                                                                            | existing pattern; phase 4 review                                                                                                                             |
| T6  | Token sent to a wrong origin                                              | CSP `connect-src` **unchanged** — the same-origin design needs no new origin, so the browser physically cannot send the token anywhere except the app origin and intervals.icu                                                                                                 | `csp.test.ts` unmodified + e2e route-interception assertion                                                                                                  |
| T7  | Backup/restore exfiltrates or loses the token (R1/R2)                     | Credential stays in localStorage; backups are IndexedDB-only (existing invariant); restore never writes `tmw.intervals.*`                                                                                                                                                      | phase 4 test asserting backup builders contain no credential material                                                                                        |
| T8  | Auth code interception or replay                                          | PKCE S256 + random `state` + 2-minute single-use codes; state verified before exchange; verifier only in sessionStorage                                                                                                                                                        | phase 1 unit tests (state mismatch refused)                                                                                                                  |
| T9  | Malicious site abuses the exchange route                                  | Same-origin deployment: the route only exists on the app's own origin; content-type check, body-size cap, per-IP rate limit where the platform allows; codes are single-use and 2-minute-lived, so abuse value is ~zero; no secrets held                                       | phase 3 checklist                                                                                                                                            |
| T10 | Token lost (R2)                                                           | Storage key constant guarded by a test (never renamed); localStorage survives app updates; browser-data wipe → one-click OAuth reconnect (no key paste — the UX win); 401 → honest "reconnect" state via the existing refused flow; disconnect revokes server-side best effort | phase 1/2 tests                                                                                                                                              |
| T11 | `client_secret` leakage                                                   | **No secret exists** (public client + "Require PKCE"). If intervals.icu mandates a confidential client for this app (owner decision D1): the secret lives only in Worker env (`wrangler secret`), never in the repo or browser bundle                                          | phase 0/3; owner decision D1                                                                                                                                 |

Residual risks accepted and documented: a future CSP regression (guarded by
`csp.test.ts`); trust in Cloudflare as the platform that already terminates TLS for the
app; trust in intervals.icu itself.

## 7. Constraint #1 amendment (owner-approved, optional)

Proposed wording for AGENTS.md constraint 1 (AGENTS.md is CODEOWNERS `@tomvlf` — the
owner edits it):

> Browser-only SPA. No server code, remote database or telemetry, with **one optional
> exception**: a same-origin, stateless OAuth code-exchange route
> (`POST /api/intervals-oauth/exchange`) that forwards an authorization code + PKCE
> verifier to the provider's token endpoint and returns the response. It holds no
> secrets (public client), no storage, no logs and no user data. Deployments without
> the route (static-only hosts) keep the bring-your-own-key flow; the app detects its
> absence and hides the OAuth connect button.

Everything else in constraint #1 stays unchanged. All other blocking constraints
(2–8) are untouched by this proposal.

## 8. Open decisions for the owner

- **D1 — Register the OAuth app** at `https://intervals.icu/oauth/apply` (approval
  wait). Choose **public client + "Require PKCE"** (recommended: no secret exists
  anywhere) vs confidential client (secret only in Worker env).
- **D2 — Redirect URIs to register** (refined by §2c): production
  `https://<domain>/settings/intervals/callback` plus `http://localhost/settings/intervals/callback`
  — the **port of a registered localhost redirect is ignored**, so one localhost entry covers
  every dev port. Register an `https://localhost/...` variant too until tested whether the
  port-ignore covers HTTPS dev. No wildcards exist, so **self-hosters must register their own
  app** (own approval wait) or stay on BYOK. Decide and document.
- **D3 — Scopes: answered from the authoritative doc (§2c)** —
  `ACTIVITY:WRITE,WELLNESS:READ,CALENDAR:READ,SETTINGS:READ` (comma-separated, WRITE implies
  READ). Confirm the management page accepts exactly these when registering.
- **D4 — Approve the constraint #1 amendment** (§7) and the platform-file touches
  (`cloudflare.config.ts`, optionally `Caddyfile`/`nginx.conf`/`src/service-worker.ts`,
  `AGENTS.md`).
- **D5 — DECIDED 2026-12-28: option C** (same-origin exchange route on the existing
  Cloudflare Worker). Chosen by the owner as the safest option that uses only
  intervals.icu-documented behavior and fits the free tier. Options A and hybrid are
  rejected: A relies on the undocumented CORS echo (§2b), which the forum says should
  not exist; hybrid inherits that fragility on its first leg.
- **D6 — DECIDED 2026-12-29: hybrid** (phase 2b). Keep the ~hourly background sync
  cadence, but add a per-day request budget (start ~80 requests/day) that honors
  `X-RateLimit-Remaining`/`Retry-After`, funnels every trigger through the existing due
  check, and defers with an honest Settings status ("limit reached, retrying tomorrow")
  when the budget is exhausted. Chosen over (a) asking support@intervals.icu for a higher
  app limit and (b) reducing the cadence, which would delay activity uploads and plan
  pushes. Documented defaults apply until the owner shares the Manage App page limits.
  (The default was raised to 1,000/day by D9 once the app was approved.)
- **D7 — DECIDED 2026-12-31: the initial import may surpass the daily budget.** The D6
  budget throttled the full history import after an OAuth connect to ~80 requests a day,
  so a multi-year history crawled for weeks (API-key imports never had this problem — keys
  are not budgeted). Owner decision: the initial catch-up import (activity lists, FIT
  files, and the connect probe that seeds it) is exempt from the local budget until a run
  reaches today (`ImportState.initial`, cleared on completion); every other request stays
  budgeted, and the server's own limits (429, `Retry-After`) still apply to exempt
  requests and are reported honestly.
  **Revised the same day**: the exemption now lasts until a run has *explicitly* reached
  today (`initial = false`); states saved before D7 carry no field and count as still
  catching up, so an import already running when D7 shipped resumes at full speed without
  reconnecting — the first run that reaches today writes false and budgeting resumes.
- **D8 — DECIDED 2026-12-31: the import must survive brief drops and resume by itself.**
  Owner report: a full history import stopped with "Intervals.icu is unavailable offline"
  after a momentary connection drop, and reopening the app did not resume it — the due gate
  waits an hour after an interrupted run, and the sync triggers only started on pages that
  compose the whole application. Owner decision: (a) the gateway retries transient network
  failures (the browser offline, or no answer at all) after a 3 s / 10 s / 30 s backoff
  before reporting the same honest error — timeouts and server answers are not retried;
  (b) the startup and back-online triggers sync at once while the saved import is still
  catching up (the D7 predicate), so opening the app resumes the import immediately —
  catch-up requests are budget-exempt, so the extra runs spend no budget; (c) the shell
  starts the sync triggers on every page at app start; (d) the Settings panel follows the
  saved import range and sync status live (5 s polling), marks a finished import up to date
  and explains that the import runs while the app is open.
- **D9 — DECIDED 2026-12-31: sync efficiency (safe wins).** Deep research into the
  Intervals.icu API (OpenAPI spec plus forum threads) showed the steady-state sync spent
  far more requests than needed and the history import crawled in small windows. Owner
  decision, scope "safe wins", budget raised now that the OAuth app is approved:
  (a) the daily budget default rises from 80 to 1,000 requests (still far under the
  server's own limits); (b) the history import walks 90-day windows instead of 31-day
  ones, asks `limit=200` on the activity list, and halves a window (never below 7 days)
  when a reply of 50+ rows looks truncated by a server row cap, so no activity is
  silently missed; (c) past weights import in one range request instead of ten yearly
  ones; (d) planned workouts and the FTP sport-settings read are reused while their
  stored copy is younger than 6 hours — the Calendar Refresh and Settings Update buttons
  still force a fresh read, and the weight is still read every run; (e) stale plan events
  are deleted in one bulk request (`PUT /athlete/{id}/events/bulk-delete`, numeric ids
  only, so API-key connections keep working) instead of up to 20 individual deletes;
  (f) a 429 answer carrying `Retry-After` is waited out as the server asks, at most
  twice with each wait capped at a minute, before the same honest error returns. A bulk
  FIT-ZIP download for the history import (`POST /athlete/{id}/download-fit-files`) was
  researched alongside but deferred to D10: the endpoint is undocumented and needed a
  live test with the owner's account first.
- **D10 — DECIDED 2026-12-31: the history import downloads FIT files in bulk.** The
  per-file download made a 15-year history cost one request per activity. Owner decision:
  when several files are pending in a window, one `POST /athlete/{id}/download-fit-files`
  request (ids comma-separated, the way this API takes every array parameter) carries a
  ZIP of up to 50 generated FIT files, unpacked in a codec worker and matched to
  activities by the id in each entry name. The endpoint is undocumented (OpenAPI spec
  only), so the import never depends on it: a single pending file, a failed request or
  archive, or an activity the archive leaves out (the spec says Strava-sourced activities
  are not included) is fetched one at a time exactly as before, and a bulk failure holds
  for the rest of the run. Progress is still saved after every activity.

## 9. What this proposal deliberately does NOT do

- No coach reading, merging or writing Intervals.icu calendar workouts (planned
  workouts stay read-only display; that was a separate question).
- No server-side token storage, no accounts, no telemetry, no cross-device sync.
- No changes to the AI tool surface, attachment kinds, or system prompt inputs.
- No IndexedDB migration (the credential stays in localStorage by design).

## 10. Credential delivery runbook — nothing sensitive ever enters the repo

Owner requirement (2026-12-28): **no credentials, keys or sensitive data may ever appear
in the public GitHub repo** — not client secrets, not tokens, not even the client_id.
This section specifies exactly how each value reaches Cloudflare and the browser without
touching the repo.

**The values involved:**

| Value             | Secret?                                                                                                                                                       | Where it lives                                                                                            | How it gets there                                                                                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `client_id`       | Public by OAuth design (it appears in every user's authorize URL) — but kept out of the repo anyway per owner requirement                                     | Worker env var `INTERVALS_CLIENT_ID`                                                                      | Owner sets it in the **Cloudflare dashboard** (Workers → your worker → Settings → Variables) or via `wrangler secret put INTERVALS_CLIENT_ID`, run locally. The Worker then serves it to the browser via `GET /api/intervals-oauth/config` — so the browser receives it from the Worker's env, never from a committed file. |
| `client_secret`   | **Only exists if D1 chose a confidential client.** The recommended public client + PKCE design has **no secret at all** — nothing to deliver, nothing to leak | Worker env var `INTERVALS_CLIENT_SECRET` (only in the confidential fallback)                              | `wrangler secret put INTERVALS_CLIENT_SECRET` run locally by the owner (typed interactively, stored encrypted by Cloudflare, injected as an env var at runtime). Never in `cloudflare.config.ts`, never in any committed file, never in build logs.                                                                         |
| User OAuth tokens | Secret per user                                                                                                                                               | Browser localStorage `tmw.intervals.connection` only (existing invariant: never IndexedDB, never backups) | Created by the browser during the OAuth flow; transits the Worker in memory only (no logs, no storage); never written to any repo or server disk.                                                                                                                                                                           |
| Local dev values  | Same as above                                                                                                                                                 | `.dev.vars` file on the owner's machine                                                                   | **Gitignored** (phase 3 adds the `.gitignore` entry — the repo currently ignores `.env*` but not `.dev.vars`) and guarded by the phase-4 `no-secrets.test.ts` agentic test.                                                                                                                                                 |

**Repo guardrails (all in the implementation plan):**

1. Absolute rule for the implementing agent: never commit any OAuth value, including the
   public client_id (IMPLEMENTATION.md, absolute rule 5).
2. `.dev.vars` added to `.gitignore` (phase 3, item 7).
3. New agentic test `tests/agentic/no-secrets.test.ts` that fails the build if any
   committed file contains secret-file names, literal secret assignments, or
   high-entropy strings outside allowlisted fixtures (phase 4, item 6).
4. Owner action: enable **GitHub secret scanning with push protection** (free for public
   repos) as an independent second net (phase 4, item 6; `.github/` is CODEOWNERS).
5. The Worker source reads env vars only — a `git grep` for literal values must match
   nothing (phase 3 acceptance).

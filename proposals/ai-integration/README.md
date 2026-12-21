# AI Integration Plan — Mistral API first, full write access

Status: **implemented** on branch `ai/mistral-integration` (phases 0-4, commits
`54a4c0a`…`fb67e05` + phase 4). Decision recorded: the AI advisor may **inspect and
change plans** — full write access, not read-only. This amends platform constraint #8; see
[constraint-amendments.md](./constraint-amendments.md) for the exact wording changes.

Any mockups or prototypes produced under this proposal use the **Sage Light** template
(`data-color-scheme="sage"`, the app default in `src/css/schemes.css`).

## 1. Decision summary

| Decision | Value |
| --- | --- |
| First provider | Mistral AI (La Plateforme), `https://api.mistral.ai` |
| Auth | BYOK — user's own API key, browser storage only |
| Access model | **Full write**: AI may inspect and create/change/override plans, targets, workouts |
| Write path | AI tool calls → bound coaching command ports → atomic revision + audit entry |
| Audit | Every AI write appends a plan revision with an audit entry marking source `ai` |
| Transport | HTTPS only, SSE streaming, CSP `connect-src` admit list, no size cap (removed by decision, see [constraint-amendments.md](./constraint-amendments.md) §9) |
| Offline | Reported unavailable; never simulated |
| During a ride | **AI blocked** (decided): the gateway refuses before any network request |

## 2. Current state (what exists today)

`src/lib/contexts/ai-chat/` is a skeleton:

- `domain/model.ts` — `Message`, `Conversation` (read-only advisory text).
- `domain/ports.ts` — `LlmGateway.stream(prompt): AsyncIterable<Result<string>>`,
  `ChatRepository`, `Clock`, plus `scriptedGateway` fake.
- `domain/events.ts` — `ConversationStarted`, `MessageReceived` in `EventMap`.
- `application/use-cases/SendMessage.ts` — builds the prompt (sport labels prefix)
  and streams gateway chunks.
- `infrastructure/gateways/llm-gateway.ts` — **stub**: reports offline / too large /
  "No AI provider enabled" without any network request.
- `infrastructure/acl/prompt-builder.ts` — stub serializer for selected messages + one
  attachment (duplicates logic in `SendMessage.ts`; consolidate in phase 2).
- `infrastructure/repositories/conversations.idb.ts` — placeholder; the real store
  `ai-chat.conversations` exists via migration `ai-chat-001.ts` and is wired into
  backup/erase (`persistence/infrastructure/repositories/training.ts`).
- `ui/ChatPanel.svelte` — plain-text streaming panel, sport selector, no key UI.
- `src/lib/composition.ts:167` — `export const send = SendMessage(gateway)` binds the stub.
- `src/routes/chat/+page.svelte` — chat route; `#workoutId=` hash shows
  "Attachments not available yet".

Patterns to mirror (from `contexts/integrations`, Intervals.icu):

- Origin constant in domain model + CSP kept in step by `tests/agentic/csp.test.ts`
  and `scripts/finalize.mjs`.
- `intervals.http.ts` gateway: injectable `fetch`, `credentials: 'omit'`,
  `redirect: 'error'`, `cache: 'no-store'`, `referrerPolicy: 'no-referrer'`,
  `AbortSignal.timeout`, athlete-terms error mapping (401/403 key refused, 429 rate
  limit), key never in URLs or messages.
- `connection.local.ts`: key in `localStorage` (`tmw.*` keys) — outside IndexedDB,
  so never in backups, cleared by local erase; `keyHint` (last 4 chars) for display.
- Coaching write surface already bound in composition: `bindGeneratePlan`,
  `bindReplanFutureWeeks`, `bindRefreshPlanEvidence`, `adaptAfterMissedSessions`;
  ACL readers (`workout-catalog-reader`, `analysis-planning-history-reader`, …) show
  how foreign data crosses contexts by contract, not internals.

## 3. Constraints: what stays, what changes

Unchanged and enforced by this plan:

- Browser-only SPA; no server, no telemetry; training data leaves only via explicit
  user-initiated LLM requests with a visible disclosure.
- BYOK in browser storage only, excluded from backups, each key sent only to its
  approved origin (`https://api.mistral.ai`); every remote origin in CSP `connect-src`.
- No size cap on outgoing requests (the original 16,384-byte cap and the 8,000-byte
  tool-result truncation were removed by decision, see
  [constraint-amendments.md](./constraint-amendments.md) §9); streamed responses,
  sanitized markdown, unavailable offline reported.
- Missing sensor/GPS values stay null and display `--`; never fabricated.
- Typed confirmation for local erase and backup restore (unchanged).
- No ride main-thread task over 50 ms; no LLM request triggered by ride screens.
- CSP hashes, no inline scripts or eval.
- Coach remains deterministic and auditable; AI output is never medical advice.

Changed by the full-write decision (exact wording in
[constraint-amendments.md](./constraint-amendments.md)):

- AGENTS.md blocking constraint #8 (AI read-only → AI may write, audited).
- AGENTS.md "One task…" rule 3: "Chat may use only queries/DTOs" → chat may also use
  explicitly bound AI command ports published by other contexts.
- `ai-chat/CONTEXT.md` glossary and "Do not" (AI reads only → AI writes via bound
  ports, every write audited).
- `coaching/CONTEXT.md` invariants: "Existing plans are never overwritten" becomes
  "never overwritten in place — every change appends a versioned revision with an
  audit entry", whatever the writer.

## 4. Architecture

### 4.1 Provider abstraction (Mistral first, others later)

Keep the existing `LlmGateway` port as the only way chat text leaves the device, and
add a provider layer behind it:

- `domain/model.ts` (ai-chat): `ProviderId = 'mistral' | …`, `AiSettings = {
  provider, model, keyHint }` — never the key itself outside the store/gateway.
- `domain/ports.ts`: `AiKeyStore` (read/write/clear, mirrors `ConnectionStore`),
  `LlmProviderRegistry` mapping `ProviderId` → gateway factory.
- `infrastructure/gateways/mistral.ts`: the Mistral gateway (below).
- `infrastructure/gateways/llm-gateway.ts`: stub remains as the no-key fallback
  ("No AI provider enabled. Nothing was sent.").
- Composition (`src/lib/composition.ts`): bind `send = SendMessage(providerGateway)`
  where `providerGateway` reads the key store and delegates to the Mistral gateway
  when a key exists, else the stub. Adding a second provider later = one new gateway
  file + one registry row + one CSP origin.

### 4.2 Mistral gateway (`infrastructure/gateways/mistral.ts`)

Mirror `intervals.http.ts` structure (injectable `fetch`/`online`, same fetch
hardening, same error-mapping style). Verify exact request/response shapes against
the current Mistral docs at implementation time; the plan assumes:

- `POST https://api.mistral.ai/v1/chat/completions`,
  `Authorization: Bearer <key>` (header only, never URL), `Accept: text/event-stream`.
- Body: `{ model, messages, stream: true, tools?, tool_choice: 'auto' }`.
- Streaming: SSE `data: {…}` lines, `data: [DONE]` terminator; yield
  `choices[0].delta.content` increments as `Result<string>` chunks so a mid-stream
  failure stays visible (port contract already requires this).
- Function calling: `tools: [{ type: 'function', function: { name, description,
  parameters } }]`; assistant deltas carry `tool_calls` (id, name, JSON arguments);
  the runtime executes the tool locally and appends
  `{ role: 'tool', tool_call_id, content }` messages, then continues the stream.
- Errors: 401/403 → "Mistral refused the API key."; 429 → rate-limit message with
  wait hint; 5xx/timeout/offline → athlete-terms messages. Key never appears in any
  message. `AbortSignal.timeout(60_000)` like Intervals.
- Model selectable in settings; default `mistral-large-latest` (tool-calling
  quality), `mistral-small-latest` etc. as options. Key format validated like
  `parseApiKey` (printable ASCII, length cap) before saving.

### 4.3 Key storage (BYOK)

- `infrastructure/repositories/ai-key.local.ts`: `localStorage` key
  `tmw.ai.mistral.connection` storing `{ key, model, connectedAt, keyHint }` —
  same pattern as `connection.local.ts`: outside IndexedDB, outside backups,
  cleared by the local erase flow, corrupt entry reads as "not configured".
- Settings UI (`src/routes/settings`): password-style input, save → validate against
  `GET /v1/models` (proves the key works, like `athlete(key)` for Intervals), show
  only `keyHint` afterwards; remove button clears the store.
- CSP: add `https://api.mistral.ai` to `connect-src` in `scripts/finalize.mjs`;
  update `tests/agentic/csp.test.ts` (it asserts the exact origin list) in the same
  PR. The origin constant lives in ai-chat's domain model like `INTERVALS_ORIGIN`.

### 4.4 Disclosure, sanitization, offline

- Before the first send in a conversation that includes an attachment, show the
  disclosure: exactly what leaves the device (selected conversation + the one
  attached workout/plan/activity + tool results derived from them), never history by
  default. The `#workoutId=` hash on `/chat` becomes a real attachment picker.
- No size cap: the originally planned 16,384-byte UTF-8 cap per outgoing HTTP request
  (system prompt, conversation, attachment serialization and tool results included)
  was removed by decision before this section was implemented — see
  [constraint-amendments.md](./constraint-amendments.md) §9.
- Assistant text renders as plain text by default (current behavior). If markdown
  rendering is added, it must be a small dependency-free sanitizer (bold, lists,
  code) — no inline HTML, no `eval`, consistent with CSP.
- Offline or no key: the gateway yields `err('Unavailable offline.')` /
  `err('No AI provider enabled. Nothing was sent.')` — never a simulated reply.

## 5. Full write access design

### 5.1 Tool surface

Two tool groups exposed to the model via function calling:

Inspect (read-only, via existing queries/DTOs and ACL readers):
- `get_plan(planId)` — plan + audit summary via coaching public queries.
- `list_workouts(filter)` — catalog via the coaching ACL `workout-catalog-reader`.
- `get_activity_summary(activityId)` — via analysis/outdoor public queries.
- `get_planning_history()` — via `analysis-planning-history-reader`.

Write (via bound coaching command ports — see 5.2):
- `create_plan(goal, startDate, …)` — reuses `GeneratePlan` (create-only).
- `revise_plan(planId, changes)` — new command (5.2): swap sessions, move days,
  adjust volume/targets; appends a revision.
- `replan_future_weeks(planId, …)` — reuses `ReplanFutureWeeks`.
- `refresh_plan_evidence(planId)` — reuses `RefreshPlanEvidence`.

Tool schemas are JSON Schema in ai-chat's infrastructure ACL; the runtime validates
arguments against the schema before executing, and validates again inside the
coaching command (never trust the model).

### 5.2 Write path (no sibling internals)

```
Mistral tool_call → ai-chat tool runtime (infrastructure/acl)
  → bound port (coaching domain port, e.g. AiPlanCommands)
  → coaching application use case (RevisePlan / GeneratePlan / ReplanFutureWeeks)
  → PlanRepository: atomic write of new revision + audit entry
  → EventMap: PlanRevised { id, revision, source: 'ai' }
```

- Coaching publishes an `AiPlanCommands` port (domain/ports) implemented by its
  application layer; composition binds it into ai-chat's tool runtime — the same
  mechanism as the existing ACL readers, extended from reads to commands. ai-chat
  never imports coaching internals; AGENTS.md rule 3 is amended to allow exactly
  these bound command ports (wording in constraint-amendments.md).
- **Revisions, not overwrites**: the `Plan` aggregate is already versioned. Every AI
  write appends a new revision referencing the prior one; the repository keeps
  rejecting in-place overwrites and competing creates. "Existing plans are never
  overwritten" survives as "never overwritten in place".
- **Audit**: each AI write saves an audit entry atomically with the revision:
  source `ai`, model id, tool call id, timestamp (injected `Clock`), a
  human-readable summary of the change, and the ids of any guardrail rules the
  change overrides. `/coach` shows AI-authored revisions labeled as such.
- **Hard invariants stay hard** (enforced in domain/repository, independent of
  writer): workout references are stable foreign IDs via the catalog port (never
  inline copies); plan+audit writes are atomic; unknown load stays null; no
  fabricated values; erase/restore still need typed confirmation.
- **Advisory guardrails become recorded overrides**: ramp-rate and similar rules are
  explained software limits, not injury prediction. With full write access the AI
  may override them, but the override and the rule id must appear in the audit
  entry; the deterministic coach keeps running its checks and flags AI revisions.

### 5.3 Loop and blast-radius protection

- Max tool-call rounds per user message (default 6) and max write tool calls per
  message (default 3); exceeding either ends the turn with an explicit message.
- No size cap on outgoing requests (removed by decision, §9 of
  [constraint-amendments.md](./constraint-amendments.md)); rounds/writes caps above still apply.
- **AI is blocked during rides (decided)**: the gateway refuses to start any request
  while a ride session is active, mirroring the Intervals.icu ride rule. Implemented
  on the existing signal: `src/lib/ride-capture.ts` emits `RideStarted`/`RideEnded`,
  composition turns them into its `rideInProgress` flag (the same flag the Intervals
  sync uses), and the provider gateway takes `riding: () => rideInProgress` as a dep.
  The refusal is yielded as `err('AI is unavailable during a ride.')` **before any
  network request**, and no ride screen offers an AI entry point.
- No background/automatic AI calls: every request is user-initiated from the chat UI.

## 6. UI plan

- `src/routes/settings` — AI section: provider (Mistral), model select, key input
  with validate-on-save, key hint display, remove. Follows `docs/DESIGN.md`
  (permissions in context, offline honesty, data-first tone).
- `src/routes/chat` + `ChatPanel.svelte` — attachment picker (workout/plan/activity,
  one only), disclosure line before first send with attachment, streaming plain-text
  answer, tool-activity line ("Inspected plan …", "Revised plan …" with revision
  link), error states in athlete terms. >=16 px targets, visible focus, reduced
  motion, AA contrast.
- `/coach` — audit entries show source (`coach` / `ai` / `athlete`); AI revisions
  link back to the conversation.
- Any mockup for these screens uses the Sage Light scheme.

## 7. Implementation phases

One task, one branch, one context per phase; coordinated PRs where migrations or
shared files are touched. Run `npm run check:prepush` immediately before staging or
committing each phase; stop on failure.

| Phase | Scope | Key files | Tests |
| --- | --- | --- | --- |
| 0 | Constraint amendments | `AGENTS.md`, `ai-chat/CONTEXT.md`, `coaching/CONTEXT.md`, `.github/agents/routes/ai-chat.json` (add keywords: mistral, provider, tool, plan-edit) | `npm run test:agentic`, `npm run lint` |
| 1 | Mistral provider plumbing — **implemented** (branch `ai/mistral-integration`) | `ai-chat/domain/model.ts` (origin constant, settings, key parsing), `domain/ports.ts` (`AiKeyStore` + memory fake, `RideInProgress`, `AiModelCatalog`), `domain/events.ts` (`AiConnected`/`AiDisconnected`), `application/use-cases/ConnectAiProvider.ts` (connect/disconnect/choose-model), `application/queries/connection.ts`, `application/dto.ts`, `infrastructure/gateways/mistral.ts` (SSE streaming, error mapping, model catalog), `infrastructure/gateways/provider.ts` (ride refusal, no-key stub fallback, lazy Mistral transport), `infrastructure/repositories/ai-key.local.ts`, `module.ts` (`aiChat(deps)` app surface), `ui/AiSettings.svelte`, `src/routes/settings/+page.svelte`, composition (`send` via provider gateway, lazy `ai` app), `scripts/finalize.mjs`, `tests/agentic/csp.test.ts` | `CTX=ai-chat` unit tests (34 tests: gateway SSE/errors/hardening, provider ride refusal, key store, connect/disconnect/choose-model, query), csp agentic test, lint, related |
| 2 | Inspect tools + disclosure — **implemented** (branch `ai/mistral-integration`) | consolidate prompt builders, real ACL serializer (conversation + one attachment via queries/DTOs), tool schemas (read-only), disclosure + attachment picker UI | unit: prompt builder, serializer; e2e chat spec with Playwright route interception mocking `api.mistral.ai` (never the real API) |
| 3 | Write tools + audit — **implemented** (branch `ai/mistral-integration`) | coaching `RevisePlan` use case (swap planned sessions with catalog workouts; atomic revision + audit via `saveAdapted`; `source {kind:'ai', model, toolCallId}` on `PlanAdaptedAuditEntry`; `PlanRevised` event; idempotent replay; stale-revision refusal), exported `recalculateWeek`, ai-chat `write-tools.ts` (`create_plan`/`revise_plan` schemas + handlers), `AiCommandDeps` port, `ToolHandler(args, call)`, `MAX_WRITES` cap in `AskAdvisor`, `WRITE_SYSTEM_PROMPT`, composition binds `revisePlanByAi` through the serialized coaching queue and maps `create_plan` to `generatePlan` with fresh history, `/coach` labels AI revisions, `ai-revision` evidence row, no-ai-mutation test title updated (writes arrive as bound ports, not imports) | `CTX=coaching` + `CTX=ai-chat` unit tests (RevisePlan 6 tests, write-tools 5, AskAdvisor write-cap 3), agentic (coach-evidence row), lint, related, e2e ai-chat spec, full check:prepush |
| 4 | Polish + e2e — **implemented** (branch `ai/mistral-integration`) | ChatPanel data-first tool labels (`Read the plan calendar.` / `Could not revise the plan.` …), write-aware disclosure copy, e2e flows: streaming, sport prefixes, attachment failure, inspect tool loop, refused `revise_plan` (reported as failed tool line, never success), real `create_plan` through GeneratePlan in the browser. Markdown rendering deliberately skipped: plain-text streaming satisfies the sanitize constraint | e2e ai-chat spec (6 tests), lint, full check:prepush |

Coverage: raise the ai-chat/coaching floors in `tests/coverage.json` when coverage
improves; never lower them.

## 8. Privacy & security checklist (mapping to AGENTS.md)

| Constraint | How this plan satisfies it |
| --- | --- |
| Key leaves only to approved origin | `Authorization` header to `https://api.mistral.ai` only; origin constant + CSP test keep them in step |
| Key excluded from backups | `localStorage` `tmw.ai.*`, outside IndexedDB backup set; erase clears it |
| Disclosure before sending | Explicit disclosure listing conversation + attachment + derived tool results; never history by default |
| Size caps | Removed by decision ([constraint-amendments.md](./constraint-amendments.md) §9); request size bounded only by provider limits |
| Stream + sanitize | SSE incremental yield; plain-text default rendering, dependency-free sanitizer if markdown added |
| Offline honesty | `err('Unavailable offline.')`; no simulated replies anywhere |
| No telemetry / no server | All logic browser-side; only user-initiated requests leave |
| CSP, no inline/eval | `connect-src` admit list updated with test; hashes unchanged |
| Null stays null | Tool results serialize missing values as null; UI shows `--` |
| Ride protection | No AI entry point on ride screens; gateway refuses every request during an active ride, before any network I/O (decided) |
| Auditable coach | Every AI write = revision + audit entry with source, model, tool call id, overridden rule ids |

## 9. Risks and open questions

Risks:
- **Prompt injection via attached data**: workout/plan text is attacker-influenceable
  (e.g. imported activity names). Mitigation: tool arguments are schema-validated and
  re-validated in the coaching command; the system prompt states data is untrusted;
  write tools require explicit IDs that must exist locally.
- **Model-driven runaway edits**: capped rounds/writes per message (5.3) and
  revision-based audit make every change visible and reversible (prior revisions
  remain stored).
- **Mistral API shape drift**: verify request/response details against current docs
  at implementation time; the gateway's injectable `fetch` keeps tests stable.
- **Constraint amortization**: full write access weakens the "AI never overrides
  plans" safety story; the audit trail and deterministic coach checks are the
  compensating controls. This trade-off was an explicit user decision.

Open questions (non-blocking for the plan, decide at phase start):
1. Default model: `mistral-large-latest` (proposed) vs a smaller default for cost.
2. May AI create brand-new plans via `GeneratePlan`, or only revise existing ones?
   Plan assumes both, via the same bound ports.
3. Should a per-write confirmation toggle be offered later as hardening? It needs no
   architecture change (the write path already funnels through one command port).

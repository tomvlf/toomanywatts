# Constraint amendments for full AI write access

Exact before/after wording for every document the "AI can inspect and change plans"
decision touches. Phase 0 of [README.md](./README.md). Each file changes in its own
coordinated PR per the repo's "one task, one branch, one context" rule.

Also decided this session: **AI is blocked during rides** — see section 2.
Later decided: **the 16,384-byte request cap and all ai-chat size caps are removed** —
see section 9.

## 1. `AGENTS.md` — blocking constraint #8

Before:

> 8. Coach is deterministic, auditable, grounded in training science, not medical
>   advice. AI is an extra read-only advisor; never create, change or override plans,
>   targets or workouts.

After:

> 8. Coach is deterministic, auditable, grounded in training science, not medical
>   advice. AI is an extra advisor that may inspect and, through explicitly bound
>   command ports, create, change or override plans, targets and workouts. Every AI
>   write appends a versioned revision with an atomic audit entry recording source,
>   model, tool call and any overridden guardrail rule; in-place overwrites remain
>   forbidden for every writer. AI output is never medical advice.

## 2. `AGENTS.md` — blocking constraint #3 (ride-time network)

Before:

> … No Intervals.icu request during a ride. …

After:

> … No Intervals.icu request during a ride. No AI request during a ride: the LLM
> gateway refuses before any network I/O while a ride session is active, and no ride
> screen offers an AI entry point. …

## 3. `AGENTS.md` — "One task, one branch, one context" rule 3

Before:

> Cross contexts only through domain/ports, application/dto and application/queries;
> reference foreign data by ID only. Chat may use only queries/DTOs; LLM traffic only
> from its gateway.

After:

> Cross contexts only through domain/ports, application/dto and application/queries;
> reference foreign data by ID only. Chat may use queries/DTOs plus the explicitly
> bound AI command ports a context publishes for AI writes (each write audited as in
> constraint 8); LLM traffic only from its gateway.

## 4. `src/lib/contexts/ai-chat/CONTEXT.md` — glossary

Before:

> Conversation and Message: read-only advice via selected conversation and one
> explicitly attached workoutId, planId or activityId. No mutation of targets,
> workouts or plans.

After:

> Conversation and Message: advice via selected conversation and one explicitly
> attached workoutId, planId or activityId. The advisor may inspect local data through
> public queries/DTOs and change plans, targets and workouts only through command
> ports other contexts explicitly bind for AI; every such write appends a versioned
> revision with an audit entry (source, model, tool call, overridden rules). No
> in-place overwrites, for any writer. No AI request while a ride session is active.

## 5. `src/lib/contexts/ai-chat/CONTEXT.md` — "Do not" section

Before:

> … Only chosen uploads or capped explicit attachments + selected conversation via
> origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable
> offline. AI reads only; Coach deterministic, not medical. …

After:

> … Only chosen uploads or capped explicit attachments + selected conversation via
> origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable
> offline. AI writes only through bound, audited command ports; no AI request during
> a ride; Coach deterministic, not medical. …

## 6. `src/lib/contexts/coaching/CONTEXT.md` — invariants

Before:

> Existing plans are never overwritten.

After:

> Existing plans are never overwritten in place: every change — by the deterministic
> planner, the athlete or the AI advisor — appends a versioned revision saved
> atomically with its audit entry. AI-authored revisions record source, model, tool
> call id and any guardrail rule ids the change overrides.

Also update the glossary row for "Audit entry" to include the AI source fields, and
note in "Implemented use case: GeneratePlan" that AI creation reuses the same
create-only command.

## 7. `.github/agents/routes/ai-chat.json`

Add keywords so future routing finds this work: `mistral`, `provider`, `byok`,
`tool`, `function-calling`, `plan-edit`, `audit`, `ride-block`. Change only this
file (repo rule: never edit shared registries).

## 8. `tests/agentic/csp.test.ts` and `scripts/finalize.mjs`

Not wording amendments, but they must land in the same PR as the Mistral gateway:
`connect-src` gains `https://api.mistral.ai` (constant in ai-chat's domain model,
mirroring `INTERVALS_ORIGIN`), and the agentic test's exact origin-list assertion is
updated to include it.

## 9. Size caps removed from ai-chat (decision after implementation)

The athlete asked why the 16 KB limit exists and then decided to remove it for the AI
chat — all of it: the 16,384-byte outgoing-request cap and the 8,000-byte per-tool-result
/ attachment truncation that existed to serve it. Request size is now bounded only by the
provider's own API limits and the model's context window. The disclosure before sending
still names exactly what leaves the device; the data-minimization bound the cap provided
is gone, accepted by the athlete.

`AGENTS.md` — blocking constraint #3:

Before:

> … No AI request during a ride: the LLM gateway refuses before any network I/O while a
>   ride session is active, and no ride screen offers an AI entry point. Cap at 16,384
>   bytes, stream responses, sanitize markdown, report unavailable offline. …

After:

> … No AI request during a ride: the LLM gateway refuses before any network I/O while a
>   ride session is active, and no ride screen offers an AI entry point. Stream responses,
>   sanitize markdown, report unavailable offline. …

Code and tests changed on branch `ai/remove-size-caps`:

- `application/prompt.ts`: the UTF-8 length check and its error are gone; `buildPrompt`
  always returns `ok`.
- `infrastructure/gateways/mistral.ts`: `REQUEST_CAP_BYTES` and the pre-flight body check
  are gone; the request goes straight to the network.
- `infrastructure/acl/advisor-tools.ts`: `TOOL_RESULT_CAP_BYTES` and `serializeCapped`
  replaced by a plain `serialize` (JSON.stringify); inspect handlers, `readAttachment`
  and `write-tools.ts` send full results.
- Tests updated: `prompt.test.ts`, `mistral.test.ts` (cap-refusal test removed),
  `advisor-tools.test.ts` (truncation test replaced with a no-truncation test).
- `src/lib/contexts/ai-chat/CONTEXT.md`: glossary line "The UTF-8 limit includes the
  context prefix" removed; "capped explicit attachments" → "explicit attachments".

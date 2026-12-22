# AI Credit Efficiency — analysis and implemented safe wins

Status: **partially implemented** on branch `ai/credit-efficiency`. The two measures that
do not reverse earlier decisions are in; the larger ones are analyzed here and await a
decision. Context: `src/lib/contexts/ai-chat/CONTEXT.md`.

## 1. Decision summary

The athlete asked whether the repo can be made more efficient in AI (Mistral API)
credits. This document records the investigation and the decision: implement the
credit-saving changes that do **not** reverse the size-cap removal recorded in
[../ai-integration/constraint-amendments.md](../ai-integration/constraint-amendments.md)
§9, and leave the cap-reversing options here as open questions.

Implemented:

1. **Cheaper default model** — `DEFAULT_AI_MODEL` changed from `mistral-large-latest`
   to `mistral-small-latest` (`domain/model.ts`). This resolves open question 1 of
   [../ai-integration/README.md](../ai-integration/README.md) §9 ("default model … vs a
   smaller default for cost"). Mistral Small supports the tool calling the advisor
   needs; the athlete can still pick any model their key offers in settings.
2. **Output token cap** — every chat request now sends `max_tokens: MAX_OUTPUT_TOKENS`
   (1024, `infrastructure/gateways/mistral.ts`). Previously output length was bounded
   only by the prompt's "keep answers short" instruction. Each tool round is a separate
   billed request, so one question now costs at most `MAX_TOOL_ROUNDS` × 1024 output
   tokens. A round that hits the cap mid-tool-call produces truncated arguments, which
   the tool handlers reject with a visible error — never a silent partial write.

## 2. Where the credits go today

- Questions are **stateless**: `ChatPanel.svelte` never passes `history`, so no
  conversation history is resent. Already efficient; keep it that way.
- Every ask runs a **tool loop of up to 6 rounds** (`MAX_TOOL_ROUNDS` in
  `AskAdvisor.ts`), and each round resends the **entire** message list — system prompt,
  tool schemas, the question, any attachment, and all earlier tool results — as input
  tokens. Input is re-billed every round.
- Tool results and attachments are **full, uncapped JSON** (`serialize` in
  `infrastructure/acl/advisor-tools.ts`). A plan attachment reads roughly a year of
  calendar (`-35..+330` days) in one message; a large result is then re-billed as input
  on every subsequent round.
- The **system prompt and tool schemas are static** and go out on every round; provider
  prompt caching (where the athlete's Mistral plan supports it) would bill them once.

## 3. Options not implemented (need a decision)

These trade credit efficiency against the §9 decision that removed all size caps and
accepted the loss of the data-minimization bound:

1. **Compact tool results / attachments** (drop null fields, round numbers, summarize
   date ranges, cap the plan-attachment window). Largest remaining saving, because
   compacted results are re-billed every round. Reverses §9 in part.
2. **Re-introduce byte caps** on requests or tool results (the pre-§9 behavior).
   Reverses §9 outright.
3. **Prompt caching** for the static prefix, if the provider and plan support it.
   No cap reversal; verify against current Mistral docs before implementing.
4. **Lower `MAX_TOOL_ROUNDS`** (currently 6). Each round is a full billed request;
   fewer rounds means less re-billed input, at the cost of multi-step questions.

## 4. Verification

- `npx vitest related` on the three changed source files: 12 files, 45 tests passed.
- `CTX=ai-chat npm run test:unit:ctx`: 62 tests passed.
- `npm run test:agentic`: 43 tests passed (CSP test keeps `connect-src` in step).
- `npm run lint` (incl. svelte-check): 0 errors, 0 warnings.

Tests updated: `ConnectAiProvider.test.ts` (default-model assertion),
`mistral.test.ts` (asserts `max_tokens` in the request body). Fixture model names in
other tests are unchanged — they name explicit models, not the default.

# Agent credit usage — development-time AI cost of this repo's agent setup

Status: **implemented** (skills pruned, CONTEXT.md split, AGENTS.md rule 6 amended).
Scope: the credits spent by *coding agents working on this repo* (Vibe sessions:
system prompt, skill descriptions, context files read per task). The credits spent
by the *app's own* AI advisor at runtime are a separate topic, recorded in
[../ai-credit-efficiency/README.md](../ai-credit-efficiency/README.md).

## Where the credits went

Measured on 2026-12-22 against the repo as it was then.

1. **Skill descriptions are injected into every session's system prompt.**
   23 skills in `.agents/skills/` plus 5 in `~/.vibe/skills` injected ~10.5 KB
   (~2,500-3,000 tokens) of descriptions before the first user message, on every
   turn of every session. Roughly 15 of the repo skills were irrelevant to this
   repo (`banner-design`, `slides`, `brand`, `premium-frontend-ui`,
   `bmad-agent-ux-designer`, `find-skills`, `breakdown-test`,
   `javascript-typescript-jest` — the repo uses Vitest, `nodejs-best-practices`,
   `github-actions-hardening`, `uxdesign` — broken 16-byte description, and the
   generic design skills that conflict with `docs/DESIGN.md` and the Sage Light
   default). Five skills existed in both locations and were injected twice.
2. **Heavy skill payloads.** `ui-styling` (5.8 MB) and `ui-ux-pro-max` (4 MB) on
   disk; loading them pulls large reference files into context.
3. **Routed context reads were large.** AGENTS.md step 1 sends the agent to the
   routed `CONTEXT.md`; `coaching/CONTEXT.md` was 41 KB and `analysis/CONTEXT.md`
   39 KB (~20k tokens combined) even for a task touching one use case.
4. **Full pipeline per commit.** AGENTS.md rule 6 required `npm run check:prepush`
   (lint + coverage + agentic + build + PWA e2e + container) "immediately before
   staging or committing", spending agent turns waiting on and reading output that
   rule 7 already covers per step with impacted tests only.
5. **Root-level magnet files.** `SCAFFOLD.md` (14.5 KB, scaffold-era),
   `TODO.md` (16.5 KB) and `docs/coach-evidence.md` (64 KB) invite speculative
   whole-file reads.

## What changed

1. **`.agents/skills/` pruned from 23 skills to 2** — kept `security-review` and
   `test-gap-audit` (both match this repo's constraint-heavy, coverage-floor
   conventions). Removed the irrelevant, conflicting and duplicate skills
   (21 directories, recoverable from git history). `browser-testing-with-devtools`
   was removed from the repo copy because `~/.vibe/skills` already provides it.
   Repo-side description injection drops from ~8.2 KB to ~1.5 KB.
2. **`coaching/CONTEXT.md` (41.3 KB -> 5.8 KB) and `analysis/CONTEXT.md`
   (39.1 KB -> 4.2 KB) split.** Each CONTEXT.md now holds the context map, glossary,
   core invariants, the events/use-cases/ports lists, `## Do not` and `## Test`.
   The use-case and feature specifications moved verbatim (no information lost)
   to a sibling `REFERENCE.md`, which CONTEXT.md points to with "read the section
   for the use case you are changing; do not read the whole file". The routed
   read per task drops by ~80% for these two contexts; detail is still one read
   away when actually needed. `tests/agentic/context-map.test.ts` only requires
   `## Do not` in CONTEXT.md, which is preserved.
3. **AGENTS.md rule 6 amended**: `check:prepush` now runs "immediately before
   pushing or opening a PR", not before every commit; per-commit verification
   stays with rule 7's impacted tests.

## Follow-ups not done (need a decision)

1. **`~/.vibe/skills` dedup and prune** (user-level, outside the repo): remove
   `ux-writing`, `bmad-agent-ux-designer`, `nodejs-best-practices`, `uxdesign`
   (irrelevant here) and decide whether `browser-testing-with-devtools` should
   live only at user level or only in the repo. Worth ~2 KB per session.
2. **A small repo-specific design skill** (e.g. `.agents/skills/tmw-design/`)
   pointing at `docs/DESIGN.md`, `src/css/schemes.css` and the Sage Light
   default, replacing the removed generic design skills. Generic design skills
   actively conflict with the repo's design rules; a 1 KB pointer skill would
   not.
3. **Root magnet files**: move `SCAFFOLD.md` into `docs/` or delete it if
   stale; add "grep, do not read whole" guidance for `docs/coach-evidence.md`
   (partially done in the coaching CONTEXT.md pointer).
4. **Model choice per task** (Vibe config, `~/.vibe/`): routine edits and test
   runs can use a cheaper model than architecture work.
5. **`proposals/README.md`** is referenced by the user-level AGENTS.md but does
   not exist; either add it or fix the reference.

## Verification

- `npx vitest run tests/agentic` passes (context-map, routing, boundaries,
  coach-evidence, license tests unaffected by the split; the harness globs only
  `.ts/.svelte/.js`, so the new `REFERENCE.md` files are invisible to it).
- No runtime code changed; `npm run test:unit` impact is nil.

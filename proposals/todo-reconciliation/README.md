# TODO vs. code reconciliation and continuation plan

Status: **investigation + proposal, 2026-12-23.** Read-only verification of `TODO.md` and the
pending plans against the code on `main` @ `7b3fd2b` (= `origin/main` + one docs commit). Three
parallel code passes covered the goal-based coaching (GB), named climbs (NC), December backlog
(DB) and Scaffold items. No production code was changed.

## 1. Effectively not done (verified against the code)

### Goal-based coaching — real remaining work

| Item | State on `main` |
| ---- | --------------- |
| `PlanGenerated` emission | **Missing.** `GenerateGoalPlan` (`GoalPlan.ts`) saves via `saveGenerated` but never emits `PlanGenerated`; only legacy `GeneratePlan.ts:67` emits it. The session-5 correction is still open. |
| Load-method filtering in `demonstratedFromHistory` | **Partial.** Sport filtering is done (`goal-assessment.ts:50` never borrows another sport); load-method filtering is not — it still picks the first sorted entry (`sorted[0]`). |
| GB 6.3 AI command contract | **Missing on `main`.** AI `create_plan` has no `planningMode`; `availability` still requires legacy `minutes`; the AI binding calls only legacy `generatePlan`. The contract exists only on the stale unmerged branch `vibe/goal-coaching-replan-ai` (`f1015ff`). |
| GB 7.1 persistence/E2E | **Partial.** `e2e/goal-plan.spec.ts` and `e2e/goal-warnings.spec.ts` exist, but no activity-driven-replanning or backup/restore E2E, and no explicit goal-field round-trip test (`planningMode`, `goalRequirements`, …). The backup codec is generic raw-row JSON, so fields round-trip structurally — untested. |
| GB 7.2 full gate / rollout | Legacy default and old-plan fallback confirmed in code (`PlanModeSelect.svelte`, `planningMode ?? 'legacy'`); a full `check:prepush` run is not evidenced. |

### Named climbs — one real gap

- **NC 2.2b, Ventoux from Sault: never added.** `fr.json` only has `from-b-doin` and
  `from-malauc-ne`; no `mont-ventoux:from-sault` entry exists in the catalog or git history.
  Belgian hellingen are all present. TODO marks NC 2.2b done — overstated for the Sault half.

### December backlog — owner-blocked, correctly open

- **DB 1.4 FE-C over BLE** — parked accurately. An FE-C-over-BLE implementation exists
  (`devices/infrastructure/acl/fec.ts`, `gateways/ble/fec.ts`) but is **not** clean-room: it is
  attributed to qdomyos-zwift (GPL-3.0) and v1 (AGPL-3.0) in `THIRD-PARTY.md`, `credits.json`
  and `static/licenses.txt`.
- **DB 1.6 GPL debt** — open accurately, but the TODO understates it: **five** non-permissive
  rows remain, not one. Besides the two FE-C rows, `reconnector.ts`, `ftms.ts` and
  `gatt-sensors.ts` are still listed as AGPL-3.0-only v1 ports. `license.test.ts` whitelists
  these as `KNOWN_NON_PERMISSIVE` debt, so the suite passes with them present.

### Scaffold

- **Route navigation in the cockpit — genuinely not done.** No planned route, no
  high-accuracy GPS opt-in from the cockpit (`locationGateway` defaults to
  `enableHighAccuracy: false`), no off-course hints. The existing "course ride" feature is
  indoor trainer grade simulation, not GPS navigation. TODO "open" is accurate.
- **Riding timer/checkpoints/update lock — done in code** (see stale statuses below); only the
  low-power-phone profiling remains, which is a manual measurement task with no code artifact.

## 2. Stale statuses (TODO/plans vs. reality)

| TODO / plan says | Reality on `main` |
| ---------------- | ----------------- |
| GB 5.1/5.2/6.1 "local, not pushed" | All pushed; `eeb0da9` and `2717252` are on `origin/main`. |
| GB 6.2 open (session 5) | Main already has full mode dispatch (`9639c0d`) and replanning under the name `AdaptGoalPlan` (`9f73c49`), plus session review (`08f5cd3`) and goal-plan e2e flows (`89e4f3a`). Only `PlanGenerated` emission and load-method filtering remain open (above). |
| GB plan: specificity corrections for session 5 | **Moot.** The goal-specificity feature was removed entirely (`0689d94`); `GoalRequirements` is now `{ sport }` only, and the goal form uses six source-grounded templates with explicit template choice (`c6b54c5`, `0d049df`). |
| GB 6.3 open | Accurate — still missing on `main`, but a competing implementation sits on the stale branch `vibe/goal-coaching-replan-ai`. |
| NC plan progress table (phases 2–5 "not started") | Everything is implemented; the plan document was never updated and should be archived. |
| NC 2.2b done | Ventoux from Sault missing (above). |
| `analysis/CONTEXT.md` line 11: climbs are "not matches against a named catalog" | Contradicts the shipped named-climbs feature; the plan explicitly required this rewrite. |
| `SCAFFOLD.md` line 94 lists matcher calibration as scaffold work | Calibration is done (`NC 2.3`); stale. |
| DB 3.5b parked (Q4, "random info" heading) | The heading does not exist in the climb page or its recent history; there is nothing to remove. Can be closed. |
| Scaffold (a) "open" | Timer worker (`timer.worker.ts`), session checkpoints (`CheckpointRide.ts`, `ride-checkpoints.idb.ts`) and the ride lifecycle update lock (`service-worker.ts` + Web Lock) are all implemented and wired. |
| DB 1.6 "(FE-C row left)" | Five non-permissive rows remain (above). |

### Housekeeping consequences

- `plans/pending/named-climbs.md` can move to `plans/archive/` (feature complete except the
  Sault variant).
- `plans/pending/goal-based-coaching.md` no longer describes the code: it predates the
  template-based redesign, the specificity removal and the `AdaptGoalPlan` naming. It should be
  replaced by a current-state note or rewritten before more session-based work is planned from
  it.
- Branch `vibe/goal-coaching-replan-ai` (`f1015ff`) is unmerged and based on a pre-redesign
  `main`. Its unique value is the AI `planningMode` contract; `ReplanGoalFutureWeeks` duplicates
  what `AdaptGoalPlan` already does on `main`. Reconcile or delete after the AI contract is
  ported.
- The catalog grew beyond the NC plan's scope (2,178 entries incl. TMW-owned GPX collections);
  licences are declared and the license gate passes, so this is extra scope, not a violation —
  but it was never planned.

## 3. Proposed continuation plan

### Phase A — Reconciliation (docs/housekeeping, no behaviour change)

1. Update `TODO.md` to the verified statuses in section 2 (GB pushed, GB 6.2 partial, scaffold
   code parts done, DB 3.5b closed, DB 1.6 five rows).
2. Move `plans/pending/named-climbs.md` to `plans/archive/`; fix the NC 2.2b row to
   "done except Ventoux from Sault".
3. Rewrite `analysis/CONTEXT.md` line 11 and the stale `SCAFFOLD.md` line.
4. Replace the GB plan's stale session sections with a short current-state note pointing at
   `AdaptGoalPlan`, the template-based goal form and the specificity removal; keep the design
   decisions that still hold.
5. Reconcile branch `vibe/goal-coaching-replan-ai`: port the AI `planningMode` contract (phase
   B3) or delete the branch.

### Phase B — Finish goal-based coaching (code)

1. **B1 `PlanGenerated`:** emit after the atomic plan+audit save in `GenerateGoalPlan`, with
   tests proving no event on failure and no duplicate on replay.
2. **B2 Load-method filtering:** filter `demonstratedFromHistory` by compatible load method in
   Assess/Preview/Generate/Replan; missing values stay `null`.
3. **B3 AI contract (GB 6.3):** add required `planningMode` to AI `create_plan`, validate
   goal-directed input without minutes, and dispatch AI generation by saved plan mode. Port or
   rewrite from the stale branch; never infer mode from the goal name.
4. **B4 Persistence/E2E (GB 7.1):** add an explicit goal-field backup/restore round-trip test
   and an activity-driven-replanning E2E.
5. **B5 Final gate (GB 7.2):** full `npm run check:prepush`, confirm legacy default and
   old-plan fallback flows.

### Phase C — Small verified gaps

1. **C1 Ventoux from Sault (NC 2.2b):** add the catalog entry with source and licence
   attribution; needs the owner to confirm the source (Sault side) and licence.
2. **C2 Low-power phone profile (Scaffold a):** manual profiling/measurement session on the
   target phone; record results, no code artifact expected.

### Phase D — Owner decisions (blocked, not actionable by an agent)

1. **DB 1.4/1.6 GPL debt:** five non-permissive rows remain. Choose per row: clean-room
   rewrite, remove the feature, or accept with attribution. FE-C additionally needs the
   owner's hardware test; FE-C sources remain parked.
2. **Q6 low climb counts:** parked, needs the athlete's own data.
3. **Question-driven coach:** `proposals/question-driven-coach/README.md` still lists open
   product choices, but the goal form moved to explicit template choice. Decide whether the
   typed questionnaire is still wanted, and if so whether it feeds the template choice.
4. **Scaffold (b) route navigation:** genuinely unstarted and large; needs its own plan
   (planned route, high-accuracy GPS opt-in, off-course hints) before execution.

## 4. Suggested order

A (half a day, docs only) → B1/B2 (small, independent) → C1/C2 whenever the owner answers →
B3 (needs the branch reconciliation from A5) → B4/B5 → D items as the owner decides.

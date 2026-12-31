# Goal-based coaching beside legacy coaching

Ticket: `TODO.md` (GB). Context: `coaching`, with public contracts from `analysis`, `workouts`,
`persistence` and `ai-chat`.
Status: **superseded in part — see the current-state note below.** The phases and session sections
below record the original plan and its execution through session 4. The code has since moved:
goal creation now uses six owner-approved templates with explicit template choice, the
goal-specificity feature was removed, and replanning lives in `AdaptGoalPlan` with full saved-mode
dispatch. `TODO.md` tracks the verified current state; `proposals/todo-reconciliation/README.md`
records the 2026-12-23 code reconciliation. Remaining work: GB 7.1 (activity-driven replanning
E2E) and GB 7.2 (full gate and staged rollout).

Changed on 2026-12-23 by the poster setup (`PlanSetup`): the athlete no longer chooses a mode. The
goal does: a goal with an event is planned by the goal-based planner, "Get fitter" by the legacy
one. This replaces the "Coaching modes" and "Rollout default" decisions below, and `PlanModeSelect`,
`GoalForm`, `LegacyPlanForm` and `GoalAssessmentView` are gone. Saved plans keep their mode.

Original status at 2026-12-22: the phase 0–4 and session 1–4 cores are merged on local
`main`; sessions 1–2 are on `origin/main`, while sessions 3–4 (`eeb0da9`, `2717252`) were not yet
pushed at the time. Sessions 5–6 were open. The session branch/blocker table, session notes and the
prompts for the remaining sessions live in the [Sessions](#sessions) section below. Researched on
`main` @ `a37b734`.

This plan records the product and architecture decisions from the goal-based coaching design
discussion. It is a plan, not approval to change production behaviour. Numeric goal-template
heuristics require the phase-0 gate before they are implemented.

## 1. Decisions

| Topic              | Decision                                                                                                        |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| Coaching modes     | The athlete explicitly chooses **legacy coaching** or **goal-based coaching** before creating a plan.           |
| Rollout default    | Legacy remains the default during the first rollout; goal-based is opt-in. Re-evaluate later.                   |
| Legacy behaviour   | Existing inputs, planner, history, adaptation and guardrails remain unchanged.                                  |
| Goal-based input   | A structured goal, start date, goal date and recurring weekdays. No minutes are entered.                        |
| Goal-based output  | Coach proposes session role, duration, intensity and workout for every selected local weekday.                  |
| Review before save | The athlete sees the proposed durations, intensities, assumptions and goal gaps before saving.                  |
| Question-driven intake | Simple typed answers map to the existing legacy planner or an owner-approved goal template; unknown stays null/unavailable. No LLM is required for core planning. |
| Workout catalog    | Existing workouts remain candidates for general training without template authoring. Authored specificity is used only when present; null never counts as a specific match. |
| Runtime network    | Core planning and catalog matching work offline. No runtime web search; optional LLM intake is explicit, disclosed and structured. |
| History window     | A rolling **56-day** window for goal assessment, separate from the existing 28-day planning history.            |
| Day frame          | Goal-based planning uses the athlete's **local timezone**. The IANA zone is stored in the plan.                 |
| Goal guardrails    | Warning-only: never block, mutate, replace, withhold or replan a goal plan and never advance its revision.      |
| Legacy guardrails  | Existing behaviour remains unchanged.                                                                           |
| Mode switching     | Only through a new replacement plan with `replaces`; never convert a plan in place.                             |
| Goal outcome       | Show required/demonstrated/projected capacity and gaps. Never show a success probability or guarantee.          |
| Architecture       | Contract-first modules, shared computational primitives, separate orchestration and parallel agent workstreams. |
| Persistence        | Optional plan fields preserve old plans. No schema migration unless a new store or index is actually required.  |

The question-driven rows are requirements from the 2026-12-22 research proposal, not owner
approval for new goal templates or numeric constants. Open product choices remain listed in
`proposals/question-driven-coach/README.md` and the [Sessions](#sessions) section below.

Non-goals:

- No medical advice, readiness diagnosis or guaranteed goal attainment.
- No fabricated FTP, threshold, elevation, climbing capacity or recovery data.
- No silent extra training days and no interpretation of a weekday as unlimited availability.
- No inline workout steps in Coaching plans and no TSS formula in Coaching.
- No required template/metadata authoring for general plans, no invented specificity defaults,
  and no LLM-generated workout steps, IDs, metadata or coaching constants.
- No automatic migration of existing plans to goal-based mode.
- No new runtime service, remote database, telemetry or runtime web search.

## 2. Target architecture

```text
PlanModeSelect
   ├── LegacyPlanForm
   │      └── existing planner, history and adaptation
   │
   └── GoalPlanForm
          └── AssessGoal
                 └── GoalTrajectory
                        └── GoalSessionPlanner
                               ├── PlanRepository + atomic audit
                               └── EvaluateGoalWarnings
                                      └── warnings in UI and audit
                                          no plan mutation

Shared primitives:
- calendar and timezone handling
- load-math and sport-load comparability
- phase and taper policy
- workout catalog and calibration
- PlanRepository
- CoachingAutomation
- validation and UI formatters
```

Proposed new modules:

```text
shared-kernel/
  calendar-core.ts
  utc-calendar.ts
  local-calendar.ts

coaching/
  domain/
    goal-model.ts
    goal-ports.ts
    services/
      goal-assessment.ts
      goal-trajectory.ts
      goal-slots.ts
      goal-session-prescription.ts
      goal-season-planner.ts
      goal-warnings.ts

  application/
    goal-dto.ts
    use-cases/
      AssessGoal.ts
      PreviewGoalPlan.ts
      GenerateGoalPlan.ts
      ReplanGoalFutureWeeks.ts
      EvaluateGoalWarnings.ts

  infrastructure/
    acl/
      analysis-goal-history-reader.ts
      goal-workout-catalog-reader.ts
    workers/
      goal-planner.worker.ts

  ui/
    GoalModeSelect.svelte
    GoalForm.svelte
    GoalDays.svelte
    GoalAssessment.svelte
    GoalWarnings.svelte
```

The mode dispatcher belongs at the application/composition boundary. Domain modules must not import
sibling-context internals. UI calls application use cases and queries only. Workers receive
clone-safe domain data and perform no storage writes or event publication.

## 3. Core contracts

Freeze these contracts before parallel implementation:

```ts
type PlanningMode = 'legacy' | 'goal-directed';

type GoalRequirements = {
	sport: SportId;
	intent: 'complete' | 'perform';
	targetDurationMinutes: number | null;
	targetDistanceM: number | null;
	targetElevationM: number | null;
	surface: 'road' | 'gravel' | 'mtb' | null;
	terrain: 'flat' | 'rolling' | 'mountain' | null;
};

type AvailableDay = {
	weekday: number;
	sport?: SportId;
	// Deliberately no minutes in goal-directed mode.
};

type CapacityVector = {
	weeklyMinutes: number | null;
	longestSessionMinutes: number | null;
	goalSpecificMinutes: number | null;
	elevationM: number | null;
	intensityMinutes: number | null;
	loadByMethod: readonly SportLoad[];
};

type GoalAssessment = {
	required: CapacityVector;
	demonstrated: CapacityVector;
	projectedSchedule: CapacityVector;
	gaps: readonly GoalGap[];
	status: 'unknown' | 'behind' | 'on-track' | 'calendar-gap' | 'catalog-gap' | 'specificity-gap';
	confidence: 'low' | 'medium';
	assumptions: readonly AppliedRule[];
};

type GuardrailWarning = {
	id: string;
	ruleId: string;
	status: 'warning' | 'unavailable';
	explanation: string;
	planId: ID;
	planRevision: number;
};
```

Optional fields on `Plan`:

```ts
planningMode?: PlanningMode;
dateFrame?: 'utc' | 'local';
timeZone?: string;
goalRequirements?: GoalRequirements;
goalAssessment?: GoalAssessment;
```

Plans without these fields are interpreted as `planningMode: 'legacy'` and `dateFrame: 'utc'`.
`projectedSchedule` describes the prescription if completed; it is not predicted fitness or a
success probability.

Every new port needs an in-memory fake. Use cases return `Result`, not exceptions. Plan writes use a
real in-memory EventBus in tests and remain atomic with their audit entries.

## 4. Implementation phases and steps

### Phase 0 — Decisions, contracts and preparatory refactors

#### GB 0.0 — Goal-based coaching plan and TODO entry

- Status: done 2026-12-21; this document and the linked TODO section record the proposed plan.
- Files: `plans/pending/goal-based-coaching.md` and `TODO.md`.
- Verification: TODO links resolve and every GB step has a matching plan heading.

#### GB 0.1 — Decision record and goal-template contract

- Record the decisions above and the proposal-before-save interaction.
- Define versioned goal templates and distinguish direct event facts from derived training
  heuristics.
- Every numeric heuristic needs an owner, rationale and evidence label in `docs/coach-evidence.md`.
- If no approved template matches, return `goal-template-unavailable`; do not invent constants.
- Files: this plan, `docs/coach-evidence.md`, `tests/agentic/coach-evidence.test.ts`.
- Blocked by: owner approval of numeric goal-template heuristics.
- Verification: `npm run test:agentic`.

#### GB 0.2 — Extract pure guardrail evaluators

- Separate pure measurements, thresholds and outcomes from legacy plan mutation.
- Legacy `adaptive.ts` keeps its current behaviour and calls the extracted evaluators.
- Goal warnings will reuse these evaluators rather than duplicate thresholds.
- Files: `coaching/domain/services/guardrail-evaluators.ts`, `adaptive.ts` and colocated tests.
- Blocked by: none; land sequentially before parallel feature work.
- Verification: `CTX=coaching npm run test:unit:ctx`.

#### GB 0.3 — Form and composition seams with characterization tests

- Split `CreatePlan.svelte` into mode selection, `LegacyPlanForm.svelte` and a goal-form seam.
- Add `composition/goal-coaching.ts` with one registration function; keep the existing facade small.
- Add characterization tests before changing behaviour.
- Blocked by: none; land sequentially before parallel feature work.
- Verification: impacted Vitest files, `CTX=coaching npm run test:unit:ctx`, `npm run lint`.

### Phase 1 — Contracts and calendar

#### GB 1.1 — Goal domain contracts, DTOs, ports and fakes

- Add `goal-model.ts`, `goal-ports.ts`, `goal-dto.ts` and the input union for legacy versus
  goal-directed plans.
- Keep legacy `minutes` validation unchanged; goal-directed `AvailableDay` has no minutes.
- Add optional plan fields without making them mandatory for old records.
- Blocked by: GB 0.1.
- Verification: `npx vitest related <changed-files> --run`.

#### GB 1.2 — Shared UTC/local calendar core

- Add `calendar-core.ts`, `utc-calendar.ts` and `local-calendar.ts`.
- Goal weekdays use local calendar days; store the IANA zone in the plan.
- Use timezone-aware arithmetic across DST and midnight, not fixed 24-hour assumptions.
- Missing or invalid zones produce an explicit error, never a silent UTC fallback.
- Migrate legacy consumers only in separate, behaviour-preserving steps.
- Blocked by: none; can proceed parallel with GB 0.2 and GB 0.3.
- Verification: DST, midnight, year-boundary and local-weekday unit tests.

### Phase 2 — Rolling 56-day goal history

#### GB 2.1 — Analysis goal-history query

- Add `analysis/application/queries/goal-history.ts` and colocated tests.
- Use 56 local calendar days including the assessment day.
- Exclude simulated and undated activities.
- Aggregate per sport and load method: weekly minutes, active weeks, TSS, longest general and
  goal-specific sessions, distance, elevation and measured intensity when available.
- Missing values stay `null`; unknown durations are not zero-filled.
- Keep threshold settings separate from the activity window and record their source/date.
- Blocked by: GB 1.1, GB 1.2.
- Verification: `CTX=analysis npm run test:unit:ctx`, including day 55/56/57 boundaries.

#### GB 2.2 — Coaching goal-history port and registration

- Add the Coaching ACL, port, fake and composition registration.
- Keep the existing 28-day `PlanningHistoryReader` unchanged for legacy planning and guardrails.
- Blocked by: GB 2.1.
- Verification: `CTX=coaching npm run test:unit:ctx` and composition tests.

### Phase 3 — Goal assessment and trajectory

#### GB 3.1 — Pure goal assessment

- Add `goal-assessment.ts` and `AssessGoal.ts`.
- Compare `required`, `demonstrated`, `projectedSchedule` and `gaps` using `CapacityVector`.
- Support `unknown`, `behind`, `on-track`, `calendar-gap`, `catalog-gap` and `specificity-gap`.
- Do not emit a success probability or guarantee.
- Blocked by: GB 1.1, GB 2.2.
- Verification: `CTX=coaching npm run test:unit:ctx`; read-only tests assert no writes/events.

#### GB 3.2 — Versioned goal trajectory and checkpoints

- Add `goal-trajectory.ts` and versioned goal templates.
- Interpolate from demonstrated capacity toward required checkpoints over the remaining horizon.
- Produce weekly targets for minutes, longest session, goal-specific minutes, intensity and
  compatible load.
- Record template ID, version, assumptions and confidence for every derived target.
- Blocked by: GB 0.1, GB 3.1.
- Verification: deterministic trajectory tests and evidence-rule tests.

#### GB 3.3 — Read-only assessment preview and UI

- Add `PreviewGoalPlan.ts` and `GoalAssessment.svelte`.
- Show Required/Demonstrated/Projected/Gap before saving.
- Use the same planner for preview and generation; preview saves nothing and emits nothing.
- Blocked by: GB 0.3, GB 3.2.
- Verification: preview/use-case tests and impacted UI checks.

### Phase 4 — Days-only goal planner

#### GB 4.1 — Local slots, session prescription and goal planner

- Add `goal-slots.ts`, `goal-session-prescription.ts` and `goal-season-planner.ts`.
- Expand only selected local weekdays; never add days and exclude the goal day itself.
- Assign deterministic roles: long session, endurance, specificity, intensity or recovery.
- Derive duration from the goal trajectory and demonstrated capacity.
- Derive intensity from goal intent, phase and thresholds; use RPE when precise zones are unknown.
- Rank candidates lexicographically: critical checkpoint gap, weekly gap, specificity, intensity,
  demonstrated weekday fit, then phase/variation/stable ID.
- Report calendar, catalog and specificity gaps instead of hiding them.
- Blocked by: GB 3.2.
- Verification: deterministic planner tests, including Tuesday/Thursday-only inputs.

#### GB 4.2 — Goal generation, worker and atomic audit

- Add `GenerateGoalPlan.ts` and `goal-planner.worker.ts`.
- Reuse `PlanRepository` and the existing atomic plan+audit transaction.
- Keep storage and events outside the worker; return clone-safe `Result` values.
- Preserve stable workout IDs and expected-revision checks.
- Blocked by: GB 4.1.
- Verification: generation, stale-revision, replay and worker tests.

#### GB 4.3 — Mode selection and days-only UI

- Status: core UI and wiring done in sessions 1–2. Session 5 must change optional specificity
  defaults to null/“Any” and add the approved question-driven mapping; no new constants are approved.
- Add `GoalModeSelect.svelte`, `GoalForm.svelte` and `GoalDays.svelte`.
- Goal mode shows structured goal fields and weekday toggles, not minute inputs.
- Show proposed duration, intensity, assumptions and gaps before explicit save.
- Show a mode badge on saved plans. Mode switching creates a replacement plan with `replaces`.
- Legacy remains the rollout default; goal-based is opt-in.
- Follow `docs/DESIGN.md`, keyboard, focus, reduced-motion, AA and mobile-target rules.
- Blocked by: GB 0.3, GB 3.3, GB 4.2.
- Verification: impacted UI tests and a mocked browser flow.

### Phase 5 — Workout templates and goal specificity

#### GB 5.1 — Workout metadata and scalable variants

- Status: done on local `main` in session 3 (`eeb0da9`), not yet pushed; scope was plumbing only.
- Add optional surface, terrain, elevation and scalable-duration plumbing in Workouts. Existing
  templates keep null/absent values; only explicit owner-approved authoring may populate them.
- Validate authored values and keep stable IDs and existing calibration. Do not invent variants.
- Do not edit generated files by hand; any future source-template change uses the generation workflow.
- Do not infer outdoor climbing specificity from indoor %FTP workouts, names, tags or steps.
- Blocked by: GB 1.1; can proceed parallel with phases 2–4.
- Verification: `CTX=workouts npm run test:unit:ctx` and deterministic index tests. Baseline at
  the 2026-12-22 plan update: coaching + workouts, 69 files and 439 tests passed.

#### GB 5.2 — Goal catalog integration

- Status: core ACL and planner integration done on local `main` in session 3 (`eeb0da9`).
- Add the goal workout-catalog ACL and connect authored scalable variants to the goal planner.
- Preserve whole-workout selection and stable IDs; Coaching stores no inline steps. Existing
  workouts remain eligible for general roles without metadata authoring.
- Use RPE fallback when threshold-based targets are unavailable.
- Report `catalog-gap` or `specificity-gap` when no honest variant exists. Session 5 must also
  prevent null metadata from satisfying a specific role while a gap is reported, and pass any
  existing catalog fields needed for question-driven ranking through the public port/ACL.
- Blocked by: GB 4.2, GB 5.1.
- Verification: `CTX=workouts npm run test:unit:ctx && CTX=coaching npm run test:unit:ctx`.

### Phase 6 — Warning-only guardrails, replanning and AI

#### GB 6.1 — Warning-only evaluation, audit and UI

- Status: open; session 4 is next and its session-1 blocker is satisfied.
- Add `goal-warnings.ts`, `EvaluateGoalWarnings.ts` and `GoalWarnings.svelte`.
- Reuse the pure evaluators from GB 0.2.
- Breach gives `warning`; missing data gives `unavailable`; evaluator failure does not block saving.
- Never call `saveAdapted`, mutate sessions/targets, emit `PlanAdapted` or advance `plan.revision`.
- Add an idempotent standalone warning-audit method that does not advance the plan revision.
- Until GB 6.2/6.3 land full mode dispatch, add a temporary guard so mutating legacy automation
  skips goal-directed plans; legacy behaviour itself stays unchanged.
- Show a persistent, non-blocking warning banner; never label a plan safe or approved.
- Blocked by: GB 0.2, GB 4.2.
- Verification: tests prove identical plan JSON before/after evaluation and no revision/event change.

#### GB 6.2 — Goal replanning and automation

- Status: open; session 5 waits for session 4.
- Add `ReplanGoalFutureWeeks.ts` and register it in the existing `CoachingAutomation` queue.
- After an activity, refresh local 56-day history and recompute demonstrated capacity and gaps.
  Filter demonstrated history by goal sport and compatible load method in Assess, Preview,
  Generate and Replan; never borrow another sport's capacity and keep missing values null.
- Recalculate future goal weeks while preserving historical, completed, missed and withheld sessions.
- Emit `PlanGenerated` only after the atomic plan+audit save and replace session 4's temporary
  guard with full saved-mode dispatch.
- Warning evaluation never blocks or changes the replan.
- Legacy automation remains on its existing path.
- Blocked by: GB 2.2, GB 4.2, GB 6.1.
- Verification: automation, replay, stale-revision and mode-dispatch tests.

#### GB 6.3 — AI command contract and mode dispatch

- Status: open; part of session 5 after GB 6.1/6.2.
- Require `planningMode` in `create_plan`; never infer it from the goal name.
- Validate goal requirements and weekdays without minutes in goal-directed mode.
- Keep `revise_plan` on stable catalog workout IDs and existing audit rules.
- Dispatch generation, preview, replanning and warnings by the saved plan mode.
- Optional free-text intake uses validated structured output for the same typed input. General
  questions use the legacy planner or an owner-approved goal template; unmatched goals return
  `goal-template-unavailable`. No runtime web search or LLM-generated workouts, metadata or
  constants; optional specificity answers default to null/“Any”.
- Blocked by: GB 4.3, GB 6.2.
- Verification: AI schema tests and composition dispatch tests.

### Phase 7 — Persistence, verification and rollout

#### GB 7.1 — Backup, restore, offline and end-to-end coverage

- Status: open; session 6 waits for sessions 4 and 5 and final integration.
- Round-trip all optional goal fields through backup/restore; old backups remain readable.
- Optional JSON fields require no IndexedDB version bump. The current database version is 29.
- If a new store/index becomes necessary, use a coordinated append-only migration at version 30;
  never edit an applied migration.
- Add `e2e/goal-coaching.spec.ts` for mode choice, question-driven input with null/“Any”
  specificity defaults, weekdays-only input, preview, save, reload, warnings and activity-driven
  replanning. Use the real existing catalog without template authoring and include mixed-sport
  history plus an honest specificity gap.
- Verify offline PWA behaviour with the existing catalog and update `CONTEXT.md`, ubiquitous
  language and evidence docs.
- Blocked by: GB 4.3, GB 5.2, GB 6.3.
- Verification: persistence tests, targeted E2E, `npm run build`, `npm run test:e2e:pwa`.

#### GB 7.2 — Full verification and staged rollout

- Status: open; final gate after GB 7.1.
- Run all impacted context suites, agentic tests, lint, build and `npm run check:prepush`.
- Keep legacy as the default and goal-based as opt-in during the first rollout.
- Confirm old plans open in legacy mode and mode switching creates a replacement plan.
- Re-evaluate the default only after goal-based behaviour is validated.
- Blocked by: GB 7.1.
- Verification: `npm run check:prepush` and the targeted goal/legacy browser flows.

## 5. Parallel agent workstreams

| Workstream           | Steps                                         | Owned files                                           | Depends on                     |
| -------------------- | --------------------------------------------- | ----------------------------------------------------- | ------------------------------ |
| Integrator/contracts | 0.1, 0.3, registrations and final integration | Decision record, public contracts, composition facade | Phase gates                    |
| Guardrails           | 0.2, 6.1                                      | Pure evaluators, goal warnings, warning UI/tests      | GB 4.2 for integration         |
| Calendar             | 1.2                                           | Calendar core and tests                               | None                           |
| History              | 2.1, 2.2                                      | Analysis query, Coaching ACL/fake/tests               | GB 1.1, GB 1.2                 |
| Planning             | 3.1, 3.2, 4.1, 4.2, 6.2                       | Goal domain services, use cases, worker/tests         | Contracts and history          |
| Workouts             | 5.1, 5.2                                      | Workout metadata, templates, catalog ACL/tests        | GB 1.1; GB 4.2 for integration |
| UI                   | 3.3, 4.3                                      | Goal components and UI tests                          | Public DTOs                    |
| AI/persistence       | 6.3, 7.1                                      | AI schema, backup tests, persistence adapters         | Public contracts               |
| QA                   | 7.1, 7.2                                      | New E2E spec and verification record                  | Integrated vertical slices     |

Preparatory refactors land sequentially. After the contract PR merges, independent agents branch
from the updated `main` and work on disjoint files. Do not use long-lived stacked branches unless
explicitly requested.

Shared integration hotspots are serialized through the integrator:

- `src/lib/composition.ts` and context `module.ts` files;
- central domain models, ports and DTO registries;
- persistence `db.ts` and migrations;
- `docs/coach-evidence.md` and `tests/agentic/coach-evidence.test.ts`;
- `.github/agents/routes/*.json` and shared `EventMap`;
- existing `CreatePlan.svelte`, `TrainingDays.svelte`, `season-planner.ts` and `adaptive.ts`;
- `package.json` and lockfiles.

CODEOWNERS changes and migrations require their own coordinated process. No new dependency is
needed for this modularisation.

## 6. Avoiding duplicate code

Modularisation alone does not prevent duplication. Enforce these rules:

- Share calendar primitives, load math, phase/taper policy, workout calibration, validation,
  `PlanRepository` and `CoachingAutomation`.
- Reuse pure guardrail evaluators; never copy thresholds into goal warnings.
- Keep separate high-level planners only where objectives genuinely differ.
- Do not create a second plan repository, TSS formula, date implementation or event semantics.
- Use public ACL/DTO adapters for translation only; business rules stay in their owning context.
- Add architecture tests for forbidden sibling imports and contract tests for shared behaviour.
- Give every rule ID and numeric constant one owner in `docs/coach-evidence.md`.
- Review every new rule with: “Does this rule already exist?”

## 7. Verification matrix

| Area            | Required checks                                                                       |
| --------------- | ------------------------------------------------------------------------------------- |
| History         | Day 55/56/57, simulations, undated rows, nulls, sport/method separation               |
| Calendar        | Local weekdays, DST, midnight, year boundary, invalid timezone                        |
| Goal assessment | Required/demonstrated/projected gaps, unknown data, no success probability            |
| Planner         | Determinism, selected weekdays only, duration/intensity rationale, stable IDs         |
| Modes           | Legacy default, old-plan fallback, preview/generation dispatch, replacement on switch |
| Warnings        | Identical plan JSON, no revision, no `PlanAdapted`, idempotent warning audit          |
| Persistence     | Old/new backup round-trips, stale revisions, replay idempotency                       |
| UI              | Keyboard, focus, AA, reduced motion, mobile targets, non-blocking warnings            |
| Delivery        | Targeted E2E, offline PWA, `npm run check:prepush`                                    |

Run impacted tests per step:

```bash
npx vitest related <changed-files> --run
CTX=analysis npm run test:unit:ctx
CTX=coaching npm run test:unit:ctx
CTX=workouts npm run test:unit:ctx
CTX=persistence npm run test:unit:ctx
npm run test:agentic
npm run lint
npm run build
```

Run the full prepush gate before committing integration work:

```bash
npm run check:prepush
```

Run the full E2E suite only on request; use the targeted goal and legacy specs during implementation.

## 8. Rollout and definition of done

Delivery uses one `vibe/goal-based-coaching-<suffix>` feature line with small phase PRs. Land the
contract PR first, then independent workstream PRs from updated `main`, then integration PRs.
Open draft PRs unless ready-for-review is explicitly requested. Commit once per phase.

The feature is done only when:

1. The athlete can explicitly choose legacy or goal-based coaching.
2. Goal-based creation requires weekdays but no minutes.
3. Only selected local weekdays receive sessions.
4. Duration and intensity are deterministically derived from goal, template and 56-day history.
5. Goal gaps are visible before save and after replanning.
6. Goal guardrails never block or mutate the plan and never advance its revision.
7. Legacy behaviour and old plans remain unchanged.
8. Mode switching creates a replacement plan and preserves history.
9. Backup/restore preserves mode, timezone and goal data.
10. No UI suggests a success probability or guarantee.
11. Targeted E2E, offline PWA and `npm run check:prepush` pass.
12. Question-driven planning uses existing workouts without template authoring or runtime web
    search; unmatched goals remain explicitly unavailable.
13. Optional specificity answers default to null/“Any”; null metadata never counts as a specific
    match, while existing workouts remain usable for general roles.
14. Mixed history is assessed by goal sport and compatible load method; goal plans emit
    `PlanGenerated` and all automation dispatches by saved mode.

## Progress

| Phase                                        | Status      |
| -------------------------------------------- | ----------- |
| 0 Decisions and preparatory refactors        | done 2026-12-21 |
| 1 Contracts and calendar                     | done 2026-12-21 |
| 2 Rolling 56-day history                     | done 2026-12-21 |
| 3 Goal assessment and trajectory             | core done 2026-12-21; mixed-sport selection fix assigned to session 5 |
| 4 Days-only goal planner                     | core done; domain, UI, wiring and worker merged (sessions 1–2); null-default/question-driven follow-up in session 5 |
| 5 Workout templates and specificity          | core done on local `main` in session 3 (`eeb0da9`), not yet pushed; role-separation follow-up in session 5 |
| 6 Warning-only guardrails, replanning and AI | GB 6.1 merged locally in session 4 (`2717252`), not pushed; GB 6.2/6.3 open in session 5 |
| 7 Persistence, verification and rollout      | open; session 6 blocked by session 5 and final integration |

Current session branches, blockers, notes and done criteria are maintained in the
[Sessions](#sessions) section below.

## Sessions

Each session below is self-contained: its own branch, its own commit, its own verification. Start
a session by copying the prompt under "Session N" into a new agent session. The original parallel
workstreams (section 5) are no longer the execution mode: sessions 1–4 are completed and sessions
5–6 run sequentially from the current integrated `main`.

### Progress (2026-12-22)

| Session | Branch | Blocked by | Done when | Status |
| ------- | ------ | ---------- | --------- | ------ |
| 1 — Composition wiring | `vibe/goal-coaching-wiring` | — | GoalForm shows real data; save works | **Done:** merged to main (`5d521b5`); open corrections are in session 5 |
| 2 — Planning worker | `vibe/goal-coaching-worker` | — | Generation runs off the main thread | **Done:** merged (`9d5ad79`) and on `origin/main` |
| 3 — Workout metadata + ACL | `vibe/goal-coaching-workouts` | after 1 — satisfied | Planner matches authored surface/terrain/elevation; existing workouts remain usable | **Done locally:** merged (`eeb0da9`), not yet pushed; no template values authored |
| 4 — Warning-only guardrails | `vibe/goal-coaching-warnings` | after 1 — satisfied | Warnings without mutation or revision bump; legacy mutation stays out of goal plans | **Done locally:** merged to main via `2717252`; not yet pushed |
| 5 — Replanning + AI contract | `vibe/goal-coaching-replan-ai` | after 1 + 4 — satisfied | Replan after activity; AI dispatches on mode; history, `PlanGenerated` and specificity matching are correct | **Open / next:** branch from current main |
| 6 — Persistence + E2E + rollout | `vibe/goal-coaching-persistence` | after everything | Backup round-trip, E2E and `check:prepush` green | **Open:** waits for session 5 and final integration |

Earlier completed: the core of phases 0–4 domain/app via `vibe/goal-based-coaching-phase0`
(`37fb9ba`..`22f17ce`) and the 4.3 UI via PR #24 (`6bf6e92`, feature commit `2a365c2`).

Baseline at this plan update: `npx vitest run src/lib/contexts/coaching src/lib/contexts/workouts`
→ **69 test files, 439 tests passed**. This does not replace the full `check:prepush` gate from
session 6.

### Session notes (completed sessions)

**Session 4 notes:** goal plans now have a pure warning evaluator for the existing nine guardrail
checks and an idempotent standalone `goal-warnings` audit. Breaches become `warning`, missing data
`unavailable`; the use case has no EventBus and makes no plan-revision write. Composition
temporarily splits legacy adaptation from goal warnings and the repository refuses legacy
revision writes when the stored plan is goal-directed. The persistent banner offers
warning/unavailable text and a keyboard recheck, without a safe/approved label. Unit tests prove
identical plan JSON, replay without a new evidence read, no `PlanAdapted` and unchanged legacy
behaviour; the mocked browser flow also includes a real wellness save. Verification on feature
commit `2717252`: full `check:prepush` green with lint/Svelte, 2173 unit tests and coverage, 43
agentic tests, build, 12 PWA tests, container build and a clean Trivy scan. No template constants
or workout metadata authored.

**Session 3 notes:** workouts now carry optional authored `surface`/`terrain`/`elevationM` metadata
and `scalableMinutes` variants (validated in `ReadWorkoutCatalog`: known values, positive finite
minutes; malformed rows fail the query). Library rows keep everything null — outdoor specificity
is never derived from indoor %FTP templates, names or tags. The new Coaching ACL
`infrastructure/acl/goal-workout-catalog-reader.ts` consumes the public Workouts query and
replaces the in-memory `MemoryGoalWorkoutCatalog` in composition. The planner reports a
`specificity-gap` rule when the goal asks for goal-specific training but no catalog workout with
authored metadata honestly covers every requested dimension (coverage reuses the ranking
comparisons — exact surface/terrain match, elevation within the specificity-score band — so no
new thresholds); rule documented in `docs/coach-evidence.md` and `GOAL_RULE_IDS`. Sport matching
now normalizes legacy spellings (`Ride`/`Run`) via `sportId`, like the legacy season planner —
otherwise builtins would never match against a `ride` goal. Owner decisions: plumbing only (no
template metadata authored yet) and scalable variants under the same stable ID. Verification:
`npm run check:prepush` (lint, 2154 unit tests with coverage gate, agentic, build, 12 PWA e2e,
container). Note: main itself was under the coaching coverage floor (95.58% < 96%) after session
2; this branch restores it to 96.44% by testing previously untested planner paths (scalable
variants, ranking tie-breaks, calendar gap).

**Session 2 notes:** `GenerateGoalPlan` and `PreviewGoalPlan` now run the planner through an
optional `runPlan` runner; composition binds `goalPlanInWorker` (new
`infrastructure/goal-plan-in-worker.ts` + `workers/goal-planner.worker.ts`, worker-rpc
Request/Response). Without `Worker` (tests) the planner runs synchronously; on a worker failure
the adapter falls back to the same deterministic planner with audit rule
`goal-planner-worker-fallback` (row added to `docs/coach-evidence.md`). The planner is
dynamically imported in both paths so the main thread does not parse it while the worker
generates; the build emits the worker as its own bundle. Determinism is tested via the real
worker module code (worker result == synchronous result). Verification: `npm run check` (lint,
2132 unit tests, agentic boundaries + evidence, static build).

**Session 1 notes:** the branch built on `vibe/goal-based-coaching-ui` (`755f15c`), not on plain
main — main only had the phase-0 stub UI; the 4.3 dispatcher (`createGoal`/`previewGoal` props) was
on the UI branch. Once 4.3 was merged, the branch merged cleanly on top. In addition, (after
owner approval) the save shape was fixed: `GenerateGoalPlan` now stores the prescribed sessions in
`plan.weeks` via the new `goal-plan-record.ts` builder, typed against `Plan`/`PlanGeneratedAuditEntry`
(no more `as never`). `Plan` has optional goal fields (`planningMode`, `dateFrame`, `timeZone`,
`goalRequirements`, `goalDays`, `goalAssessment`); absent = legacy. Template matching lives in
`goal-templates.ts` (sport + intent; unknown → `goal-template-unavailable`). Verification: lint,
2123 unit tests, agentic evidence tests, and a one-off browser session that proved the flow (mode
choice → real GoalForm → preview with real 56-day history → save with `planningMode:
'goal-directed'` in IndexedDB). The 3 failing e2e tests in `coaching.spec.ts` (ride-recording
flows) failed identically on the base commit — existing problem, not caused by this change.

### Open corrections after sessions 1–3 (mandatory for the remaining sessions)

- ~~The workout catalog is the empty `MemoryGoalWorkoutCatalog`~~ — resolved in session 3:
  composition now uses the real `goalWorkoutCatalogReader` ACL.
- `demonstratedFromHistory` still picks the first sorted sport/method entry, not necessarily the
  goal sport. Session 5 must filter Assess/Preview/Generate/Replan on the goal sport and a
  compatible load method; missing data stays null and another sport may never serve as evidence.
- `GenerateGoalPlan` does not emit `PlanGenerated` yet and automatic flows do not yet dispatch on
  plan mode. Session 4 added a temporary guard so legacy mutation skips goal plans; session 5
  replaces it with full mode dispatch and emits `PlanGenerated` only after the atomic save.
- ~~Goal plans do not run in a worker~~ — resolved in session 2 (`43857ca`).
- `GoalForm.svelte` defaults `surface` and `terrain` to `road`/`rolling`. For the question-driven
  flow, optional specificity questions must default to `null`/"Any" and only get a value after an
  explicit athlete choice; otherwise a fabricated specificity requirement and a misleading gap
  arise.
- The planner can select an unlabelled workout while also reporting a `specificity-gap`. Session
  5 must separate general and goal-specific roles: existing indoor workouts remain usable for
  general training, but null metadata never counts as an honest match for a specifically
  requested surface/terrain/elevation.
- The question-driven coach remains a front-end on existing planners and catalog data, not a new
  template-authoring project. General questions use the existing legacy planner or an
  owner-approved goal template; otherwise `goal-template-unavailable` follows. No runtime web
  searches and no LLM-generated workouts, metadata or constants. See
  `proposals/question-driven-coach/README.md` for the research and open product choices.

### On main

Domain model, ports + fakes, UTC/local calendar (DST-safe), Analysis 56-day goal-history query +
Coaching ACL, goal assessment, trajectory, goal slots, session prescription, season planner, use
cases (AssessGoal, PreviewGoalPlan, GenerateGoalPlan), PlanModeSelect, GoalForm,
GoalAssessmentView, guardrail-evaluators, composition seam, planning worker and the real
goal-catalog ACL. The verification baseline is at the top of this section; the session notes keep
their historical verification results.

### Session 5 — Goal replanning and AI contract (phase 6, part 2) — next

**Goal:** goal plans replan after new activities; AI can create and manage plans through an
explicit `planningMode`. This session also resolves the open history, event and specificity
corrections from sessions 1–3 before the question-driven flow is rolled out.

**Branch:** `vibe/goal-coaching-replan-ai` (from `main`)

**What:**
1. Create the `ReplanGoalFutureWeeks` use case: after an activity, refresh the 56-day history,
   recompute demonstrated capacity and gaps, and recalculate future goal weeks. Preserve
   historical, completed, missed and withheld sessions. Warning evaluation never blocks the
   replan.
2. Register the replan in the existing `CoachingAutomation` queue.
3. AI contract (GB 6.3): add `planningMode` to `create_plan`. Never infer it from the goal name.
   Validate goal requirements and weekdays without minutes in goal-directed mode. Dispatch
   generation, preview, replanning and warnings on the saved plan mode.
4. `revise_plan` stays on stable catalog workout IDs and existing audit rules.
5. Filter `demonstratedFromHistory` in Assess/Preview/Generate/Replan on the goal sport and a
   compatible load method. Another sport or method never yields demonstrated capacity; missing
   values stay null.
6. Emit `PlanGenerated` after the atomic plan+audit save and dispatch generation, preview,
   replanning, warnings and automation on the saved mode. This replaces session 4's temporary
   guard; legacy automation stays on its existing path.
7. Make the question-driven intake honest and template-free: optional surface/terrain questions
   default to `null`/"Any"; general questions use the legacy planner or an owner-approved goal
   template. Existing workouts remain candidates for general roles; null metadata never fulfils a
   specific surface/terrain/elevation role. Pass existing catalog fields such as
   emphasis/loadMethod through the port and ACL when the ranking needs them — without authoring
   new template values.
8. Optional free-text AI intake uses structured output for the same typed input, with local
   validation and explicit disclosure. No runtime web searches and no LLM-generated workout
   steps, IDs, metadata or constants.

**Files:**
- `src/lib/contexts/coaching/application/use-cases/ReplanGoalFutureWeeks.ts` (new)
- `src/lib/contexts/coaching/application/use-cases/GoalPlan.ts` and `CoachingAutomation.ts`
- `src/lib/contexts/coaching/domain/services/goal-assessment.ts` and `goal-season-planner.ts`
- `src/lib/contexts/coaching/domain/goal-ports.ts` and the goal-catalog ACL
- `src/lib/contexts/coaching/ui/GoalForm.svelte`
- `src/lib/composition.ts` and `src/lib/composition/goal-coaching.ts`
- `src/lib/contexts/ai-chat/` (command contract change)

**Acceptance:**
- Replan after an activity refreshes history and recalculates the future
- Historical sessions are preserved
- AI `create_plan` requires an explicit `planningMode`
- AI dispatches on the saved plan mode
- Legacy automation path unchanged
- Mixed history uses only the goal sport/compatible method; `PlanGenerated` follows only after
  the atomic save
- Optional specificity questions default to null/"Any"; general workouts remain usable and null
  metadata is never counted as a specific match
- Question-driven unit/integration tests prove that no template authoring, runtime web searches
  or LLM-generated workouts/metadata/constants are needed

**Verification:**
```sh
npm run lint
CTX=coaching npx vitest run src/lib/contexts/coaching
npm run test:agentic
```

**Prompt for a new session:**
> Add goal replanning, correctness fixes and AI mode dispatch. Create
> `ReplanGoalFutureWeeks`: after an activity, refresh the 56-day history,
> recompute demonstrated capacity and gaps, and recalculate future goal weeks while
> preserving historical, completed, missed and withheld sessions. Register it in
> `CoachingAutomation`. Filter demonstrated history by goal sport and compatible load
> method in every goal use case. Emit `PlanGenerated` only after the atomic save and dispatch
> generation/preview/replanning/warnings/automation by saved plan mode, replacing session
> 4's temporary guard. Add required explicit `planningMode` to AI `create_plan`; never infer
> it from the goal name. Default optional specificity questions to null/Any, keep existing
> workouts eligible for general roles, and never count null metadata as a specific match.
> Pass existing catalog fields needed for ranking through the public port/ACL without
> authoring template values. Optional free-text AI intake uses validated structured output
> only; no runtime web search or LLM-generated workouts, metadata or constants. Legacy
> automation and AI paths stay unchanged.

### Session 6 — Persistence, E2E and rollout (phase 7)

**Goal:** goal fields survive backup/restore; E2E covers the flow; staged rollout with legacy as
the default.

**Branch:** `vibe/goal-coaching-persistence` (from `main`)

**What:**
1. Round-trip all optional goal fields (`planningMode`, `dateFrame`, `timeZone`,
   `goalRequirements`, `goalAssessment`) through backup/restore. Old backups remain readable.
   Optional JSON fields need no IndexedDB version bump (current version: 29). If a new
   store/index is needed: coordinated append-only migration at version 30.
2. Create `e2e/goal-coaching.spec.ts`: mode choice, question-driven input with null/"Any"
   specificity defaults, weekdays-only input, preview, save, reload, warnings and
   activity-driven replanning. Use the real existing catalog without template authoring and
   include mixed-sport history plus an honest specificity gap.
3. Verify offline PWA behaviour.
4. Update `CONTEXT.md`, ubiquitous language and evidence docs.
5. Staged rollout: legacy remains the default, goal-based is opt-in. Old plans open in legacy
   mode. Mode switching creates a replacement plan with `replaces`.

**Files:**
- `src/lib/contexts/persistence/` (backup/restore changes)
- `e2e/goal-coaching.spec.ts` (new)
- `src/lib/contexts/coaching/CONTEXT.md` (change)
- `docs/ubiquitous-language.md` (change)

**Acceptance:**
- Backup/restore round-trip preserves mode, timezone and goal data
- Old backups remain readable
- E2E flow passes (HTTPS dev), including question-driven planning with existing workouts
  without template authoring and without null metadata counting as specificity
- Offline PWA works with the existing catalog
- `npm run check:prepush` passes

**Verification:**
```sh
npm run lint
npm run build
npm run test:e2e:pwa   # requires fresh build
npm run check:prepush
```

**Prompt for a new session:**
> Implement persistence and E2E for goal-based coaching. Round-trip all
> optional goal plan fields (`planningMode`, `dateFrame`, `timeZone`,
> `goalRequirements`, `goalAssessment`) through backup/restore; old
> backups must remain readable. Optional JSON fields need no IndexedDB
> version bump (current version 29); if a new store/index is required,
> use a coordinated append-only migration at version 30. Create
> `e2e/goal-coaching.spec.ts` covering: mode choice, question-driven input with null/Any
> specificity defaults, weekdays-only input, preview, save, reload, warnings, and
> activity-driven replanning. Use the real existing catalog without template authoring,
> include mixed-sport history, and prove null metadata never counts as specificity. Verify
> offline PWA behaviour with the existing catalog. Update `CONTEXT.md` and ubiquitous
> language docs. Legacy remains the rollout default. Run `npm run check:prepush` before
> committing.

## Next implementation gate

Session 5 is next; branch from the current integrated `main` that contains warning-only goal
guardrails. Before starting it:

1. Sessions 3 and 4 are present locally but still need pushing before final rollout.
2. Replace the temporary legacy/goal automation split with full saved-mode dispatch, including
   goal replanning and `PlanGenerated`; keep warning evaluation read-only throughout.
3. Resolve the recorded goal-sport history, null-default question intake and general-versus-
   specific matching corrections without changing legacy behaviour.
4. Track the question-driven product choices in `proposals/question-driven-coach/README.md`;
   do not invent new goal-template constants or workout metadata.

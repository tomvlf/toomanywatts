# Question-driven coach using the existing workout catalog

Status: **research proposal**. Internet research was performed on 2026-12-22. No production
code was changed and no test suite was run for this investigation.

Related contexts: `workouts`, `coaching`, and optionally `ai-chat`. Routing with
`npm run route -- "question-driven coach using existing workout catalog"` selected the
workouts and coaching contexts.

## 1. Goal and recommendation

The athlete should be able to answer a few simple questions and receive a useful training
plan made from workouts already in the app. The athlete should not have to author workout
templates, outdoor metadata, or duration variants.

**Recommendation:** build a typed questionnaire in front of the existing deterministic
planner. Treat the answers as requirements, filter the existing catalog with hard rules,
rank the remaining whole workouts deterministically, and show a preview before anything is
saved. An LLM is optional for interpreting free text or explaining the result; it is not the
plan generator.

“Best suited” must mean **best match under the stated constraints and current evidence**, not
a proven physiological optimum. The app should show why a plan was selected, its confidence,
and any gap that the catalog cannot honestly fill.

The current source tree contains 4,063 ride `.zwo` files and 10 running SWF JSON files. Their
existing stable IDs, sport, duration, calibrated intensity/load, and emphasis are enough for
general conditioning plans. No `surface`, `terrain`, `elevationM`, or `scalableMinutes`
authoring is required for that first version.

## 2. What the internet research supports

| Source | Useful finding | Consequence for this app |
| --- | --- | --- |
| Uta, *Knowledge-based recommender systems: overview and research directions* (2024), [DOI](https://doi.org/10.3389/fdata.2024.1304439), [full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC10925703/) | Knowledge-based recommenders elicit and revise user preferences through dialogs, then use constraints or attribute similarity. The review covers conversational, constraint-based, case-based, and critiquing approaches. | This is the best-fit pattern: answers become explicit requirements; the existing catalog is the item table; the athlete can critique a preview (“easier”, “longer”, “no intervals”) and regenerate it. |
| Kumyaito, *Planning a sports training program using Adaptive Particle Swarm Optimization with emphasis on physiological constraints* (2018), [DOI](https://doi.org/10.1186/s13104-017-3120-9), [full text](https://pmc.ncbi.nlm.nih.gov/articles/PMC5759209/) | The paper formulates cycling planning as constrained optimization using monotony, chronic-load ramp rate, and daily training impulse. Its simulation compared favorably with a benchmark, but the authors explicitly call for further human testing and note that model parameters need athlete-specific adjustment. | Constrained planning is relevant, but the paper is not evidence that an automatic optimizer is safe or optimal for this app’s users. Do not adopt PSO or a “digital twin” as a shortcut. |
| [Mistral function-calling documentation](https://docs.mistral.ai/capabilities/function_calling) | Tools are described with JSON Schema; the model requests a call, the developer executes the corresponding function, and the model answers from the tool result. | If free-text intake is added, the model may propose a typed intent or a read-only lookup. Application code executes and validates the operation. |
| [Mistral custom structured outputs](https://docs.mistral.ai/capabilities/structured_output/custom) | Pydantic, Zod, or JSON Schema can constrain the model’s response to a specific JSON structure. | Structured output can reduce parsing drift, but it does not make an answer true or authorized. Validate again locally; unknown values remain null. |
| [Official PAR-Q+ site](https://eparmedx.com/par-q/) | PAR-Q+ is a pre-participation screening questionnaire that indicates whether further advice is needed before becoming more physically active or doing a fitness appraisal. | Use the official flow or link after checking its terms; do not invent a medical questionnaire or interpret answers as clearance. A positive or uncertain screen must not silently enable hard automatic prescriptions. |
| [OWASP LLM03:2026 — Excessive Agency](https://genai.owasp.org/llm2026/llm032026-excessive-agency/) | Mitigations include minimizing tools, permissions, and autonomy; requiring user approval for high-impact actions; complete mediation in application logic; monitoring; and rate limiting. | Keep the LLM away from direct storage and catalog mutation. Use the existing bound command ports, user confirmation, atomic revisions, and audit entries. |
| [AI Endurance cycling-coach page](https://aiendurance.com/en/ai-cycling-coach) | A commercial example asks for goal, date, and available hours, then describes an optimizer, adaptation, and user confirmation for changes. | Useful as a product-pattern reference only. Its vendor claims are not independent validation and should not be copied as evidence for this coach. |

The research therefore supports **constraint-based recommendation with human review**, not
“ask an LLM to invent the perfect plan.”

## 3. Proposed flow

```text
simple answers
    → typed PlanningIntent (unknown = null)
    → local history + existing workout catalog
    → hard safety/catalog filters
    → deterministic ranking using existing planner policy
    → PreviewPlan with reasons, confidence, gaps, and alternatives
    → athlete confirms or critiques
    → GeneratePlan (stable workout IDs only)
    → existing evidence refresh, guardrails, and future-week replanning
```

The core flow works offline and makes no internet request. Internet research informs the
design; it is not a runtime dependency. Any future import of public workouts would be a
separate, explicit, licensed feature.

## 4. Minimum questionnaire

Prefill answers from local data wherever possible; do not ask the athlete to re-enter what
the app already knows.

1. **What do you want to work on?** General fitness, endurance, threshold/FTP, VO2max,
   event completion, event performance, or recovery. Include “not sure”.
2. **Is there a target event, and when?** Use the existing goal date and A/B/C priority
   concepts. No event is a valid answer.
3. **Which days and maximum minutes are available?** Reuse `SuggestAvailability` as a
   prefill and the existing per-day sport/minutes controls.
4. **Where will the training happen?** Indoor, outdoor, or both. This is a constraint on
   honest labeling, not permission to infer terrain from an indoor workout.
5. **What current evidence should be used?** Read history and calibration locally. Ask only
   about missing information, and always allow “I don’t know”. Missing evidence follows the
   existing conservative easy-plan behavior.
6. **Any preferences or exclusions?** For example: prefer endurance, avoid VO2max, avoid
   fitness tests, prefer shorter sessions, or keep all sessions easy. These become explicit
   filters or deterministic preferences, not hidden LLM judgment.

Health screening is separate from preference questions. Before hard automatic planning, use
the official PAR-Q+ flow or link after a license/terms review. The app must not diagnose,
clear an athlete, or turn a screening answer into a fabricated training threshold.

## 5. Use the existing workouts without authoring templates

### Existing catalog facts that are sufficient

| Catalog fact | How the question-driven coach uses it |
| --- | --- |
| Stable workout ID | The plan references the existing workout; no inline copy or generated workout is stored. |
| Sport | Hard filter against the requested day/sport. |
| Duration in minutes | Whole-workout fit against available time and the existing approved duration policy. |
| Explicit/calibrated intensity and emphasis | Phase fit, user exclusions, hard/easy evidence rules, and variation. |
| Estimated TSS, IF, and load method | Existing load budgets and compatibility checks; unknown stays null. |
| Source and calibration state | Explain whether a row is local or calibrated and why confidence is limited. |

### Hard filters

- Match sport and load method; never borrow one sport’s calibration for another.
- Select only whole existing workouts. Never cut, stretch, or invent a variant to fit.
- Apply the existing evidence, phase, hard-session spacing, weekly load, ramp, and session
  spike rules. Missing or stale evidence must not enable hard work.
- Exclude fitness tests from automatic selection, as the current planner does.
- Apply explicit athlete exclusions such as “no VO2max” or “easy only”.
- Leave `surface`, `terrain`, and `elevationM` null when they are not authored. Null must not
  be treated as a match for an outdoor-specific requirement.

For a general fitness or indoor-conditioning goal, the existing indoor catalog can be used
without outdoor metadata. For an outdoor event-specific goal, the app may offer general
conditioning only with a visible explanation, and must report the unresolved specificity gap
rather than claiming the catalog prepares the athlete for that route.

### Deterministic ranking and feedback

Start with the planner’s existing lexicographic policy; add no new numeric weights in the
first implementation. Athlete preferences should initially be hard filters or explicit
ordering criteria, followed by the existing stable-ID tie-break.

Show a small set of alternatives when more than one honest workout fits, with a short reason
for each. Let the athlete critique the preview (“easier”, “longer”, “more endurance”, “no
intervals”), update the typed intent, and preview again. If no honest workout fits, leave the
slot empty and explain why; do not manufacture a near-match.

## 6. Optional LLM boundary

The typed form and deterministic planner are the primary implementation and work without an
LLM.

If free-text intake is later added:

- Use Mistral custom structured output or function calling to produce the same typed
  `PlanningIntent`; do not create a second planning representation.
- Validate types, ranges, IDs, and allowed values in application code. Schema compliance is
  not evidence of correctness.
- Convert missing or ambiguous answers to null and ask a clarification question.
- Never let the model create workout steps, stable IDs, surface/terrain/elevation values,
  scalable durations, FTP values, or coaching constants.
- Send only explicitly selected information with the required disclosure. Never send history
  by default.
- Any plan write goes through the existing bound command port, user confirmation, atomic
  revision, and audit entry. No AI request is made during a ride.

## 7. Implementation phases

| Phase | Scope | Approval/evidence needed |
| --- | --- | --- |
| 0. Decisions | Freeze the question set, supported goal labels, outdoor-gap behavior, and health-screening flow. | Owner approval. Record every new numeric heuristic, owner, rationale, and evidence label in `docs/coach-evidence.md` before implementation. |
| 1. Typed intake and preview | Map answers to existing `PreviewPlan`/`GeneratePlan` inputs; reuse the current catalog and planner unchanged where possible. | No new coaching constants. Test deterministic output, null handling, offline behavior, and stable catalog IDs. |
| 2. Preferences and alternatives | Add explicit filters, deterministic preference ordering, preview critiques, and honest empty-slot/gap explanations. | Owner approval for any new score, weight, tolerance, or goal-to-phase mapping; add the corresponding evidence row first. |
| 3. Optional structured LLM intake | Add Mistral structured output for free-text answers and optional read-only explanations. | Privacy disclosure, schema validation, offline/ride refusal, tool limits, and audit tests. |
| 4. Adaptation | Connect confirmed plans to the existing evidence refresh, guardrails, and `ReplanFutureWeeks`. | Preserve missed-work, taper, revision, and audit invariants; add impacted unit and mocked browser tests. |

## 8. Acceptance criteria

- The athlete can obtain a preview without authoring or editing any workout template.
- Every prescribed session resolves to an existing catalog ID; no workout steps are generated.
- Existing indoor workouts remain usable for general/indoor goals while their specificity
  stays null.
- No outdoor route, surface, terrain, or elevation claim is inferred from names, tags, or
  %FTP steps.
- Missing history or calibration produces the existing conservative behavior, never a hard
  plan based on fabricated evidence.
- Identical typed inputs and catalog/history snapshots produce identical previews.
- The athlete sees reasons, confidence, alternatives, and unfilled gaps before confirming.
- The core flow works offline; any LLM call is explicit, disclosed, and impossible during a
  ride.
- No new rule or numeric constant lands without owner approval and a matching
  `docs/coach-evidence.md` entry.

## 9. Owner decisions still open

1. Which goal labels should map to the existing periodization and emphasis policies?
2. Should outdoor event goals allow clearly labeled general conditioning, or block the plan
   until honest specific workouts exist?
3. Should PAR-Q+ be linked out to or embedded after its terms are reviewed?
4. Should free-text LLM intake be included at all, or should the first version be form-only?
5. Are any preference weights desired? The recommendation is to start with filters and the
   existing lexicographic planner order instead.

## 10. Repository references

- `src/lib/contexts/workouts/CONTEXT.md` — current catalog, calibration, offline library, and
  no-inference rules.
- `src/lib/contexts/coaching/CONTEXT.md` — deterministic planning, history evidence,
  guardrails, preview, revision, and audit behavior.
- `docs/coach-evidence.md` — required owner/rationale/evidence record for coaching rules and
  constants.
- `plans/pending/goal-based-coaching.md` — GB 0.1 and GB 5.1 constraints relevant to goal
  templates and workout specificity.

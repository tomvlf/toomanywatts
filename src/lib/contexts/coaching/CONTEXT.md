# coaching

The planner prescribes from the Workouts catalog (local workouts plus the calibrated library),
read through the coaching ACL. A prescribed session is a stable workout ID plus planned TSS.

## Glossary, subdomains, aggregates and invariants

Plan: a deterministic, dated training schedule referencing workouts by stable ID.
One goal event, a starting phase, seven-day microcycles (the last may be shorter),
whole-workout sessions, evidence, confidence and applied rules form the aggregate.
No workout steps or foreign aggregates are stored in a plan.

| Term              | Meaning                                                                                                                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plan              | Versioned schedule for a named goal event and date.                                                                                                                                                                                              |
| Imported plan     | A plan saved by ImportPlan from Intervals.icu markers: original plan and session IDs kept, every session `planned`, weeks re-derived as 7-day microcycles whose targets equal the scheduled sums, evidence missing, confidence low.              |
| Phase             | Base, build, peak, taper or recovery training purpose.                                                                                                                                                                                           |
| Microcycle        | Up to seven calendar days of planned sessions and a volume/load budget.                                                                                                                                                                          |
| TSS               | Training Stress Score: sport- and method-specific load, not a readiness measurement. Unknown values remain null; never combine incompatible load systems.                                                                                        |
| Ramp rate         | Maximum projected increase above the prior four-week envelope, applied to target and scheduled minutes and known TSS. Not proof of safe progression.                                                                                             |
| Guardrail         | An explained software limit, not a validated injury prediction.                                                                                                                                                                                  |
| Goal warning      | Non-mutating goal-plan guardrail result; never a safety approval.                                                                                                                                                                                |
| Applied rule      | Stable rule ID plus the human-readable reason it fired.                                                                                                                                                                                          |
| Audit entry       | Reasoning saved atomically with a generated plan, including week/session rules. AI-authored revisions also record source, model, tool call id and any guardrail rule ids the change overrides.                                                   |
| Evidence refresh  | A new plan revision whose only change is the saved evidence, reread from Analysis's planning history. Sessions and targets are unchanged.                                                                                                        |
| Confidence        | Low with missing, limited or stale evidence; medium with supported recent evidence and sport-specific calibration. Never certainty.                                                                                                              |
| Availability      | One sport and maximum minutes by weekday, with Sunday = 0. Absent sport defaults to ride. At most one day may be marked `longest`: the day the athlete says can be the longest, which the planner gives the week's longest session when it fits. |
| Workout reference | Stable foreign workout ID plus duration/intensity/load metadata supplied through a port. Never an inline workout copy.                                                                                                                           |

## Use-case reference

The implemented use cases and queries are specified in [REFERENCE.md](./REFERENCE.md):
GeneratePlan (with the AI advisor's bound `RevisePlan` write), PreviewRevision, UndoRevision, ChangePlanByHand,
SuggestAvailability,
PreviewPlan, GetTodaysSession, RefreshPlanEvidence, ReplanFutureWeeks, GetPlanCalendar,
ReadActivityWeek (the week and planned session of one activity),
the coach road and road report queries, GetCoachOverview, ResetCoachingPlan,
ReviewSession, MatchActivitiesToPlan, UnlinkSessionMatch, RemoveDeletedActivity, InferMissedSessions,
AdaptAfterMissedSessions, EvaluateGoalWarnings, EstimateRoute (a road of your own as goal) and EstimateCapacity,
ImportPlan and readPlanForSync (the Intervals.icu plan import and its push projection), plus the
deferred-integration notes.
Read the section for the use case you are changing; do not read the whole file.

Every rule id and method number has a sourced row in `docs/coach-evidence.md` (labels:
published, rule of thumb, product choice, record); `tests/agentic/coach-evidence.test.ts`
fails when a rule or number has no row, so add the row with the rule. Grep that file for
the rule id instead of reading it whole.

## Do not

Never bypass [the platform constraints](../../../../AGENTS.md). No servers, app-state volumes, telemetry, training data in SW caches or keys in backups. Only chosen uploads or capped explicit attachments + selected conversation via origin-bound BYOK; visible disclosure, stream sanitized replies, unavailable offline. AI writes only through bound, audited command ports; no AI request during a ride; Coach deterministic, not medical. No eval or inline scripts. Require typed confirmation for restore/erase and permission for BLE, Serial and GPS. HTTPS Chromium only, no iOS; report unsupported platforms and failures. Null readings show `--`, never fake success.

Never exceed 50 ms ride tasks. Lazy modules/data, workers for compute, streamed imports, capped Canvas 2D, GPS ~1 Hz (high accuracy only navigating or recording outside), opt-in wake lock, batch writes and throttle UI. Preserve AA contrast, keyboard focus, reduced motion and >=16 px targets.

## Test

`CTX=coaching npm run test:unit:ctx`, `npm run test:agentic`, `npm run lint`.

`e2e/coaching.spec.ts` also follows one persisted flow: a local soreness check-in
replaces an unsupported hard recommendation with a catalog easy workout, the
athlete records it, and `SessionSaved` automatically reviews completion and runs
adaptation. After reload, the history links the automatic check to its saved
session review, retains the wellness reason, and explains when no further
schedule reduction was needed. Missing sensor load remains `--`; an unrecorded
past session is never silently marked missed. A second persisted flow seeds real
saved rides and proves a generated plan starts from their measured weekly volume
with a known TSS budget and build-phase hard sessions, while the same form
without history still states that recent volume is unknown.

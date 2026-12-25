# Coach evidence

Every rule the coach applies and every number it uses, with where it comes from. The coach is
deterministic and auditable (AGENTS.md rule 8). This file is the audit's bibliography.
`tests/agentic/coach-evidence.test.ts` fails when a rule id or a method constant in the code has
no row here, or when a row names something the code no longer has.

Each row carries one label:

- **published**: the rule, or the measure it rests on, comes from a peer-reviewed study or
  consensus statement listed under [References](#references). Where only the measure is
  published and the threshold is not, the row says so.
- **rule of thumb**: a coaching convention from a book or an established practitioner, or a
  threshold adopted from another open-source coach (Domestique). Widely used, not validated.
- **product choice**: a number or behaviour this app chose. It is cautious by design, but no
  source backs the exact value.
- **record**: an audit entry that records what happened. It makes no training claim.

Rules can say "unavailable": missing data never counts as zero, rest or a pass (AGENTS.md rule 4).

## Coach rules

### Plan generation (`season-planner.ts`, `season-input.ts`, `season-progress.ts`, `taper-target.ts`, `workout-choice.ts`, `capacity.ts`, `PreviewPlan`, `ReplanFutureWeeks`, `EstimateCapacity`)

| Rule                         | What it does                                                                                                                                                | Basis                                                                                                                                   | Label          |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `periodization`              | Lays the phases out from one of five templates (linear, block, reverse-linear, polarized, pyramidal)                                                        | Linear and block periodization [Issurin 2010]; intensity distributions [Seiler 2010]. Reverse-linear and the method-to-distribution mapping are coaching conventions; phase lengths are ours | rule of thumb  |
| `volume-cap`                 | Caps weekly minutes at the smallest of the calendar, the goal tier and the history ceiling                                                                  | Never plan more than the days allow or the history supports                                                                             | product choice |
| `ramp-rate`                  | Volume and known TSS grow at most 5% (2.5% with limited evidence) over the prior four-week envelope; adaptation never adds load                             | No weekly increase is universally safe; week-to-week change was not associated with injury in [Frandsen 2025]. The percentages are ours | product choice |
| `scheduled-ramp-cap`         | The whole workouts picked must also stay inside that envelope, with one smallest-workout step of catch-up per week so coarse catalog steps cannot deadlock growth (the target envelope still bounds every week) | Same as `ramp-rate`; the catch-up step is ours | product choice |
| `session-spike-cap`          | A session is at most 110% of the longest session of that sport in the 30 days before its own date (60 minutes without history, 10-minute floor for known short sessions). The reference counts measured sessions and planned sessions of prior weeks — the plan's own progression vehicle, named as such in the audit text — never missed or withheld work; staleness is judged per slot on both sides | Single runs more than 10% longer than the 30-day longest raised overuse injury risk [Frandsen 2025]. Applied to rides by analogy; minutes stand in for distance | published |
| `hard-spacing`               | At least two calendar days between hard sessions, at most two a week (one in taper), none in the last two days before the goal                                                                         | Successful endurance athletes do about 80% of sessions at low intensity [Seiler 2010]. The two-day gap, the weekly ceiling and the two easy days before the goal are ours      | rule of thumb  |
| `polarization-cap`           | When the plan declares polarization targets, hard minutes in a non-taper week are capped at the z4+ share of that week's target minutes, so generation steers toward the targets instead of relying on the guardrail to correct afterwards. Hard minutes overstate above-threshold time (warm-up and recoveries count), so the cap is conservative; taper keeps its own one-hard-session limit | Intensity distribution [Seiler 2010]; the minutes-based cap is ours | rule of thumb  |
| `recovery-week`              | Every fourth week drops to 70% of the envelope, except right before taper                                                                                   | The common 3:1 loading pattern; no study fixes 70%                                                                                      | rule of thumb  |
| `taper-integrity`            | Taper (14, 7 or 3 days for A, B, C goals, capped at a quarter of the horizon) reduces geometrically toward 40-59% of the last normal week, individualized from each sport's acute:chronic load ratio (the PMC fatigue/fitness pair); the most fatigued sport with a fresh, usable ratio sets the target, and with none the fixed 55% applies. Adaptation never adds or moves taper work | A 2-week taper with a 41-60% volume cut and kept intensity worked best [Bosquet 2007]; the PMC measure [Calvert 1976; Allen 2019]. The mapping from ratio to a target inside the band, the 7- and 3-day tapers, the horizon cap and the 55% default are ours | published |
| `taper-maintained`           | Once the taper has begun, a replan keeps a taper week at or below its saved minutes; before that the taper follows the last normal week                     | Same as `taper-integrity`                                                                                                               | published      |
| `short-lead-time`            | Under 21 days to the goal, hard build work is not squeezed in                                                                                               | Cautious default                                                                                                                        | product choice |
| `missing-evidence`           | Without calibration or recent history: easy sessions only, low confidence, first week at most 90 minutes                                                    | Missing data does not prove fitness or rest                                                                                             | product choice |
| `restart-after-break`        | A replan never starts a sport below 90 min a week, or below the plan's own first week when that was less, and never below 30. Without any activity in four weeks it starts at 90. The rule is named when a sport has under 30 measured minutes a week | A ramp from zero never grows; per-sport floors prevent one sport's break from masking another's active training                         | product choice |
| `estimated-threshold`        | A reviewed pace estimate caps confidence at medium                                                                                                          | An estimate is not a lab test                                                                                                           | product choice |
| `volume-feasibility`         | Says when available time is under the chosen tier's minimum (240, 420 or 660 minutes)                                                                       | Tier bounds are ours                                                                                                                    | product choice |
| `catalog-emphasis`           | Prefers the phase's workout emphasis (base endurance, build sweet spot/threshold, peak VO2max/threshold, easy in recovery and taper)                        | Common base, build, peak practice; the emphasis lists are ours                                                                          | rule of thumb  |
| `catalog-selection`          | Records the filter, the candidate count and the chosen workout                                                                                              | Deterministic ranking: fit, emphasis, no repeat of the last hard emphasis, least used, id                                               | record         |
| `whole-workout-fit`          | Picks a catalog workout unchanged that fits the day and the budget                                                                                          | Workouts are never cut or invented                                                                                                      | product choice |
| `no-fitting-workout`         | Leaves a day empty when no whole workout fits                                                                                                               | Same as `whole-workout-fit`                                                                                                             | product choice |
| `phase-session`              | Records the phase and intensity of each session                                                                                                             | Explanation only                                                                                                                        | record         |
| `not-medical-advice`         | States the plan is training support, not medical advice                                                                                                     | AGENTS.md rule 8                                                                                                                        | record         |
| `replaces-plan`              | Records which plan a changed goal or set of days replaced                                                                                                   | Explanation only                                                                                                                        | record         |
| `replan-start`               | Recalculates weeks after today, inside the same limits, from a level per sport between the measured 28-day average and the last finished normal week: the share of the minutes asked in those 28 days that was done decides how far it rises. The average is the floor, so training more than asked raises it | Same limits as above; missed work is not made up                                                                                        | product choice |
| `legacy-weekly-limit`        | An older plan without a stored weekly limit uses its highest weekly target                                                                                  | Backward compatibility                                                                                                                  | record         |
| `calendar-volume-fits`       | The requested volume fits the calendar                                                                                                                      | Arithmetic                                                                                                                              | record         |
| `calendar-volume-gap`        | The requested volume exceeds the time available                                                                                                             | Arithmetic                                                                                                                              | record         |
| `within-observed-volume`     | The requested volume is within recent weekly volume                                                                                                         | Arithmetic; does not establish readiness                                                                                                | record         |
| `recent-volume-gap`          | The requested volume exceeds recent weekly volume                                                                                                           | Arithmetic; calendar fit does not establish readiness                                                                                   | record         |
| `recent-volume-unavailable`  | Recent volume is unknown                                                                                                                                    | Missing data is not zero                                                                                                                | record         |
| `ftp-estimate`               | FTP from a test effort: 95% of a 20-minute mean, 90% of an 8-minute mean, 75% of the best minute of a ramp                                                  | The 20-minute factor [Allen 2019]; the 8-minute and ramp factors are common test conventions without a source here                      | rule of thumb  |
| `ftp-unavailable`            | No usable continuous effort, so no FTP                                                                                                                      | Missing data is not an estimate                                                                                                         | record         |
| `ramp-reference-unavailable` | A ramp preview needs a known FTP                                                                                                                            | Missing data is not an estimate                                                                                                         | record         |

### Today's session (`GetTodaysSession`)

| Rule                          | What it does                                                                         | Basis                                 | Label          |
| ----------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------- | -------------- |
| `planned-session`             | Shows today's planned session                                                        | Explanation only                      | record         |
| `no-session-planned`          | Nothing is planned today; no make-up work is added                                   | Missed work is not made up            | product choice |
| `reconciled-session`          | Today's session is already done, missed or withheld; no replacement                  | Same as `no-session-planned`          | product choice |
| `conservative-session`        | In a plan without an event, a hard session without recent sport evidence shows its planned easy session, or none | Missing data does not prove readiness | product choice |
| `conservative-rest`           | No safe planned session today; nothing unplanned is substituted                      | Same as `conservative-session`        | product choice |
| `missing-or-limited-evidence` | Low confidence; hard work is not recommended                                         | Same as `missing-evidence`            | product choice |
| `goal-hard-session-warning` | An event plan's hard session is offered with a warning while too few recent training weeks are recorded; it is never withheld | Goal guardrails are warning-only, as `goal-warning-only` | product choice |

### Guardrails (`adaptive.ts`, every check run)

The Domestique thresholds below are adopted from the open-source Domestique coach (commit and
licence in `src/lib/contexts/coaching/THIRD-PARTY.md`). Its documentation names the measures, but
none of the numbers comes from a validation study, so they are labelled rules of thumb. Nine rows
attribute a number to Domestique (eight thresholds plus the 15% reduction size); the monotony 2.0
cut-off is one of them, and the strain limit is ours.

Day frames: a plan for an event stores the athlete's local days, and its guardrail windows run
from local midnight, through clock changes. Other plans use UTC calendar labels, and their
guardrail windows, missed-session inference and replanning all compare in that frame. Wellness check-ins match "today" by the athlete's local
day when the evidence supplies one (a morning check-in east of UTC still gates that day's
session); HRV morning readings and activity-to-session matching use local days by design.

| Rule                                          | What it does                                                                                                                                                                 | Basis                                                                                                                                                                                              | Label          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `guardrail-yesterday-hard`                    | Yesterday's measured load above 1.5 × the larger of planned daily load and one seventh of the containing week's TSS target (of its scheduled load when the week has no target) keeps today easy       | Domestique threshold; the week-target/7 reference is ours                                                                                                                                           | rule of thumb  |
| `guardrail-yesterday-hard-unavailable`        | Needs complete coverage and comparable load                                                                                                                                  | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-high-zone-time`                    | 25 minutes or more above 105% of threshold in 48 hours keeps today easy. Metric per recording: its measured above-threshold spans, overlaps counted once, or its Z5-Z7 minutes when it has no spans | Domestique threshold; levels after [Allen 2019]. One metric with a fallback, not two independent checks                                                                       | rule of thumb  |
| `guardrail-high-zone-time-unavailable`        | Needs complete 48-hour coverage, and every recording in the window needs zone measurements (above-threshold spans or zone minutes) to clear; an unknown Z5-Z7 fallback total is unavailable, never a measured zero | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-polarization-breach`               | Zone mix 8 points above or 10 below the plan's own targets lowers up to the next two hard sessions, two in all however often it is checked. A plan without targets has no mix to compare, so the check is left out | Intensity distribution [Seiler 2010]; the margins are Domestique's                                                                                                                                 | rule of thumb  |
| `guardrail-polarization-unavailable`          | Needs coverage and zone totals for the seven days                                                                                                                            | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-weekly-load-spike`                 | Last plan week above 1.5 × its planned TSS cuts the next week by 15% and one hard session                                                                                    | Domestique threshold. Week-to-week change was not associated with running injury [Frandsen 2025]; ratios like ACWR lack support [Impellizzeri 2020]                                                | rule of thumb  |
| `guardrail-weekly-load-spike-unavailable`     | Needs coverage and positive planned load                                                                                                                                     | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-training-monotony`                 | Daily-load mean / SD above 2.0 over 14 days shares the 15% cut                                                                                                               | The monotony measure is [Foster 1998], who found individual thresholds; the fixed 2.0 cut-off is Domestique's                                                                                      | rule of thumb  |
| `guardrail-training-monotony-unavailable`     | Needs 14 complete days of positive load                                                                                                                                      | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-training-strain`                   | Weekly load × monotony above 1000 shares the 15% cut                                                                                                                         | The strain measure is [Foster 1998]; the 1000 limit is ours (`FOSTER_STRAIN_LIMIT`), calibrated for the 14-day window treated as two weeks. Foster gives no general threshold                      | product choice |
| `guardrail-weekly-load-reduction`             | Applies the 15% cut and one hard session fewer, once per plan week, however many of the load rules fire and however often they are checked; then enforces each sport's reduced ceiling by replacing or withholding further sessions until scheduled load fits | Domestique's reduction size; the per-sport ceiling loop is ours                                                                                                                                     | rule of thumb  |
| `guardrail-weekly-load-reduction-unavailable` | No upcoming week with planned sessions and a known TSS budget to cut; budget-less weeks are looked past                                                                       | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-soreness`                          | Soreness 6 or more (1-7) keeps today easy; the check-in matches today by local day when the evidence supplies one                                                            | Domestique threshold on the Hooper item [Hooper 1995b]                                                                                                                                              | rule of thumb  |
| `guardrail-soreness-unavailable`              | Needs today's soreness answer (local-day matched when supplied)                                                                                                              | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-hooper-load`                       | Sleep + fatigue + stress + soreness 18 or more keeps today easy; the check-in matches today by local day when the evidence supplies one                                      | The questionnaire [Hooper 1995b] and monitoring recommendations [Hooper 1995]; the 18 cut-off is Domestique's                                                                                                                                   | rule of thumb  |
| `guardrail-hooper-unavailable`                | Needs all four answers today (local-day matched when supplied)                                                                                                               | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-hrv-below-baseline`                | 7-day mean ln rMSSD more than 0.5 robust SD under the 60-day median replaces today's hard session with an easy one                                                           | 7-day rolling ln rMSSD against a personal baseline and its smallest worthwhile change [Plews 2013]; HRV-guided easy days [Kiviniemi 2007]. Uses median and MAD-based spread for outlier robustness; the 0.5 robust-SD trigger, the 60-day window and the reading counts are ours | published      |
| `guardrail-hrv-unavailable`                   | Needs 14 readings in 60 days, 3 in the last 7, one in the last 3                                                                                                             | Single mornings are too noisy [Plews 2012]; the counts are ours                                                                                                                                    | record         |
| `guardrail-high-session-rpe`                  | Mean session RPE 7 or more over three days keeps today easy                                                                                                                  | Session RPE [Foster 2001] on the CR-10 scale [Borg 1982]; the 7 cut-off is Domestique's                                                                                                            | rule of thumb  |
| `guardrail-session-rpe-unavailable`           | Needs a rating for every activity in the three days                                                                                                                          | Missing data is not a pass                                                                                                                                                                         | record         |
| `guardrail-hard-spacing`                      | Keeps two days between the hard sessions that remain                                                                                                                         | Same as `hard-spacing`                                                                                                                                                                             | rule of thumb  |
| `session-reconciliation`                      | Linked activities complete their sessions; misses need confirmation or declared coverage                                                                                     | An absent recording is not proof of a missed workout                                                                                                                                               | product choice |
| `missed-session-no-make-up`                   | A confirmed miss stays missed; its load is not moved                                                                                                                         | Missed work is not made up, as in `ramp-rate`                                                                                                                                                      | product choice |
| `coverage-inferred-miss`                      | Under declared coverage, a session with no activity of its sport on its day or grace day, once both have ended, counts as missed; the adaptation re-checks the grace period and the no-activity claim instead of trusting the caller | `MISS_GRACE_DAYS`; all day comparisons use the plan's UTC calendar                                                                                                                                | product choice |

### Session matching and review (`session-review.ts`, `MatchActivitiesToPlan`, `UnlinkSessionMatch`)

| Rule                        | What it does                                                                                       | Basis                                    | Label          |
| --------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------- |
| `planned-session-match`     | A ride started from the session is linked to it                                                    | The athlete's own link                   | record         |
| `date-sport-match`          | An imported activity closes the session of its local day and sport, closest to its planned minutes | Matching rule; unlinking undoes it       | product choice |
| `linked-session-completed`  | The linked activity completes the session                                                          | Completion is not proof the dose was met | record         |
| `matched-session-completed` | The matched activity completes the session                                                         | Same as `linked-session-completed`       | record         |
| `inferred-miss-completed`   | A late activity completes a session counted as missed                                              | Late imports win over the inference      | product choice |
| `duration-review`           | Planned against actual minutes                                                                     | Arithmetic                               | record         |
| `load-review`               | Planned against actual TSS when the methods agree                                                  | Arithmetic; different methods never mix  | record         |
| `session-short`             | Shorter than planned; no make-up minutes                                                           | Missed work is not made up               | product choice |
| `session-over`              | Longer than planned; recovery is kept                                                              | Same as `session-short`                  | product choice |
| `match-undone`              | The athlete said the activity was not that session; the pair is never matched again                | The athlete's word wins                  | record         |

### Audit triggers

| Rule                       | What it does                                                  | Basis            | Label  |
| -------------------------- | ------------------------------------------------------------- | ---------------- | ------ |
| `automatic-session-review` | The checks ran after a saved session review                   | Explanation only | record |
| `automatic-evidence-check` | The checks ran after new evidence (activities, check-in, HRV) | Explanation only | record |
| `evidence-refreshed`       | The plan's saved training history was reread                  | Explanation only | record |
| `plan-replanned`           | The weeks after today were recalculated                       | Explanation only | record |
| `ai-revision`              | The AI advisor substituted planned sessions through its bound command port; the audit entry names the model, the tool call and every coach rule the change goes past; later replans keep the changed session | AGENTS.md constraint 8; the deterministic coach still checks the result | record |
| `athlete-change`           | The athlete moved, swapped, skipped, put back, added or removed a workout on the calendar; the audit entry lists every change and every coach rule it goes past | The athlete decides; the coach names the rule and does not refuse | record |
| `athlete-move`             | The athlete moved this session; replans keep it on its new day and leave its old day empty | The athlete knows their week | record |
| `athlete-skip`             | The athlete skipped this session beforehand; it is saved as a confirmed miss, so its load is not made up | The athlete's word wins; missed work is not made up | record |
| `athlete-add`              | The athlete added this workout from the catalog; replans keep it | The athlete decides | record |

### Goal-based coaching (`goal-templates.ts`, `goal-assessment.ts`, `goal-trajectory.ts`, `goal-progress.ts`, `goal-season-planner.ts`, `goal-plan-in-worker.ts`)

Goal-based coaching is opt-in beside legacy coaching. The athlete picks an approved goal
template explicitly by id, a start date, a goal date and recurring weekdays — no minutes are
entered. The coach proposes
session role, duration, intensity and workout for every selected local weekday. Goal guardrails
are warning-only: they never block, mutate, replace, withhold or replan a goal plan and never
advance its revision.

| Rule                        | What it does                                                                                       | Basis                                    | Label          |
| --------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------- |
| `goal-template-match`       | Applies the athlete's explicitly chosen versioned goal template by id                                     | Owner-approved templates; an unknown id returns `goal-template-unavailable` | product choice |
| `goal-template-unavailable` | No approved template with the chosen id; no constants are invented                                            | Missing template is not approximated     | record         |
| `goal-assessment`           | Compares required, demonstrated and projected capacity; reports gaps without a success probability | Required comes from the template; demonstrated from 56-day history; projected from the trajectory | product choice |
| `goal-calendar-gap`         | Too few selected weekdays to reach the required weekly volume; reported as an applied rule with its own id, not as an assessment status | Arithmetic on the selected days and the remaining horizon | record         |
| `goal-trajectory`           | Interpolates from demonstrated (when replanning: from the level `goal-trajectory-continued` gives) toward required capacity over the remaining horizon at checkpoints; weeks that touch the taper follow `goal-taper` instead  | Linear interpolation between checkpoints; checkpoint positions are ours | product choice |
| `goal-trajectory-continued` | Replanning continues the plan's own line from its start instead of restarting at the 56-day average, which always trails a plan that builds. The week's level lies between that average and the line, by the share of the minutes asked in the last 56 days that were done; it never drops below the average, and taper weeks keep the last normal week's level | The share compares measured minutes with the plan's sessions, and with the starting level for days before the plan; the blend is ours, not a published method | product choice |
| `goal-taper`                | Goal plans taper over the last 7 days before the goal, or a quarter of a shorter plan: every taper session is 55% of its normal length, and a week cut short by the goal only gets its own days' share. One taper session stays hard, the latest that is neither the last session nor in the last two days before the goal, and it is dropped when the day before it is a normal training day; everything else is easy, and the last session is a short, easy one. Multi-day goals follow the same taper. A recalculation keeps the plan's own taper days | The volume cut and the kept intensity follow [Bosquet 2007], whose best results came from a 2-week taper with a 41-60% cut. The 7 days, the exact 55%, the single hard session, the two easy days and the short last session are ours; owner-approved 2026-12-23 | rule of thumb  |
| `goal-session-prescription` | Assigns deterministic session roles (long, endurance, intensity, recovery) per selected local weekday | Role ordering is ours; durations derive from trajectory and demonstrated capacity | product choice |
| `goal-warning-only`         | Guardrail breaches produce warnings; they never mutate the plan or advance its revision            | AGENTS.md constraint 8; athlete stays in control | product choice |
| `multi-day-stages`          | For multi-day goals (stages > 1), places the week's hard sessions on consecutive selected days before the taper to train back-to-back stage load; guardrail warnings on hard-day spacing are expected and warning-only | Block training with consecutive intense days enhanced performance [Costa 2016]; consecutive hard days without recovery accumulate fatigue [Zhang 2025]; exact scheduling is ours | rule of thumb |
| `goal-planner-worker-fallback` | Goal generation fell back to the synchronous planner when the planning worker failed; the deterministic result is unchanged | Worker failure is reported, never hidden; the same pure planner runs either way | product choice |

## Estimates and signals (Analysis)

These feed the coach or the Athlete page. Nothing here changes a plan by itself.

| Method                        | What it does                                                                                                                                                                                                                                                         | Basis                                                                                                                                                                                                                                                                               | Label          |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| FTP from history              | 95% of the best 20-minute power in 90 days                                                                                                                                                                                                                           | [Allen 2019]                                                                                                                                                                                                                                                                        | rule of thumb  |
| Threshold pace                | Critical speed from the best 5, 10 and 20 minutes, or the 30-minute test run                                                                                                                                                                                         | Critical speed [Jones 2017], field test [Galbraith 2014]; the 30-minute run [Friel 2012]                                                                                                                                                                                            | published      |
| Threshold HR: best 20 minutes | 95% of the highest 20-minute heart rate in 90 days                                                                                                                                                                                                                   | Derived from Friel's test, which averages the last 20 minutes of a 30-minute all-out effort with no 0.95 factor [Friel 2012]. The 0.95 mirrors the FTP convention and makes this estimate a few beats lower than Friel's; we keep it because a too-high threshold understates hrTSS | product choice |
| Threshold HR at FTP or pace   | Straight line of heart rate on power (or hill-adjusted speed) through steady 5-minute stretches, read at the current threshold                                                                                                                                       | Heart rate rises roughly linearly with steady submaximal effort (general exercise physiology; no source checked for this use); grade cost [Minetti 2002]. The stretch rules and fit limits are ours (see the numbers below)                                                         | product choice |
| Heart rate against your usual | The last three activities' heart rate against the line through the others' stretches                                                                                                                                                                                 | Heart rate at a given effort reflects many things besides fatigue [Buchheit 2014]: information only                                                                                                                                                                                 | product choice |
| Decoupling                    | Heart-rate drift against power or pace in the second half of a 90-minute session, against 5%                                                                                                                                                                         | [Friel 2018]                                                                                                                                                                                                                                                                        | rule of thumb  |
| Effort-rating guess           | Intensity factor from TSS mapped to CR-10, at least 7 with 10 minutes above 105% of threshold                                                                                                                                                                        | Levels [Allen 2019], scale [Borg 1982]. The mapping is ours and only prefills; only a saved rating counts                                                                                                                                                                           | product choice |
| Fitness, fatigue, form        | Exponential load averages over 42 and 7 days; a day without an activity is zero load, through today. Combined chart uses one primary load method per sport (powerTSS > rTSS > hrTSS) to avoid double-counting. Unscored activities are left out and counted per day. | Impulse-response model [Calvert 1976]; the 42/7 constants as in [Allen 2019]. Primary-method selection and leftOut tracking are product choices                                                                                                                                     | published      |
| Running load (rTSS)           | Load from hill-adjusted speed against threshold pace                                                                                                                                                                                                                 | Grade cost [Minetti 2002]                                                                                                                                                                                                                                                           | published      |
| Plan days from history        | Usual minutes per weekday over 8 weeks                                                                                                                                                                                                                               | A prefill the athlete edits                                                                                                                                                                                                                                                         | product choice |
| Morning readings              | Resting HR, HRV (rMSSD) and sleep from Intervals.icu, out-of-range values dropped                                                                                                                                                                                    | Plausibility ranges, not norms                                                                                                                                                                                                                                                      | product choice |
| Time machine: how long, climbs and races | Best efforts of 90 days plus the threshold as one hour give one curve per day. Past its last point output fades as a power law. A climb or race takes the time whose own output gets exactly that far; for a ride through the road model with a 9 kg bike, `crr` 0.005 and `cdA` 0.36 uphill or 0.30 on the flat. Leaves out wind, thinner air, drafting and changing slopes | A power law fits cyclists and runners over a wide range of durations [Drake 2024]; the road model is Martin et al. 1998, through `road-model.ts`. Bike, tyres and drag are ours. Shown as an estimate; the coach does not use it | product choice |

## Numbers

Every exported constant in the estimate and coach method files.

| Constant                   | Value                  | Where                        | Basis                                                                                                                                                  | Label          |
| -------------------------- | ---------------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| `TWENTY_MINUTE_FACTOR`     | 0.95                   | `ftp-estimate.ts`            | FTP = 95% of 20-minute power [Allen 2019]                                                                                                              | rule of thumb  |
| `ESTIMATE_SPAN_DAYS`       | 90                     | `ftp-estimate.ts`            | Roughly one training block                                                                                                                             | product choice |
| `ESTIMATE_MIN_CHANGE`      | 0.02                   | `ftp-estimate.ts`            | Fewer history entries                                                                                                                                  | product choice |
| `STALE_AFTER_DAYS`         | 90                     | `threshold-review.ts`        | Same as `ESTIMATE_SPAN_DAYS`                                                                                                                           | product choice |
| `COMPARE_DAYS`             | 90                     | `threshold-review.ts`        | Display comparison                                                                                                                                     | product choice |
| `CRITICAL_SPEED_SECONDS`   | 300, 600, 1200         | `pace-estimate.ts`           | Critical speed model [Jones 2017]; the three durations are ours                                                                                        | product choice |
| `TEST_SECONDS`             | 1800                   | `pace-estimate.ts`           | 30-minute test [Friel 2012]                                                                                                                            | rule of thumb  |
| `PACE_ESTIMATE_SPAN_DAYS`  | 90                     | `pace-estimate.ts`           | Same as `ESTIMATE_SPAN_DAYS`                                                                                                                           | product choice |
| `D_PRIME_RANGE`            | 50-600 m               | `pace-estimate.ts`           | Plausibility bound for runners                                                                                                                         | product choice |
| `PACE_RANGE`               | 2:30-12:00 /km         | `pace-estimate.ts`           | Plausibility bound                                                                                                                                     | product choice |
| `HR_ESTIMATE_SPAN_DAYS`    | 90                     | `hr-estimate.ts`             | Same as `ESTIMATE_SPAN_DAYS`                                                                                                                           | product choice |
| `HR_RANGE`                 | 100-210 bpm            | `hr-estimate.ts`             | Plausibility bound for a threshold                                                                                                                     | product choice |
| `HR_READING_RANGE`         | 30-240 bpm             | `hr-estimate.ts`             | Sensor-error filter                                                                                                                                    | product choice |
| `TWENTY_MINUTE_HR_FACTOR`  | 0.95                   | `hr-estimate.ts`             | Not Friel's (see "Threshold HR: best 20 minutes"); a cautious factor                                                                                   | product choice |
| `BEST_HR_SECONDS`          | 1200                   | `hr-estimate.ts`             | The 20 minutes Friel averages [Friel 2012]                                                                                                             | rule of thumb  |
| `STEADY_SECONDS`           | 300                    | `hr-estimate.ts`             | Long enough for heart rate to settle at a steady effort                                                                                                | product choice |
| `HR_LAG_SECONDS`           | 120                    | `hr-estimate.ts`             | Heart rate takes a minute or two to reach steady state                                                                                                 | product choice |
| `STEADY_TOLERANCE`         | 0.15                   | `hr-estimate.ts`             | What counts as steady power                                                                                                                            | product choice |
| `STEADY_SPEED_TOLERANCE`   | 0.2                    | `hr-estimate.ts`             | GPS speed noise                                                                                                                                        | product choice |
| `MIN_STEADY_WATTS`         | 50                     | `hr-estimate.ts`             | Excludes coasting                                                                                                                                      | product choice |
| `MIN_STEADY_MPS`           | 1000 / 720             | `hr-estimate.ts`             | Excludes walking (slower than 12:00 /km)                                                                                                               | product choice |
| `MIN_POINTS`               | 8                      | `hr-estimate.ts`             | Minimum stretches for a fit                                                                                                                            | product choice |
| `MIN_POWER_SPAN`           | 0.2                    | `hr-estimate.ts`             | Stretches must span 20% of threshold                                                                                                                   | product choice |
| `MIN_TOP_SHARE`            | 0.75                   | `hr-estimate.ts`             | Some stretches must reach 75% of threshold, so the line is not read far outside its data                                                               | product choice |
| `MIN_R2`                   | 0.3                    | `hr-estimate.ts`             | Heart rate must clearly follow effort                                                                                                                  | product choice |
| `MAX_POINTS_PER_RECORDING` | 48                     | `hr-estimate.ts`             | One long ride cannot dominate                                                                                                                          | product choice |
| `HIGH_ZONE_MINUTES`        | 10                     | `rpe-estimate.ts`            | Time above 105% of threshold that makes a guess at least 7                                                                                             | product choice |
| `MIN_OWN_STRETCHES`        | 3                      | `aerobic-signals.ts`         | Minimum stretches for an activity to be compared                                                                                                       | product choice |
| `RAISED_BPM`               | 5                      | `aerobic-signals.ts`         | A shift larger than day-to-day noise; no source checked for the value                                                                                  | product choice |
| `RAISED_ACTIVITIES`        | 3                      | `aerobic-signals.ts`         | One activity is not a trend                                                                                                                            | product choice |
| `LONG_MINUTES`             | 90                     | `aerobic-signals.ts`         | Decoupling is read on long steady sessions [Friel 2018]                                                                                                | rule of thumb  |
| `DECOUPLING_MARK`          | 5                      | `aerobic-signals.ts`         | Under 5% marks a sound aerobic base [Friel 2018]                                                                                                       | rule of thumb  |
| `MORNING_RANGES`           | see `morning.ts`       | `morning.ts`                 | Plausibility bounds, not norms                                                                                                                         | product choice |
| `BEST_WINDOW_DAYS`         | 90                     | `compare.ts`                 | Same as `ESTIMATE_SPAN_DAYS`                                                                                                                           | product choice |
| `THRESHOLD_SECONDS`        | 3600                   | `compare.ts`                 | Threshold as what the athlete holds for about an hour                                                                                                  | rule of thumb  |
| `ENDURANCE_FADE`           | 0.06 / 1.06            | `compare.ts`                 | Race time grows with distance^1.06, the fixed exponent of a widely used race predictor for running [Drake 2024]; athletes differ. The power law also fits cyclists there, but using the same exponent for riding is ours | rule of thumb  |
| `CARRY_ON_FROM_SECONDS`    | 1200                   | `compare.ts`                 | Shorter efforts say too little about long ones                                                                                                         | product choice |
| `LONGEST_HOLD_SECONDS`     | 4 h                    | `compare.ts`                 | Past this the page says "4 h +"                                                                                                                        | product choice |
| `LONGEST_EVENT_SECONDS`    | 8 h                    | `compare.ts`                 | Longer estimates are not shown                                                                                                                         | product choice |
| `SHORTEST_EFFORT_SECONDS`  | watts: 5, pace: 60     | `compare.ts`                 | Leaves out one-second power peaks and GPS speed noise                                                                                                  | product choice |
| `HRV_BASELINE_DAYS`        | 60                     | `hrv-baseline.ts`            | Plews monitored about 60 days without prescribing a 60-day baseline; the length is ours                                                                 | product choice |
| `HRV_MIN_READINGS`         | 14                     | `hrv-baseline.ts`            | Two weeks before a spread means anything                                                                                                               | product choice |
| `HRV_MIN_RECENT`           | 3                      | `hrv-baseline.ts`            | A 7-day mean is never one morning                                                                                                                      | product choice |
| `HRV_FRESH_DAYS`           | 3                      | `hrv-baseline.ts`            | Stale readings do not decide today                                                                                                                     | product choice |
| `HRV_SWC`                  | 0.5                    | `hrv-baseline.ts`            | Compared with the smallest worthwhile change as in [Plews 2013]; 0.5 × robust SD (MAD-based) is the usual SWC convention, not checked in its full text | rule of thumb  |
| `MISS_GRACE_DAYS`          | 2                      | `inferred-miss.ts`           | The session day plus one grace day for late imports                                                                                                    | product choice |
| `SUGGESTION_WEEKS`         | 8                      | `availability-suggestion.ts` | Two months of habit                                                                                                                                    | product choice |
| `DAY_ON_WEEKS`             | 3                      | `availability-suggestion.ts` | A weekday trained in 3 of 8 weeks counts                                                                                                               | product choice |
| `MIN_HISTORY_WEEKS`        | 4                      | `availability-suggestion.ts` | No suggestion from less than a month                                                                                                                   | product choice |
| `SESSION_SPIKE_LIMITS`     | run: 1.1, default: 1.1 | `session-spike.ts`          | [Frandsen 2025] for running; same conservative limit for other sports (no evidence for higher limits)                                                  | published      |
| `TAPER_REDUCTION_BAND`       | 0.41-0.60 | `taper-target.ts`          | Volume reduction band for the taper [Bosquet 2007]; where inside the band the plan lands is a product choice (see `taper-integrity`) | published |
| `TAPER_FATIGUE_FRESH`         | 0.8 | `taper-target.ts`          | Acute:chronic load ratio at or below which the taper uses the band's smallest reduction; our mapping | product choice |
| `TAPER_FATIGUE_FATIGUED`      | 1.6 | `taper-target.ts`          | Acute:chronic load ratio at or above which the taper uses the band's largest reduction; our mapping | product choice |
| `TAPER_TARGET_DEFAULT`        | 0.55 | `phase-policy.ts`            | Taper target with no usable load history, and the share of a normal session every goal-plan taper session keeps: a 45% reduction, inside the [Bosquet 2007] band | product choice |
| `TAPER_HARD_FREE_DAYS`        | 2 | `phase-policy.ts`               | Days right before the goal that never hold a hard session, in both planners; coaching convention, exact number ours | rule of thumb |
| `VOLUME_TIERS`             | 240-900 min a week     | `season-input.ts`          | Legacy plan tiers                                                                                                                                      | product choice |
| `MIN_STARTING_MINUTES`     | 30 min a week | `season-progress.ts` | Below this a sport counts as starting again, and no floor is lower; see `restart-after-break` | product choice |
| `RESTART_CEILING_MINUTES`  | 90 min a week | `season-progress.ts` | Start after four weeks without the sport, and the first ceiling without calibrated history; see `restart-after-break` and `missing-evidence` | product choice |
| `PERIODIZATION_TEMPLATES`  | five phase templates   | `phase-policy.ts`            | [Issurin 2010], [Seiler 2010]; phase lengths ours                                                                                                      | rule of thumb  |
| `GOAL_HISTORY_DAYS`        | 56                     | `goal-templates.ts`          | Rolling local-day window for goal assessment, separate from the 28-day planning history; length is ours                                               | product choice |
| `GOAL_TRAJECTORY_CHECKPOINTS` | 0.5, 0.85           | `goal-templates.ts`          | Fractions of the remaining horizon where capacity checkpoints are evaluated; positions are ours                                                        | product choice |
| `GRAN_FONDO_WEEKLY_MINUTES` | 540                   | `goal-templates.ts`          | Required weekly minutes for a recreational gran fondo (~120 km, ~1500 m); ProCyclingCoaching recommends 8–10 h/week for 100–140 km fondos [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `GRAN_FONDO_LONGEST_SESSION_MINUTES` | 240         | `goal-templates.ts`          | Required longest session to complete ~120 km; long rides build toward the full event distance [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `GRAN_FONDO_INTENSITY_MINUTES` | 108                 | `goal-templates.ts`          | Required weekly intensity minutes; polarized ~80/20 distribution [Seiler 2010], [Stoggl 2014] — the 20% share of the weekly target is ours; owner-approved 2026-12-22 | published      |
| `GRAN_FONDO_PERFORM_WEEKLY_MINUTES` | 660        | `goal-templates.ts`          | Required weekly minutes for a gran fondo ridden to a time target; ProCyclingCoaching recommends 10–12 h/week to "ride it well" [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `GRAN_FONDO_PERFORM_LONGEST_SESSION_MINUTES` | 300 | `goal-templates.ts`     | Long session building toward the event's saddle time at racing pace; coaching convention, exact minutes ours; owner-approved 2026-12-22 | rule of thumb  |
| `GRAN_FONDO_PERFORM_INTENSITY_MINUTES` | 132     | `goal-templates.ts`        | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `CENTURY_WEEKLY_MINUTES`   | 540                    | `goal-templates.ts`          | Required weekly minutes for a ~100 km century; 8–10 h/week for flat/rolling 100–140 km events [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `CENTURY_LONGEST_SESSION_MINUTES` | 240         | `goal-templates.ts`          | Long ride building toward the full event distance (~4 h for 100 km); long rides build toward the full event distance [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `CENTURY_INTENSITY_MINUTES` | 108                   | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `HOLIDAY_RIDES_WEEKLY_MINUTES` | 180                 | `goal-templates.ts`          | Casual ~60 km rides; no direct source covers this template, owner-approved product choice 2026-12-22             | product choice |
| `HOLIDAY_RIDES_LONGEST_SESSION_MINUTES` | 120   | `goal-templates.ts`          | Longest casual ride (~2 h); no direct source covers this template, owner-approved product choice 2026-12-22      | product choice |
| `HOLIDAY_RIDES_INTENSITY_MINUTES` | 36               | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `HALF_MARATHON_WEEKLY_MINUTES` | 240                 | `goal-templates.ts`          | First-timer week of three 6–10 km runs plus a long run to ~18 km (≈36–48 km/week), converted at a 10 km/h conversational pace — conversion ours [Parry 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `HALF_MARATHON_LONGEST_SESSION_MINUTES` | 110   | `goal-templates.ts`          | Long run building to ~18 km [Parry 2026], at 10 km/h; conversion ours; owner-approved 2026-12-22 | rule of thumb  |
| `HALF_MARATHON_INTENSITY_MINUTES` | 48               | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `MARATHON_WEEKLY_MINUTES`  | 360                    | `goal-templates.ts`          | Finisher groups in 92 analysed sub-elite 12-week plans averaged 43–59 km/week [Knopp 2024]; ~54–60 km at 10 km/h is our conversion; owner-approved 2026-12-22 | published      |
| `MARATHON_LONGEST_SESSION_MINUTES` | 180         | `goal-templates.ts`          | Long run ~30 km at 10 km/h; typical plan convention, exact value ours; owner-approved 2026-12-22                    | product choice |
| `MARATHON_INTENSITY_MINUTES` | 72                  | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `MOUNTAIN_STAGE_5_DAYS`    | 5                      | `goal-templates.ts`          | Event length in consecutive stages; the event format is the athlete's choice, owner-approved 2026-12-22                                   | product choice |
| `MOUNTAIN_STAGE_5_WEEKLY_MINUTES` | 720         | `goal-templates.ts`          | Required weekly minutes for a 5-day mountain stage race; 12–16 h/week for mountain events with 3,000 m+ climbing [Novak 2026]; owner-approved 2026-12-22 | rule of thumb  |
| `MOUNTAIN_STAGE_5_LONGEST_SESSION_MINUTES` | 300  | `goal-templates.ts`          | Planned duration of one stage day (~5 h); coaching convention, exact value ours; owner-approved 2026-12-22 | rule of thumb  |
| `MOUNTAIN_STAGE_5_INTENSITY_MINUTES` | 144        | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `TRAIL_STAGE_5_DAYS`       | 5                      | `goal-templates.ts`          | Event length in consecutive stages; the event format is the athlete's choice, owner-approved 2026-12-22                                   | product choice |
| `TRAIL_STAGE_5_WEEKLY_MINUTES` | 360                | `goal-templates.ts`          | Floored at marathon-plan volumes (43–59 km/week finisher groups [Knopp 2024]); the multi-day extension and 10 km/h conversion are ours; owner-approved 2026-12-22 | product choice |
| `TRAIL_STAGE_5_LONGEST_SESSION_MINUTES` | 150  | `goal-templates.ts`          | Planned duration of one stage day; no direct source for running stage races, owner-approved product choice 2026-12-22 | product choice |
| `TRAIL_STAGE_5_INTENSITY_MINUTES` | 72             | `goal-templates.ts`          | 20% of the weekly target; polarized distribution [Seiler 2010], [Stoggl 2014], exact share ours; owner-approved 2026-12-22 | published      |
| `GOAL_CONFIDENCE_MIN_ACTIVE_WEEKS` | 4              | `goal-templates.ts`          | Below this many active weeks in the 56-day window, confidence is 'low'; threshold is ours                                                              | product choice |
| `GOAL_RULE_IDS`             | 9 rule IDs           | `goal-templates.ts`          | Goal-based coaching rule IDs registered for evidence-test discovery; logic lives in goal domain services                                                  | record         |
| `GRAN_FONDO_TEMPLATE`       | see constants above  | `goal-templates.ts`          | The Gran Fondo constants assembled as one versioned template (id 'gran-fondo', version 2, re-based on sources and re-approved 2026-12-22); introduces no new numbers                        | record         |
| `GRAN_FONDO_PERFORM_TEMPLATE` | see constants above | `goal-templates.ts`        | Owner-approved template (id 'gran-fondo-perform', version 1); elevation shared with the gran-fondo event profile; introduces no new numbers                     | record         |
| `CENTURY_TEMPLATE`          | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'century', version 1); introduces no new numbers                                                                              | record         |
| `HOLIDAY_RIDES_TEMPLATE`    | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'holiday-rides', version 1); introduces no new numbers                                                                              | record         |
| `HALF_MARATHON_TEMPLATE`    | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'half-marathon', version 1); introduces no new numbers                                                                              | record         |
| `MARATHON_TEMPLATE`         | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'marathon', version 1); introduces no new numbers                                                                                   | record         |
| `MOUNTAIN_STAGE_5_TEMPLATE` | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'mountain-stage-5', version 1, 5 stages); introduces no new numbers                                                                 | record         |
| `TRAIL_STAGE_5_TEMPLATE`    | see constants above  | `goal-templates.ts`          | Owner-approved template (id 'trail-stage-5', version 1, 5 stages); introduces no new numbers                                                                    | record         |
| `GOAL_TEMPLATES`            | 8 templates          | `goal-templates.ts`          | Registry of approved templates; the athlete chooses one explicitly by id; unknown ids return `goal-template-unavailable` and no constants are invented         | record         |

## Known gaps

- `HRV_SWC`: the 0.5 × SD smallest worthwhile change was not checked against the full text of
  [Plews 2013]; the method (7-day rolling ln rMSSD against a personal SWC) was. The baseline now
  uses median and MAD-based spread for outlier robustness.
- Monotony: [Foster 1998] found individual thresholds; the fixed 2.0 is Domestique's.
- Strain: the 14-day window is treated as two weeks (weekly load = 14-day total / 2), producing
  values roughly half of a 7-day Foster strain. The limit is calibrated to 1000 to compensate.
- Threshold HR "best 20 minutes" sits a few beats under Friel's own test. It is the safe direction
  for load, but it is not Friel's method.
- The Domestique thresholds, the monotony and strain limits and the 8-minute and ramp FTP
  factors have no validation study behind their exact values.
- Rides borrow the running session-spike finding [Frandsen 2025].
- The taper reduction-to-target mapping inside the Bosquet 41-60% band is ours; the band
  supports the range, not the exact mapping.
- Goal plans always use the 7-day taper, shorter than the 2 weeks that worked best in [Bosquet 2007].
  Measured against the last normal week, the last 7 days come out 43-62% shorter, depending on the
  chosen weekdays and the start day; the 41-60% band is the aim, not a guarantee.
- Estimating FTP as 95% of 20-minute power overestimates FTP for less-trained riders; measured
  ratios span about 0.88-0.96 [Allen 2019].
- The 60-day HRV baseline length is a product choice; Plews used about 60 days of monitoring but
  did not prescribe it as a baseline window.
- Plans without an event work in UTC day frames while wellness and HRV evidence can be local-day
  matched; a local-day calendar for those plans is out of scope.
- Goal-based template weekly volumes follow cited coaching convention or a published plan
  analysis (labels per row); elevation and goal-specific minutes remain owner-approved product
  choices with no validation study behind their exact values, and the holiday-rides template has
  no direct source at all. Intensity minutes follow the polarized distribution [Seiler 2010],
  [Stoggl 2014] with the exact 20% share ours; run templates convert km to minutes at a 10 km/h
  conversational pace, which is ours. The 56-day history window and trajectory checkpoint
  positions (0.5, 0.85) are ours.
- Multi-day stage-race templates and the consecutive-hard-day scheduling rule
  (`multi-day-stages`) are coaching convention: block training shows performance gains
  from short consecutive-intense blocks [Costa 2016], but whether consecutive hard days
  are optimal for stage racing is an open research question, and fatigue accumulates
  across consecutive hard days [Zhang 2025]. Guardrail warnings on hard-day spacing are
  expected and warning-only.

## References

- **[Allen 2019]** Allen H, Coggan AR, McGregor S. _Training and Racing with a Power Meter_, 3rd
  ed. VeloPress, 2019. ISBN 978-1-937715-93-9.
- **[Borg 1982]** Borg GA. Psychophysical bases of perceived exertion. _Med Sci Sports Exerc_
  1982;14(5):377-381. doi:10.1249/00005768-198205000-00012.
- **[Bosquet 2007]** Bosquet L, Montpetit J, Arvisais D, Mujika I. Effects of tapering on
  performance: a meta-analysis. _Med Sci Sports Exerc_ 2007;39(8):1358-1365.
  doi:10.1249/mss.0b013e31806010e0.
- **[Buchheit 2014]** Buchheit M. Monitoring training status with HR measures: do all roads lead
  to Rome? _Front Physiol_ 2014;5:73. doi:10.3389/fphys.2014.00073.
- **[Calvert 1976]** Calvert TW, Banister EW, Savage MV, Bach T. A systems model of the effects of
  training on physical performance. _IEEE Trans Syst Man Cybern_ 1976;SMC-6(2):94-102.
  doi:10.1109/TSMC.1976.5409179.
- **[Drake 2024]** Drake JP, Finke A, Ferguson RA. Modelling human endurance: power laws vs critical
  power. _Eur J Appl Physiol_ 2024;124(2):507-526. doi:10.1007/s00421-023-05274-5.
- **[Foster 1998]** Foster C. Monitoring training in athletes with reference to overtraining
  syndrome. _Med Sci Sports Exerc_ 1998;30(7):1164-1168. doi:10.1097/00005768-199807000-00023.
- **[Foster 2001]** Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring
  exercise training. _J Strength Cond Res_ 2001;15(1):109-115. PMID 11708692.
- **[Frandsen 2025]** Frandsen JSB, Hulme A, et al. How much running is too much? Identifying
  high-risk running sessions in a 5200-person cohort study. _Br J Sports Med_
  2025;59(17):1203-1210. doi:10.1136/bjsports-2024-109380.
- **[Friel 2012]** Friel J. Quick guide to setting zones. TrainingBible blog, 2012; republished
  at https://www.trainingpeaks.com/learn/articles/joe-friel-s-quick-guide-to-setting-zones
  (LTHR: average heart rate of the last 20 minutes of a 30-minute solo time trial).
- **[Friel 2018]** Friel J. _The Cyclist's Training Bible_, 5th ed. VeloPress, 2018.
  ISBN 978-1-937715-82-3.
- **[Galbraith 2014]** Galbraith A, Hopker J, Lelliott S, Diddams L, Passfield L. A single-visit
  field test of critical speed. _Int J Sports Physiol Perform_ 2014;9(6):931-935.
  doi:10.1123/ijspp.2013-0507.
- **[Hooper 1995]** Hooper SL, Mackinnon LT. Monitoring overtraining in athletes:
  recommendations. _Sports Med_ 1995;20(5):321-327. doi:10.2165/00007256-199520050-00003.
- **[Hooper 1995b]** Hooper SL, Mackinnon LT, Howard A, Gordon RD, Bachmann AW. Markers for
  monitoring overtraining and recovery. _Med Sci Sports Exerc_ 1995;27(1):106-112.
  PMID: 7898325. doi:10.1249/00005768-199501000-00019.
- **[Impellizzeri 2020]** Impellizzeri FM, Tenan MS, Kempton T, Novak A, Coutts AJ.
  Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. _Int J Sports Physiol
  Perform_ 2020;15(6):907-913. doi:10.1123/ijspp.2019-0864.
- **[Issurin 2010]** Issurin VB. New horizons for the methodology and physiology of training
  periodization. _Sports Med_ 2010;40(3):189-206. doi:10.2165/11319770-000000000-00000.
- **[Jones 2017]** Jones AM, Vanhatalo A. The 'critical power' concept: applications to sports
  performance with a focus on intermittent high-intensity exercise. _Sports Med_ 2017;47(Suppl
  1):65-78. doi:10.1007/s40279-017-0688-0.
- **[Kiviniemi 2007]** Kiviniemi AM, et al. Endurance training guided
  individually by daily heart rate variability measurements. _Eur J Appl Physiol_
  2007;101(6):743-751. doi:10.1007/s00421-007-0552-2.
- **[Minetti 2002]** Minetti AE, Moia C, Roi GS, Susta D, Ferretti G. Energy cost of walking and
  running at extreme uphill and downhill slopes. _J Appl Physiol_ 2002;93(3):1039-1046.
  doi:10.1152/japplphysiol.01177.2001.
- **[Plews 2012]** Plews DJ, Laursen PB, Kilding AE, Buchheit M. Heart rate variability in elite
  triathletes: is variation in variability the key to effective training? A case comparison.
  _Eur J Appl Physiol_ 2012;112(11):3729-3741. doi:10.1007/s00421-012-2354-4.
- **[Plews 2013]** Plews DJ, Laursen PB, Stanley J, Kilding AE, Buchheit M. Training adaptation
  and heart rate variability in elite endurance athletes: opening the door to effective
  monitoring. _Sports Med_ 2013;43:773-781. doi:10.1007/s40279-013-0071-8.
- **[Seiler 2010]** Seiler S. What is best practice for training intensity and duration
  distribution in endurance athletes? _Int J Sports Physiol Perform_ 2010;5(3):276-291.
  doi:10.1123/ijspp.5.3.276.
- **[Stoggl 2014]** Stöggl T, Sperlich B. Polarized training has greater impact on key endurance
  variables than threshold, high intensity, or high volume training. _Front Physiol_
  2014;5:00033. doi:10.3389/fphys.2014.00033.
- **[Knopp 2024]** Knopp M, Appelhans D, Schönfelder M, et al. Quantitative analysis of 92
  12-week sub-elite marathon training plans. _Sports Med Open_ 2024.
  doi:10.1186/s40798-024-00717-5.
- **[Novak 2026]** Novak J. How many hours a week should I train for a gran fondo?
  ProCyclingCoaching, 2026-06-05.
  https://www.procyclingcoaching.com/post/how-many-hours-a-week-train-gran-fondo
- **[Parry 2026]** Parry. Half marathon training plan: a coach's guide, 2026-10-18.
  https://blog.coachparry.com/half-marathon-training-plan/
- **[Costa 2016]** Costa VP, Guglielmo LGA, Paton CD. The effects of block training
  periodization on pacing during 20-km cycling time trial. _J Sci Cycling_ 2016;5(2).
  https://www.jsc-journal.com/index.php/JSC/article/view/282
- **[Zhang 2025]** Zhang J, MacDougall KB, McClean ZJ, et al. The accumulation of
  performance fatigue and perceptual responses across consecutive high-intensity interval
  and constant-load cycling sessions. _Med Sci Sports Exerc_ 2025;57(7). PMID 39898623.

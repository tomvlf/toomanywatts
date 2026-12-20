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

### Plan generation (`season-planner.ts`, `capacity.ts`, `PreviewPlan`, `ReplanFutureWeeks`, `EstimateCapacity`)

| Rule                         | What it does                                                                                                                         | Basis                                                                                                                                   | Label          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `periodization`              | Lays the phases out from one of five templates (linear, block, reverse-linear, polarized, pyramidal)                                 | Periodization models as described in [Issurin 2010]; intensity distributions in [Seiler 2010]. The templates' phase lengths are ours    | rule of thumb  |
| `volume-cap`                 | Caps weekly minutes at the smallest of the calendar, the goal tier and the history ceiling                                           | Never plan more than the days allow or the history supports                                                                             | product choice |
| `ramp-rate`                  | Volume and known TSS grow at most 5% (2.5% with limited evidence) over the prior four-week envelope; adaptation never adds load      | No weekly increase is universally safe; week-to-week change was not associated with injury in [Frandsen 2025]. The percentages are ours | product choice |
| `scheduled-ramp-cap`         | The whole workouts picked must also stay inside that envelope                                                                        | Same as `ramp-rate`                                                                                                                     | product choice |
| `session-spike-cap`          | A session is at most 110% of the longest session of that sport in the prior 30 days (60 minutes without history)                     | Single runs more than 10% longer than the 30-day longest raised overuse injury risk [Frandsen 2025]. Applied to rides by analogy        | published      |
| `hard-spacing`               | At least two calendar days between hard sessions, at most two a week (one in taper)                                                  | Successful endurance athletes do about 80% of sessions at low intensity [Seiler 2010]. The two-day gap and weekly ceiling are ours      | rule of thumb  |
| `recovery-week`              | Every fourth week drops to 70% of the envelope, except right before taper                                                            | The common 3:1 loading pattern; no study fixes 70%                                                                                      | rule of thumb  |
| `taper-integrity`            | Taper (14, 7 or 3 days for A, B, C goals) reduces toward 55% of the last normal week; adaptation never adds or moves taper work      | A 2-week taper with a 41-60% volume cut and kept intensity worked best [Bosquet 2007]. The 7- and 3-day tapers are ours                 | published      |
| `taper-maintained`           | A replan keeps a taper week at or below its saved minutes                                                                            | Same as `taper-integrity`                                                                                                               | published      |
| `short-lead-time`            | Under 21 days to the goal, hard build work is not squeezed in                                                                        | Cautious default                                                                                                                        | product choice |
| `missing-evidence`           | Without calibration or recent history: easy sessions only, low confidence, first week at most 90 minutes                             | Missing data does not prove fitness or rest                                                                                             | product choice |
| `restart-after-break`        | A replan after four weeks without any activity starts from 90 minutes again, not from zero                                           | A ramp from zero never grows; 90 minutes is the same conservative start as `missing-evidence`                                           | product choice |
| `estimated-threshold`        | A reviewed pace estimate caps confidence at medium                                                                                   | An estimate is not a lab test                                                                                                           | product choice |
| `volume-feasibility`         | Says when available time is under the chosen tier's minimum (240, 420 or 660 minutes)                                                | Tier bounds are ours                                                                                                                    | product choice |
| `catalog-emphasis`           | Prefers the phase's workout emphasis (base endurance, build sweet spot/threshold, peak VO2max/threshold, easy in recovery and taper) | Common base, build, peak practice; the emphasis lists are ours                                                                          | rule of thumb  |
| `catalog-selection`          | Records the filter, the candidate count and the chosen workout                                                                       | Deterministic ranking: fit, emphasis, no repeat of the last hard emphasis, least used, id                                               | record         |
| `whole-workout-fit`          | Picks a catalog workout unchanged that fits the day and the budget                                                                   | Workouts are never cut or invented                                                                                                      | product choice |
| `no-fitting-workout`         | Leaves a day empty when no whole workout fits                                                                                        | Same as `whole-workout-fit`                                                                                                             | product choice |
| `phase-session`              | Records the phase and intensity of each session                                                                                      | Explanation only                                                                                                                        | record         |
| `not-medical-advice`         | States the plan is training support, not medical advice                                                                              | AGENTS.md rule 8                                                                                                                        | record         |
| `replaces-plan`              | Records which plan a changed goal or set of days replaced                                                                            | Explanation only                                                                                                                        | record         |
| `replan-start`               | Recalculates weeks after today from measured recent volume, inside the same limits                                                   | Same limits as above; missed work is not made up                                                                                        | product choice |
| `legacy-weekly-limit`        | An older plan without a stored weekly limit uses its highest weekly target                                                           | Backward compatibility                                                                                                                  | record         |
| `calendar-volume-fits`       | The requested volume fits the calendar                                                                                               | Arithmetic                                                                                                                              | record         |
| `calendar-volume-gap`        | The requested volume exceeds the time available                                                                                      | Arithmetic                                                                                                                              | record         |
| `within-observed-volume`     | The requested volume is within recent weekly volume                                                                                  | Arithmetic; does not establish readiness                                                                                                | record         |
| `recent-volume-gap`          | The requested volume exceeds recent weekly volume                                                                                    | Arithmetic; calendar fit does not establish readiness                                                                                   | record         |
| `recent-volume-unavailable`  | Recent volume is unknown                                                                                                             | Missing data is not zero                                                                                                                | record         |
| `ftp-estimate`               | FTP from a test effort: 95% of a 20-minute mean, 90% of an 8-minute mean, 75% of the best minute of a ramp                           | The 20-minute factor [Allen 2019]; the 8-minute and ramp factors are common test conventions without a source here                      | rule of thumb  |
| `ftp-unavailable`            | No usable continuous effort, so no FTP                                                                                               | Missing data is not an estimate                                                                                                         | record         |
| `ramp-reference-unavailable` | A ramp preview needs a known FTP                                                                                                     | Missing data is not an estimate                                                                                                         | record         |

### Today's session (`GetTodaysSession`)

| Rule                          | What it does                                                                         | Basis                                 | Label          |
| ----------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------- | -------------- |
| `planned-session`             | Shows today's planned session                                                        | Explanation only                      | record         |
| `no-session-planned`          | Nothing is planned today; no make-up work is added                                   | Missed work is not made up            | product choice |
| `reconciled-session`          | Today's session is already done, missed or withheld; no replacement                  | Same as `no-session-planned`          | product choice |
| `conservative-session`        | A hard session without recent sport evidence shows its planned easy session, or none | Missing data does not prove readiness | product choice |
| `conservative-rest`           | No safe planned session today; nothing unplanned is substituted                      | Same as `conservative-session`        | product choice |
| `missing-or-limited-evidence` | Low confidence; hard work is not recommended                                         | Same as `missing-evidence`            | product choice |

### Guardrails (`adaptive.ts`, every check run)

The seven Domestique thresholds are adopted from the open-source Domestique coach (commit and
licence in `src/lib/contexts/coaching/THIRD-PARTY.md`). Its documentation names the measures, but
none of the seven numbers comes from a validation study, so they are labelled rules of thumb.

| Rule                                          | What it does                                                                                                 | Basis                                                                                                                                               | Label          |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `guardrail-yesterday-hard`                    | Yesterday's TSS above 1.5 × the larger of planned and phase-average daily TSS keeps today easy               | Domestique threshold                                                                                                                                | rule of thumb  |
| `guardrail-yesterday-hard-unavailable`        | Needs complete coverage and comparable load                                                                  | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-high-zone-time`                    | 25 minutes or more above 105% of threshold (or in Z5-Z7) in 48 hours keeps today easy                        | Domestique threshold; levels after [Allen 2019]                                                                                                     | rule of thumb  |
| `guardrail-high-zone-time-unavailable`        | Needs complete 48-hour coverage and zone data to clear                                                       | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-polarization-breach`               | Zone mix 8 points above or 10 below the plan's own targets lowers up to the next two hard sessions           | Intensity distribution [Seiler 2010]; the margins are Domestique's                                                                                  | rule of thumb  |
| `guardrail-polarization-unavailable`          | Needs explicit targets, coverage and zone totals                                                             | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-weekly-load-spike`                 | Last plan week above 1.5 × its planned TSS cuts the next week by 15% and one hard session                    | Domestique threshold. Week-to-week change was not associated with running injury [Frandsen 2025]; ratios like ACWR lack support [Impellizzeri 2020] | rule of thumb  |
| `guardrail-weekly-load-spike-unavailable`     | Needs coverage and positive planned load                                                                     | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-training-monotony`                 | Daily-load mean / SD above 2.0 over 14 days shares the 15% cut                                               | The monotony measure is [Foster 1998], who found individual thresholds; the fixed 2.0 cut-off is Domestique's                                       | rule of thumb  |
| `guardrail-training-monotony-unavailable`     | Needs 14 complete days of positive load                                                                      | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-training-strain`                   | Weekly load × monotony above 2000 shares the 15% cut                                                         | The strain measure is [Foster 1998]; the 2000 limit is ours (`FOSTER_STRAIN_LIMIT`), Foster gives no general threshold                              | product choice |
| `guardrail-weekly-load-reduction`             | Applies the 15% cut and one hard session fewer, once, however many of the load rules fire                    | Domestique's reduction size                                                                                                                         | rule of thumb  |
| `guardrail-weekly-load-reduction-unavailable` | No upcoming week with a known TSS budget to cut                                                              | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-soreness`                          | Soreness 6 or more (1-7) keeps today easy                                                                    | Domestique threshold on the Hooper item [Hooper 1995]                                                                                               | rule of thumb  |
| `guardrail-soreness-unavailable`              | Needs today's soreness answer                                                                                | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-hooper-load`                       | Sleep + fatigue + stress + soreness 18 or more keeps today easy                                              | The questionnaire [Hooper 1995]; the 18 cut-off is Domestique's                                                                                     | rule of thumb  |
| `guardrail-hooper-unavailable`                | Needs all four answers today                                                                                 | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-hrv-below-baseline`                | 7-day mean ln rMSSD more than 0.5 SD under the 60-day mean replaces today's hard session with an easy one    | 7-day rolling ln rMSSD against a personal baseline and its smallest worthwhile change [Plews 2013]; HRV-guided easy days [Kiviniemi 2007]           | published      |
| `guardrail-hrv-unavailable`                   | Needs 14 readings in 60 days, 3 in the last 7, one in the last 3                                             | Single mornings are too noisy [Plews 2012]; the counts are ours                                                                                     | record         |
| `guardrail-high-session-rpe`                  | Mean session RPE 7 or more over three days keeps today easy                                                  | Session RPE [Foster 2001] on the CR-10 scale [Borg 1982]; the 7 cut-off is Domestique's                                                             | rule of thumb  |
| `guardrail-session-rpe-unavailable`           | Needs a rating for every activity in the three days                                                          | Missing data is not a pass                                                                                                                          | record         |
| `guardrail-hard-spacing`                      | Keeps two days between the hard sessions that remain                                                         | Same as `hard-spacing`                                                                                                                              | rule of thumb  |
| `session-reconciliation`                      | Linked activities complete their sessions; misses need confirmation or declared coverage                     | An absent recording is not proof of a missed workout                                                                                                | product choice |
| `missed-session-no-make-up`                   | A confirmed miss stays missed; its load is not moved                                                         | Missed work is not made up, as in `ramp-rate`                                                                                                       | product choice |
| `coverage-inferred-miss`                      | Under declared coverage, a session with no activity of its sport by the end of the next day counts as missed | `MISS_GRACE_DAYS`                                                                                                                                   | product choice |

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

## Estimates and signals (Analysis)

These feed the coach or the Athlete page. Nothing here changes a plan by itself.

| Method                        | What it does                                                                                                                   | Basis                                                                                                                                                                                                                                                                               | Label          |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| FTP from history              | 95% of the best 20-minute power in 90 days                                                                                     | [Allen 2019]                                                                                                                                                                                                                                                                        | rule of thumb  |
| Threshold pace                | Critical speed from the best 5, 10 and 20 minutes, or the 30-minute test run                                                   | Critical speed [Jones 2017], field test [Galbraith 2014]; the 30-minute run [Friel 2012]                                                                                                                                                                                            | published      |
| Threshold HR: best 20 minutes | 95% of the highest 20-minute heart rate in 90 days                                                                             | Derived from Friel's test, which averages the last 20 minutes of a 30-minute all-out effort with no 0.95 factor [Friel 2012]. The 0.95 mirrors the FTP convention and makes this estimate a few beats lower than Friel's; we keep it because a too-high threshold understates hrTSS | product choice |
| Threshold HR at FTP or pace   | Straight line of heart rate on power (or hill-adjusted speed) through steady 5-minute stretches, read at the current threshold | Heart rate rises roughly linearly with steady submaximal effort (general exercise physiology; no source checked for this use); grade cost [Minetti 2002]. The stretch rules and fit limits are ours (see the numbers below)                                                         | product choice |
| Heart rate against your usual | The last three activities' heart rate against the line through the others' stretches                                           | Heart rate at a given effort reflects many things besides fatigue [Buchheit 2014]: information only                                                                                                                                                                                 | product choice |
| Decoupling                    | Heart-rate drift against power or pace in the second half of a 90-minute session, against 5%                                   | [Friel 2018]                                                                                                                                                                                                                                                                        | rule of thumb  |
| Effort-rating guess           | Intensity factor from TSS mapped to CR-10, at least 7 with 10 minutes above 105% of threshold                                  | Levels [Allen 2019], scale [Borg 1982]. The mapping is ours and only prefills; only a saved rating counts                                                                                                                                                                           | product choice |
| Fitness, fatigue, form        | Exponential load averages over 42 and 7 days                                                                                   | Impulse-response model [Calvert 1976]; the 42/7 constants as in [Allen 2019]                                                                                                                                                                                                        | published      |
| Running load (rTSS)           | Load from hill-adjusted speed against threshold pace                                                                           | Grade cost [Minetti 2002]                                                                                                                                                                                                                                                           | published      |
| Plan days from history        | Usual minutes per weekday over 8 weeks                                                                                         | A prefill the athlete edits                                                                                                                                                                                                                                                         | product choice |
| Morning readings              | Resting HR, HRV (rMSSD) and sleep from Intervals.icu, out-of-range values dropped                                              | Plausibility ranges, not norms                                                                                                                                                                                                                                                      | product choice |

## Numbers

Every exported constant in the estimate and coach method files.

| Constant                   | Value                | Where                        | Basis                                                                                                                               | Label          |
| -------------------------- | -------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| `TWENTY_MINUTE_FACTOR`     | 0.95                 | `ftp-estimate.ts`            | FTP = 95% of 20-minute power [Allen 2019]                                                                                           | rule of thumb  |
| `ESTIMATE_SPAN_DAYS`       | 90                   | `ftp-estimate.ts`            | Roughly one training block                                                                                                          | product choice |
| `ESTIMATE_MIN_CHANGE`      | 0.02                 | `ftp-estimate.ts`            | Fewer history entries                                                                                                               | product choice |
| `STALE_AFTER_DAYS`         | 90                   | `threshold-review.ts`        | Same as `ESTIMATE_SPAN_DAYS`                                                                                                        | product choice |
| `COMPARE_DAYS`             | 90                   | `threshold-review.ts`        | Display comparison                                                                                                                  | product choice |
| `CRITICAL_SPEED_SECONDS`   | 300, 600, 1200       | `pace-estimate.ts`           | Critical speed model [Jones 2017]; the three durations are ours                                                                     | product choice |
| `TEST_SECONDS`             | 1800                 | `pace-estimate.ts`           | 30-minute test [Friel 2012]                                                                                                         | rule of thumb  |
| `PACE_ESTIMATE_SPAN_DAYS`  | 90                   | `pace-estimate.ts`           | Same as `ESTIMATE_SPAN_DAYS`                                                                                                        | product choice |
| `D_PRIME_RANGE`            | 50-600 m             | `pace-estimate.ts`           | Plausibility bound for runners                                                                                                      | product choice |
| `PACE_RANGE`               | 2:30-12:00 /km       | `pace-estimate.ts`           | Plausibility bound                                                                                                                  | product choice |
| `HR_ESTIMATE_SPAN_DAYS`    | 90                   | `hr-estimate.ts`             | Same as `ESTIMATE_SPAN_DAYS`                                                                                                        | product choice |
| `HR_RANGE`                 | 100-210 bpm          | `hr-estimate.ts`             | Plausibility bound for a threshold                                                                                                  | product choice |
| `HR_READING_RANGE`         | 30-240 bpm           | `hr-estimate.ts`             | Sensor-error filter                                                                                                                 | product choice |
| `TWENTY_MINUTE_HR_FACTOR`  | 0.95                 | `hr-estimate.ts`             | Not Friel's (see "Threshold HR: best 20 minutes"); a cautious factor                                                                | product choice |
| `BEST_HR_SECONDS`          | 1200                 | `hr-estimate.ts`             | The 20 minutes Friel averages [Friel 2012]                                                                                          | rule of thumb  |
| `STEADY_SECONDS`           | 300                  | `hr-estimate.ts`             | Long enough for heart rate to settle at a steady effort                                                                             | product choice |
| `HR_LAG_SECONDS`           | 120                  | `hr-estimate.ts`             | Heart rate takes a minute or two to reach steady state                                                                              | product choice |
| `STEADY_TOLERANCE`         | 0.15                 | `hr-estimate.ts`             | What counts as steady power                                                                                                         | product choice |
| `STEADY_SPEED_TOLERANCE`   | 0.2                  | `hr-estimate.ts`             | GPS speed noise                                                                                                                     | product choice |
| `MIN_STEADY_WATTS`         | 50                   | `hr-estimate.ts`             | Excludes coasting                                                                                                                   | product choice |
| `MIN_STEADY_MPS`           | 1000 / 720           | `hr-estimate.ts`             | Excludes walking (slower than 12:00 /km)                                                                                            | product choice |
| `MIN_POINTS`               | 8                    | `hr-estimate.ts`             | Minimum stretches for a fit                                                                                                         | product choice |
| `MIN_POWER_SPAN`           | 0.2                  | `hr-estimate.ts`             | Stretches must span 20% of threshold                                                                                                | product choice |
| `MIN_TOP_SHARE`            | 0.75                 | `hr-estimate.ts`             | Some stretches must reach 75% of threshold, so the line is not read far outside its data                                            | product choice |
| `MIN_R2`                   | 0.3                  | `hr-estimate.ts`             | Heart rate must clearly follow effort                                                                                               | product choice |
| `MAX_POINTS_PER_RECORDING` | 48                   | `hr-estimate.ts`             | One long ride cannot dominate                                                                                                       | product choice |
| `HIGH_ZONE_MINUTES`        | 10                   | `rpe-estimate.ts`            | Time above 105% of threshold that makes a guess at least 7                                                                          | product choice |
| `MIN_OWN_STRETCHES`        | 3                    | `aerobic-signals.ts`         | Minimum stretches for an activity to be compared                                                                                    | product choice |
| `RAISED_BPM`               | 5                    | `aerobic-signals.ts`         | A shift larger than day-to-day noise; no source checked for the value                                                               | product choice |
| `RAISED_ACTIVITIES`        | 3                    | `aerobic-signals.ts`         | One activity is not a trend                                                                                                         | product choice |
| `LONG_MINUTES`             | 90                   | `aerobic-signals.ts`         | Decoupling is read on long steady sessions [Friel 2018]                                                                             | rule of thumb  |
| `DECOUPLING_MARK`          | 5                    | `aerobic-signals.ts`         | Under 5% marks a sound aerobic base [Friel 2018]                                                                                    | rule of thumb  |
| `MORNING_RANGES`           | see `morning.ts`     | `morning.ts`                 | Plausibility bounds, not norms                                                                                                      | product choice |
| `HRV_BASELINE_DAYS`        | 60                   | `hrv-baseline.ts`            | Baseline length [Plews 2013]                                                                                                        | published      |
| `HRV_MIN_READINGS`         | 14                   | `hrv-baseline.ts`            | Two weeks before a spread means anything                                                                                            | product choice |
| `HRV_MIN_RECENT`           | 3                    | `hrv-baseline.ts`            | A 7-day mean is never one morning                                                                                                   | product choice |
| `HRV_FRESH_DAYS`           | 3                    | `hrv-baseline.ts`            | Stale readings do not decide today                                                                                                  | product choice |
| `HRV_SWC`                  | 0.5                  | `hrv-baseline.ts`            | Compared with the smallest worthwhile change as in [Plews 2013]; 0.5 × SD is the usual SWC convention, not checked in its full text | rule of thumb  |
| `MISS_GRACE_DAYS`          | 2                    | `inferred-miss.ts`           | Late imports get one day                                                                                                            | product choice |
| `SUGGESTION_WEEKS`         | 8                    | `availability-suggestion.ts` | Two months of habit                                                                                                                 | product choice |
| `DAY_ON_WEEKS`             | 3                    | `availability-suggestion.ts` | A weekday trained in 3 of 8 weeks counts                                                                                            | product choice |
| `MIN_HISTORY_WEEKS`        | 4                    | `availability-suggestion.ts` | No suggestion from less than a month                                                                                                | product choice |
| `SESSION_SPIKE_LIMIT`      | 1.1                  | `season-planner.ts`          | [Frandsen 2025]                                                                                                                     | published      |
| `VOLUME_TIERS`             | 240-900 min a week   | `season-planner.ts`          | Legacy plan tiers                                                                                                                   | product choice |
| `PERIODIZATION_TEMPLATES`  | five phase templates | `phase-policy.ts`            | [Issurin 2010], [Seiler 2010]; phase lengths ours                                                                                   | rule of thumb  |

## Known gaps

- `HRV_SWC`: the 0.5 × SD smallest worthwhile change was not checked against the full text of
  [Plews 2013]; the method (7-day rolling ln rMSSD against a personal SWC) was.
- Monotony: [Foster 1998] found individual thresholds; the fixed 2.0 is Domestique's.
- Threshold HR "best 20 minutes" sits a few beats under Friel's own test. It is the safe direction
  for load, but it is not Friel's method.
- The seven Domestique thresholds, the monotony and strain limits and the 8-minute and ramp FTP
  factors have no validation study behind their exact values.
- Rides borrow the running session-spike finding [Frandsen 2025].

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

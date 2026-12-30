# coaching — use-case and integration reference

Detail for the coaching context. The context map, glossary and invariants live in
[CONTEXT.md](./CONTEXT.md). Read only the section for the use case you are changing.

### Implemented use case: GeneratePlan

`RevisePlan` is the AI advisor's bound write command: it substitutes planned sessions with
catalog workouts, appends a revision atomically with an audit entry naming the model and
tool call (`source`) and every coach rule the change goes past (`overriddenRules`), refuses
stale expected revisions and past days, and returns the earlier audit on a replayed tool call.
Later automatic replans keep a planned session the advisor changed (`chosenByHand`). Composition serializes it with the automatic coaching writes.
A change substitutes, moves or skips a session; `advisor-change` holds the rule for it. `PreviewRevision`
runs the same rule without saving, for the card in Chat. `UndoRevision` appends the earlier weeks as a new
revision with rule `athlete-undo`, and refuses once one of those sessions changed again.

- Pure `phase-policy` and `season-planner` services (input checks in `season-input`, workout
  selection in `workout-choice`, taper depth in `taper-target`); injected clock, catalog and
  repository; real shared EventBus. The clock is read once for a successful new
  generation. All calendar arithmetic is UTC and independent of host timezone.
- `GeneratePlan` returns Result. Invalid input, unavailable storage/catalog,
  duplicate plan IDs and no fitting easy workout are explicit errors. Existing
  plans are never overwritten in place: every change — by the deterministic
  planner, the athlete or the AI advisor — appends a versioned revision saved
  atomically with its audit entry. `PlanGenerated` is emitted only after the plan
  and audit are saved together.
- `PlanRepository` creates the plan and audit atomically and rejects competing
  creates. Its in-memory fake isolates stored data; `WorkoutCatalog` also has
  an in-memory fake. Browser composition binds the local repository and
  Workouts catalog and creates a one-shot worker only when generation is requested.
- When no plan is saved, `/coach` accepts a goal, UTC start and goal
  dates and daily availability with a ride or run choice per day (ride by
  default), plus goal priority (A/B/C, collapsed and B unless changed) and
  periodization (linear, block, reverse-linear, polarized, pyramidal).
  Each day's minutes are a maximum, so their total is the weekly ceiling: new
  plans store no volume tier and no weekly limit. Periodization defaults to
  linear, or to pyramidal when every chosen day is a run (most common in
  distance runners); an explicit choice is kept.
  The form's evidence is a no-history placeholder for the first chosen sport:
  composition reads the athlete's current saved history through the public
  Analysis query when the request is submitted and replaces it, adding one
  `sportEvidence` entry per other scheduled sport (a sport without history
  stays missing; no other sport's history is borrowed), so a stale page cannot plant outdated
  evidence into a plan. An unreadable history blocks generation instead of
  planning as if none existed; with no saved history the plan only uses easy
  workouts. The form previews the measured weekly average and states when it
  is unknown. Days without a fitting whole workout stay empty; if none fits
  anywhere, generation fails without saving. The flow never replaces a saved plan.
- Five periodization templates: linear, block, reverse-linear, polarized and
  pyramidal. These select phase purposes only; they do not claim to reproduce a
  physiological intensity distribution.
- Each `availability` entry selects a sport. `WorkoutReference` and
  `PlannedSession` carry `sport` and `loadMethod`. Use `evidence` for one
  sport and optional `sportEvidence` for additional, distinct sport histories.
  The shared registry resolves sport IDs (including `Ride`/`Run`); unknown
  requested sports return an error. Legacy unspecified sport/method means
  ride/powerTSS. New non-cycling estimates require explicit methods.
  At most one entry may carry `longest: true`: the weekday the athlete says can
  be the longest. The marked day is planned after the week's other days and
  takes the longest whole workout that fits the minutes they leave, within its
  own availability and the session spike cap; the plan audits rule
  `longest-day`, and no other day is shortened to fund it. A second marked day
  is an input error.
- A reviewed threshold-pace estimate (critical speed or a 30-minute test from
  Analysis) calibrates running like a typed pace; the plan audits
  `estimated-threshold` and confidence stays medium at most.
- Examples: a run history with `sport: 'run'`, `loadMethod: 'rTSS'`,
  `calibrated: true`, `ftpWatts: null` supports a matching workout's supplied
  `estimatedTss`. A calibrated `hrTSS` fallback must also match its workout.
  Calibration confirms a sport-specific threshold upstream; cycling FTP
  never enables pace-based work. Coaching does not derive load from workout
  steps or sensor series. Actual load and method come from Analysis.
- `PlanWeek.sportLoads` holds separate scheduled and target loads. Scalar
  `scheduledTss` and `targetTss` remain available for single-sport plans
  and null for mixed plans. The minute budget, hard-session count and
  spacing are shared across sports. Duration exposure and TSS ceilings
  use only the corresponding sport's history.
- The weekly ceiling is the sum of the days' minutes, a ceiling, not a quota.
  Legacy plans also carry a volume tier (low 240-360, medium 420-600, high
  660-900 minutes per week) and a requested limit; both can only lower the
  ceiling, and below-tier volume is still explained. Achieving the event is never
  promised.
- History sufficiency is explicit input from the read-only Analysis
  planning-history query, not inferred from a single summary value. Each
  recorded sport and load method gets a snapshot dated today: weekly-averaged
  minutes and TSS over the four weeks ending today (days without an activity are
  rest, so a break lowers them), the longest session of the 30 days ending today, the newest calibration FTP actually used on a
  saved ride, and Analysis's own sufficiency assessment. Missing values stay
  null; simulations and undated recordings never contribute. The coach still
  checks that the snapshot is no more than seven days old, with its own
  clock, at generation and for daily advice. `RefreshPlanEvidence` keeps the
  saved snapshot current after the plan is generated. A replan after four weeks
  without any activity restarts from the 90-minute ceiling (`restart-after-break`). Supported history must have
  positive recent volume, calibration (FTP for powerTSS; a threshold pace,
  reported by Analysis as `calibrated`, for rTSS) and a fresh
  snapshot for each scheduled sport.
  Otherwise all sessions are easy, confidence is low, first-week volume is
  capped at 90 minutes, and projected TSS stays null for unsupported sports. A tiny ride with limited
  evidence does not shrink the starting ceiling below the no-history ceiling.
- Volume/known-load ramp ceilings: 5% with supported evidence, 2.5% otherwise.
  Every fourth week is reduced to 70%, except immediately before taper.
  Sessions are capped at 110% of the longest session in the same sport over the
  prior 30 days (`session-spike-cap`), measured or already planned, and selected
  unchanged from the catalog. The measured longest is a duration, so it bounds
  every sport whatever its sufficiency; without a fresh one a 60-minute planning
  reference applies. The limit follows Frandsen et al. (BJSM 2025): in 5,200
  runners, single runs more than 10% longer than the 30-day longest were
  associated with more overuse injuries, while week-to-week change was not.
  Minutes stand in for distance, rides apply the running finding as a
  conservative heuristic, and the audit says both. A slot without a fitting whole workout
  stays empty with an explanation; no session is invented.
- Catalog selection: minutes are split across the week's remaining slots. Candidates are
  ranked hard first (when allowed), then by fit (calibrated rows within 85% of the longest
  fitting length count as equal), phase emphasis (base: endurance, recovery, tempo, sweet spot;
  build: endurance, sweet spot/threshold, VO2/tempo; peak: endurance, VO2/threshold, anaerobic;
  taper and recovery: easy work), not repeating the last hard emphasis, least-used ID, then ID.
  Every calibrated pick audits a `catalog-selection` rule with the filter, candidate count and
  chosen ID; the plan audits `catalog-emphasis`. Fitness tests (`emphasis: test`) are never
  scheduled automatically. Library rides use power TSS; hard library runs still need rTSS evidence.
- Hard sessions require supported evidence, build/peak or a brief taper touch,
  at least two calendar days separation across week boundaries and at most two
  per week (one in taper). A horizon shorter than 21 days never compresses hard
  work. Taper length is priority-dependent (A/B/C: 14/7/3 days), capped at a
  quarter of the horizon, with progressive reduction toward 55% of the last
  normal scheduled week.
- Limits are conservative engineering heuristics informed by training science,
  not universal safety thresholds, medical advice, diagnosis, recovery
  measurements or guaranteed performance/injury prevention. Missing data is not
  evidence of rest. No randomness, network or LLM is used.

### Implemented use case: ChangePlanByHand

`ChangePlanByHand` saves one change the athlete makes on the calendar — move (or swap),
skip, put back, add or remove — through the domain's pure `applyAthleteChange`. It reads the
newest revision, appends the next one atomically with a `plan-adapted` audit entry whose
`athlete-change` rule lists every change and every coach rule the change goes past
(`overriddenRules`), and emits `PlanRevised` with `source: 'athlete'` only after the save.
Coach rules warn and never refuse: only what cannot be (a past day, a day outside the plan,
a session that is no longer open) is an error. Undo is an ordinary change the other way.
Composition serializes it with the automatic coaching writes, so a change by hand and a
recalculation never race for a revision.

- Both planners keep a session the athlete or the advisor chose (`chosenByHand`: moved,
  skipped, added or AI-revised) and leave the old day of a moved workout empty
  (`vacatedDays`), because session IDs are made from the date they were planned on.
- A skip is saved as a confirmed miss with the rule `athlete-skip`; its load is not made up
  on another day. Only a workout the athlete added (`athlete-add`) can be removed.
- `moveDays` offers the days a workout can move to, with the session it would swap with and
  the first coach rule the move would go past.

### Implemented query: SuggestAvailability

- A first plan's form starts from the athlete's usual training days, read from saved
  activities in the last eight full Monday-to-Sunday weeks before today (local day).
  A weekday is on when it was trained in at least three of them; its sport is the
  plannable sport done on most of those days; its minutes are the 75th percentile
  (nearest rank) of those days' minutes, rounded up to 15. Fewer than four weeks with
  any activity suggest nothing. Simulated activities and unknown durations do not count.
- Only a prefill: nothing is saved until the athlete creates the plan, and changing a
  saved plan still starts from the saved plan's days.

### Implemented use case: PreviewPlan

- Read-only twin of GeneratePlan for the plan setup: the same catalog snapshot, clock
  reading and planner (in the planning worker in the browser), with the page's saved
  history applied through `withPlanningEvidence`. Nothing is stored and no event is
  published; planner and catalog errors are returned unchanged.
- Projects the plan onto `PlanPreviewDto`: per week its phase, target and scheduled
  minutes, hard minutes and sessions, and available days left empty; plus the weekly
  ceiling (`weeklyCeiling`, shared with the planner), legacy tier or null, confidence, ramp, taper days
  and the plan-level rules worth stating (volume-feasibility, missing-evidence,
  short-lead-time, estimated-threshold) in the planner's own words.

### Plan setup on the Coach page (`PlanSetup`)

- Three answers and nothing else: a poster per goal ("Your route" first, every template in
  `GOAL_TEMPLATES`, and "Get fitter" without an event last), its day, and the weekdays you
  can train. The first plan and "Change goal or days" use the same setup; a change
  starts from the saved plan and begins tomorrow, so today's session stays as it was.
  Beside the week, "Longest day" pills mark one chosen day as the one that can be the
  longest (none by default; taking a day away clears its mark): whichever planner the goal
  picks, the week's longest session goes to the marked day when it fits, and the saved plan
  keeps the mark with its days.
- The goal picks the planner, so there is no question about planning modes. An event is
  planned by `CreateGoalPlan` toward what its template asks for, from weekdays alone.
  "Get fitter" is planned by `GeneratePlan` within each day's minutes and sport, which
  the setup then asks for. The gran fondo's two templates are one poster with an aim.
- Everything with a usable default waits in the Options drawer: aim, goal name, start
  and goal date and, for "Get fitter", importance (B until changed) and season shape
  (linear, or pyramidal when every day is a run, until chosen). Each shape is drawn as a
  strip by its share of the weeks before the taper (`seasonShapes`, read from
  `PERIODIZATION_TEMPLATES`): the phase split only, as the templates do not shape volume.
- The preview is the plan. `PreviewPlan` and `PreviewGoalPlan` run the same planner in
  the same worker as saving does, 250 ms after the answers settle; a slower, older
  answer is dropped. `setupSeason` turns the weeks into the picture: the scheduled
  minutes per week are the front hill, a dotted line marks the week the goal asks for
  when the plan stays below it, and each weekday shows what it holds in the biggest
  week. A day is "Long" only when its session is at least a quarter longer than the
  next longest; otherwise it is "Hard" or "Easy".
- Until the planner answers, the hill is a dotted sketch without numbers, never an
  estimate. "Season details" holds every value of the picture: totals, goal against
  recent weeks against this plan, the planner's notes and a sortable table of weeks.
- Posters are drawn shapes in `ui/posters` with their colours in the `--poster-*` tokens.
  A new template works without one: it borrows the gran fondo's landscape under its own
  name until it gets art in `art.ts`, `worlds.ts` and `poster.ts`.

### Implemented use case: GetTodaysSession

- Uses the injected clock's UTC calendar date to select only a session already
  in the plan. Missing, unsupported or over-seven-day-old sport evidence lowers
  confidence and prevents hard recommendations; no replacement workout is
  invented.
- Every decision records its applied rules and explanation. The decision ID is
  stable per plan revision and UTC date, so repeated reads do not duplicate the
  audit record or event. `CoachDecisionMade` is emitted only after the audit is
  stored successfully.
- Invalid clock values, missing plans and repository failures return explicit
  errors. A rest day is explained and never filled with make-up work.

### Implemented use case: RefreshPlanEvidence

- Without it, the saved plan kept its generation-time evidence. About a week
  after the last recording before generation, every hard session was withheld
  for the rest of the plan with `missing-or-limited-evidence`, even while the
  athlete kept recording.
- Rereads the Analysis planning-history query through the existing
  `PlanningHistoryReader` ACL and replaces `evidence` and each `sportEvidence`
  entry with that sport's current snapshot, preferring the stored load method.
  It does not change sessions, targets, phases, confidence or future weeks.
  A sport missing from the history keeps its old snapshot, which then ages out
  through the seven-day freshness check. It is never zeroed. A refresh never
  makes old recordings look recent: the daily check still uses the snapshot's
  own date.
- Unchanged evidence writes nothing. A change saves the next revision and a
  `plan-adapted` audit with the `evidence-refreshed` rule atomically through
  `saveAdapted` at the expected revision. The audit has no missed or changed
  sessions and names its trigger and the old and new snapshot dates. The audit
  ID is keyed to the trigger, so a replay returns the saved result without
  writing again. `PlanEvidenceRefreshed` is emitted only after a new save.
  Plan history labels the entry "Training history updated".
- Production composition runs it after each saved session review, before the
  automatic guardrail check. It also runs on `ThresholdsChanged` and after
  background analysis finishes newly analyzed activities, before that
  recheck. Automatic refreshes and guardrail checks share one queue, so they
  never compete for a plan revision. Failures are reported through the
  app-shell error event and never block the review or analysis that triggered
  the refresh.

### Implemented use case: ReplanFutureWeeks

- Recalculates a saved plan from tomorrow (UTC). Today and earlier, completed,
  missed and withheld sessions, and any future week a guardrail changed
  (a `guardrail-*` rule on the week or one of its sessions) stay exactly as
  saved, so replanning never undoes a reduction. Week IDs, session IDs and
  microcycle alignment are unchanged.
- The pure season planner runs in continuation mode with the plan's own goal,
  start date, availability, periodization, polarization targets and any stored
  tier and weekly limit, plus current evidence reread from Analysis. Legacy plans
  saved with a tier but before the limit was stored use their highest weekly
  target and say so (`legacy-weekly-limit`); plans capped by their days need none. The browser runs it in the planning worker.
- The first recalculated week grows from a level per sport (`domain/services/season-progress.ts`)
  between the measured 28-day average and the last finished normal week. The average trails a
  plan that builds and dips after a recovery week, so planning on from it alone would shrink the
  plan of an athlete who does everything. The share of the asked minutes that was done decides
  how far the level rises. Less training lowers what follows, more
  training raises it, both within the 5% (or 2.5%) ramp, availability (and a
  legacy tier and limit), session spike cap and hard-session spacing. A kept hard session
  counts for spacing and the weekly hard count; a missed one does not, and
  missed work is never made up. Only completed past sessions count as exposure
  for the spike cap. Once the taper has begun, its weeks only keep or lower their
  minutes and TSS targets (`taper-maintained`). Increases are applied automatically, as the
  athlete chose, and listed.
- Without fresh (at most seven days old) measured weekly minutes for every
  scheduled sport, or with no days left, the plan is kept and the result says
  why; missing data is never read as rest. Unchanged results write nothing.
- A change saves the next revision and a `plan-adapted` audit with
  `plan-replanned` (trigger and one line per changed session or weekly target,
  also stored as `changes`), `replan-start` and the new weeks' rules,
  atomically at the expected revision. The audit ID is keyed to the trigger, so
  a replay returns the saved result. `PlanReplanned` is emitted only after a new save.
- Production composition runs it after every saved session review (refresh,
  then guardrails, then replan), after background analysis finishes newly
  analyzed activities, and after an activity is deleted; threshold changes also
  refresh the evidence first. It shares the
  automatic coaching queue; failures are reported through the app-shell error
  event. `/coach` shows "Plan recalculated" with the change count above the
  weeks when the shown revision came from a replan, and lists the changes in
  the plan history.

### Implemented query: GetPlanCalendar

- `application/queries/plan-calendar.ts` is the one read model behind `/calendar` and Home
  (and the AI advisor's calendar tool), so they never disagree about a session. It lays
  the newest plan's sessions, the goal event and the saved activities on whole Monday-to-Sunday
  weeks, with planned and done minutes and load per week (known sums plus a count of items
  without a value, never a zero-filled total; simulated activities are listed, not counted).
  Each day carries its done totals, which Home reads; the plan's own first and last day
  (`firstDay`, `lastDay`) bound where a change by hand belongs.
- `ui/calendar/` draws the page. `CalendarPage.svelte` holds the month grid and the chosen
  day's card; `MonthBars.svelte` draws one bar per day (taller is longer, the color the
  effort, solid done, pale still to come, an edge in the bar's own color); `DayCard.svelte`
  lists the chosen day's items with their actions; `MoveSheet.svelte` and `AddSheet.svelte`
  ask for a move or an added workout; `drag.svelte.ts` gives the bars mouse-pull and
  touch-hold dragging; `WorkoutShape.svelte` draws a workout's shape. `/calendar` opens
  this month with today chosen; `?day=YYYY-MM-DD` and `?month=YYYY-MM` address a day or
  month, and old `?week=` links still open.
- Compliance is the session status the coach already keeps (completed, missed, withheld);
  the calendar adds no rule. Activities come only through the `DoneActivityReader` port,
  bound in composition to Analysis's public activity list (`acl/analysis-activity-reader.ts`).
- `ui/road/WeekStrip.svelte` draws seven `RoadDay`s, on the coach page and on Home. Its marks come
  from `dayMark` (`coach-road.ts`): a check when done, `?` for a past session without a recording
  (absence proves nothing), `×` only for a session with status `missed`, a hollow bar when held
  back, a flag on the goal day.
- Home's Today tile follows `road.card`, never a session picked from the calendar, and shows
  `dayNote`'s warning. For goal plans it reads the evaluation of today (`warningsOfToday`)
  and, when there is none yet, runs it as a visit to the coach page does: one audit row per plan
  revision and day.
- The form shown beside the plan is Analysis's all-sports form (`readCombinedForm`), not one
  sport's: fatigue from a ride carries into the next run. It is shown only; no planning or
  adaptation rule reads CTL, ATL or TSB.
- Plan tools offer "Change goal or days": the same form, built only while open,
  starts from the saved plan's goal, days, priority and periodization with a start
  date of tomorrow. Saving generates a new plan with `replaces` set (rule
  `replaces-plan`); the coach shows the newest plan, and the earlier plan and its
  audit stay saved. It runs from the athlete's request, so unlike `ReplanFutureWeeks`
  it does not need fresh measured volume: missing history plans conservatively, as
  for a first plan.
- Without a plan, `/coach` creates one from a single screen; the browser validates the
  required fields on Create plan and no planning rule changed.

### Implemented queries: the coach road and the road report

- `/coach` is the "Pull the road" page (proposals/coach-pull-the-road): the season as a
  road you pull, today's card, the week under the bike in a panel or popup, and the plan
  tools in the "Your plan" sheet (change goal or days, all weeks and history, checks,
  heart rate, recording coverage, missed sessions for legacy plans, reset).
- `application/queries/coach-road.ts` is the page's read model: plan weeks as seven-day
  blocks from the start date, each day's kind (hard, long by the LONG rule, else easy),
  today's card state (not started, goal day, over, ride, done, held, rest) and the season
  facts. `application/queries/coach-note.ts` gives the one line under the card and the
  "Why this day" reasons. Both are pure display read models: no planning rule reads them.
- `application/queries/road-report.ts` lists the nine checks the adaptation evaluates on
  every run (yesterday's load, 48-hour high-zone time, polarization, weekly load spike,
  monotony and strain, soreness, Hooper score, HRV, session RPE) with their state from the
  newest guardrail run: fired, unavailable, otherwise clear. A plan without zone targets has
  no polarization check. Legacy plans show it in the
  "Your plan" › "Checks" sheet; goal plans show `GoalWarnings` there instead. Evidence
  refreshes and replans save adaptation entries without running guardrails and are
  skipped. Before any run nothing is claimed. Each state has its own sign shape and word,
  so unknown never looks like clear.

### Implemented use case: GetCoachOverview

- Selects the newest saved plan by generation time, with descending plan ID as
  the stable tie-break. No saved plan returns an explicit empty result.
- Uses `GetTodaysSession` for the deterministic recommendation and includes the
  saved audit trail. The overview query is read-only; `/coach` displays the
  newest plan, today's applied rules, and recent audit entries. Plan changes
  use the separate explicit missed-session adaptation action.

### Implemented use case: ResetCoachingPlan

- Requires the exact typed token `RESET` in both the confirmation form and the use case. The
  warning names the deleted data and the data that stays.
- Deletes every saved plan, including replaced plans, and every coaching audit entry in one
  IndexedDB transaction, then returns the number of plans removed. Deleting only the newest plan
  would incorrectly reveal an older replacement.
- Activities, recordings, thresholds, athlete inputs, workouts and settings are outside this
  reset and remain untouched. `PlanReset` is emitted only after the transaction commits.
- Composition serializes reset with plan generation and automatic coaching writes. After success,
  `/coach` reports the removed count, ignores stale plan reads and shows the same New plan form as
  a first run; a failed reset leaves the saved plan visible and reports the error.

### Implemented use case: ReviewSession

- Subscribes to `SessionSaved` and reviews only sessions carrying an explicit
  `planId` and `plannedSessionId`. Unplanned sessions are ignored; incomplete
  associations and missing data are reported through the injected error
  handler.
- Reads recording sport, method, duration and TSS only through the `RecordingReader` port,
  backed by an Analysis application DTO/query contract. Missing duration/TSS
  remains null and lowers confidence. An explicitly linked recording closes a
  still-planned session, even when the ride was shorter than prescribed. The audit
  records the actual-minus-planned differences without changing future sessions
  or targets during the review itself. Cross-sport associations are rejected.
  Saved-session reviews and adaptation share the shorter/longer duration rules:
  either deviation is explained explicitly, never creates make-up work, and
  does not imply a measured load difference. Matched or missing duration
  does not trigger a deviation rule.
  A method mismatch preserves actual and estimated values separately, with a
  null delta and low confidence.
- Decision and plan history displays the saved planned and recorded duration
  and training stress side by side, with each load method labeled separately.
  Unknown values display `--`; the original rule explanation stays visible.
- Each matched recording is audited once. Completion advances the plan revision
  and is stored atomically with the audit. Replays never advance the revision again.
  `SessionReviewed` is emitted only after persistence succeeds. Production composition subscribes to
  `SessionSaved`; the Riding producer persists the ride first, and Analysis
  supplies recording metrics through its public query. Subscription failures
  are surfaced through the app-shell error event.
- Today can open the recorder for the recommended session. The association stays
  in local navigation state, not in the URL, and is checked again before recording.
  The recorder uses the prescribed sport and never links simulated activities. It
  tracks the ride without running workout steps or setting targets.

### Implemented use cases: MatchActivitiesToPlan and UnlinkSessionMatch

- After background analysis adds or reanalyzes activities, and after a plan is
  generated, the newest plan's open (`planned`) sessions are paired with done
  activities of the same local day and sport: imported rides and runs, and cockpit
  rides saved without a plan link. Simulated activities and recordings the cockpit
  linked to a session (their review stays with `ReviewSession`) are never paired.
- More than one candidate on a day: pairs are taken by the smallest duration gap
  (unknown duration last), then session ID, then activity ID, one to one.
- Each pair gets the same review as a linked ride (shared `buildSessionReview`),
  with rule `date-sport-match` instead of `planned-session-match` and completion rule
  `matched-session-completed`. The session stores `completedBy: { recordingId,
match: 'same-day' }`. An activity already reviewed for this plan is never paired
  again, and a completed, missed or withheld session is never reopened by matching.
- `UnlinkSessionMatch` reopens a `same-day` pairing only (never a cockpit link): the
  session is `planned` again, the pair is kept in `rejectedMatches` so it is never
  made again, and a `plan-adapted` audit entry with rule `match-undone` records it at
  the next revision. The calendar's day card offers the Unlink button.
- `RemoveDeletedActivity` reopens every session whose `completedBy` names the deleted
  recording, whether the match was linked or same-day. Its `activity-deleted` audit names
  the earlier review IDs it invalidates, so missed-session checks and later matching do not
  treat the deleted activity as evidence. Deletion then follows the usual matching, evidence
  refresh, guardrail and future-week recalculation queue.
- All runs go through the coaching automation queue, so matching, guardrails and
  replans never compete for the same plan revision.

### Implemented use case: InferMissedSessions

- Runs on app start (once idle), after background analysis (after matching) and when
  the athlete declares recording coverage, through the coaching automation queue.
- A still-planned session without a saved review is missed when its local day and the
  following day have ended (`MISS_GRACE_DAYS` = 2) and its day is on or after the first
  whole local day of the coverage statement. Without a statement nothing changes.
- The marking runs through `AdaptAfterMissedSessions` as `inferredMissedSessionIds`, rule
  `coverage-inferred-miss`, so guardrails, the audit and the no-make-up rule apply. The
  session keeps `missedBy: 'coverage'`. Replays are keyed on the plan revision and IDs.
- An activity that arrives later still completes an inferred miss (matching treats it as
  open; rule `inferred-miss-completed`). A miss the athlete confirmed stays missed, and
  confirming an inferred miss makes it a confirmed one. Withdrawing the coverage
  statement does not reopen inferred misses.

### Implemented use case: AdaptAfterMissedSessions

- Absence of an activity counts as a miss only under the athlete's recording-coverage
  statement (see InferMissedSessions below). Otherwise it accepts only explicitly
  confirmed missed-session IDs; absence of a recording
  is never taken as proof that a session was missed. Linked recordings update
  planned sessions to completed, and confirmed misses remain visible in the
  plan without make-up load.
- Stores original weekday availability and optional explicit Z1-Z2/Z4+ target
  percentages with the plan. No periodization model is assumed to imply a zone
  distribution.
- Reads adaptation measurements through the Analysis application query
  contract: recording timestamp, plan-session association, duration, TSS, zone
  minutes, session-RPE, Hooper wellness values (1-7 scale) and independent
  recording/wellness coverage flags. Incomplete
  coverage or null measurements make the relevant guardrail unavailable rather
  than zero.
- `domain/services/guardrails.ts` evaluates every guardrail once for both planning modes:
  yesterday and today load, rolling 48-hour high-zone time, seven-day polarization, weekly TSS
  spike, monotony and strain, same-day soreness, Hooper score, HRV and three-day session-RPE.
  The thresholds are in `guardrail-evaluators.ts`, and `adaptation-evidence.ts` rejects malformed
  evidence. Legacy adaptation acts on the findings. Goal plans act on daily load through
  `AdaptGoalPlan` and show their other findings as warnings. Applied and unavailable rules are
  both persisted in the adaptation audit.
- HRV check (`domain/services/hrv-baseline.ts`, rule `guardrail-hrv-below-baseline`):
  the 7-day mean of ln rMSSD below the 60-day median minus half its robust (MAD-based) deviation
  replaces today's hard session with an existing easy one. Morning readings arrive with
  the evidence by local day, counted to `morningDay` (the window end's local day). It
  needs 14 readings in the 60 days, 3 in the last 7 and one in the last 3 days;
  otherwise `guardrail-hrv-unavailable`. A missing HRV value is skipped. Resting heart
  rate travels with the readings but no rule acts on it. New morning readings recheck
  the newest plan.
- With incomplete history, the 48-hour check can still keep a planned hard
  session easy when non-overlapping saved summaries show at least 25 minutes
  above 105% of threshold: entered FTP on rides, hill-adjusted threshold speed
  on runs. Spans of both sports add up, and a span across the window's edge counts for the
  part inside. Less measured time does not clear the check.
- Load comparisons and monotony are evaluated per sport without adding or
  subtracting different methods. A breach protects the entire schedule,
  not just the triggering sport. Wellness, zone-time and RPE guardrails
  remain global. Incompatible or incomplete evidence is audited as unavailable.
- Guardrail reductions use an existing easy workout ID in the same sport that fits the original
  session and known load, or withhold the hard session. No new sessions are
  added or moved. Missed/short/over sessions never create make-up load;
  remaining hard sessions keep two-day spacing and the existing taper is only
  maintained or reduced. Foster monotony over 14 daily loads shares the 15%
  next-microcycle reduction with the weekly-load-spike rule when both fire,
  as does the Foster strain index (weekly load x monotony over the same
  fourteen-day per-sport series, above a 2000-unit engineering heuristic with
  no validated source threshold). Strain is not evaluated for constant daily
  load, where the monotony breach already fires; its evidence gaps are the
  monotony rule's. Each known sport budget is reduced once per plan week, even when
  several sports trigger or the same recordings are checked again.
- Saves the new plan revision and audit atomically using an expected revision;
  emits `PlanAdapted` only after a successful save. Repeated identical requests
  are idempotent. Production composition supplies the public Analysis evidence
  query and Workouts catalog query through Coaching ACLs. `/coach` lists only
  past, still-planned sessions without a saved review and requires both session
  selection and a separate confirmation before submitting missed-session IDs.
  The command rejects IDs already present in a saved session review. A
  successful save reloads the plan and audit; failures remain visible.
- **Review training load** runs the same command with no confirmed misses.
  Guardrails can revise the plan; a review that leaves it unchanged still
  records the evidence and reasons without incrementing the revision.
- After a linked ride's review is first saved, Coach automatically runs the
  guardrails with no confirmed misses. Checks for the same plan run in review
  order. The adaptation audit names the triggering review and is keyed to its
  ID. Replayed ride notifications can retry an interrupted check without
  duplicating the session review or reapplying a committed adaptation. Failures
  are reported separately from ride save; **Review training load** remains
  available to rerun the checks manually.
- These software thresholds are screening heuristics, not validated injury
  predictions, medical advice or an assessment of an individual's readiness.
  The weekly-load-spike and ramp-rate explanations say so: week-to-week change
  was not associated with running injuries (Frandsen et al. 2025) and
  acute:chronic workload ratios lack supporting evidence (Impellizzeri et al.
  2020). Saved audits keep the text they were written with.

### Implemented use case: EvaluateGoalWarnings

- Evaluates the shared guardrails (`domain/services/guardrails.ts`) for the newest
  goal-directed plan, in the plan's own local days, without
  changing plan JSON, creating a revision, emitting `PlanAdapted` or calling a plan write.
  Breaches return `warning`; missing or incomplete evidence returns `unavailable` rather
  than zero. This is decision support, never a safe/approved label or medical assessment.
- Persists a standalone `goal-warnings` audit atomically and idempotently. Replaying the
  same request returns the original result without another evidence read or audit write.
  Warning audits use their own deterministic ID sequence and do not increment the plan
  revision. Legacy adaptation automation dispatches by planning mode (see below);
  direct legacy use-case calls on goal-directed plans are rejected and point to
  `AdaptGoalPlan`. Legacy plans also use the new today-load check to ease tomorrow; their other
  behavior is unchanged.
- Production composition binds the public Analysis evidence query and Workouts catalog
  query through Coaching ACLs. `/coach` shows goal warnings in a collapsible
  keyboard-accessible section with warning/unavailable text and a recheck action. It
  never presents warnings as approval. The standalone use case has no EventBus
  dependency; its only side effect is the idempotent warning-audit append.

### Implemented use cases: AssessGoal, PreviewGoalPlan and GenerateGoalPlan

- Goal-based planning replaces the legacy sport+intent form with an explicit template
  choice (`getGoalTemplate`). Each template carries its own required weekly
  minutes/TSS/effort numbers and, for multi-day events, stage segments. The pure
  services live in `domain/services/goal-assessment.ts`, `goal-trajectory.ts` and
  `goal-season-planner.ts`; every number is labeled in `docs/coach-evidence.md`.
- `AssessGoal` is read-only: it compares the template's required load with the
  athlete's demonstrated 56-day history and projects capacity at the goal day.
  No writes, no events. Returns a `GoalAssessment` with confidence.
- `PreviewGoalPlan` runs the same pure planner as generation and returns the
  assessment plus the prescribed sessions and empty slots. It saves nothing and
  emits nothing; the browser runs the planner in the planning worker.
- `GenerateGoalPlan` saves the plan and its `plan-generated` audit atomically through
  `saveGenerated`, refuses to overwrite an existing plan ID, and stores the plan with
  `planningMode: 'goal-directed'`, the template ID (`goalTemplateId`), the goal
  requirements and available days. The saved evidence describes only the goal
  sport's own history; another sport's history is never borrowed, and missing stays
  missing. The planner runs in the planning worker in the browser.
- Session roles (`goal-session-prescription`) are deterministic per week: the long
  session — always easy — goes to the weekday the athlete marked as the one that can
  be the longest (`GoalAvailableDay.longest`, at most one day); without a mark the
  week's first slot has it. The other slots fill intensity, recovery and endurance.
  At most one day may be marked; a second is an input error.
- The taper (`goal-taper`, `domain/services/goal-taper.ts`) covers the days the phase
  policy labels taper: each session is 55% of its normal length, at most one is hard and
  none in the last two days, and the last one is short and easy. Its roles follow from the
  plan's start, goal and weekdays alone — the marked longest day included, when it is
  in the taper and early enough for a long session.

### Implemented use case: EstimateRoute

- Makes a road of the athlete's own a goal (rule `goal-route`, `domain/services/route-goal.ts`): the time it
  takes this rider, corrected with their own last long rides, and the training read between the approved goals.
  It saves nothing. Without an FTP or a weight it makes no estimate and says which one is missing; the setup
  then asks for it.
- `GoalRouteReader` (`infrastructure/acl/goal-route-reader.ts`) reads the road from Outdoor, the athlete and
  their past rides from Analysis, and the bike from Riding. It hands over heights and distances, never places.
  At most 20 past rides are opened, one at a time, and each ride's answer is kept while the app is open.
- The answer goes into the plan as `goalRoute`, a frozen copy: renaming or removing the route, or a new FTP,
  changes nothing about a saved plan. `goalTemplateFor` gives the numbers of that copy, or of the chosen
  template, to preview, generation and `AdaptGoalPlan`. "Change goal or days" estimates again and keeps the
  frozen copy when the route is gone.
- `gpx-route` is not in `GOAL_TEMPLATES`, so the AI advisor cannot choose it.

### Implemented use case: AdaptGoalPlan

- Adapts a goal-directed plan when history changes (new recordings, reviews, coverage
  statements, evidence refreshes, manual rechecks). It re-runs the pure goal planner
  for the remaining slots from the updated 56-day history, anchored at the plan's
  original start date: weeks entirely before today stay saved, today's week keeps its
  past sessions and gains the new future ones, later weeks come from the fresh
  prescription. Past sessions are never changed; the goal day never receives a session.
  The saved plan's season goes to the planner, so the taper keeps its days and its hard day.
- The plan keeps its own line from the capacity it started with (`goalStart`) to the goal
  (`domain/services/goal-progress.ts`, rule `goal-trajectory-continued`). The 56-day average
  trails a plan that builds, so planning on from the average alone would stop the build for an
  athlete who does everything. The share of the asked minutes that was done decides how far the
  week's level lies between the average and the line. It is worked out from the start every
  time, so repeated replans cannot compound. A plan saved before `goalStart` existed recovers it
  from its first week.
- Daily load guardrails (`guardrail-yesterday-hard`, `guardrail-today-hard`,
  `guardrail-high-zone-time` and `guardrail-high-session-rpe`) can ease the next hard
  session with an existing easy workout or withhold it. Today's measured TSS breach can
  fire without complete coverage or RPE/zone data; missing recordings cannot lower it.
  Other goal warnings remain read-only. Later replans preserve a session already eased
  by daily load instead of turning it back into hard work.
- When neither the fresh prescription nor daily load changes the saved future sessions,
  nothing is written (`null` result). Otherwise it saves one new revision with an atomic
  `plan-adapted` audit (trigger ID, explanation, changed sessions, unavailable rules)
  and emits `PlanAdapted`. The audit ID is keyed to the trigger, so a replay returns
  the saved result without writing again.
- The legacy adaptation use cases (`AdaptAfterMissedSessions`, `ReplanFutureWeeks`,
  `InferMissedSessions`, `RefreshPlanEvidence`) refuse goal-directed plans with an
  error pointing to `AdaptGoalPlan`; the repository and memory backstops allow
  `plan-adapted` writes on goal plans, so the guard lives at the use-case level.
- Weeks and session roles always come from the plan's own seven-day weeks, so replanning
  halfway a week keeps the roles of the days that are left. Sessions that are no longer
  open, open ones the AI advisor changed, and sessions already eased by daily load stay
  as saved. A changed confidence alone also saves a revision, because it decides whether
  hard days carry a warning.

### Planning-mode dispatch in coaching automation

- `CoachingAutomation.onLatest(prefix, { legacy, goal })` dispatches each automatic
  trigger by the newest plan's `planningMode`: the `legacy` step runs for legacy
  plans, the `goal` step for goal-directed plans. An omitted step means nothing to do:
  missed-session inference, evidence refresh and replanning are legacy-only, because the
  evidence recheck already recalculates a goal plan before its warnings. Opening the app
  recalculates a goal plan at most once per local day.
- Goal-mode steps replan and apply daily load via `AdaptGoalPlan`, then re-evaluate warnings
  via `EvaluateGoalWarnings`; legacy-mode steps keep their existing dispatch and also evaluate
  today's load for tomorrow.
- Automatic writes share one queue, so adaptation, warnings and matching never
  compete for the same plan revision. Failures are reported through the app-shell
  error event.

### Implemented use case: EstimateCapacity

- Estimates FTP from contiguous one-second power readings supplied by the
  caller. Ramp and ramp-lite use 75% of the best full minute; 20-minute
  and 8-minute efforts use 95% and 90%, respectively. Null gaps break an
  interval; measured zero is retained. An absent or unusable effort produces
  no estimate. The caller must identify the relevant effort; the estimate
  does not establish that a test was maximal or measure a threshold directly.
- Builds a bounded ramp preview from a known reference FTP and an explicit
  watt ceiling. Uses a warm-up and 6- or 3-percentage-point progression;
  ends before exceeding the ceiling or the scripted endpoint. Does not
  start a ride, control a trainer, or update FTP, targets or plans.
- Compares requested volume separately with calendar capacity and observed
  recent volume. Missing history stays null. Neither comparison predicts
  performance or determines whether the goal is attainable.
- Before creating a plan, the form compares the weekly training limit
  with the sum of available daily minutes. It states that recent volume is
  unknown. This preview is advisory: it does not promise whole workouts will
  fit or change the planner's limits.
- This is a read-only calculation: no writes, events, clock or network.
- Saved cycling activities offer a read-only FTP preview for an explicitly
  selected 8- or 20-minute test (`PreviewSavedEffortFtp`, shown by
  `ui/SavedEffortFtpPreview.svelte`). Coaching uses Analysis's stored continuous
  power average, not sensor samples. Older rides may lack the 8-minute
  summary; no shorter interval is substituted. Simulations and non-cycling
  activities are excluded. The preview cannot verify that the effort was
  maximal and does not update FTP, targets or plans.

### Implemented use case: ImportPlan

Saves a plan imported from Intervals.icu onto a fresh instance. Refuses while any local plan
exists; rebuilds purely and deterministically: sessions sorted by date then ID, grouped into
7-day microcycles from the plan start (only microcycles holding sessions become weeks; the last
week may be shorter), weekly targets equal to the scheduled sums (a week's load is null as soon as
one session's load is null), week phase from its first session, ramp rate 0. Every session is saved
`planned` with rule `imported-from-intervals`; evidence stays missing, confidence low, availability
empty, and the original plan and session IDs are kept, with the remote revision in the
`plan-imported` audit entry. Plan and audit save atomically through `PlanRepository.saveImported`
(which rejects a competing create) inside the serialized coaching write queue, and `PlanImported`
is emitted after the save. The input type is re-exported through `application/dto` so the
integrations ACL adapter can map to it without crossing into the use-case layer.

### Implemented query: readPlanForSync

Projects the newest plan into the flat sync DTO the integrations push reads: every session of every
week in date order, an absent sport defaulting to ride, null loads preserved, every status carried
(the integrations side filters which sessions are pushed).

### Deferred integration

Adaptation is registered in production composition. Without a recording-coverage
statement, missed sessions require explicit user confirmation and no absence of a
recording is treated as proof of a miss. Recording coverage comes from the athlete's opt-in statement
in Analysis; each guardrail window is evaluated only if it starts on or after
the declared date (`recordingsCompleteFrom`), otherwise it is audited as
unavailable. Wellness is complete when the local check-ins are readable.
Measured cycling exposure can establish a high-zone breach without proving
coverage. A wellness check-in, coverage change or session-RPE rating rechecks
the latest plan with the `automatic-evidence-check` rule; like review-triggered
checks it can never confirm a miss.

- The production IndexedDB `PlanRepository` persists plans and audit entries in
  the single `tmw` database. `coaching-003` indexes audits by plan and
  `coaching-004` indexes plans by generation time. Generated/adapted writes are
  atomic, as are session completions and their reviews. Decision and review
  writes are idempotent. The production catalog is
  connected through its public query, and the planning-history reader is bound
  from Analysis's public query through the Coaching ACL. ACLs consume only public application query contracts; never
  call a foreign use case or use a
  sibling's internals to bypass them.
- Coaching, Riding, Analysis and persistence modules register the review
  subscriber, session producer, repositories and read-only recording queries
  through the shared composition root. `/coach` displays the read-only overview
  and audit, with a separate confirmation flow for missed-session adaptation.
  Any future planner UI must run compute in a lazy worker, outside ride
  main-thread work.
- The glossary above must be coordinated into `docs/ubiquitous-language.md` in
  the integration PR. Source versions, adaptations and licenses are recorded
  in [THIRD-PARTY.md](./THIRD-PARTY.md).

Evidence: `docs/coach-evidence.md` gives every rule id and method number its source and a
label (published, rule of thumb, product choice or record);
`tests/agentic/coach-evidence.test.ts` fails when a rule or number has no row. Add the row with
the rule.

Science background: Bosquet et al. (2007), taper meta-analysis,
doi:10.1249/mss.0b013e31806010e0; Meeusen et al. (2013), overtraining consensus,
doi:10.1249/MSS.0b013e318279a10a. No fixed weekly increase is universally safe.

Coach shows heart rate against your usual and long-session decoupling from Analysis
(`readAerobicSignals`) for information only. No planning rule, guardrail or phase change
reads them.

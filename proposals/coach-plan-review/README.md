# Coach plan review: how the coach chooses and plans workouts

Investigation of the coaching context (`src/lib/contexts/coaching`): whether the way the
coach selects and schedules workouts is correct — scientifically and in implementation —
and what could be improved. Read-only review; no production code was changed.

Artifacts in this folder:

- `planner-probe.test.ts` — probe against the real `buildSeasonPlan` (synthetic inputs,
  no athlete data). 7 tests, all passing; they assert current behaviour while documenting
  what the planner actually does.
- `vitest.probe.config.ts` — minimal Vitest config to run the probe.
- `probe-output.txt` — captured run.
- `science-review.md` — citation-by-citation verification of `docs/coach-evidence.md`
  against the primary literature.
- `adaptive-review.md` — bug review of the adaptation/guardrail code, with reproduced
  failures and doc/code mismatches.

Run the probe from the repo root:

```sh
npx vitest run --config proposals/coach-plan-review/vitest.probe.config.ts
```

Baseline test state at review time: `CTX=coaching npx vitest run src/lib/contexts/coaching`
→ 37 files, 205 tests passed; `tests/agentic/coach-evidence.test.ts` → 4 passed.

## How the coach plans (as implemented)

1. **Inputs** — one goal event (date, A/B/C priority), per-weekday availability (sport +
   max minutes), optional weekly ceiling/tier, a periodization template (linear, block,
   reverse-linear, polarized, pyramidal), and per-sport evidence snapshots from Analysis
   (28-day window ending today: weekly minutes, weekly TSS, 30-day longest session, FTP /
   threshold pace, sufficiency).
2. **Phases** — `phase-policy.ts` maps the template's focus shares onto the pre-taper
   calendar; every 4th week is a recovery week (except right before taper); the last
   14/7/3 days (A/B/C, capped at a quarter of the horizon) are taper. Short horizons
   (<21 days) stay in base.
3. **Weekly budgets** — week 1 starts at min(capacity, measured recent volume) (90 min
   when evidence is missing); later weeks grow at most 5% (2.5% with limited evidence)
   over the prior four-week envelope; recovery weeks drop to 70%; taper weeks follow a
   geometric progression toward a target of 45–65% of the last normal week. A second cap
   limits *scheduled* minutes/TSS to 105% of the prior four weeks' *scheduled* values.
4. **Session selection** — per available day, whole catalog workouts only (never cut or
   invented), filtered by sport, day minutes, a per-session spike cap (110% of the
   30-day longest session of that sport, 60-min reference without history), remaining
   weekly minutes and per-sport TSS budget. Ranking: hard before easy when hard is
   allowed (build/peak phases, ≥2 days since the last hard session, ≤2 hard per week,
   1 in taper), then longest fit, phase emphasis, no repeat of the last hard emphasis,
   least used, stable ID. Fitness tests are never auto-scheduled. No fitting workout →
   the day stays empty, with an audit rule.
5. **Adaptation** — `adaptive.ts` re-checks the plan against new evidence (recordings,
   wellness check-ins, HRV mornings): Domestique-style guardrails (yesterday-hard,
   high-zone time, polarization breach, weekly load spike, monotony, strain, soreness,
   Hooper, session RPE, HRV below baseline) can keep today easy, replace a hard session
   with an easy catalog workout, or cut the next week by 15% plus one hard session.
   Missed work is never made up; replanning recalculates future weeks from measured
   recent volume; saved taper weeks can only shrink.
6. **Auditability** — every decision carries rule IDs + explanations;
   `docs/coach-evidence.md` gives each rule/number a source and a label (published / rule
   of thumb / product choice / record), enforced for *presence* by
   `tests/agentic/coach-evidence.test.ts`.

## Verdict

**Scientifically: largely sound and unusually honest, with one weak core mechanism and
one structural contradiction.** The evidence doc's citations mostly match the primary
literature (Bosquet 2007 taper, Seiler 2010, Foster 1998, Impellizzeri 2020, Frandsen
2025, Plews, Kiviniemi — see `science-review.md`), and the labeling convention is applied
consistently. The weak points: the individualized taper target rests on a proxy that
measures intensity, not fatigue (P1–P3 below); planning maximizes hard sessions while
ignoring the plan's own polarization targets (P7); and the session-spike guardrail's
reference drifts onto planned, never-performed sessions (P5).

**Implementation: solid architecture and test discipline, but 5 confirmed bugs in the
adaptation path (B1–B5) and ~15 doc/code mismatches** that mislead the audit trail the
whole design rests on. The planner itself is deterministic and conservative, but has a
volume-growth deadlock (P6) and the taper/doc drift (P4).

## Findings

### Planner (probed empirically — see `probe-output.txt`)

- **P1 — Taper "fatigue" proxy is intensity, not fatigue.** `season-planner.ts` computes
  `avgTssPerMinute` (TSS ÷ minutes ≈ IF², duration-independent) and maps it to a taper
  target of 45–65%. Probe: two athletes with the *same* 300 TSS/week get 59% (600 min,
  low intensity) vs 45% (150 min, high intensity) taper targets. The high-volume athlete
  — arguably the more fatigued one — keeps *more* volume. TSS/min contains no volume
  information at all, so it cannot estimate pre-taper fatigue. (Commit `8826737` says
  "PMC individualization"; the app already computes CTL/ATL/TSB in Analysis.)
- **P2 — Missing load data dilutes the taper toward "fresh" (riskier direction).** Sports
  with null TSS contribute 0 to the average. Probe: ride-only 0.8 TSS/min → 51% taper;
  same ride plus a run with null TSS → 62%. This contradicts the project's own
  "missing data is not zero" principle, and the situation is realistic: Analysis emits
  `recentWeeklyMinutes > 0` with `recentWeeklyTss: null` when recent activities carry no
  load score.
- **P3 — Incompatible load methods are averaged together.** powerTSS (ride) and rTSS
  (run) TSS/min are summed into one number, while the domain glossary says "never combine
  incompatible load systems". Probe: identical ride load, run rTSS 40 vs 90 → taper 56%
  vs 49%.
- **P4 — Doc/code mismatch on taper.** `docs/coach-evidence.md` still describes
  `taper-integrity` as a fixed "55% of the last normal week", labeled *published*
  (Bosquet 2007); the code individualizes 45–65% via the unsourced TSS/min mapping
  (added in `8826737` without a doc update). The agentic evidence test passes because it
  checks rule-ID/constant *presence*, not values or wording.
- **P5 — Session-spike reference ratchets on planned, never-performed sessions.** Probe:
  the "prior 30 days longest" reference grows 60 → 77 min across weeks while
  `longestSessionMinutes` stays null and every session status is `planned`. Frandsen
  2025 is about *completed* training; the guardrail drifts from its evidence base.
  (Also adaptive-review M6: staleness is measured against plan startDate, the age check
  has no lower bound, and a 10-minute floor is undocumented.)
- **P6 — Scheduled-ramp-cap deadlock.** The weekly *target* grows 5%/week, but scheduling
  is capped at 105% of prior *scheduled* minutes. Probe (one ride day/week, catalog steps
  ~10% apart): targets 60, 63, 66, …, 75 while scheduled stays 60 every week — prescribed
  volume never progresses. Recovery weeks at 70% can fall below the smallest catalog
  workout → an empty week (0 min instead of 70%); the final partial taper week can be
  empty too (target 14 → 0 sessions).
- **P7 — Planning maxes hard work and ignores its own polarization targets.** Probe:
  every build week gets exactly 2 hard sessions; hard work is 57% of scheduled minutes
  against the plan's own z4+ target of 15%; zero polarization rules fire during
  generation (`polarizationTargets` is validated and stored but unused in selection).
  The polarization *guardrail* then corrects post-hoc — the plan fights itself.
  (Also E4: the guardrail pools zone minutes across sports.)
- **P8 (minor) — Week phase labels can straddle phases**: a week labeled `base` can
  contain a session whose own date is already `build` (per-date phases are by design;
  the week label is what the UI shows).

### Adaptation / guardrails (reproduced — see `adaptive-review.md`)

- **B1 — hard-spacing over-reduces** via a stale snapshot: a chain of consecutive hard
  days keeps only day 1 instead of every second day.
- **B2 — inferred-miss coverage mixes local-day and UTC frames**: for non-UTC athletes
  the inference run can error out ("before your recordings are complete") on the first
  covered day.
- **B3 — "no activity of its sport" is never checked** for inferred misses, though the
  audit text and doc assert it: false misses are reachable.
- **B4 — high-zone 48 h dedup undercounts overlapping spans** and the breach passes
  silently (unsafe direction).
- **B5 — weekly-load-reduction declares "unavailable"** without looking past the first
  upcoming week, even when a later week has a known TSS budget.
- **M1–M11 — doc/code mismatches** (audit-trail wording vs code): phase-average vs
  week-target/7; "seven" Domestique thresholds vs 9 rows; HRV median presented as "mean";
  undocumented extra session-removal loop; inferred-miss grace not validated; spike-cap
  details; stricter soreness availability; silent high-zone pass; three coexisting
  day-frames; wellness check-ins matched by UTC day (morning check-ins east of UTC never
  match "today"); inconsistent HRV labeling.
- **E2/E5/E7 — edge cases**: empty legacy week turns stored `null` TSS into 0 (tension
  with AGENTS.md rule 4); unparseable `asOf` (NaN) treated as fresh in replanning;
  unvalidated session dates coerce null → 0 in the spacing loop.

### Science citations (see `science-review.md`)

Mostly accurate; five blemishes: `session-spike-cap` labeled *published* though
minutes-based and extended to all sports by analogy (Frandsen's exposure was distance);
`HRV_BASELINE_DAYS = 60` labeled *published* without a prescribed 60-day baseline;
`guardrail-hrv-below-baseline` labeled *published* though the trigger is the app's own;
Hooper citation should be the MSSE 1995;27(1):106-12 companion paper; the periodization
row's Basis overstates the grounding of reverse-linear/polarized/pyramidal in
Issurin/Seiler. Also worth knowing: FTP = 95% of 20-min power *overestimates* sustainable
power for recreational riders (factors 0.88–0.96 by training status, Int J Sports Med
2023) — the doc labels it rule of thumb, which is honest, but the direction of the error
matters for load estimates.

### What is done well (credit)

- Evidence doc with four-tier labels and a "Known gaps" section that is candid and
  accurate; agentic test enforcing row presence.
- Missing-data discipline in most paths: null never zero-filled, "unavailable" never
  counts as a pass; conservative defaults (restart floors, short-lead-time, taper
  maintained on replan, no make-up work).
- Deterministic selection (stable-ID tie-breaks), whole-workout fit, UTC-midnight
  calendar arithmetic in `dates.ts` (DST-safe), per-sport load-method comparability
  gates, worker-based planning, atomic plan+audit writes.
- 205 coaching tests + 4 agentic tests pass; clean hexagonal architecture with ACLs.

## Improvement proposals (priority order)

1. **Fix B1, B4** (wrong prescriptions), **B2, B3** (errors/false misses for non-UTC
   athletes), **B5** (missed reduction). Add regression tests for hard-spacing chains,
   overlapping high-zone spans, and the inferred-miss coverage frame — none exist today.
2. **Replace the taper fatigue proxy (P1–P3).** Use the PMC the app already computes
   (ATL/CTL/TSB, Calvert 1976 — Analysis exposes it) or recent load vs the prior 4-week
   envelope, per sport and per load method; when data is missing, fall back to the fixed
   55% (or skip individualization for that sport) instead of averaging in zeros. Update
   the `taper-integrity` doc row and relabel the mapping as product choice.
3. **Repair the audit trail (P4, M1–M11).** Bring `docs/coach-evidence.md` in line with
   the code (or the code in line with the doc), and extend
   `tests/agentic/coach-evidence.test.ts` to check threshold values and key wording, not
   just rule-ID presence — currently all of M1–M11 and P4 pass unnoticed.
4. **Resolve the polarization contradiction (P7).** Either steer generation toward
   `polarizationTargets` (e.g., cap the hard-minute share per week during selection) or
   drop the targets from generation and keep them purely as guardrail references; make
   the guardrail per-sport (E4).
5. **Fix the scheduled-ramp deadlock (P6).** Base the scheduled cap on the target
   envelope rather than prior scheduled values, or allow catch-up growth when scheduled
   falls below target; at minimum emit a week-level audit rule when the target grows but
   nothing can be scheduled (today only per-slot `no-fitting-workout` fires).
6. **Anchor the session-spike cap to measured sessions (P5, M6).** Use completed/measured
   sessions for the Frandsen-based reference; keep planned sessions as a separate,
   clearly labeled planning reference; bound the evidence-age check on both sides.
7. **Unify the day-frame (M9, M10, B2, E1).** Plan dates are UTC labels by design; "today"
   for guardrails, wellness matching and session matching should consistently use the
   athlete's local day (the app already stores local days for HRV mornings and activity
   matching).
8. **Relabel the science blemishes** per the doc's own convention ("published measure,
   app threshold") and add the MSSE 1995 Hooper citation; consider disclosing the
   recreational-rider FTP overestimation direction.
9. **Edge cases**: E2 (null → 0 zero-fill on legacy weeks), E5 (NaN `asOf` treated as
   fresh), E7 (validate session dates before the spacing loop).

## Resolution status (fixed on main, commits 73feb72..e704178)

The review above describes the code **as found**. All findings were then fixed or
explicitly accepted; `probe-output.txt` was re-generated after the fixes and now
demonstrates the corrected behavior (8 probe tests, all passing).

1. **B1–B5 — fixed.** 73feb72: B1 hard-spacing re-reads the live plan each iteration;
   B4 high-zone span union + per-recording zone-data completeness (M8); B5 reduction
   looks past budget-less weeks. b66c5a2: B2 inference unified to the UTC plan frame;
   B3 no-activity-of-sport check added. Regression tests added alongside each fix.
2. **P1–P3 taper — fixed** (d284033). The taper now individualizes from each sport's
   acute:chronic PMC ratio (Analysis emits `acuteTss`/`chronicTss`, 42/7-day EWMA); the
   maximum ratio across sports wins, missing or stale (>7 day) data is excluded rather
   than zero-filled, and the fixed 55% applies only with no usable ratio. The target
   stays inside the Bosquet 41–60% reduction band; the ratio-to-target mapping is
   labeled a product choice in the doc.
3. **P4, M1–M11 audit trail — fixed** (73feb72..e704178). Doc and code aligned
   (week-target/7 reference, threshold count, HRV median/robust-SD wording, reduction
   ceiling loop, grace re-validation, spike-cap details, day-frame split, wellness
   local-day matching). `tests/agentic/coach-evidence.test.ts` now also checks rule
   wording fragments and cross-checks documented numeric constants against the exported
   values, so value drift cannot pass unnoticed again.
4. **P7 polarization — fixed** (d284033): a `polarization-cap` rule caps hard minutes
   at the z4+ share of the week's target during generation in non-taper weeks; taper
   keeps its own one-hard-session limit (taper maintains intensity). **E4 not fixed**
   (guardrail still pools zone minutes across sports; no UI sets polarization targets
   today, so the cap is forward-looking).
5. **P6 deadlock — fixed** (d284033): the scheduled cap allows one smallest-workout
   step of catch-up per week, `max(floor(priorMax*1.05), priorMax+minStep)`, for
   minutes and TSS. A recovery or partial-taper week can still schedule 0 when its
   target is below the smallest catalog workout — that is honest whole-workout fit
   (`no-fitting-workout` fires), not a growth deadlock.
6. **P5/M6 spike reference — partially fixed, with an accepted deviation** (d284033):
   missed and withheld work never counts, and staleness is judged per slot on both
   sides. Planned prior-week sessions were **deliberately kept** in the reference:
   removing them freezes within-plan session-length progression (a real regression).
   The audit text and doc row name planned sessions as part of the reference. The probe
   asserts this as accepted, audit-disclosed behavior.
7. **Day frames (M9/M10/B2/E1) — partially fixed.** B2 fixed (b66c5a2); M10 fixed
   (73feb72: wellness check-ins match the local day when supplied, new optional `day`
   fields carried end-to-end). M9 is now a **documented deliberate split** (e704178):
   plan logic stays in UTC day frames by design; HRV mornings and activity matching
   stay local. **E1 not fixed** — a fully local-day plan calendar is out of scope.
8. **Science blemishes — fixed** (e704178, d284033): `HRV_BASELINE_DAYS` relabeled
   product choice; the HRV trigger labeled as the app's own; the Hooper MSSE 1995
   companion paper added ([Hooper 1995b], PMID 7898325, DOI verified); the periodization
   basis softened (reverse-linear and the method mapping are conventions); the FTP 95%
   overestimation direction (0.88–0.96) and the taper-mapping gap disclosed in Known
   gaps. The session-spike row keeps its *published* label with the running-to-rides
   analogy disclosed in its basis and in Known gaps.
9. **Edge cases — fixed:** E2 and E7 (73feb72), E5 (12566af: invalid or future-dated
   `asOf` rejected in replanning freshness), E9 (b66c5a2), E6/M5 (b66c5a2: `adaptPlan`
   re-validates grace and no-activity instead of trusting callers). **Not fixed:** E3
   (weekly-load reduction can still cut a taper week), E4, E8 (duplicate recordings
   linked to one session) — left as known limitations.

Verification after all fixes: `npx vitest run src tests/agentic` 1967 passed /
2 pre-existing skips; `svelte-check` 0 errors; `eslint` clean on all changed files;
`npm run build` succeeds; `npx vitest run src --coverage` passes all per-context
floors. Measured line coverage now exceeds the coaching floor (96.0% vs 94%) — raising
`tests/coverage.json` is a CODEOWNERS path and needs the owner's platform PR.

Commits: 73feb72 (adaptive bugs B1/B4/B5, M3/M7/M10, E2/E7, M1), b66c5a2 (B2/B3/M5/E9),
d284033 (P1–P3/P5/P6/P7), 12566af (E5), e704178 (doc alignment + agentic test).

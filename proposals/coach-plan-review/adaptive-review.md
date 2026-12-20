# Adaptation / guardrail code review (child agent report)

Reviewed `adaptive.ts`, `hrv-baseline.ts`, `session-review.ts`, `inferred-miss.ts`,
`sport-load.ts`, `capacity.ts`, `dates.ts`, the adaptation use cases, and
`docs/coach-evidence.md`. All findings below were verified empirically with throwaway
vitest files exercising the real `adaptPlan`/`inferMissedSessions` (deleted afterwards).

Note: `session-spike.ts` does not exist; the spike rule lives in `season-planner.ts`
and is tested via `session-spike.test.ts`.

## (a) Confirmed bugs (reproduced)

- **B1 — `guardrail-hard-spacing` over-reduces via a stale snapshot** (`adaptive.ts:891-906`).
  The loop iterates `futureHard`, a snapshot taken before any replacement; after
  `replaceHardSession` downgrades a session, the next iteration still compares against the
  stale entry. Repro: hard sessions on 01-09/10/11 → result hard/easy/easy with two audit
  entries; per the rule's own 2-day test only the middle one should be downgraded. In a
  chain of n consecutive hard days only day 1 survives instead of every second day.
- **B2 — Inferred-miss coverage check mixes day frames** (`InferMissedSessions.ts:45,51`
  local-day strings vs `adaptive.ts:293-298` UTC-midnight instants). Repro (UTC-8,
  coverage declared 2026-01-04T05:00Z): the use case infers session s-jan4 missed, then
  `adaptPlan` rejects the same id ("before your recordings are complete") — the whole
  inference run errors out for a session on the first covered local day.
- **B3 — "no activity of its sport" is never checked for inferred misses**
  (`adaptive.ts:289-290` blocks only linked recordings; `inferred-miss.ts` takes no
  activity input) while the audit text and doc assert it. Repro: unlinked same-sport
  recording on the session's own day + inferred id → session ends `missed`/`coverage`.
  False misses are reachable (composition ordering mitigates some paths only).
- **B4 — High-zone 48h dedup undercounts partially-overlapping spans** (`adaptive.ts:495-510`);
  breach missed silently, in the unsafe direction. Repro: two spans overlapping 5 min,
  union exactly 25 min = the limit → counted 15 min → no guardrail fired, no
  unavailable-rule either (silent pass).
- **B5 — `guardrail-weekly-load-reduction-unavailable` fires although a later week has a
  known budget** (`adaptive.ts:683-690, 789-795`): only the first upcoming week is
  examined. Repro: monotony breach + weekA (all targets null) + weekB (targetTss 100) →
  unavailable declared, weekB untouched. Contradicts the doc row and the code's own
  explanation string.

## (b) Doc/code mismatches (M1–M11)

- M1 `guardrail-yesterday-hard`: doc says "phase-average daily TSS"; code uses the
  containing week's `targetTss / 7` and requires non-null targetTss (undocumented).
- M2 Doc says "seven Domestique thresholds"; the table attributes numbers to Domestique
  in 9 rows and is internally contradictory about monotony 2.0.
- M3 HRV: doc says 60-day median + robust SD; code stores the median in a field named
  `mean` and the audit text tells the athlete "60-day mean" and "half a standard
  deviation" (it is MAD-based).
- M4 `guardrail-weekly-load-reduction`: doc says "15% cut and one hard session fewer";
  code then runs an undocumented per-sport ceiling loop removing more sessions.
- M5 `coverage-inferred-miss`: `adaptPlan` validates date/status/link/coverage-start but
  not the 2-day grace or the no-activity condition, while its audit text asserts both.
- M6 `session-spike-cap`: staleness measured against plan startDate (not per session),
  `daysBetween` has no lower bound, reference is max with already-planned minutes,
  undocumented 10-minute floor.
- M7 `guardrail-soreness-unavailable`: code additionally requires `wellnessComplete`
  (stricter than documented).
- M8 `guardrail-high-zone-time-unavailable`: with ≥1 measured span + complete coverage
  the check passes silently even when other recordings lack zone data.
- M9 Three day-frames coexist (UTC plan labels, local-day inference/matching, local-day
  HRV mornings); they disagree for any athlete not on UTC.
- M10 Wellness check-ins matched by UTC day: an athlete in UTC+13 checking in at 07:00
  local never matches "today" → soreness/Hooper guardrails permanently unavailable for
  morning check-ins east of UTC.
- M11 HRV rule labeled `published` while its threshold `HRV_SWC` is labeled rule of thumb
  and Known gaps admits it was not checked against Plews 2013.

The agentic evidence test only checks rule-id/constant presence; none of M1–M11 are caught.

## (c) Edge cases

- E1 Timezone/DST systemic (see M9/M10/B2); DST arithmetic itself is correct in `dates.ts`.
- E2 Mostly correct zero/empty handling (credit); one gap: an empty legacy week with
  stored `scheduledTss: null` becomes 0 via `plannedLoad` + `recalculateWeek`, and
  `wasChanged` bumps the revision — a zero-fill of a previously unknown value, in tension
  with AGENTS.md rule 4.
- E3 Taper weeks: weekly-load reduction can cut a taper week's budget and remove hard
  sessions; generation's "one hard in taper" has no adaptation counterpart.
- E4 Polarization pools zone minutes across all sports into one ratio while every other
  load check is per-sport (ride power zones + run HR zones pooled; undocumented).
- E5 `ReplanFutureWeeks.ts:159`: unparseable `asOf` → NaN, `NaN > 7` false → invalid
  evidence treated as fresh; future-dated asOf also passes. `supportedOn` rejects both.
- E6 `adaptPlan` trusts callers for inferred-miss grace and reviewed status.
- E7 `validate` never validates plan session dates; `dateTimestamp(...)!` null coerces
  to 0 in the spacing loop → spurious conflict → session replaced.
- E8 Duplicate recordings linked to one session allowed; duration-deviation loop takes
  only the first.
- E9 `InferMissedSessions.ts:45`: `typeof since === 'number'` true for NaN → garbage day
  string flows into comparisons.
- E10 Non-finding: monotony window aligns with the evidence-reader window.

## (d) Tests

- `CTX=coaching npx vitest run src/lib/contexts/coaching` → 36 files, 201 tests passed
  (the `--reporter=basic` flag fails on Vitest 5.1.2; drop it).
- `tests/agentic/coach-evidence.test.ts` → 4 passed (passes despite M1–M11).
- Scratch verification tests: 5 failed exactly as predicted (B1–B5), 1 passed (E10).
- Existing tests have no coverage for multi-session hard-spacing chains, overlapping
  high-zone spans, or the inferred-miss coverage frame.

Priority: B1 and B4 change prescriptions wrongly; B2+B3 error out or falsely mark
sessions missed for non-UTC athletes; B5 and M1/M5 contradict the audit trail the design
rests on.

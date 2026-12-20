# Science citation verification (child agent report)

Verified `docs/coach-evidence.md` claims against primary literature via web search.
Grades: SUPPORTED / PARTIALLY SUPPORTED / UNSUPPORTED / MISQUOTED.

## Verdicts per claim

1. **Bosquet 2007 taper — SUPPORTED.** Abstract matches the doc nearly verbatim: optimal
   taper = 2 weeks, volume *exponentially* decreased 41–60%, intensity and frequency
   unchanged. The app's geometric progression toward 55% (~45% cut) sits inside the band
   and matches the exponential pattern. 7-/3-day tapers disclosed as the app's own.
2. **Frandsen 2025 session spike — SUPPORTED (citation) / PARTIALLY (as implemented).**
   Real paper (BJSM 2025;59(17):1203-1210, 5,205 runners, 1,311 overuse injuries).
   HRR vs reference (regression or <=10% increase): >10–30% spike HRR 1.64 (1.31–2.05);
   >30–100% HRR 1.52 (1.16–2.00); >100% HRR 2.28 (1.50–3.48). Week-to-week ratio: no
   relationship (doc cites this accurately). Caveats: exposure was **distance (km)** vs
   longest distance in 30 days; the code caps **minutes**; observational, not causal;
   cycling application is analogy (disclosed, but row still labeled "published").
3. **Seiler 2010 80% low intensity — SUPPORTED.** Session-based reading is faithful
   ("about 80% of training sessions at low intensity"). Descriptive of elite athletes
   training 10–13 sessions/week, not a validated recreational prescription.
4. **Plews 2013/2012 HRV — PARTIALLY SUPPORTED.** Method (7-day rolling ln rMSSD vs
   individual SWC; single days noisy) supported. Imprecisions: SWC 0.5 x SD is closest
   to Plews *2012* (0.5 x within-athlete CV), not 2013 as cited (doc discloses this in
   Known gaps); `HRV_BASELINE_DAYS = 60` labeled "published" but Plews prescribed no
   60-day baseline.
5. **Foster 1998 monotony/strain — SUPPORTED.** Monotony = daily mean/SD; strain =
   weekly load x monotony; Foster found *individual* thresholds, no general cut-off.
   Fixed 2.0 is Domestique's, labeled rule of thumb — honest.
6. **Impellizzeri 2020 ACWR critique — SUPPORTED.** Mathematical coupling, arbitrary
   bands, no evidence for prescription/injury-risk use. Doc's citation accurate.
7. **Issurin 2010 + Seiler 2010, five templates — PARTIALLY SUPPORTED.** Issurin grounds
   linear (as critique) and block; reverse-linear, polarized, pyramidal are NOT in those
   citations (polarized/pyramidal typology: Stöggl & Sperlich 2014; Seiler & Tønnessen
   2009). Row labeled rule of thumb, but Basis wording implies all five are grounded.
8. **FTP = 95% of 20-min — SUPPORTED as labeled (rule of thumb).** Validation literature:
   20-min x 0.96 pro / 0.95 well-trained / 0.92 trained / 0.88 recreational (Int J Sports
   Med 2023) — 95% OVERESTIMATES sustainable power for recreational riders; time-at-95%
   only ~42 min mean; LoA vs MLSS ±9.2%. Protocol matters. 8-min (90%) and ramp (75%)
   factors honestly labeled unsourced.
9. **5% ramp / 3:1 recovery at 70% — doc's self-labeling accurate.** 10% rule never
   validated; Frandsen found no week-to-week association; 3:1 is convention, no study
   fixes 70%. Labels (product choice / rule of thumb) correct.
10. **Kiviniemi 2007 HRV-guided — SUPPORTED (small sample).** n=26, 4 weeks; HRV group
    improved VO2peak (56→60, P=0.002) and Loadmax; predefined group only Loadmax.
11. **Critical speed / 30-min test — SUPPORTED with caveats.** Jones 2017 genuine review;
    3 durations labeled product choice. Galbraith used fixed distances; 20-min anchor can
    bias CS estimates. Friel 2012 LTHR = avg HR of last 20 min of 30-min TT (no 0.95) —
    doc's 0.95 HR factor labeled product choice, flagged in Known gaps.
12. **Hooper 1995 — SUPPORTED (minor citation imprecision).** Items/scales confirmed
    (sleep, fatigue, soreness, stress; 1–7). Doc cites the Sports Med recommendations
    review; the empirical questionnaire paper is the companion MSSE 1995;27(1):106-12.

## Phase-to-intensity mapping — consistent, honestly labeled

base→endurance, build→sweetspot/threshold, peak→VO2max/threshold matches traditional
periodization and Seiler's rising high-intensity share near competition. Sweet spot and
reverse-linear are conventions; "polarized" as a phase sequence is a coarse simplification
of a session-distribution concept. Labeled rule of thumb — defensible.

## Overall

Unusually honest document; four-tier labeling applied consistently; Known gaps candid.
Five blemishes: (1) session-spike-cap labeled "published" though duration-based and
extended to all sports by analogy; (2) HRV_BASELINE_DAYS=60 labeled "published" without a
prescribed 60-day baseline; (3) guardrail-hrv-below-baseline labeled "published" though
the specific trigger is the app's own operationalization; (4) Hooper citation points to
the recommendations review, not the MSSE "Markers" paper; (5) periodization Basis
overstates grounding of reverse-linear/polarized/pyramidal. Recommended: relabel (1)–(3)
"published measure, app threshold" per the doc's own convention, add MSSE 1995 Hooper
citation, soften periodization Basis wording.

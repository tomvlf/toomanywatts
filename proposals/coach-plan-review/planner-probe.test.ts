// SPDX-License-Identifier: Apache-2.0
// Probe for the coach plan review (proposals/coach-plan-review/README.md).
// Every test asserts the CURRENT behaviour of the real planner so the probe
// passes while documenting what the planner actually does. Synthetic inputs
// only; no athlete data.
//
// Updated after the review fixes (commits 73feb72..e704178): the taper now
// individualizes from the per-sport acute:chronic PMC ratio, the scheduled
// ramp allows one smallest-workout step of catch-up, and declared
// polarization targets cap hard minutes during generation. The planned-
// session spike-reference ratchet remains and is asserted here as an
// accepted, audit-disclosed design choice (see README "Accepted as designed").
import { describe, expect, it } from 'vitest';
import type { GeneratePlanInput, Plan, WorkoutReference } from '../../src/lib/contexts/coaching/domain/model';
import { buildSeasonPlan } from '../../src/lib/contexts/coaching/domain/services/season-planner';

const at = Date.parse('2026-01-01T10:00:00Z');

const baseInput: GeneratePlanInput = {
	id: 'probe:plan',
	goal: { id: 'goal', name: 'Probe goal', date: '2026-03-01', priority: 'A' },
	startDate: '2026-01-01',
	availability: [
		{ weekday: 1, minutes: 120, sport: 'ride' },
		{ weekday: 3, minutes: 120, sport: 'ride' },
		{ weekday: 5, minutes: 120, sport: 'ride' },
		{ weekday: 6, minutes: 240, sport: 'ride' }
	],
	weeklyMinutes: 600,
	periodization: 'linear',
	evidence: {
		sport: 'ride',
		loadMethod: 'powerTSS',
		asOf: '2026-01-01',
		sufficiency: 'supported',
		ftpWatts: 250,
		recentWeeklyMinutes: 300,
		recentWeeklyTss: 240,
		longestSessionMinutes: 90
	}
};

const ride = (
	id: string,
	minutes: number,
	intensity: 'easy' | 'hard',
	estimatedTss: number,
	emphasis?: WorkoutReference['emphasis']
): WorkoutReference => ({
	id,
	sport: 'ride',
	loadMethod: 'powerTSS',
	minutes,
	intensity,
	estimatedTss,
	emphasis: emphasis ?? null
});

const catalog: readonly WorkoutReference[] = [
	ride('easy-30', 30, 'easy', 20, 'endurance'),
	ride('easy-60', 60, 'easy', 40, 'endurance'),
	ride('easy-90', 90, 'easy', 62, 'endurance'),
	ride('easy-120', 120, 'easy', 85, 'endurance'),
	ride('hard-45', 45, 'hard', 55, 'threshold'),
	ride('hard-60', 60, 'hard', 75, 'sweetspot')
];

const plan = (overrides: Partial<GeneratePlanInput> = {}, workouts = catalog): Plan => {
	const result = buildSeasonPlan({ ...baseInput, ...overrides }, workouts, at);
	if (!result.ok) throw Error(result.error);
	return result.value;
};

/** The taper target percentage the planner wrote into its own audit rule. */
const taperTargetPct = (p: Plan): number => {
	const rule = p.weeks
		.flatMap((week) => week.appliedRules)
		.find((r) => r.id === 'taper-integrity');
	const match = rule?.explanation.match(/toward (\d+)%/);
	if (!match) throw Error('no taper-integrity rule found');
	return Number(match[1]);
};

/** The reference minutes the session-spike-cap rule says it used, per week. */
const spikeReferences = (p: Plan): number[] =>
	p.weeks.map((week) => {
		const rule = week.sessions
			.flatMap((session) => session.appliedRules)
			.find((r) => r.id === 'session-spike-cap');
		const match = rule?.explanation.match(/\((\d+) min\)|a (\d+)-minute planning reference/);
		return match ? Number(match[1] ?? match[2]) : NaN;
	});

/** A ride+run plan whose per-sport PMC ratios can be set independently. */
const twoSportPlan = (
	rideAcute: number | null,
	rideChronic: number | null,
	runAcute: number | null,
	runChronic: number | null
): Plan =>
	plan({
		availability: [
			{ weekday: 1, minutes: 120, sport: 'ride' },
			{ weekday: 3, minutes: 120, sport: 'ride' },
			{ weekday: 5, minutes: 60, sport: 'run' },
			{ weekday: 6, minutes: 240, sport: 'ride' }
		],
		evidence: { ...baseInput.evidence, acuteTss: rideAcute, chronicTss: rideChronic },
		sportEvidence: [
			{
				sport: 'run',
				loadMethod: 'rTSS',
				calibrated: true,
				asOf: '2026-01-01',
				sufficiency: 'supported',
				ftpWatts: null,
				recentWeeklyMinutes: 100,
				recentWeeklyTss: 40,
				longestSessionMinutes: 30,
				acuteTss: runAcute,
				chronicTss: runChronic
			}
		]
	});

describe('probe: taper individualization (acute:chronic PMC ratio)', () => {
	it('maps the load ratio onto the Bosquet 41-60% reduction band', () => {
		const withLoad = (acuteTss: number | null, chronicTss: number | null, asOf = '2026-01-01') =>
			plan({ evidence: { ...baseInput.evidence, asOf, acuteTss, chronicTss } });
		const fatigued = taperTargetPct(withLoad(200, 100)); // ratio 2.0
		const fresh = taperTargetPct(withLoad(50, 100)); // ratio 0.5
		const mid = taperTargetPct(withLoad(120, 100)); // ratio 1.2
		const none = taperTargetPct(withLoad(null, null));
		const stale = taperTargetPct(withLoad(200, 100, '2025-12-01')); // 31 days old
		console.log(
			`[taper] ratio 2.0 -> ${fatigued}% | 0.5 -> ${fresh}% | 1.2 -> ${mid}% | no data -> ${none}% | stale -> ${stale}%`
		);
		// Fatigued gets the deepest reduction in the band, fresh the shallowest;
		// missing or stale history falls back to the fixed default, never to zero.
		expect(fatigued).toBe(40);
		expect(fresh).toBe(59);
		expect(mid).toBe(50);
		expect(none).toBe(55);
		expect(stale).toBe(55);
	});

	it('lets the most fatigued sport set the target; missing data is excluded, not diluted', () => {
		const runFatigued = taperTargetPct(twoSportPlan(50, 100, 200, 100));
		const runMissing = taperTargetPct(twoSportPlan(50, 100, null, null));
		console.log(
			`[taper] ride 0.5 + run 2.0 -> ${runFatigued}% (max wins) | ride 0.5 + run missing -> ${runMissing}% (excluded, not averaged toward fresh)`
		);
		// The run's rTSS ratio stays inside its own load method; the maximum ratio
		// across sports sets the target (the conservative direction).
		expect(runFatigued).toBe(40);
		// A sport with missing load data is left out; the ride's own fresh ratio
		// still gives 59%, never an average diluted toward the 55% default.
		expect(runMissing).toBe(59);
	});

	it('never averages incompatible load methods into one number', () => {
		// Identical ride evidence (ratio 1.2) in both plans; only the run's own
		// rTSS ratio changes. Each ratio is dimensionless within its method.
		const runLight = taperTargetPct(twoSportPlan(120, 100, 40, 100)); // max(1.2, 0.4)
		const runHeavy = taperTargetPct(twoSportPlan(120, 100, 200, 100)); // max(1.2, 2.0)
		console.log(`[taper] identical ride ratio 1.2, run rTSS ratio 0.4 vs 2.0 -> ${runLight}% vs ${runHeavy}%`);
		expect(runLight).toBe(50);
		expect(runHeavy).toBe(40);
	});
});

describe('probe: session-spike reference', () => {
	it('ratchets the 30-day reference on PLANNED sessions — accepted, audit-disclosed design', () => {
		// No measured longest session (null -> 60-minute planning reference).
		// Planned prior-week sessions remain the reference's progression vehicle:
		// removing them would freeze within-plan session-length progression. The
		// audit text names planned sessions as part of the reference, and missed
		// or withheld work never counts (covered by the planner unit tests).
		const fineCatalog: readonly WorkoutReference[] = [
			ride('e60', 60, 'easy', 40, 'endurance'),
			ride('e63', 63, 'easy', 42, 'endurance'),
			ride('e66', 66, 'easy', 44, 'endurance'),
			ride('e70', 70, 'easy', 47, 'endurance'),
			ride('e73', 73, 'easy', 49, 'endurance'),
			ride('e77', 77, 'easy', 52, 'endurance'),
			ride('e80', 80, 'easy', 54, 'endurance'),
			ride('e84', 84, 'easy', 57, 'endurance'),
			ride('e88', 88, 'easy', 60, 'endurance'),
			ride('e92', 92, 'easy', 63, 'endurance'),
			ride('e97', 97, 'easy', 66, 'endurance')
		];
		const p = plan(
			{
				goal: { id: 'goal', name: 'Probe goal', date: '2026-03-01', priority: 'B' },
				availability: [
					{ weekday: 3, minutes: 120, sport: 'ride' },
					{ weekday: 6, minutes: 120, sport: 'ride' }
				],
				weeklyMinutes: 240,
				evidence: {
					...baseInput.evidence,
					recentWeeklyMinutes: 120,
					recentWeeklyTss: 80,
					longestSessionMinutes: null // never measured
				}
			},
			fineCatalog
		);
		const refs = spikeReferences(p);
		const minutes = p.weeks.map((week) => week.sessions.map((s) => s.minutes).join('+'));
		const allPlanned = p.weeks
			.flatMap((week) => week.sessions)
			.every((s) => s.status === 'planned');
		const spikeText = p.weeks
			.flatMap((week) => week.sessions)
			.flatMap((s) => s.appliedRules)
			.find((r) => r.id === 'session-spike-cap')?.explanation;
		console.log(`[spike] weekly reference minutes: ${refs.join(', ')}`);
		console.log(`[spike] scheduled session minutes per week: ${minutes.join(' | ')}`);
		console.log(
			`[spike] measured longestSessionMinutes stays null; every session status is 'planned': ${allPlanned}`
		);
		// Accepted as designed: the reference grows from the plan's own planned
		// sessions (its progression vehicle), disclosed in the audit text; the
		// measured evidence itself is never fabricated.
		expect(refs[0]).toBe(60);
		expect(Math.max(...refs.filter((r) => !Number.isNaN(r)))).toBeGreaterThan(60);
		expect(p.evidence.longestSessionMinutes).toBeNull();
		expect(allPlanned).toBe(true);
		expect(spikeText).toContain('planning reference');
	});

	it('judges longest-session evidence staleness per slot, not per plan start', () => {
		const p = plan({
			goal: { id: 'goal', name: 'Probe goal', date: '2026-06-01', priority: 'A' },
			evidence: {
				...baseInput.evidence,
				longestSessionMinutes: 200,
				recentWeeklyMinutes: 340,
				recentWeeklyTss: 200
			}
		});
		// An early slot, within 30 days of the evidence date: the measured
		// 200 minutes bound the spike cap.
		const early = p.weeks[0]!.sessions.find((session) => session.date === '2026-01-03')!;
		const earlyText = early.appliedRules.find((r) => r.id === 'session-spike-cap')!.explanation;
		// A slot more than 30 days after the evidence date: the measurement no
		// longer applies and a planning reference is used instead.
		const lateWeek = p.weeks.find((week) => week.startDate >= '2026-02-01' && week.sessions.length > 0)!;
		const lateText = lateWeek.sessions[0]!.appliedRules.find(
			(r) => r.id === 'session-spike-cap'
		)!.explanation;
		console.log(`[spike] early slot (${early.date}): ${earlyText.slice(0, 110)}...`);
		console.log(`[spike] late slot (${lateWeek.sessions[0]!.date}): ${lateText.slice(0, 110)}...`);
		expect(earlyText).toContain('(200 min)');
		expect(lateText).toContain('planning reference');
		expect(lateText).not.toContain('(200 min)');
	});

	it('grows scheduled volume past coarse catalog steps instead of deadlocking', () => {
		// One ride day per week; catalog steps are ~10% apart. The scheduled cap
		// now allows one smallest-workout step of catch-up per week
		// (max(floor(priorMax*1.05), priorMax+minStep)), so growth continues
		// while the target envelope still bounds every week. No emphasis on
		// these rows, so selection stays longest-first (with emphasis the
		// variety tiebreak can legitimately pick a shorter row).
		const coarseCatalog: readonly WorkoutReference[] = [
			ride('e60', 60, 'easy', 40),
			ride('e66', 66, 'easy', 44),
			ride('e73', 73, 'easy', 49),
			ride('e80', 80, 'easy', 54)
		];
		const p = plan(
			{
				goal: { id: 'goal', name: 'Probe goal', date: '2026-03-01', priority: 'B' },
				availability: [{ weekday: 6, minutes: 200, sport: 'ride' }],
				weeklyMinutes: 200,
				evidence: {
					...baseInput.evidence,
					recentWeeklyMinutes: 60,
					recentWeeklyTss: 40,
					longestSessionMinutes: 60
				}
			},
			coarseCatalog
		);
		const targets = p.weeks.map((week) => week.targetMinutes);
		const scheduled = p.weeks.map((week) => week.scheduledMinutes);
		console.log(`[deadlock] weekly target minutes:    ${targets.join(', ')}`);
		console.log(`[deadlock] weekly scheduled minutes: ${scheduled.join(', ')}`);
		const normalWeeks = p.weeks.filter(
			(week) => week.phase !== 'recovery' && week.phase !== 'taper'
		);
		const normalScheduled = normalWeeks.map((week) => week.scheduledMinutes);
		// Before the catch-up step this stayed flat at 60 forever: the 5%
		// scheduled cap (63) never reached the catalog's next size (66).
		expect(normalScheduled[0]).toBe(60);
		expect(normalScheduled.at(-1)).toBeGreaterThan(60);
		for (const week of normalWeeks)
			expect(week.scheduledMinutes).toBeLessThanOrEqual(week.targetMinutes);
	});
});

describe('probe: hard-session selection and polarization', () => {
	it('caps hard minutes toward declared polarization targets during generation', () => {
		const p = plan({
			goal: { id: 'goal', name: 'Probe goal', date: '2026-04-15', priority: 'A' },
			polarizationTargets: { z1z2Percent: 80, z4plusPercent: 15 }
		});
		const buildWeeks = p.weeks.filter((week) => week.phase === 'build');
		const hardCounts = buildWeeks.map(
			(week) => week.sessions.filter((s) => s.intensity === 'hard').length
		);
		const hardMinuteShare = buildWeeks.map((week) => {
			const hard = week.sessions
				.filter((s) => s.intensity === 'hard')
				.reduce((sum, s) => sum + s.minutes, 0);
			const total = week.sessions.reduce((sum, s) => sum + s.minutes, 0);
			return total ? Math.round((hard / total) * 100) : 0;
		});
		console.log(`[hard] build weeks: ${buildWeeks.length}, hard sessions per week: ${hardCounts.join(',')}`);
		console.log(`[hard] hard share of scheduled minutes per build week: ${hardMinuteShare.join(',')}% (plan target z4+ = 15%)`);
		// Generation now steers toward the declared targets: every non-taper
		// week carries the polarization-cap rule and hard minutes stay within
		// the z4+ share of the week's target (conservative: hard minutes
		// overstate above-threshold time).
		expect(buildWeeks.length).toBeGreaterThan(0);
		for (const week of buildWeeks) {
			const hardMinutes = week.sessions
				.filter((s) => s.intensity === 'hard')
				.reduce((sum, s) => sum + s.minutes, 0);
			expect(hardMinutes).toBeLessThanOrEqual(Math.floor(week.targetMinutes * 0.15));
			expect(week.appliedRules.map((r) => r.id)).toContain('polarization-cap');
		}
		// Taper keeps its own one-hard-session limit; the distribution cap does
		// not apply there (taper maintains intensity while cutting volume).
		const taperWeeks = p.weeks.filter((week) => week.phase === 'taper');
		expect(taperWeeks.length).toBeGreaterThan(0);
		for (const week of taperWeeks)
			expect(week.appliedRules.map((r) => r.id)).not.toContain('polarization-cap');
		// Without declared targets the cap does not apply.
		const without = plan({ goal: { id: 'goal', name: 'Probe goal', date: '2026-04-15', priority: 'A' } });
		expect(
			without.weeks.flatMap((week) => week.appliedRules).some((r) => r.id === 'polarization-cap')
		).toBe(false);
	});

	it('never schedules hard work on base-phase days (week labels can straddle phases)', () => {
		const p = plan({
			goal: { id: 'goal', name: 'Probe goal', date: '2026-06-01', priority: 'A' }
		});
		const baseSessions = p.weeks.flatMap((week) =>
			week.sessions.filter((s) => s.phase === 'base')
		);
		const baseHard = baseSessions.filter((s) => s.intensity === 'hard');
		// A week labelled 'base' can still contain sessions whose own date is
		// already in build phase; those may be hard. Check the session phase.
		const mislabeled = p.weeks
			.filter((week) => week.phase === 'base')
			.flatMap((week) => week.sessions)
			.filter((s) => s.phase !== 'base');
		console.log(
			`[base] base-phase sessions: ${baseSessions.length}, hard among them: ${baseHard.length}; sessions in 'base'-labelled weeks with a different own phase: ${mislabeled.length}`
		);
		expect(baseSessions.length).toBeGreaterThan(0);
		expect(baseHard.length).toBe(0);
	});
});

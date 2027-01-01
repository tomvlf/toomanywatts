// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GeneratePlanInput, Plan, WorkoutReference } from '../model';
import { addDays, daysBetween, weekday } from './dates';
import { phaseOnDate } from './phase-policy';
import { buildSeasonPlan } from './season-planner';

// Fictional dates/profile for planning scenarios.
const at = Date.parse('2026-01-01T10:00:00Z');
const input: GeneratePlanInput = {
	id: 'athlete:mountain-fondo',
	goal: { id: 'goal', name: 'Mountain fondo', date: '2026-04-01', priority: 'A' },
	startDate: '2026-01-01',
	availability: [
		{ weekday: 0, minutes: 90 },
		{ weekday: 2, minutes: 75 },
		{ weekday: 4, minutes: 75 },
		{ weekday: 6, minutes: 180 }
	],
	weeklyMinutes: 360,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: {
		asOf: '2026-01-01',
		sufficiency: 'supported',
		ftpWatts: 250,
		recentWeeklyMinutes: 210,
		recentWeeklyTss: 150,
		longestSessionMinutes: 60
	}
};
const catalog: readonly WorkoutReference[] = [
	{ id: 'easy-15', minutes: 15, intensity: 'easy', estimatedTss: 8 },
	{ id: 'endurance', minutes: 30, intensity: 'easy', estimatedTss: 20 },
	{ id: 'endurance-60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
	{ id: 'threshold', minutes: 30, intensity: 'hard', estimatedTss: 35 }
];
const plan = (overrides: Partial<GeneratePlanInput> = {}, workouts = catalog): Plan => {
	const result = buildSeasonPlan({ ...input, ...overrides }, workouts, at);
	if (!result.ok) throw Error(result.error);
	return result.value;
};

describe('planning scenarios', () => {
	it('builds repeatable dated phases with recovery before, but not immediately before, taper', () => {
		const actual = plan();
		expect(actual).toEqual(plan());
		expect(actual.weeks.map((week) => week.phase)).toEqual(
			expect.arrayContaining(['base', 'build', 'peak', 'recovery', 'taper'])
		);
		const taper = actual.weeks.findIndex((week) => week.phase === 'taper');
		expect(actual.weeks[taper - 1].phase).not.toBe('recovery');
		const normal = actual.weeks
			.slice(0, taper)
			.filter((week) => week.phase !== 'recovery')
			.at(-1)!;
		expect(actual.weeks[taper].targetMinutes).toBeLessThan(normal.scheduledMinutes);
		expect(actual.weeks[taper].targetTss).toBeLessThan(normal.scheduledTss!);
		expect(
			actual.weeks
				.slice(taper)
				.some((week) => week.sessions.some((session) => session.intensity === 'hard'))
		).toBe(true);
		expect(actual.weeks.at(-1)!.endDate).toBe('2026-03-31');
	});

	it.each([
		['A', '2026-03-18'],
		['B', '2026-03-25'],
		['C', '2026-03-29']
	] as const)(
		'starts the %s-priority taper on %s without extending it to a whole week',
		(priority, date) => {
			const candidate = { ...input, goal: { ...input.goal, priority } };
			expect(phaseOnDate(candidate, addDays(date, -1))).not.toBe('taper');
			expect(phaseOnDate(candidate, date)).toBe('taper');
			expect(phaseOnDate(candidate, addDays(input.goal.date, -1))).toBe('taper');
		}
	);

	it('does not compress build work with short lead time', () => {
		const actual = plan({ goal: { ...input.goal, date: '2026-01-11' } });
		expect(
			actual.weeks.flatMap((week) => week.sessions).every((session) => session.intensity === 'easy')
		).toBe(true);
		expect(actual.appliedRules.some((rule) => rule.id === 'short-lead-time')).toBe(true);
	});

	it('one short ride does not shrink a limited-evidence plan below the no-history starting ceiling', () => {
		const tiny = plan({
			evidence: { ...input.evidence, sufficiency: 'limited', recentWeeklyMinutes: 0.55 }
		});
		const empty = plan({
			evidence: { ...input.evidence, sufficiency: 'missing', recentWeeklyMinutes: null }
		});
		expect(tiny.weeks[0].targetMinutes).toBe(empty.weeks[0].targetMinutes);
		expect(tiny.confidence).toBe('low');
		expect(
			tiny.weeks.flatMap((week) => week.sessions).every((session) => session.intensity === 'easy')
		).toBe(true);
	});

	it.each(['missing', 'stale', 'undated', 'no-ftp'] as const)(
		'keeps %s evidence honest and conservative',
		(scenario) => {
			const evidence = {
				...input.evidence,
				...(scenario === 'missing'
					? { recentWeeklyMinutes: null, recentWeeklyTss: null, longestSessionMinutes: null }
					: {}),
				...(scenario === 'stale' ? { asOf: '2025-12-20' } : {}),
				...(scenario === 'undated' ? { asOf: null } : {}),
				...(scenario === 'no-ftp' ? { ftpWatts: null } : {})
			};
			const actual = plan({ evidence });
			expect(actual.confidence).toBe('low');
			expect(actual.evidence).toEqual(evidence);
			expect(actual.weeks[0].targetMinutes).toBeLessThanOrEqual(90);
			expect(
				actual.weeks.every(
					(week) => week.rampRate === 0.025 && week.targetTss === null && week.scheduledTss === null
				)
			).toBe(true);
			expect(
				actual.weeks
					.flatMap((week) => week.sessions)
					.every((session) => session.intensity === 'easy' && session.estimatedTss === null)
			).toBe(true);
			expect(actual.appliedRules.some((rule) => rule.id === 'missing-evidence')).toBe(true);
		}
	);

	it('reports infeasible volume and never silently overbooks', () => {
		const actual = plan({ availability: [{ weekday: 2, minutes: 30 }], volumeTier: 'high' });
		expect(actual.appliedRules.some((rule) => rule.id === 'volume-feasibility')).toBe(true);
		expect(actual.weeks.every((week) => week.scheduledMinutes <= 30)).toBe(true);
		const unavailable = buildSeasonPlan(
			{ ...input, availability: [{ weekday: 2, minutes: 5 }] },
			catalog,
			at
		);
		expect(unavailable).toEqual({
			ok: false,
			error: expect.stringContaining('No complete easy workout fits')
		});
	});

	it('keeps fixed workout IDs and durations rather than copying or truncating workouts', () => {
		const actual = plan();
		for (const session of actual.weeks.flatMap((week) => week.sessions)) {
			expect(session.minutes).toBe(
				catalog.find((workout) => workout.id === session.workoutId)!.minutes
			);
			expect(session).not.toHaveProperty('steps');
			expect(session.id).toBe(`${input.id}:${session.date}`);
		}
		expect(plan({}, [...catalog].reverse())).toEqual(actual);
	});

	it('preserves unknown load rather than fabricating an FTP-based estimate', () => {
		const actual = plan(
			{ evidence: { ...input.evidence, recentWeeklyTss: null } },
			catalog.map((workout) => ({ ...workout, estimatedTss: null }))
		);
		expect(
			actual.weeks.every((week) => week.targetTss === null && week.scheduledTss === null)
		).toBe(true);
	});

	it.each([
		{ startDate: '2026-02-30' },
		{ goal: { ...input.goal, date: input.startDate } },
		{ goal: { ...input.goal, date: '2027-04-01' } },
		{ availability: [{ weekday: 7, minutes: 30 }] },
		{
			availability: [
				{ weekday: 1, minutes: 30 },
				{ weekday: 1, minutes: 45 }
			]
		},
		{ weeklyMinutes: Number.NaN },
		{ evidence: { ...input.evidence, ftpWatts: 0 } },
		{ evidence: { ...input.evidence, recentWeeklyTss: -1 } },
		{ evidence: { ...input.evidence, asOf: '2026-01-02' } }
	])('rejects invalid input without returning a success-shaped plan: %j', (overrides) => {
		expect(buildSeasonPlan({ ...input, ...overrides }, catalog, at).ok).toBe(false);
	});
	it('rejects malformed and hard-only catalogs and an invalid clock', () => {
		expect(buildSeasonPlan(input, [{ ...catalog[0], minutes: 0 }], at).ok).toBe(false);
		expect(buildSeasonPlan(input, [catalog[0], catalog[0]], at).ok).toBe(false);
		expect(
			buildSeasonPlan(
				input,
				catalog.filter((workout) => workout.intensity === 'hard'),
				at
			).ok
		).toBe(false);
		expect(buildSeasonPlan(input, catalog, Number.NaN).ok).toBe(false);
		expect(buildSeasonPlan(input, catalog, Date.parse('2026-01-02')).ok).toBe(false);
	});
});

describe('deterministic planner input matrix', () => {
	it('preserves availability, spacing, taper and measured volume/load ceilings across models and calendars', () => {
		for (const periodization of [
			'linear',
			'block',
			'reverse-linear',
			'polarized',
			'pyramidal'
		] as const) {
			for (const days of [[1], [1, 2], [0, 1, 2, 3, 4, 5, 6]]) {
				for (const lead of [1, 8, 20, 28, 60, 180, 366]) {
					const candidate = {
						...input,
						periodization,
						goal: { ...input.goal, date: addDays(input.startDate, lead) },
						availability: days.map((weekday) => ({ weekday, minutes: 75 }))
					};
					const result = buildSeasonPlan(candidate, catalog, at);
					// A one-day horizon can legitimately contain no available training day.
					if (!result.ok) {
						expect(result.error).toContain('No complete easy workout fits');
						continue;
					}
					const actual = result.value;
					expect(buildSeasonPlan(candidate, catalog, at)).toEqual(result);
					const hard = actual.weeks
						.flatMap((week) => week.sessions)
						.filter((session) => session.intensity === 'hard');
					for (let i = 1; i < hard.length; i++)
						expect(daysBetween(hard[i - 1].date, hard[i].date)).toBeGreaterThanOrEqual(2);
					for (const [index, week] of actual.weeks.entries()) {
						expect(
							week.sessions.filter((session) => session.intensity === 'hard').length
						).toBeLessThanOrEqual(week.phase === 'taper' ? 1 : 2);
						expect(week.scheduledMinutes).toBeLessThanOrEqual(week.targetMinutes);
						expect(week.targetMinutes).toBeLessThanOrEqual(candidate.weeklyMinutes!);
						if (week.scheduledTss !== null && week.targetTss !== null)
							expect(week.scheduledTss).toBeLessThanOrEqual(week.targetTss);
						for (const session of week.sessions) {
							expect(days).toContain(weekday(session.date));
							expect(
								session.date >= candidate.startDate && session.date < candidate.goal.date
							).toBe(true);
							expect(session.minutes).toBeLessThanOrEqual(75);
						}
						if (index && week.phase !== 'recovery' && week.phase !== 'taper') {
							const prior = actual.weeks.slice(Math.max(0, index - 4), index);
							const priorMaxMinutes = Math.max(...prior.map((week) => week.scheduledMinutes));
							const priorMaxTss = Math.max(...prior.map((week) => week.scheduledTss ?? 0));
							// The scheduled caps allow one smallest-workout step of catch-up per
							// week on top of the ramp rate, bounded by the week's own target.
							const minMinutes = Math.min(...catalog.map((workout) => workout.minutes));
							const minTss = Math.min(
								...catalog.map((workout) => workout.estimatedTss ?? Infinity)
							);
							expect(week.targetMinutes).toBeLessThanOrEqual(
								Math.floor(Math.max(...prior.map((week) => week.targetMinutes)) * 1.05)
							);
							expect(week.scheduledMinutes).toBeLessThanOrEqual(
								Math.min(
									week.targetMinutes,
									Math.max(Math.floor(priorMaxMinutes * 1.05), priorMaxMinutes + minMinutes)
								)
							);
							if (week.targetTss !== null)
								expect(week.targetTss).toBeLessThanOrEqual(
									Math.floor(Math.max(...prior.map((week) => week.targetTss ?? 0)) * 1.05)
								);
							if (week.scheduledTss !== null) {
								// The TSS cap applies only with a complete comparison period.
								const complete = prior.every((item) => item.scheduledTss !== null);
								expect(week.scheduledTss).toBeLessThanOrEqual(
									complete
										? Math.min(
												week.targetTss ?? Infinity,
												Math.max(Math.floor(priorMaxTss * 1.05), priorMaxTss + minTss)
											)
										: (week.targetTss ?? Infinity)
								);
							}
						}
					}
				}
			}
		}
	});
});

describe('plans capped by their training days', () => {
	it('caps the week at the days’ total and states no tier', () => {
		const rest: GeneratePlanInput = { ...input };
		delete (rest as { weeklyMinutes?: number }).weeklyMinutes;
		delete (rest as { volumeTier?: string }).volumeTier;
		const result = buildSeasonPlan(rest, catalog, at);
		if (!result.ok) throw Error(result.error);
		const actual = result.value;
		expect(actual).not.toHaveProperty('volumeTier');
		expect(actual).not.toHaveProperty('weeklyMinutes');
		const cap = actual.appliedRules.find((rule) => rule.id === 'volume-cap')!;
		expect(cap.explanation).toBe(
			'Weekly volume is capped at 420 minutes by the minutes per training day.'
		);
		expect(actual.appliedRules.map((rule) => rule.id)).not.toContain('volume-feasibility');
		for (const week of actual.weeks) expect(week.targetMinutes).toBeLessThanOrEqual(420);
	});

	it('keeps a legacy tier and limit as lower ceilings', () => {
		const cap = plan().appliedRules.find((rule) => rule.id === 'volume-cap')!;
		expect(cap.explanation).toBe(
			'Weekly volume is capped at 360 minutes by requested volume, tier and the minutes per training day.'
		);
	});

	it('records the plan it replaces, and never itself', () => {
		const actual = plan({ id: 'next', replaces: 'athlete:mountain-fondo' });
		expect(actual.replaces).toBe('athlete:mountain-fondo');
		expect(actual.appliedRules.find((rule) => rule.id === 'replaces-plan')?.explanation).toContain(
			'Replaces plan athlete:mountain-fondo from 2026-01-01'
		);
		const self = buildSeasonPlan({ ...input, replaces: input.id }, catalog, at);
		expect(self.ok).toBe(false);
	});
});

describe('the day that can be the longest', () => {
	/** A week whose days have room for clearly different session lengths. */
	const roomy: GeneratePlanInput = {
		...input,
		availability: [
			{ weekday: 0, minutes: 240 },
			{ weekday: 2, minutes: 60 },
			{ weekday: 4, minutes: 60 }
		],
		evidence: {
			...input.evidence,
			recentWeeklyMinutes: 360,
			recentWeeklyTss: 260,
			longestSessionMinutes: 200
		}
	};
	/** Whole easy rides of clearly different lengths, and one short hard ride. */
	const lengths: readonly WorkoutReference[] = [
		{ id: 'easy-60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
		{ id: 'easy-120', minutes: 120, intensity: 'easy', estimatedTss: 80 },
		{ id: 'easy-180', minutes: 180, intensity: 'easy', estimatedTss: 120 },
		{ id: 'easy-240', minutes: 240, intensity: 'easy', estimatedTss: 160 },
		{ id: 'tempo-60', minutes: 60, intensity: 'hard', estimatedTss: 70 }
	];
	/** The same season with one weekday marked as the one that can be the longest. */
	const marked = (weekday: number, workouts = lengths): Plan =>
		plan(
			{
				...roomy,
				availability: roomy.availability.map((day) => ({
					...day,
					...(day.weekday === weekday && { longest: true })
				}))
			},
			workouts
		);

	it('gives the marked day the week’s longest session and audits why', () => {
		const actual = marked(0);
		expect(actual.appliedRules.some((rule) => rule.id === 'longest-day')).toBe(true);
		for (const week of actual.weeks) {
			const long = week.sessions.find((session) => weekday(session.date) === 0);
			if (!long) continue;
			expect(long.appliedRules.some((rule) => rule.id === 'longest-day')).toBe(true);
			// No other day of the week outgrows the marked one.
			for (const session of week.sessions)
				if (weekday(session.date) !== 0) expect(session.minutes).toBeLessThanOrEqual(long.minutes);
		}
		// The first week shows the mark at work: the marked day takes the longest whole
		// workout the week's budget leaves it, not the equal share it gets without the mark.
		const first = actual.weeks[0]!;
		const sunday = first.sessions.find((session) => weekday(session.date) === 0)!;
		expect(sunday.workoutId).toBe('easy-180');
		const plain = plan(roomy, lengths);
		const unmarked = plain.weeks[0]!.sessions.find((session) => weekday(session.date) === 0)!;
		expect(unmarked.minutes).toBeLessThan(sunday.minutes);
		// The mark moves minutes around; it never raises the week's ceiling.
		expect(first.targetMinutes).toBe(plain.weeks[0]!.targetMinutes);
	});

	it('keeps the marked day honest when nothing longer fits its own availability', () => {
		// Tuesday can be the longest by name, but its own 60 minutes cap every session on it.
		const actual = marked(2);
		for (const week of actual.weeks) {
			const long = week.sessions.find((session) => weekday(session.date) === 2);
			if (long) expect(long.minutes).toBeLessThanOrEqual(60);
		}
		expect(actual.weeks[0].targetMinutes).toBeLessThanOrEqual(360);
	});

	it('rejects two days marked as the longest', () => {
		const twice = buildSeasonPlan(
			{
				...input,
				availability: [
					{ weekday: 0, minutes: 90, longest: true },
					{ weekday: 6, minutes: 180, longest: true }
				]
			},
			catalog,
			at
		);
		expect(twice.ok).toBe(false);
		if (!twice.ok) expect(twice.error).toBe('Only one training day can be the longest.');
	});
});

describe('coach plan review fixes', () => {
	/** The taper target percentage the planner wrote into its own audit rule. */
	const taperPct = (p: Plan): number => {
		const rule = p.weeks
			.flatMap((week) => week.appliedRules)
			.find((item) => item.id === 'taper-integrity');
		const match = rule?.explanation.match(/toward (\d+)%/);
		if (!match) throw Error('no taper-integrity rule found');
		return Number(match[1]);
	};

	it('individualizes the taper from the acute:chronic load ratio inside the Bosquet band', () => {
		const withLoad = (acuteTss: number | null, chronicTss: number | null, asOf = '2026-01-01') =>
			plan({ evidence: { ...input.evidence, asOf, acuteTss, chronicTss } });
		// Ratio 2.0 (fatigued) -> largest reduction in the 41-60% band -> 40% target.
		expect(taperPct(withLoad(200, 100))).toBe(40);
		// Ratio 0.5 (fresh) -> smallest reduction -> 59% target.
		expect(taperPct(withLoad(50, 100))).toBe(59);
		// Ratio 1.2 -> halfway through the mapping -> 50% target.
		expect(taperPct(withLoad(120, 100))).toBe(50);
		// No load history -> the fixed 55% default.
		expect(taperPct(withLoad(null, null))).toBe(55);
		// Stale evidence (older than 7 days) -> the ratio is ignored -> 55%.
		expect(taperPct(withLoad(200, 100, '2025-12-01'))).toBe(55);
	});

	it('lets the most fatigued sport set the taper without diluting missing data or mixing methods', () => {
		const twoSports = (runAcute: number | null, runChronic: number | null) =>
			plan({
				availability: [
					{ weekday: 0, minutes: 90, sport: 'ride' },
					{ weekday: 2, minutes: 75, sport: 'ride' },
					{ weekday: 4, minutes: 75, sport: 'run' },
					{ weekday: 6, minutes: 180, sport: 'ride' }
				],
				evidence: { ...input.evidence, acuteTss: 50, chronicTss: 100 },
				sportEvidence: [
					{
						sport: 'run',
						loadMethod: 'rTSS',
						calibrated: true,
						asOf: '2026-01-01',
						sufficiency: 'supported',
						ftpWatts: null,
						recentWeeklyMinutes: 60,
						recentWeeklyTss: 40,
						longestSessionMinutes: 30,
						acuteTss: runAcute,
						chronicTss: runChronic
					}
				]
			});
		// The run's ratio 2.0 (rTSS) sets the target although the ride (powerTSS) is
		// fresh: ratios stay within their own load method and the maximum wins.
		expect(taperPct(twoSports(200, 100))).toBe(40);
		// A sport with missing load data is left out, not counted as fresh: the
		// ride's own fresh ratio still gives 59%, never an average diluted toward 55%.
		expect(taperPct(twoSports(null, null))).toBe(59);
	});

	it('grows scheduled volume past coarse catalog steps instead of deadlocking', () => {
		const coarse: readonly WorkoutReference[] = [
			{ id: 'e60', minutes: 60, intensity: 'easy', estimatedTss: 40 },
			{ id: 'e66', minutes: 66, intensity: 'easy', estimatedTss: 44 },
			{ id: 'e73', minutes: 73, intensity: 'easy', estimatedTss: 49 }
		];
		const p = plan(
			{
				goal: { ...input.goal, date: '2026-03-01', priority: 'B' },
				availability: [{ weekday: 6, minutes: 200 }],
				weeklyMinutes: 200,
				evidence: {
					...input.evidence,
					recentWeeklyMinutes: 60,
					recentWeeklyTss: 40,
					longestSessionMinutes: 60
				}
			},
			coarse
		);
		const normal = p.weeks.filter((week) => week.phase !== 'recovery' && week.phase !== 'taper');
		const scheduled = normal.map((week) => week.scheduledMinutes);
		// Before the catch-up step this stayed flat at 60 forever: the 5% scheduled
		// cap (63) never reached the catalog's next size (66).
		expect(scheduled[0]).toBe(60);
		expect(scheduled.at(-1)).toBeGreaterThan(60);
		// Growth stays bounded by the weekly target envelope.
		for (const week of normal)
			expect(week.scheduledMinutes).toBeLessThanOrEqual(week.targetMinutes);
	});

	it('caps hard minutes toward declared polarization targets, and leaves taper its own limit', () => {
		const goal = { ...input.goal, date: '2026-04-15', priority: 'A' as const };
		const withTargets = plan({
			goal,
			polarizationTargets: { z1z2Percent: 80, z4plusPercent: 15 }
		});
		const buildWeeks = withTargets.weeks.filter((week) => week.phase === 'build');
		expect(buildWeeks.length).toBeGreaterThan(0);
		for (const week of buildWeeks) {
			const hardMinutes = week.sessions
				.filter((session) => session.intensity === 'hard')
				.reduce((sum, session) => sum + session.minutes, 0);
			expect(hardMinutes).toBeLessThanOrEqual(Math.floor(week.targetMinutes * 0.15));
			expect(week.appliedRules.map((item) => item.id)).toContain('polarization-cap');
		}
		const taperWeeks = withTargets.weeks.filter((week) => week.phase === 'taper');
		expect(taperWeeks.length).toBeGreaterThan(0);
		for (const week of taperWeeks)
			expect(week.appliedRules.map((item) => item.id)).not.toContain('polarization-cap');
		// Without declared targets the cap does not apply.
		const without = plan({ goal });
		expect(
			without.weeks
				.flatMap((week) => week.appliedRules)
				.some((item) => item.id === 'polarization-cap')
		).toBe(false);
	});

	it('judges longest-session evidence staleness per slot, not per plan start', () => {
		const longCatalog: readonly WorkoutReference[] = [
			...catalog,
			{ id: 'endurance-90', minutes: 90, intensity: 'easy', estimatedTss: 60 }
		];
		const p = plan(
			{
				goal: { ...input.goal, date: '2026-06-01', priority: 'A' },
				evidence: {
					...input.evidence,
					longestSessionMinutes: 200,
					recentWeeklyMinutes: 340,
					recentWeeklyTss: 200
				}
			},
			longCatalog
		);
		// An early slot, within 30 days of the evidence date: the measured 200 minutes
		// bound the spike cap.
		const early = p.weeks[0].sessions.find((session) => session.date === '2026-01-03')!;
		expect(
			early.appliedRules.find((item) => item.id === 'session-spike-cap')?.explanation
		).toContain('(200 min)');
		// A slot more than 30 days after the evidence date: the measurement no longer
		// applies and the planning reference is used instead.
		const lateWeek = p.weeks.find(
			(week) => daysBetween('2026-01-01', week.startDate) > 30 && week.sessions.length > 0
		)!;
		const late = lateWeek.sessions[0]!;
		expect(
			late.appliedRules.find((item) => item.id === 'session-spike-cap')?.explanation
		).toContain('planning reference');
	});

	it('gives a swimmer without CSS easy swims and one honest first-week CSS test', () => {
		const swimmer: GeneratePlanInput = {
			...input,
			availability: [{ weekday: 1, minutes: 90, sport: 'swim' }],
			evidence: {
				sport: 'swim',
				loadMethod: 'sTSS',
				asOf: null,
				sufficiency: 'missing',
				ftpWatts: null,
				thresholdPaceSeconds: null,
				recentWeeklyMinutes: 60,
				recentWeeklyTss: null,
				longestSessionMinutes: 90
			},
			sportEvidence: []
		};
		const workouts: readonly WorkoutReference[] = [
			{
				id: 'swim-easy-30',
				sport: 'swim',
				minutes: 30,
				intensity: 'easy',
				estimatedTss: null,
				loadMethod: 'sTSS',
				emphasis: 'endurance'
			},
			{
				id: 'swim-css-test',
				sport: 'swim',
				minutes: 60,
				intensity: 'hard',
				estimatedTss: null,
				emphasis: 'test',
				planningSlot: 'css-test'
			}
		];
		const result = buildSeasonPlan(swimmer, workouts, at);
		if (!result.ok) throw Error(result.error);
		const sessions = result.value.weeks.flatMap((week) => week.sessions);
		const tests = sessions.filter((session) => session.workoutId === 'swim-css-test');
		expect(tests).toHaveLength(1);
		expect(tests[0]).toMatchObject({ minutes: 60, estimatedTss: null, intensity: 'hard' });
		expect(
			result.value.weeks[0]?.sessions.some((session) => session.workoutId === 'swim-css-test')
		).toBe(true);
		expect(sessions.some((session) => session.workoutId === 'swim-easy-30')).toBe(true);
		expect(
			sessions
				.filter((session) => session.workoutId !== 'swim-css-test')
				.every((session) => session.workoutId === 'swim-easy-30')
		).toBe(true);
		expect(
			tests[0]?.appliedRules.find((item) => item.id === 'css-test-first-week')?.explanation
		).toContain('planning choice, not an estimated swim duration');
	});
});

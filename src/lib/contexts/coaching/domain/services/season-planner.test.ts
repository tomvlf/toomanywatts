// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { GeneratePlanInput, Plan, WorkoutReference } from '../model';
import { addDays, daysBetween, weekday } from './dates';
import { phaseOnDate } from './phase-policy';
import { buildSeasonPlan } from './season-planner';

// Fictional dates/profile adapted from v1 test/coaching/fixtures.js; see ../../THIRD-PARTY.md.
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

describe('ported v1 planning scenarios', () => {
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
							expect(week.targetMinutes).toBeLessThanOrEqual(
								Math.floor(Math.max(...prior.map((week) => week.targetMinutes)) * 1.05)
							);
							expect(week.scheduledMinutes).toBeLessThanOrEqual(
								Math.floor(Math.max(...prior.map((week) => week.scheduledMinutes)) * 1.05)
							);
							if (week.targetTss !== null)
								expect(week.targetTss).toBeLessThanOrEqual(
									Math.floor(Math.max(...prior.map((week) => week.targetTss ?? 0)) * 1.05)
								);
							if (week.scheduledTss !== null)
								expect(week.scheduledTss).toBeLessThanOrEqual(
									Math.floor(Math.max(...prior.map((week) => week.scheduledTss ?? 0)) * 1.05)
								);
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

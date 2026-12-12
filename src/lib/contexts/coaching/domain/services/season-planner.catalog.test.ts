// SPDX-License-Identifier: Apache-2.0
import { expect, it } from 'vitest';
import type { GeneratePlanInput, Plan } from '../model';
import { daysBetween } from './dates';
import { buildSeasonPlan } from './season-planner';
import { libraryCatalog } from './__fixtures__/library-catalog';

const at = Date.parse('2026-01-01T10:00:00Z');
const input: GeneratePlanInput = {
	id: 'athlete:gran-fondo',
	goal: { id: 'goal', name: 'Gran fondo', date: '2026-04-01', priority: 'A' },
	startDate: '2026-01-01',
	availability: [
		{ weekday: 0, minutes: 90 },
		{ weekday: 2, minutes: 60 },
		{ weekday: 4, minutes: 60 },
		{ weekday: 6, minutes: 120 }
	],
	weeklyMinutes: 360,
	volumeTier: 'low',
	periodization: 'linear',
	evidence: {
		asOf: '2026-01-01',
		sufficiency: 'supported',
		ftpWatts: 250,
		recentWeeklyMinutes: 240,
		recentWeeklyTss: 180,
		longestSessionMinutes: 90
	}
};
const plan = (overrides: Partial<GeneratePlanInput> = {}): Plan => {
	const result = buildSeasonPlan({ ...input, ...overrides }, libraryCatalog, at);
	if (!result.ok) throw Error(result.error);
	return result.value;
};
const byId = new Map(libraryCatalog.map((workout) => [workout.id, workout]));
const sessions = (actual: Plan) => actual.weeks.flatMap((week) => week.sessions);

it('prescribes real easy endurance workouts sized to each base-phase slot', () => {
	const base = sessions(plan()).filter((session) => session.phase === 'base');
	expect(base.length).toBeGreaterThan(4);
	for (const session of base) {
		const workout = byId.get(session.workoutId)!;
		expect(workout).toBeDefined();
		expect(session.intensity).toBe('easy');
		expect(workout.emphasis).toBe('endurance');
		// Prescription is the stable ID plus calibrated planned load, never an inline copy.
		expect(session.estimatedTss).toBe(workout.estimatedTss);
		expect(session.loadMethod).toBe('powerTSS');
		const slot = input.availability.find(
			(day) => day.weekday === new Date(`${session.date}T00:00Z`).getUTCDay()
		)!;
		expect(session.minutes).toBeLessThanOrEqual(slot.minutes);
	}
	// Correct duration: each pick uses most of its audited per-slot ceiling.
	for (const session of base) {
		const audit = session.appliedRules.find((item) => item.id === 'catalog-selection')!;
		const cap = Number(/at most (\d+) minutes/.exec(audit.explanation)![1]);
		expect(session.minutes).toBeLessThanOrEqual(cap);
		expect(session.minutes).toBeGreaterThanOrEqual(cap * 0.75);
	}
	// Similar slots rotate through distinct real workouts instead of repeating one ID.
	expect(new Set(base.map((session) => session.workoutId)).size).toBeGreaterThan(2);
});

it('spaces hard catalog work, alternates its emphasis and never schedules a fitness test', () => {
	const all = sessions(plan());
	const hard = all.filter((session) => session.intensity === 'hard');
	expect(hard.length).toBeGreaterThan(2);
	for (const [index, session] of hard.entries()) {
		expect(['build', 'peak', 'taper']).toContain(session.phase);
		if (index) expect(daysBetween(hard[index - 1].date, session.date)).toBeGreaterThanOrEqual(2);
	}
	expect(all.some((session) => byId.get(session.workoutId)!.emphasis === 'test')).toBe(false);
	const build = hard.filter((session) => session.phase === 'build');
	const emphases = build.map((session) => byId.get(session.workoutId)!.emphasis);
	expect(new Set(emphases)).toEqual(new Set(['sweetspot', 'threshold']));
	for (const [index, emphasis] of emphases.entries())
		if (index) expect(emphasis).not.toBe(emphases[index - 1]);
});

it('audits the filter, candidates and chosen catalog ID for every calibrated prescription', () => {
	const actual = plan();
	expect(actual.appliedRules.map((item) => item.id)).toContain('catalog-emphasis');
	for (const session of sessions(actual)) {
		const audit = session.appliedRules.find((item) => item.id === 'catalog-selection');
		expect(audit?.explanation).toContain(`Chose ${session.workoutId}`);
		expect(audit?.explanation).toMatch(/at most \d+ minutes/);
	}
});

it('is deterministic for the same catalog and clock', () => {
	expect(plan()).toEqual(plan());
	expect(buildSeasonPlan(input, [...libraryCatalog].reverse(), at)).toEqual(
		buildSeasonPlan(input, libraryCatalog, at)
	);
});

it('keeps missing evidence conservative: easy catalog work only and no planned load', () => {
	const actual = plan({
		evidence: { ...input.evidence, sufficiency: 'missing', asOf: null, recentWeeklyTss: null }
	});
	expect(sessions(actual).every((session) => session.intensity === 'easy')).toBe(true);
	expect(sessions(actual).every((session) => session.minutes <= 90)).toBe(true);
});

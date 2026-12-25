// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from 'vitest';
import type { Plan, PlannedSession, PlanWeek, WorkoutReference } from '../model';
import { applyAdvisorChanges, type AdvisorChange } from './advisor-change';

const session = (id: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
	id,
	date,
	status: 'planned',
	phase: 'base',
	workoutId: `w-${id}`,
	minutes: 60,
	intensity: 'easy',
	estimatedTss: 40,
	appliedRules: [],
	...over
});
const week = (startDate: string, endDate: string, sessions: PlannedSession[]): PlanWeek => ({
	id: startDate,
	startDate,
	endDate,
	phase: 'base',
	targetMinutes: 400,
	scheduledMinutes: sessions.reduce((sum, item) => sum + item.minutes, 0),
	targetTss: null,
	scheduledTss: null,
	rampRate: 0,
	sessions,
	appliedRules: []
});
/** Tuesday to Sunday of one week, and the Tuesday after; today is the Wednesday. */
const plan = {
	id: 'plan',
	goal: { id: 'goal', name: 'Gran fondo', date: '2027-01-03', priority: 'A' },
	startDate: '2026-12-21',
	evidence: { longestSessionMinutes: 150 },
	weeks: [
		week('2026-12-21', '2026-12-27', [
			session('tue', '2026-12-22'),
			session('thu', '2026-12-24', { intensity: 'hard' }),
			session('sat', '2026-12-26', { minutes: 150 }),
			session('sun', '2026-12-27')
		]),
		week('2026-12-28', '2027-01-03', [session('next', '2026-12-29')])
	]
} as unknown as Plan;
const catalog: WorkoutReference[] = [
	{ id: 'easy-45', minutes: 45, intensity: 'easy', estimatedTss: 27 },
	{ id: 'hard-75', minutes: 75, intensity: 'hard', estimatedTss: 80 }
];
const TODAY = '2026-12-23';
const apply = (changes: AdvisorChange[]) =>
	applyAdvisorChanges(plan, changes, TODAY, catalog, 'why');

/** Where every session stands after the changes. */
function days(changes: AdvisorChange[]) {
	const result = apply(changes);
	if (!result.ok) throw new Error(result.error);
	const all = result.value.weeks.flatMap((item) => item.sessions);
	return {
		...result.value,
		at: Object.fromEntries(all.map((item) => [item.id, item.date])),
		of: (id: string) => all.find((item) => item.id === id)!
	};
}

describe('applyAdvisorChanges', () => {
	it('moves a workout to a free day and marks it as the choice of the advisor', () => {
		const { at, of, changedSessionIds, lines } = days([{ sessionId: 'sat', to: '2026-12-25' }]);
		expect(at.sat).toBe('2026-12-25');
		expect(changedSessionIds).toEqual(['sat']);
		expect(of('sat').appliedRules.map((rule) => rule.id)).toContain('ai-revision');
		expect(lines).toEqual(['w-sat moved from 2026-12-26 to 2026-12-25.']);
	});

	it('trades days with the workout that is there, however the advisor says it', () => {
		const once = days([{ sessionId: 'sat', to: '2026-12-27' }]);
		const both = days([
			{ sessionId: 'sat', to: '2026-12-27' },
			{ sessionId: 'sun', to: '2026-12-26' }
		]);
		for (const { at, changedSessionIds } of [once, both]) {
			expect([at.sat, at.sun]).toEqual(['2026-12-27', '2026-12-26']);
			expect(changedSessionIds).toEqual(['sat', 'sun']);
		}
	});

	it('changes and moves one workout at once, with facts from the catalog', () => {
		const { of, weeks } = days([{ sessionId: 'thu', workoutId: 'easy-45', to: '2026-12-30' }]);
		expect(of('thu')).toMatchObject({
			date: '2026-12-30',
			minutes: 45,
			intensity: 'easy',
			estimatedTss: 27
		});
		expect(weeks.map((item) => item.scheduledMinutes)).toEqual([270, 105]);
	});

	it('leaves a workout out as the athlete’s own skip, so the calendar can put it back', () => {
		const { of } = days([{ sessionId: 'thu', skip: true }]);
		expect(of('thu').status).toBe('missed');
		expect(of('thu').appliedRules.map((rule) => rule.id)).toEqual(
			expect.arrayContaining(['athlete-skip', 'ai-revision'])
		);
	});

	it('names the coach rules the result goes past, compared with the plan as it was', () => {
		const ids = (changes: AdvisorChange[]) => days(changes).overridden.map((rule) => rule.id);
		expect(ids([{ sessionId: 'sat', workoutId: 'hard-75', to: '2026-12-25' }])).toContain(
			'hard-spacing'
		);
		expect(ids([{ sessionId: 'thu', workoutId: 'easy-45' }])).toEqual([]);
	});

	it('refuses what cannot be, and leaves the plan alone', () => {
		const error = (changes: AdvisorChange[]) => {
			const result = apply(changes);
			return result.ok ? null : result.error;
		};
		expect(error([])).toBe('A revision needs at least one change.');
		expect(error([{ sessionId: 'thu' }])).toContain('needs a workout, a day or a skip');
		expect(error([{ sessionId: 'thu', skip: true, to: '2026-12-25' }])).toContain('is skipped');
		expect(error([{ sessionId: 'tue', to: '2026-12-25' }])).toContain('is in the past');
		expect(error([{ sessionId: 'thu', to: '2026-12-22' }])).toContain('That day is over.');
		expect(error([{ sessionId: 'thu', to: '2026-12-24' }])).toContain('already on that day');
		expect(error([{ sessionId: 'thu', to: '2027-01-03' }])).toBe('That is the day of the goal.');
		expect(error([{ sessionId: 'thu', to: '2027-02-01' }])).toContain('outside your plan');
		expect(plan.weeks[0]!.sessions.map((item) => item.date)).toEqual([
			'2026-12-22',
			'2026-12-24',
			'2026-12-26',
			'2026-12-27'
		]);
	});
});
